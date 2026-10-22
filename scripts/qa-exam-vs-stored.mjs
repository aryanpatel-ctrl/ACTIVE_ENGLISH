/**
 * Exam screen vs stored question, on a real database.
 *
 * The exam screen builds each question live from the authored blocks; marks are given against the
 * stored question. If the two disagree, a perfectly answered question loses marks. This builds the
 * live question for every published Reading and Listening paper, answers it perfectly, grades that
 * against the stored question and reports every question that does not earn full marks.
 *
 * Read-only. Run it after any content import or repair, and against production before and after a
 * content import:   npm run qa:exam-grading
 * DATABASE_URL comes from the environment or apps/api/.env. Exit code 1 when any question loses marks.
 */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { cmsBlocksToQuestions, gradeQuestion, marksPossibleForPayload } = require(path.join(root, 'packages/shared/dist/index.js'));
const { PrismaClient } = require(path.join(root, 'node_modules/@prisma/client'));

try {
  const envText = require('fs').readFileSync(path.join(root, 'apps/api/.env'), 'utf8');
  for (const line of envText.split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
  }
} catch { /* optional */ }

// The answer the exam screen sends for a perfectly answered live question.
function perfect(p) {
  switch (p.primitive) {
    case 'radio_select': return { primitive: p.primitive, selected_option_id: p.correct_answer };
    case 'checkbox_multi': return { primitive: p.primitive, selected_option_ids: p.correct_answers };
    case 'text_blank':
    case 'diagram_label': return { primitive: p.primitive, blanks: Object.fromEntries(p.blanks.map((b) => [b.id, b.correct_answers[0]])) };
    case 'drag_drop_bank': return { primitive: p.primitive, blanks: Object.fromEntries(p.blanks.map((b) => [b.id, b.correct_answer])) };
    case 'classification_grid': return { primitive: p.primitive, assignments: Object.fromEntries(p.items.map((i) => [i.id, i.correct_category_id])) };
    default: return null;
  }
}

const prisma = new PrismaClient();
const papers = await prisma.paper.findMany({
  where: { status: 'published', skill: { in: ['reading', 'listening'] } },
  orderBy: { title: 'asc' },
  include: {
    sections: { orderBy: { orderIndex: 'asc' }, include: { cmsPassage: true, cmsListeningPart: true } },
    paperQuestions: { include: { question: true } },
  },
});

let checked = 0;
let marksLost = 0;
const rows = [];
for (const p of papers) {
  let start = 1;
  for (const [i, s] of p.sections.entries()) {
    const src = s.cmsPassage ?? s.cmsListeningPart;
    if (!Array.isArray(src?.blocks) || !src.blocks.length) continue;
    const live = cmsBlocksToQuestions(src.blocks, i + 1, { startNumber: start, renumber: true, passageHtml: s.cmsPassage?.htmlContent ?? '' });
    start += live.reduce((t, q) => t + q.numbers.length, 0);
    for (const d of live) {
      checked += 1;
      const stored = p.paperQuestions.find((x) => x.orderIndex === d.number);
      if (!stored) { marksLost += d.numbers.length; rows.push(`${p.title} Q${d.number}: no stored question`); continue; }
      const answer = perfect(d.payload);
      if (!answer) { rows.push(`${p.title} Q${d.number}: unhandled primitive ${d.payload.primitive}`); marksLost += 1; continue; }
      const sp = stored.question.payload;
      const got = gradeQuestion(sp, answer).marksAwarded;
      const full = marksPossibleForPayload(sp);
      if (got < full) { marksLost += full - got; rows.push(`${p.title} Q${d.number} ${d.questionType}: perfect answer scores ${got}/${full}`); }
    }
  }
}
await prisma.$disconnect();

console.log(`papers ${papers.length} | questions checked ${checked} | questions that lose marks when answered perfectly: ${rows.length} | marks lost: ${marksLost}`);
for (const r of rows) console.log('  ' + r);
process.exit(rows.length ? 1 : 0);
