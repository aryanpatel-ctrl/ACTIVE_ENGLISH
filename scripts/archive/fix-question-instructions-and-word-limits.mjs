import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();
const dir = '/Users/patelhetnileshbhai/Desktop/ptp_readings/txt';

export function getPtpIdForPaper(paper) {
  const m = paper.sourceKey.match(/ptp(\d+)/i) || paper.title.match(/PTP(\d+)/i);
  if (m) return 'ptp' + m[1];
  if (paper.sourceKey.startsWith('official-guide-reading-test-')) {
    const num = parseInt(paper.sourceKey.replace('official-guide-reading-test-', ''), 10);
    return 'ptp' + (80 + num);
  }
  if (paper.sourceKey.startsWith('trainer1-reading-test-')) {
    const num = paper.sourceKey.replace('trainer1-reading-test-', '');
    const map = { '1': 'ptp185', '2': 'ptp165', '3': 'ptp163', '4': 'ptp163', '5': 'ptp189', '6': 'ptp188' };
    return map[num];
  }
  if (paper.sourceKey.startsWith('ptp-plus1-reading-test-')) {
    const num = parseInt(paper.sourceKey.replace('ptp-plus1-reading-test-', ''), 10);
    return 'ptp' + (197 + num);
  }
  if (paper.sourceKey.startsWith('ptp-plus2-reading-test-')) {
    const num = parseInt(paper.sourceKey.replace('ptp-plus2-reading-test-', ''), 10);
    return 'ptp' + (202 + num);
  }
  if (paper.sourceKey.startsWith('ptp-plus3-reading-test-')) {
    const num = parseInt(paper.sourceKey.replace('ptp-plus3-reading-test-', ''), 10);
    return 'ptp' + (208 + num);
  }
  if (paper.sourceKey.startsWith('barrons-reading-test-')) {
    const num = paper.sourceKey.replace('barrons-reading-test-', '');
    const map = { '1': 'ptp40', '2': 'ptp42' };
    return map[num];
  }
  if (paper.sourceKey.startsWith('road-to-ielts')) return 'ptp10';
  if (paper.sourceKey.startsWith('recent-actual-vol')) {
    const match = paper.sourceKey.match(/recent-actual-vol(\d+)-reading-test-(\d+)/);
    if (match) {
      const vol = parseInt(match[1], 10);
      const t = parseInt(match[2], 10);
      const volMaps = {
        1: ['ptp93', 'ptp94', 'ptp95', 'ptp96', 'ptp97', 'ptp98'],
        2: ['ptp99', 'ptp100', 'ptp101', 'ptp102', 'ptp103', 'ptp104'],
        3: ['ptp109', 'ptp110', 'ptp111', 'ptp112', 'ptp113', 'ptp114'],
        4: ['ptp115', 'ptp116', 'ptp117', 'ptp118', 'ptp119', 'ptp120'],
        5: ['ptp121', 'ptp122', 'ptp123', 'ptp124', 'ptp125', 'ptp126'],
      };
      return volMaps[vol]?.[t - 1];
    }
  }
  return null;
}

const instrPrefixRe = /^(?:Complete|Completed|Choose|Write|Do the|Do these|Answer|Which|Look at|Look as|Classify|Reading Passage|In boxes|In\b|Using|Use|Give|Find|You may|NB|Note|Questions?|The list|The following|The reading|The passage|The text|For each|For questions?|Match|Label|Fill|Filling|Below|Decide|Select|Identify|Some of|From the|According to|Circle|Re-order|There are|What two)\b/i;

export function parseBlocksFromTxt(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const p1Match = content.match(/(=+\s*\nREADING PASSAGE 1\s*\n=+)/i);
  const p2Match = content.match(/(=+\s*\nREADING PASSAGE 2\s*\n=+)/i);
  const p3Match = content.match(/(=+\s*\nREADING PASSAGE 3\s*\n=+)/i);
  const ansIdx = content.lastIndexOf('ANSWERS');
  if (!p1Match || !p2Match || !p3Match) return [];

  const pStarts = [
    p1Match.index + p1Match[0].length,
    p2Match.index + p2Match[0].length,
    p3Match.index + p3Match[0].length,
  ];
  const pEnds = [
    p2Match.index,
    p3Match.index,
    ansIdx !== -1 ? ansIdx : content.length,
  ];

  const parsedBlocks = [];

  for (let pIdx = 0; pIdx < 3; pIdx++) {
    const pText = content.substring(pStarts[pIdx], pEnds[pIdx]);
    const lines = pText.split('\n');

    const qMatches = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const m = line.match(/^(?:SECTION\s*\d+\s*[:\-]\s*)?QUESTIONS?\s+(\d+)(?:\s*(?:[\-\–\—\to]|and)\s*(\d+))?/i);
      if (m) {
        const startQ = parseInt(m[1], 10);
        const endQ = m[2] ? parseInt(m[2], 10) : startQ;
        qMatches.push({ lineIndex: i, startQ, endQ });
      }
    }

    const filtered = [];
    for (let i = 0; i < qMatches.length; i++) {
      const cur = qMatches[i];
      const next = qMatches[i + 1];
      if (next && cur.startQ === next.startQ && cur.endQ > next.endQ) continue;
      filtered.push(cur);
    }

    for (let i = 0; i < filtered.length; i++) {
      const cur = filtered[i];
      const nextIdx = i + 1 < filtered.length ? filtered[i + 1].lineIndex : lines.length;
      const bLines = lines.slice(cur.lineIndex + 1, nextIdx).filter((l) => !/^-{5,}$/.test(l.trim()) && !/^={5,}$/.test(l.trim()));

      const headerLines = [];
      for (const bLine of bLines) {
        const trimmed = bLine.trim();
        if (!trimmed) continue;
        if (/^\(?\d+\)?[\.\s\:\)]/.test(trimmed) && !/^(?:19|20)\d\d\b/.test(trimmed)) break;
        if (trimmed.includes('|') && trimmed.split('|').length > 2) break;
        if (/^(?:List\s+of\s+headings|Headings)\b/i.test(trimmed) || /^[ivxlcdm]+\b[\.\s]/i.test(trimmed)) break;
        if (/^[A-Z][\.\s\)]+\s+[A-Za-z0-9]/i.test(trimmed) && !/^(?:TRUE|FALSE|NOT\s*GIVEN|YES|NO|NB|Note)\b/i.test(trimmed)) {
          if (!instrPrefixRe.test(trimmed)) break;
        }
        headerLines.push(trimmed);
      }

      const instrLines = [];
      let title = '';

      for (let j = 0; j < headerLines.length; j++) {
        const h = headerLines[j];
        if (
          instrPrefixRe.test(h) ||
          /NO MORE THAN|ONE WORD|TWO WORDS|THREE WORDS|FOUR WORDS|from the passage|for each answer|correct letter|correct number|correct heading/i.test(h) ||
          /TRUE if|FALSE if|NOT GIVEN if|YES if|NO if/i.test(h)
        ) {
          instrLines.push(h);
        } else if (
          !title &&
          h.length >= 4 &&
          h.length <= 75 &&
          !h.endsWith('.') &&
          !h.endsWith('?') &&
          !/^\d+$/.test(h) &&
          !/^(?:AND\s+\d+|\[Diagram|List of|Questions?\s+\d+)/i.test(h) &&
          !h.includes('…………') &&
          !h.includes('{{q') &&
          !h.includes('|')
        ) {
          title = h;
        }
      }

      parsedBlocks.push({
        passageNum: pIdx + 1,
        startQ: cur.startQ,
        endQ: cur.endQ,
        rawInstructions: instrLines.join('\n'),
        title: title || '',
      });
    }
  }

  return parsedBlocks;
}

function deriveWordLimitFromAnswers(answers) {
  let maxWords = 1;
  let hasNumber = false;
  for (const ans of answers) {
    if (!ans) continue;
    const clean = String(ans).replace(/\([^\)]*\)/g, '').trim();
    if (/\d/.test(clean)) hasNumber = true;
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length > maxWords) maxWords = words.length;
  }
  const countWord = maxWords === 1 ? 'ONE WORD ONLY' : maxWords === 2 ? 'NO MORE THAN TWO WORDS' : 'NO MORE THAN THREE WORDS';
  return countWord + (hasNumber && maxWords <= 3 ? ' AND/OR A NUMBER' : '');
}

export async function processAllPapers(applyChanges = false) {
  const papers = await prisma.paper.findMany({
    where: { skill: 'reading', NOT: { sourceKey: { startsWith: 'cam' } } },
    include: {
      sections: { include: { cmsPassage: true }, orderBy: { orderIndex: 'asc' } },
      paperQuestions: { include: { question: true }, orderBy: { orderIndex: 'asc' } },
    },
    orderBy: { id: 'asc' },
  });

  console.log(`\n📚 Loaded ${papers.length} non-Cambridge reading papers.`);
  console.log(`Mode: ${applyChanges ? '🚀 APPLY CHANGES TO DATABASE' : '🔍 DRY RUN (NO DB WRITES)'}\n`);

  let totalUpdatedQuestions = 0;
  let totalUpdatedBlocks = 0;
  let wordLimitsAdded = 0;
  let titlesAssigned = 0;
  let headingsFixed = 0;
  let multiMcqFixed = 0;

  for (const paper of papers) {
    const ptpId = getPtpIdForPaper(paper);
    if (!ptpId) {
      console.warn(`⚠️ Could not map paper ${paper.sourceKey} (${paper.title}) to ptpId`);
      continue;
    }
    const txtPath = path.join(dir, `${ptpId}.txt`);
    if (!fs.existsSync(txtPath)) {
      console.warn(`⚠️ Text file not found for ${ptpId}: ${txtPath}`);
      continue;
    }

    const txtBlocks = parseBlocksFromTxt(txtPath);

    for (const section of paper.sections) {
      const pNum = section.orderIndex;
      const cmsPassage = section.cmsPassage;
      const currentBlocks = Array.isArray(cmsPassage?.blocks) ? cmsPassage.blocks : [];
      let blocksChanged = false;
      const updatedBlocks = JSON.parse(JSON.stringify(currentBlocks));

      // Match each block in section to txtBlocks
      for (const block of updatedBlocks) {
        const config = block.config || {};
        // Get question numbers covered by this block
        let bStartQ = null;
        let bEndQ = null;

        if (Array.isArray(config.questions) && config.questions.length > 0) {
          const nums = config.questions.flatMap((q) => (Array.isArray(q.numbers) ? q.numbers : [q.number])).filter(Boolean);
          if (nums.length) {
            bStartQ = Math.min(...nums);
            bEndQ = Math.max(...nums);
          }
        } else if (Array.isArray(config.statements) && config.statements.length > 0) {
          const nums = config.statements.map((s) => s.number).filter(Boolean);
          if (nums.length) {
            bStartQ = Math.min(...nums);
            bEndQ = Math.max(...nums);
          }
        } else if (config.correctAnswers) {
          const keys = Object.keys(config.correctAnswers);
          const nums = keys.map((k) => {
            const m = k.match(/\d+/);
            return m ? parseInt(m[0], 10) : null;
          }).filter(Boolean);
          if (nums.length) {
            bStartQ = Math.min(...nums);
            bEndQ = Math.max(...nums);
          }
        }

        if (bStartQ == null) continue;

        // Find corresponding txt block for this passage and startQ
        const txtBlock = txtBlocks.find((tb) => tb.passageNum === pNum && Math.abs(tb.startQ - bStartQ) <= 1);

        // Determine authentic instructions & title
        let newInstruction = config.instruction || '';
        let newTitle = config.title || '';
        const rawTxtInstr = txtBlock?.rawInstructions || '';
        const rawTxtTitle = txtBlock?.title || '';

        // 1. FillInTheBlanks & TableCompletion
        if (block.type === 'FillInTheBlanks' || block.type === 'TableCompletion') {
          let wordLimitStr = '';
          const limitMatch = rawTxtInstr.match(/(?:Choose|Write|Using|Use)\s+(?:NO MORE THAN\s+(?:ONE|TWO|THREE|FOUR|\d+)\s+WORDS?(?:\s+(?:OR|AND\/OR)\s+A\s+NUMBER)?|ONLY ONE WORD|ONE WORD ONLY(?:\s+(?:OR|AND\/OR)\s+A\s+NUMBER)?|(?:ONE|TWO|THREE)\s+WORDS?)/i);
          if (limitMatch) {
            wordLimitStr = limitMatch[0];
          } else {
            // Check full text or answer key
            const answers = Object.values(config.correctAnswers || {}).map(String);
            wordLimitStr = `Choose ${deriveWordLimitFromAnswers(answers)} from the passage for each answer.`;
          }

          const completionType = block.type === 'TableCompletion' ? 'table' : /flow\s*chart/i.test(rawTxtInstr) ? 'flow-chart' : /summary/i.test(rawTxtInstr) ? 'summary' : 'notes';
          
          let cleanInstr = `Complete the ${completionType} below.\n\n${wordLimitStr}`;
          if (!/from the passage|for each answer/i.test(cleanInstr)) {
            cleanInstr += ' from the passage for each answer.';
          }
          if (bEndQ > bStartQ) {
            cleanInstr += `\n\nWrite your answers in boxes ${bStartQ}–${bEndQ} on your answer sheet.`;
          } else {
            cleanInstr += `\n\nWrite your answer in box ${bStartQ} on your answer sheet.`;
          }

          if (config.instruction !== cleanInstr) {
            config.instruction = cleanInstr;
            blocksChanged = true;
            wordLimitsAdded++;
          }

          if (rawTxtTitle && (!config.title || /^Questions?\s+\d+/i.test(config.title))) {
            config.title = rawTxtTitle;
            blocksChanged = true;
            titlesAssigned++;
          }
        }

        // 2. HeadingsList
        else if (block.type === 'HeadingsList') {
          const headingsInstr = `Reading Passage ${pNum} has paragraphs.\n\nChoose the correct heading for each paragraph from the list of headings below.\n\nWrite the correct number, i–x, in boxes ${bStartQ}–${bEndQ} on your answer sheet.`;
          if (!config.instruction || config.instruction === 'undefined' || config.instruction.trim() === '') {
            config.instruction = headingsInstr;
            blocksChanged = true;
            headingsFixed++;
          }
        }

        // 3. TrueFalseNotGiven
        else if (block.type === 'TrueFalseNotGiven') {
          const tfngInstr = `Do the following statements agree with the information given in Reading Passage ${pNum}?\n\nIn boxes ${bStartQ}–${bEndQ} on your answer sheet, write\n\nTRUE if the statement agrees with the information\nFALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this`;
          if (config.instruction !== tfngInstr) {
            config.instruction = tfngInstr;
            blocksChanged = true;
          }
        }

        // 4. YesNoNotGiven
        else if (block.type === 'YesNoNotGiven') {
          const ynngInstr = `Do the following statements agree with the claims of the writer in Reading Passage ${pNum}?\n\nIn boxes ${bStartQ}–${bEndQ} on your answer sheet, write\n\nYES if the statement agrees with the claims of the writer\nNO if the statement contradicts the claims of the writer\nNOT GIVEN if it is impossible to say what the writer thinks about this`;
          if (config.instruction !== ynngInstr) {
            config.instruction = ynngInstr;
            blocksChanged = true;
          }
        }

        // 5. CheckboxMultipleChoice
        else if (block.type === 'CheckboxMultipleChoice') {
          for (const q of config.questions || []) {
            const limit = q.limit || (q.numbers || []).length || 1;
            const countWord = limit === 2 ? 'TWO' : limit === 3 ? 'THREE' : limit === 4 ? 'FOUR' : limit === 5 ? 'FIVE' : String(limit);
            const optLen = (q.options || []).length || 5;
            const maxLetter = String.fromCharCode(64 + optLen);
            const multiInstr = `Choose ${countWord} letters, A–${maxLetter}.\n\nWrite your answers in boxes ${bStartQ}–${bEndQ} on your answer sheet.`;
            if (!config.instruction || config.instruction === 'Choose the correct options.') {
              config.instruction = multiInstr;
              blocksChanged = true;
              multiMcqFixed++;
            }
          }
        }

        // 6. MultipleChoice (single)
        else if (block.type === 'MultipleChoice') {
          const mcInstr = `Choose the correct letter, A, B, C or D.\n\nWrite the correct letter in boxes ${bStartQ}–${bEndQ} on your answer sheet.`;
          if (!config.instruction || config.instruction.trim() === '' || config.instruction === 'Choose the correct letter, A, B, C or D.') {
            config.instruction = mcInstr;
            blocksChanged = true;
          }
        }

        // 7. DragAndDropSummary (Word bank summary)
        else if (block.type === 'DragAndDropSummary') {
          const optLen = (config.options || []).length || 7;
          const maxLetter = String.fromCharCode(64 + optLen);
          const dndInstr = `Complete the summary using the list of words, A–${maxLetter}, below.\n\nWrite the correct letter, A–${maxLetter}, in boxes ${bStartQ}–${bEndQ} on your answer sheet.`;
          config.instruction = dndInstr;
          blocksChanged = true;
          if (rawTxtTitle && (!config.title || /^Questions?\s+\d+/i.test(config.title))) {
            config.title = rawTxtTitle;
            titlesAssigned++;
          }
        }

        // 8. MatchingTable (Matching information or features)
        else if (block.type === 'MatchingTable') {
          const isInfo = Boolean(config.hideOptionsBox);
          const optLen = (config.options || []).length || 5;
          const maxLetter = String.fromCharCode(64 + optLen);
          const hasNb = /NB\b/i.test(rawTxtInstr);
          const nbSuffix = hasNb ? '\n\nNB You may use any letter more than once.' : '';

          if (isInfo) {
            config.instruction = `Which paragraph contains the following information?\n\nWrite the correct letter, A–${maxLetter}, in boxes ${bStartQ}–${bEndQ} on your answer sheet.${nbSuffix}`;
          } else {
            const matchPrompt = rawTxtInstr.split('\n').find((l) => /Look at the following|Match each/i.test(l)) ||
              `Look at the following statements (Questions ${bStartQ}–${bEndQ}) and the list of options below. Match each statement with the correct option, A–${maxLetter}.`;
            config.instruction = `${matchPrompt}\n\nWrite the correct letter, A–${maxLetter}, in boxes ${bStartQ}–${bEndQ} on your answer sheet.${nbSuffix}`;
          }
          blocksChanged = true;
        }

        // Now also update the corresponding Question.payload records in the DB
        const sectionQuestions = paper.paperQuestions.filter(
          (pq) => pq.sectionId === section.id && pq.orderIndex >= bStartQ && pq.orderIndex <= bEndQ
        );

        for (const sq of sectionQuestions) {
          const q = sq.question;
          const p = q.payload || {};
          let qChanged = false;
          const newPayload = { ...p };

          // Update instructions
          if (config.instruction && newPayload.instructions !== config.instruction) {
            newPayload.instructions = config.instruction;
            qChanged = true;
          }

          // Update title if fillup or summary
          if (config.title && !/^Questions?\s+\d+/i.test(config.title) && newPayload.title !== config.title) {
            newPayload.title = config.title;
            qChanged = true;
          } else if (newPayload.title && /^Questions?\s+\d+/i.test(newPayload.title)) {
            delete newPayload.title;
            qChanged = true;
          }

          if (qChanged) {
            totalUpdatedQuestions++;
            if (applyChanges) {
              await prisma.question.update({
                where: { id: q.id },
                data: { payload: newPayload },
              });
            }
          }
        }
      }

      if (blocksChanged) {
        totalUpdatedBlocks++;
        if (applyChanges && cmsPassage?.id) {
          await prisma.cmsPassage.update({
            where: { id: cmsPassage.id },
            data: { blocks: updatedBlocks },
          });
        }
      }
    }
  }

  console.log('\n======================================================');
  console.log('SUMMARY OF BACKFILL & VERIFICATION');
  console.log('======================================================');
  console.log(`Total questions updated in DB : ${totalUpdatedQuestions}`);
  console.log(`Total CMS blocks updated in DB: ${totalUpdatedBlocks}`);
  console.log(`Word limits added/emphasized  : ${wordLimitsAdded}`);
  console.log(`Authentic titles assigned     : ${titlesAssigned}`);
  console.log(`Matching Headings restored    : ${headingsFixed}`);
  console.log(`Multi-select MCQ restored     : ${multiMcqFixed}`);
  console.log('======================================================\n');
}

async function run() {
  const args = process.argv.slice(2);
  const applyChanges = args.includes('--apply');
  await processAllPapers(applyChanges);
}

run()
  .catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
