/**
 * Fixes all reading papers in the database where HeadingsList question blocks
 * lack {{qId}} placeholders in the passage text and cmsPassage.htmlContent.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const numberWordMap = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  o: 1, t: 2, th: 3, f: 4, fi: 5,
};

const wordsByIndex = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export function injectHeadingsIntoText(passageText, paragraphs) {
  let updated = passageText;
  let injectedCount = 0;

  for (let idx = 0; idx < paragraphs.length; idx++) {
    const para = paragraphs[idx];
    const qId = `q${para.number}`;
    if (updated.includes(`{{${qId}}}`)) continue;

    const rawLabel = String(para.label || '').trim();
    const cleanLabel = rawLabel.replace(/^(Paragraph|Section|Point)\s*/i, '').trim();

    const letter = cleanLabel.length <= 2 ? cleanLabel : null;
    const numWord = cleanLabel.toLowerCase();

    const regexes = [];

    if (letter) {
      regexes.push(
        new RegExp(`(^|\\n\\n|\\n)<p><strong>${letter}[\\.:\\s<]`, 'i'),
        new RegExp(`(^|\\n\\n|\\n)<p>${letter}[\\.:\\s<]`, 'i'),
        new RegExp(`(^|\\n\\n|\\n)(Paragraph|Section)\\s+${letter}[\\.:\\s\\n]`, 'i'),
        new RegExp(`(^|\\n\\n|\\n)${letter}\\s{2,}`, 'i'),
        new RegExp(`(^|\\n\\n|\\n)${letter}\\.\\s+`, 'i'),
        new RegExp(`(^|\\n\\n|\\n)${letter}\\s+`, 'i')
      );
    }

    if (numWord) {
      regexes.push(
        new RegExp(`(^|\\n\\n|\\n)(Point|Section|Paragraph)\\s+${numWord}[\\.:\\s\\n]`, 'i')
      );
    }

    const wordForIdx = wordsByIndex[idx];
    if (wordForIdx) {
      regexes.push(
        new RegExp(`(^|\\n\\n|\\n)(Point|Section|Paragraph)\\s+${wordForIdx}[\\.:\\s\\n]`, 'i')
      );
    }

    for (const reg of regexes) {
      if (reg.test(updated)) {
        updated = updated.replace(reg, (match, prefix) => {
          return `${prefix || ''}<p>{{${qId}}}</p>\n` + match.slice((prefix || '').length);
        });
        injectedCount++;
        break;
      }
    }
  }

  return { text: updated, injectedCount };
}

async function main() {
  console.log('🔍 Scanning database for reading sections with HeadingsList...');

  const sections = await prisma.section.findMany({
    where: {
      cmsPassage: { isNot: null },
    },
    include: {
      cmsPassage: true,
      paper: true,
    },
    orderBy: [
      { paperId: 'asc' },
      { orderIndex: 'asc' },
    ],
  });

  let totalUpdated = 0;
  let totalInjectedParagraphs = 0;

  for (const s of sections) {
    const blocks = s.cmsPassage?.blocks;
    if (!Array.isArray(blocks)) continue;

    const hb = blocks.find((b) => b.type === 'HeadingsList');
    if (!hb || !Array.isArray(hb.config?.paragraphs) || hb.config.paragraphs.length === 0) {
      continue;
    }

    const currentText = s.cmsPassage?.htmlContent || s.passageText || '';
    const paragraphs = hb.config.paragraphs;

    const { text: newText, injectedCount } = injectHeadingsIntoText(currentText, paragraphs);

    if (injectedCount > 0) {
      console.log(` ✅ [${s.paper.sourceKey}] Sec ${s.orderIndex}: Injected ${injectedCount}/${paragraphs.length} paragraph placeholders`);

      await prisma.section.update({
        where: { id: s.id },
        data: { passageText: newText },
      });

      if (s.cmsPassageId) {
        await prisma.cmsPassage.update({
          where: { id: s.cmsPassageId },
          data: { htmlContent: newText },
        });
      }

      totalUpdated++;
      totalInjectedParagraphs += injectedCount;
    }
  }

  console.log(`\n🎉 Finished! Updated ${totalUpdated} sections, injected ${totalInjectedParagraphs} heading drop zones.`);
}

main()
  .catch((err) => {
    console.error('Fatal error fixing headings:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
