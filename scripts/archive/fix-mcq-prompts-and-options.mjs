/**
 * Comprehensive Fix for MCQs across all non-Cambridge papers:
 * 1. Restores real question prompt text from CMS blocks to Question records (fixes ~356 generic "Question X" prompts).
 * 2. Propagates shared options banks to sibling questions that had dummy fallback options (e.g. ptp94 Q37-40, ptp183 Q9-13, ptp301 Q30-34).
 * 3. Sets clean labels on graph/diagram image MCQs (ptp191 Q38-40, ptp234 Q22-23, ptp53 Q8) instead of "Option A".
 * 4. Converts ptp176 Q27-32 from malformed MCQ with dummy options to HeadingsList.
 * 5. Strictly protects all 84 Cambridge papers.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { cmsBlocksToQuestions } from '@ielts/shared';

const prisma = new PrismaClient();

function isDummyOption(opt) {
  const text = (opt?.text || opt?.label || '').trim();
  return /^Option [A-H]$/i.test(text);
}

async function main() {
  console.log('🚀 Running MCQ Prompt & Options Fix...\n');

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

  console.log(`Loaded ${papers.length} non-Cambridge reading papers.`);

  let updatedBlocksCount = 0;
  let updatedQuestionsCount = 0;

  for (const paper of papers) {
    let paperModified = false;

    for (const section of paper.sections) {
      if (!section.cmsPassage?.blocks) continue;
      let sectionBlocksModified = false;
      const blocks = JSON.parse(JSON.stringify(section.cmsPassage.blocks));

      for (let bi = 0; bi < blocks.length; bi++) {
        const b = blocks[bi];

        // Special Fix: ptp176 Q27-32 is HeadingsList
        if (paper.sourceKey === 'recent-actual-reading-ptp176' && b.id === 'block-3-27-32') {
          console.log(`[ptp176] Converting block-3-27-32 to HeadingsList...`);
          blocks[bi] = {
            id: 'block-3-27-32',
            type: 'HeadingsList',
            config: {
              instruction: 'Reading Passage Three has seven paragraphs, A-G. Choose the correct heading for each paragraph from the list of headings below.',
              headings: [
                { id: 'i', text: 'The situation in the sea' },
                { id: 'ii', text: 'The first piece of evidence' },
                { id: 'iii', text: 'A fortunate consequence' },
                { id: 'iv', text: 'Preservation strategies' },
                { id: 'v', text: 'Company procedures' },
                { id: 'vi', text: 'The mystery of the border' },
                { id: 'vii', text: 'A first-hand view' },
                { id: 'viii', text: 'An unexpected element' },
                { id: 'ix', text: 'A final decision' },
                { id: 'x', text: 'Heated debate' },
              ],
              paragraphs: [
                { number: 27, label: 'Paragraph B', answer: 'viii' },
                { number: 28, label: 'Paragraph C', answer: 'ii' },
                { number: 29, label: 'Paragraph D', answer: 'ix' },
                { number: 30, label: 'Paragraph E', answer: 'vii' },
                { number: 31, label: 'Paragraph F', answer: 'iv' },
                { number: 32, label: 'Paragraph G', answer: 'iii' },
              ],
              passageBlanks: ['q27', 'q28', 'q29', 'q30', 'q31', 'q32'],
              correctAnswers: {
                q27: 'viii',
                q28: 'ii',
                q29: 'ix',
                q30: 'vii',
                q31: 'iv',
                q32: 'iii',
              },
            },
          };
          sectionBlocksModified = true;
          continue;
        }

        if (b.type === 'MultipleChoice' || b.type === 'CheckboxMultipleChoice') {
          const qs = b.config?.questions || [];
          if (!qs.length) continue;

          // Check if any question has dummy options and a sibling has real options
          const realQ = qs.find((q) => q.options?.length >= 2 && !q.options.some(isDummyOption));
          let blockHasDummy = qs.some((q) => q.options?.some(isDummyOption));

          // 1. Sibling propagation for sentence endings / feature matching
          if (blockHasDummy && realQ) {
            console.log(`[${paper.sourceKey}] Propagating sibling options in ${b.id} from Q${realQ.number || realQ.id}`);
            for (const q of qs) {
              if (q.options?.some(isDummyOption)) {
                q.options = realQ.options.map((o) => ({ ...o }));
                sectionBlocksModified = true;
              }
            }
          }

          // 2. Specific fixes for diagram/graph matching where options are letters
          if (paper.sourceKey === 'recent-actual-reading-ptp191' && b.id === 'block-3-38-40') {
            for (const q of qs) {
              q.options = [
                { id: 'A', text: 'Graph A' },
                { id: 'B', text: 'Graph B' },
                { id: 'C', text: 'Graph C' },
                { id: 'D', text: 'Graph D' },
              ];
            }
            sectionBlocksModified = true;
          }

          if (paper.sourceKey === 'recent-actual-reading-ptp234' && b.id === 'block-2-21-25') {
            for (const q of qs) {
              if (q.number === 22) {
                q.options = [
                  { id: 'A', text: 'Face A' },
                  { id: 'B', text: 'Face B' },
                  { id: 'C', text: 'Face C' },
                  { id: 'D', text: 'Face D' },
                ];
                sectionBlocksModified = true;
              } else if (q.number === 23) {
                q.options = [
                  { id: 'A', text: 'Diagram A' },
                  { id: 'B', text: 'Diagram B' },
                  { id: 'C', text: 'Diagram C' },
                  { id: 'D', text: 'Diagram D' },
                ];
                sectionBlocksModified = true;
              }
            }
          }

          if (paper.sourceKey === 'recent-actual-reading-ptp53' && b.id === 'block-1-7-10') {
            for (const q of qs) {
              if (q.number === 8) {
                q.options = [
                  { id: 'A', text: 'Graph A' },
                  { id: 'B', text: 'Graph B' },
                  { id: 'C', text: 'Graph C' },
                  { id: 'D', text: 'Graph D' },
                ];
                sectionBlocksModified = true;
              }
            }
          }

          // 3. Sync prompt <-> text on all questions in block
          for (const q of qs) {
            const promptVal = (q.prompt || q.text || '').trim();
            if (promptVal && (!q.prompt || !q.text || q.prompt !== q.text)) {
              q.prompt = promptVal;
              q.text = promptVal;
              sectionBlocksModified = true;
            }
          }
        }
      }

      if (sectionBlocksModified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks },
        });
        updatedBlocksCount++;
        paperModified = true;
      }

      // Now sync Section blocks to Question records
      // Re-run cmsBlocksToQuestions on the updated blocks
      const mappedQuestions = cmsBlocksToQuestions(
        sectionBlocksModified ? blocks : section.cmsPassage.blocks,
        section.orderIndex,
        {
          startNumber: section.paperQuestions[0]?.orderIndex || (section.orderIndex === 1 ? 1 : section.orderIndex === 2 ? 14 : 27),
          renumber: false,
        },
      );

      const mappedByNum = new Map();
      for (const mq of mappedQuestions) {
        mappedByNum.set(mq.number, mq);
      }

      for (const pq of section.paperQuestions) {
        const qRecord = pq.question;
        const qNum = pq.orderIndex;
        const mapped = mappedByNum.get(qNum);

        if (!mapped) continue;

        const currentPayload = qRecord.payload || {};
        let needsUpdate = false;
        const updatedPayload = { ...currentPayload };

        // 1. Check prompt: if current is generic "Question X" or empty, replace with mapped prompt
        const currentPrompt = (currentPayload.prompt || '').trim();
        const mappedPrompt = (mapped.payload?.prompt || '').trim();
        if ((!currentPrompt || /^Question\s*\d+$/i.test(currentPrompt)) && mappedPrompt && !/^Question\s*\d+$/i.test(mappedPrompt)) {
          updatedPayload.prompt = mappedPrompt;
          needsUpdate = true;
        }

        // 2. Check options: if current options have dummy options, replace with mapped options
        if (currentPayload.options && Array.isArray(currentPayload.options)) {
          const hasDummy = currentPayload.options.some(isDummyOption);
          if (hasDummy && mapped.payload?.options?.length >= 2) {
            updatedPayload.options = mapped.payload.options;
            needsUpdate = true;
          }
        }

        // 3. For ptp176 Q27-32, update primitive and fields
        if (paper.sourceKey === 'recent-actual-reading-ptp176' && qNum >= 27 && qNum <= 32) {
          await prisma.question.update({
            where: { id: qRecord.id },
            data: {
              questionType: mapped.questionType,
              payload: mapped.payload,
            },
          });
          updatedQuestionsCount++;
          continue;
        }

        if (needsUpdate) {
          await prisma.question.update({
            where: { id: qRecord.id },
            data: {
              payload: updatedPayload,
            },
          });
          updatedQuestionsCount++;
        }
      }
    }
  }

  console.log(`\n✅ Completed MCQ Fix:`);
  console.log(`- Updated ${updatedBlocksCount} CMS passage sections.`);
  console.log(`- Updated ${updatedQuestionsCount} Question database records.`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
