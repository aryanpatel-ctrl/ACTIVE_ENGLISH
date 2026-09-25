/**
 * Fix Table Completion blocks that were ingested as FillInTheBlanks or DragAndDropSummary:
 * 1. ptp123 (recent-actual-vol5-reading-test-3 Q17-18):
 *    Causes and effects table with 2 columns: CAUSES, EFFECTS.
 * 2. ptp204 (ptp-plus2-reading-test-2 Q36-40):
 *    3-column table: Layer, Component, Function with word options A-K.
 * 3. Strictly skips Cambridge papers.
 */

import { PrismaClient } from '@prisma/client';
import { cmsBlocksToQuestions } from '@ielts/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Running Table Completion Fix...\n');

  // 1. Fix ptp123 (recent-actual-vol5-reading-test-3)
  const p123 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-vol5-reading-test-3' },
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

  if (p123) {
    const sec = p123.sections.find((s) => s.orderIndex === 2);
    if (sec?.cmsPassage?.blocks) {
      const blocks = JSON.parse(JSON.stringify(sec.cmsPassage.blocks));
      const bIdx = blocks.findIndex((b) => b.id === 'block-2-17-18');
      if (bIdx !== -1) {
        console.log('[ptp123] Converting block-2-17-18 to TableCompletion...');
        blocks[bIdx] = {
          id: 'block-2-17-18',
          type: 'TableCompletion',
          config: {
            title: 'Causes and Effects',
            instruction: 'Complete the table below describing the causes and effects. Choose NO MORE THAN THREE WORDS from the passage for each answer.',
            headers: ['CAUSES', 'EFFECTS'],
            rows: [
              ['crack-cocaine (Example)', 'corruption, violence and deaths'],
              ['media‘s excess attention on the ‘war against drugs’', '{{q17}}'],
              ['Politically-charged media campaigns to fight drugs', '{{q18}}'],
            ],
            correctAnswers: {
              q17: 'counterproductive to the alleged goals of any anti-drug program',
              q18: 'increasing public awareness and stimulating the interests of venturous junkies',
            },
          },
        };

        await prisma.cmsPassage.update({
          where: { id: sec.cmsPassage.id },
          data: { blocks },
        });

        // Sync to Question records
        const mapped = cmsBlocksToQuestions(blocks, sec.orderIndex, {
          startNumber: sec.paperQuestions[0]?.orderIndex || 14,
          renumber: false,
        });

        const mq = mapped.find((m) => m.numbers.includes(17));
        if (mq) {
          for (const pq of sec.paperQuestions) {
            if (pq.orderIndex === 17 || pq.orderIndex === 18) {
              await prisma.question.update({
                where: { id: pq.question.id },
                data: {
                  questionType: mq.questionType,
                  payload: mq.payload,
                },
              });
            }
          }
        }
        console.log('✅ ptp123 Q17-18 updated successfully.');
      }
    }
  }

  // 2. Fix ptp204 (ptp-plus2-reading-test-2)
  const p204 = await prisma.paper.findUnique({
    where: { sourceKey: 'ptp-plus2-reading-test-2' },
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

  if (p204) {
    const sec = p204.sections.find((s) => s.orderIndex === 3);
    if (sec?.cmsPassage?.blocks) {
      const blocks = JSON.parse(JSON.stringify(sec.cmsPassage.blocks));
      const bIdx = blocks.findIndex((b) => b.id === 'block-3-36-40');
      if (bIdx !== -1) {
        console.log('[ptp204] Converting block-3-36-40 to TableCompletion...');
        blocks[bIdx] = {
          id: 'block-3-36-40',
          type: 'TableCompletion',
          config: {
            title: 'Kuijpers’ noise-reducing road: Components and function',
            instruction: 'Complete the table below using the list of words (A-K) from the box below.',
            headers: ['Layer', 'Component', 'Function'],
            rows: [
              ['Upper and lower', 'stones', '– reduce oscillations caused by {{q36}}\n– create pores which help {{q37}}'],
              ['Foundation', 'slots', '– convert {{q38}} to heat\n– help to remove {{q39}}\n– can be adapted to absorb different {{q40}}'],
            ],
            options: [
              { id: 'A', text: 'frequencies', label: 'frequencies' },
              { id: 'B', text: 'the engine', label: 'the engine' },
              { id: 'C', text: 'rubbish', label: 'rubbish' },
              { id: 'D', text: 'resonators', label: 'resonators' },
              { id: 'E', text: 'air flow', label: 'air flow' },
              { id: 'F', text: 'dissipation', label: 'dissipation' },
              { id: 'G', text: 'sound energy', label: 'sound energy' },
              { id: 'H', text: 'pores', label: 'pores' },
              { id: 'I', text: 'lanes', label: 'lanes' },
              { id: 'J', text: 'drainage', label: 'drainage' },
              { id: 'K', text: 'sources', label: 'sources' },
            ],
            correctAnswers: {
              q36: 'E',
              q37: 'J',
              q38: 'G',
              q39: 'C',
              q40: 'A',
            },
          },
        };

        await prisma.cmsPassage.update({
          where: { id: sec.cmsPassage.id },
          data: { blocks },
        });

        // Sync to Question records
        const mapped = cmsBlocksToQuestions(blocks, sec.orderIndex, {
          startNumber: sec.paperQuestions[0]?.orderIndex || 27,
          renumber: false,
        });

        const mq = mapped.find((m) => m.numbers.includes(36));
        if (mq) {
          for (const pq of sec.paperQuestions) {
            if (pq.orderIndex >= 36 && pq.orderIndex <= 40) {
              await prisma.question.update({
                where: { id: pq.question.id },
                data: {
                  questionType: mq.questionType,
                  payload: mq.payload,
                },
              });
            }
          }
        }
        console.log('✅ ptp204 Q36-40 updated successfully.');
      }
    }
  }

  console.log('\n🎉 Table Completion Fix Complete!');
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
