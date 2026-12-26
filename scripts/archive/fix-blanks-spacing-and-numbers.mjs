/**
 * Migration script:
 * 1. Strips redundant line-starting question numbers (e.g. "18. In the future..." -> "In the future...")
 *    from FillInTheBlanks and DragAndDropSummary templates.
 * 2. Fixes missing spaces around {{q...}} placeholders (e.g. "at{{q1}}" -> "at {{q1}}", "{{q1}}and" -> "{{q1}} and").
 * 3. Updates cmsPassage.blocks and Question.payload across all non-Cambridge papers in PostgreSQL.
 * 4. Strictly preserves all 84 Cambridge papers untouched.
 */
import { PrismaClient } from '@prisma/client';
import {
  cmsBlocksToQuestions,
  fixBlankSpacing,
  stripLeadingQuestionNumbers,
} from '@ielts/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Starting Blank Spacing & Leading Number Fix for Non-Cambridge Papers...\n');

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
          },
        },
      },
    },
    orderBy: { sourceKey: 'asc' },
  });

  console.log(`Examining ${papers.length} non-Cambridge reading papers.`);

  let totalSectionsUpdated = 0;
  let totalQuestionsUpdated = 0;
  let totalTemplatesCleaned = 0;
  let totalTableCellsCleaned = 0;

  for (const p of papers) {
    for (const s of p.sections) {
      const blocks = s.cmsPassage?.blocks;
      if (!Array.isArray(blocks) || blocks.length === 0) continue;

      let sectionModified = false;
      const updatedBlocks = [];

      for (const b of blocks) {
        if (b.type === 'FillInTheBlanks' || b.type === 'DragAndDropSummary') {
          const rawTemplates = b.config?.templates || [];
          const correct = b.config?.correctAnswers || {};
          let blockTemplatesModified = false;

          const cleanedTemplates = rawTemplates.map((t) => {
            const afterNums = stripLeadingQuestionNumbers(String(t), correct);
            const afterSpacing = fixBlankSpacing(afterNums);
            if (afterSpacing !== t) {
              blockTemplatesModified = true;
              totalTemplatesCleaned++;
            }
            return afterSpacing;
          });

          if (blockTemplatesModified) {
            sectionModified = true;
            updatedBlocks.push({
              ...b,
              config: {
                ...b.config,
                templates: cleanedTemplates,
              },
            });
          } else {
            updatedBlocks.push(b);
          }
        } else if (b.type === 'TableCompletion') {
          const rawRows = b.config?.rows || [];
          let tableModified = false;

          let cleanedLead = b.config?.lead ? fixBlankSpacing(String(b.config.lead)) : undefined;
          if (cleanedLead !== b.config?.lead) {
            tableModified = true;
          }

          const cleanedRows = rawRows.map((r) => {
            const cells = Array.isArray(r) ? r : r.cells || [];
            return cells.map((c) => {
              const cleaned = fixBlankSpacing(String(c));
              if (cleaned !== String(c)) {
                tableModified = true;
                totalTableCellsCleaned++;
              }
              return cleaned;
            });
          });

          if (tableModified) {
            sectionModified = true;
            updatedBlocks.push({
              ...b,
              config: {
                ...b.config,
                rows: cleanedRows,
                ...(cleanedLead ? { lead: cleanedLead } : {}),
              },
            });
          } else {
            updatedBlocks.push(b);
          }
        } else {
          updatedBlocks.push(b);
        }
      }

      if (sectionModified) {
        totalSectionsUpdated++;

        // Update cmsPassage blocks
        if (s.cmsPassageId) {
          await prisma.cmsPassage.update({
            where: { id: s.cmsPassageId },
            data: { blocks: updatedBlocks },
          });
        }

        // Map blocks to questions and update Question.payload
        const mappedQuestions = cmsBlocksToQuestions(updatedBlocks, s.orderIndex, { renumber: false });
        for (const mapped of mappedQuestions) {
          const targetPq = s.paperQuestions.find((pq) => pq.orderIndex === mapped.number);
          if (targetPq) {
            await prisma.question.update({
              where: { id: targetPq.questionId },
              data: {
                questionType: mapped.questionType,
                payload: mapped.payload,
                marks: mapped.marks,
              },
            });
            totalQuestionsUpdated++;
          }
        }
      }
    }
  }

  console.log('\n======================================================');
  console.log('🎉 Spacing & Numbering Cleanup Complete!');
  console.log(`- Summary & Fillup templates cleaned: ${totalTemplatesCleaned}`);
  console.log(`- Table cells cleaned: ${totalTableCellsCleaned}`);
  console.log(`- Sections updated in DB: ${totalSectionsUpdated}`);
  console.log(`- Questions updated in DB: ${totalQuestionsUpdated}`);
  console.log('======================================================\n');

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Fatal error during spacing migration:', err);
  await prisma.$disconnect();
  process.exit(1);
});
