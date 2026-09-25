/**
 * Automated Migration to convert raw word-list FillInTheBlanks into proper DragAndDropSummary:
 * 1. Finds all 17 non-Cambridge papers where summary fillups contain embedded "List of words:".
 * 2. Extracts words into structured options [{ id: 'A', text: '...' }, { id: 'B', text: '...' }].
 * 3. Strips the raw word list text from the summary templates.
 * 4. Converts the CMS block to DragAndDropSummary with options and mapped answers.
 * 5. Updates Question records in PostgreSQL to QuestionPrimitive.DRAG_DROP_BANK with bank, blanks, and templates.
 * 6. Strictly skips all 84 Cambridge papers.
 */

import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { cmsBlocksToQuestions } from '@ielts/shared';

const prisma = new PrismaClient();

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\b6\b/g, 'six')
    .replace(/behaviour/g, 'behavior')
    .replace(/allegens/g, 'allergens')
    .replace(/identity/g, 'identify')
    .replace(/willingess/g, 'willingness')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findMatchingOption(val, options) {
  const nv = normalize(val);
  return options.find((opt) => {
    const nw = normalize(opt.text);
    return nw === nv || nw.startsWith(nv) || nv.startsWith(nw);
  });
}

async function main() {
  console.log('🚀 Running Word Bank Summary Migration...\n');

  const papers = await prisma.paper.findMany({
    where: {
      skill: 'reading',
      NOT: { sourceKey: { startsWith: 'cam' } },
    },
    include: {
      sections: {
        include: {
          cmsPassage: true,
          paperQuestions: {
            include: { question: true },
            orderBy: { orderIndex: 'asc' },
          },
        },
        orderBy: { orderIndex: 'asc' },
      },
    },
  });

  let convertedBlocksCount = 0;
  let updatedQuestionsCount = 0;

  for (const paper of papers) {
    for (const section of paper.sections) {
      if (!section.cmsPassage?.blocks) continue;

      const blocks = JSON.parse(JSON.stringify(section.cmsPassage.blocks));
      let sectionModified = false;

      for (let bi = 0; bi < blocks.length; bi++) {
        const b = blocks[bi];
        if (b.type !== 'FillInTheBlanks') continue;

        const templates = b.config?.templates || [];
        const fullText = templates.join('\n');

        // Check if block contains explicit "List of words"
        const match = fullText.match(/\n*\s*(?:\*\*)?List of words:?(?:\*\*)?([\s\S]*)/i);
        if (!match) continue;

        const wordSection = match[1];
        // Extract raw words split by bullet points or newlines
        const rawWords = wordSection
          .split(/[•\n]/)
          .map((w) => w.replace(/\*\*/g, '').replace(/[\r\n]+/g, ' ').trim())
          .filter((w) => w.length > 0 && !/^List of words/i.test(w));

        if (rawWords.length < 2) continue;

        console.log(`[${paper.sourceKey}] Converting ${b.id} to DragAndDropSummary with ${rawWords.length} words...`);

        // Clean template by removing the word section
        const cleanedTemplates = templates.map((t) => {
          let cleaned = t.replace(/\n*\s*(?:\*\*)?List of words:?(?:\*\*)?[\s\S]*/i, '').trim();
          return cleaned;
        });

        // Build options bank with letters A, B, C...
        const options = rawWords.map((word, idx) => {
          const letter = String.fromCharCode(65 + idx);
          return {
            id: letter,
            text: word,
            label: word,
          };
        });

        // Map correct answers
        const oldCorrect = b.config.correctAnswers || {};
        const newCorrect = {};

        for (const [qKey, val] of Object.entries(oldCorrect)) {
          const matchedOpt = findMatchingOption(val, options);
          if (matchedOpt) {
            newCorrect[qKey] = matchedOpt.id; // Store letter ID as primary correct answer
          } else {
            console.warn(`⚠️ Warning: Could not match answer "${val}" for ${qKey} in ${paper.sourceKey}`);
            newCorrect[qKey] = String(val).trim();
          }
        }

        // Convert block to DragAndDropSummary
        const lastLetter = String.fromCharCode(65 + options.length - 1);
        blocks[bi] = {
          id: b.id,
          type: 'DragAndDropSummary',
          config: {
            title: b.config.title || undefined,
            instruction: `Complete the summary using the list of words, A-${lastLetter}, below.`,
            subInstruction: `Write the correct letter, A-${lastLetter}, in boxes on your answer sheet.`,
            templates: cleanedTemplates,
            options,
            correctAnswers: newCorrect,
            rawWordAnswers: oldCorrect,
          },
        };

        sectionModified = true;
        convertedBlocksCount++;
      }

      if (sectionModified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks },
        });

        // Sync to Question records
        const mappedQuestions = cmsBlocksToQuestions(
          blocks,
          section.orderIndex,
          {
            startNumber: section.paperQuestions[0]?.orderIndex || (section.orderIndex === 1 ? 1 : section.orderIndex === 2 ? 14 : 27),
            renumber: false,
          },
        );

        const mappedByNum = new Map();
        for (const mq of mappedQuestions) {
          for (const n of mq.numbers) {
            mappedByNum.set(n, mq);
          }
        }

        for (const pq of section.paperQuestions) {
          const mapped = mappedByNum.get(pq.orderIndex);
          if (mapped && mapped.questionType === 'summary_completion_list') {
            await prisma.question.update({
              where: { id: pq.question.id },
              data: {
                questionType: mapped.questionType,
                payload: mapped.payload,
              },
            });
            updatedQuestionsCount++;
          }
        }
      }
    }
  }

  console.log(`\n✅ Word Bank Summary Migration Complete:`);
  console.log(`- Converted ${convertedBlocksCount} CMS blocks to DragAndDropSummary.`);
  console.log(`- Updated ${updatedQuestionsCount} Question database records.`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
