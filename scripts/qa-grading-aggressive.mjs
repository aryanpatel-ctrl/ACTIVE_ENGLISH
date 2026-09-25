/**
 * Aggressive senior-QA harness for grading + results overlay.
 * Run: node scripts/qa-grading-aggressive.mjs
 */
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const shared = require(path.join(root, 'packages/shared/dist/index.js'));
const {
  gradeQuestion,
  marksPossibleForPayload,
  QuestionPrimitive,
  getAnswerSheetSlots,
  textsMatch,
  normalizeAnswerText,
  idsMatch,
  expandAcceptedAnswers,
  safeParseQuestionPayload,
  studentAnswerSchema,
} = shared;

const { PrismaClient } = require(
  path.join(root, 'node_modules/@prisma/client'),
);

// Load API env for DATABASE_URL
try {
  const envText = require('fs').readFileSync(
    path.join(root, 'apps/api/.env'),
    'utf8',
  );
  for (const line of envText.split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    let val = m[2].trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
} catch {
  /* optional */
}

// Dynamic import of web exam-results (CJS/ESM mix via createRequire on built? it's plain JS with @ielts/shared)
// Re-implement thin wrappers by requiring through a temp approach — load file as text eval is bad.
// Instead duplicate the critical resolve logic check using shared only + inline formatters.

function optionLabel(payload, optionId) {
  if (!optionId) return '';
  const str = String(optionId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => optionLabel(payload, part)).join(' / ');
  }
  const opt = payload?.options?.find(
    (o) =>
      String(o.id) === str ||
      idsMatch(o.id, str) ||
      idsMatch(o.label, str),
  );
  const raw = opt?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

function categoryLabel(payload, categoryId) {
  if (!categoryId) return '';
  const str = String(categoryId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => categoryLabel(payload, part)).join(' / ');
  }
  const cat = payload?.categories?.find(
    (c) =>
      String(c.id) === str ||
      idsMatch(c.id, str) ||
      idsMatch(c.label, str),
  );
  const raw = cat?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

function bankItemLabel(payload, itemId) {
  if (!itemId) return '';
  const str = String(itemId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => bankItemLabel(payload, part)).join(' / ');
  }
  const item = payload?.bank?.find(
    (b) =>
      String(b.id) === str ||
      idsMatch(b.id, str) ||
      idsMatch(b.label, str),
  );
  const raw = item?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

function formatYourAnswer(answer, slotId, payload) {
  if (!answer || !payload) return '';
  const prim = payload.primitive;
  if (prim === 'radio_select') return optionLabel(payload, answer.selected_option_id);
  if (prim === 'checkbox_multi') {
    return (answer.selected_option_ids || [])
      .map((id) => optionLabel(payload, id))
      .filter(Boolean)
      .join(', ');
  }
  if (prim === 'text_blank' || prim === 'diagram_label') {
    return String(answer.blanks?.[slotId] ?? '').trim();
  }
  if (prim === 'drag_drop_bank') return bankItemLabel(payload, answer.blanks?.[slotId]);
  if (prim === 'classification_grid') {
    return categoryLabel(payload, answer.assignments?.[slotId]);
  }
  return '';
}

function formatCorrectAnswer(payload, slotId) {
  if (!payload) return '';
  const prim = payload.primitive;
  if (prim === 'radio_select') return optionLabel(payload, payload.correct_answer);
  if (prim === 'checkbox_multi') {
    return (payload.correct_answers || [])
      .map((id) => optionLabel(payload, id))
      .filter(Boolean)
      .join(', ');
  }
  if (prim === 'text_blank' || prim === 'diagram_label') {
    const blank = payload.blanks?.find((b) => String(b.id) === String(slotId));
    const answers = (blank?.correct_answers || []).filter(Boolean);
    return answers.length ? answers.join(' / ') : '';
  }
  if (prim === 'drag_drop_bank') {
    const blank = payload.blanks?.find((b) => String(b.id) === String(slotId));
    return bankItemLabel(payload, blank?.correct_answer);
  }
  if (prim === 'classification_grid') {
    const item = payload.items?.find((i) => String(i.id) === String(slotId));
    return categoryLabel(payload, item?.correct_category_id);
  }
  return '';
}

function resolveSlotCorrect(grade, slot, payload, yourAnswer, correctAnswer) {
  const slotResult = grade.slotResults?.find(
    (row) => String(row.slotId) === String(slot.id),
  );
  if (slotResult) return Boolean(slotResult.correct);
  if (payload?.primitive === 'radio_select') return Boolean(grade.isCorrect);
  if (grade.slotResults?.length === 1) return Boolean(grade.slotResults[0].correct);
  if (payload?.primitive === 'checkbox_multi') return Boolean(grade.isCorrect);
  if (yourAnswer && correctAnswer) {
    const accepted = String(correctAnswer)
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (textsMatch(yourAnswer, accepted)) return true;
  }
  return false;
}

function buildResultRows(paletteSlots, answers) {
  const gradeCache = new Map();
  return paletteSlots.map((slot) => {
    const answer = answers?.[slot.questionId] ?? null;
    const payload = slot.payload;
    const yourAnswer = formatYourAnswer(answer, slot.id, payload);
    const correctAnswer = formatCorrectAnswer(payload, slot.id);
    let correct = false;
    if (payload) {
      let grade = gradeCache.get(slot.questionId);
      if (!grade) {
        try {
          grade = gradeQuestion(payload, answer);
        } catch {
          grade = { slotResults: [], isCorrect: false };
        }
        gradeCache.set(slot.questionId, grade);
      }
      correct = resolveSlotCorrect(grade, slot, payload, yourAnswer, correctAnswer);
    }
    return {
      number: slot.number,
      questionId: slot.questionId,
      slotId: slot.id,
      yourAnswer,
      correctAnswer,
      correct,
      answered: Boolean(yourAnswer),
    };
  });
}

function perfectAnswer(payload) {
  switch (payload.primitive) {
    case QuestionPrimitive.RADIO_SELECT:
      return {
        primitive: QuestionPrimitive.RADIO_SELECT,
        selected_option_id: payload.correct_answer,
      };
    case QuestionPrimitive.CHECKBOX_MULTI:
      return {
        primitive: QuestionPrimitive.CHECKBOX_MULTI,
        selected_option_ids: [...payload.correct_answers],
      };
    case QuestionPrimitive.TEXT_BLANK:
    case QuestionPrimitive.DIAGRAM_LABEL: {
      const blanks = {};
      for (const b of payload.blanks) {
        blanks[b.id] = b.correct_answers[0];
      }
      return { primitive: payload.primitive, blanks };
    }
    case QuestionPrimitive.DRAG_DROP_BANK: {
      const blanks = {};
      for (const b of payload.blanks) blanks[b.id] = b.correct_answer;
      return { primitive: QuestionPrimitive.DRAG_DROP_BANK, blanks };
    }
    case QuestionPrimitive.CLASSIFICATION_GRID: {
      const assignments = {};
      for (const item of payload.items) {
        assignments[item.id] = item.correct_category_id;
      }
      return { primitive: QuestionPrimitive.CLASSIFICATION_GRID, assignments };
    }
    default:
      return null;
  }
}

function mutatedVariants(payload, answer) {
  const variants = [];
  if (!answer) return variants;

  if (payload.primitive === QuestionPrimitive.RADIO_SELECT) {
    const id = answer.selected_option_id;
    variants.push({
      name: 'radio_lower',
      answer: { ...answer, selected_option_id: String(id).toLowerCase() },
      expectCorrect: true,
    });
    variants.push({
      name: 'radio_upper',
      answer: { ...answer, selected_option_id: String(id).toUpperCase() },
      expectCorrect: true,
    });
    variants.push({
      name: 'radio_padded',
      answer: { ...answer, selected_option_id: ` ${id} ` },
      expectCorrect: true,
    });
    const wrong = payload.options.find((o) => o.id !== payload.correct_answer);
    if (wrong) {
      variants.push({
        name: 'radio_wrong',
        answer: { ...answer, selected_option_id: wrong.id },
        expectCorrect: false,
      });
    }
    variants.push({
      name: 'radio_null',
      answer: { ...answer, selected_option_id: null },
      expectCorrect: false,
    });
  }

  if (
    payload.primitive === QuestionPrimitive.TEXT_BLANK ||
    payload.primitive === QuestionPrimitive.DIAGRAM_LABEL
  ) {
    const blanks = { ...answer.blanks };
    const firstId = Object.keys(blanks)[0];
    if (firstId) {
      const raw = blanks[firstId];
      variants.push({
        name: 'text_case',
        answer: {
          ...answer,
          blanks: { ...blanks, [firstId]: String(raw).toUpperCase() },
        },
        expectPartialOk: true,
      });
      variants.push({
        name: 'text_punct',
        answer: {
          ...answer,
          blanks: { ...blanks, [firstId]: `${raw}!` },
        },
        expectPartialOk: true,
      });
      variants.push({
        name: 'text_spaces',
        answer: {
          ...answer,
          blanks: { ...blanks, [firstId]: `  ${raw}  ` },
        },
        expectPartialOk: true,
      });
      variants.push({
        name: 'text_wrong',
        answer: {
          ...answer,
          blanks: { ...blanks, [firstId]: '__totally_wrong__' },
        },
        expectPartialOk: false,
      });
    }
  }

  if (payload.primitive === QuestionPrimitive.DRAG_DROP_BANK) {
    const blanks = { ...answer.blanks };
    const firstId = Object.keys(blanks)[0];
    if (firstId) {
      variants.push({
        name: 'drag_case',
        answer: {
          ...answer,
          blanks: { ...blanks, [firstId]: String(blanks[firstId]).toLowerCase() },
        },
        expectPartialOk: true,
      });
    }
  }

  if (payload.primitive === QuestionPrimitive.CHECKBOX_MULTI) {
    variants.push({
      name: 'checkbox_shuffled',
      answer: {
        ...answer,
        selected_option_ids: [...answer.selected_option_ids].reverse(),
      },
      expectCorrect: true,
    });
    variants.push({
      name: 'checkbox_case',
      answer: {
        ...answer,
        selected_option_ids: answer.selected_option_ids.map((id) =>
          String(id).toLowerCase(),
        ),
      },
      expectCorrect: true,
    });
  }

  return variants;
}

function buildPalette(paperQuestions) {
  const slots = [];
  for (const pq of paperQuestions) {
    const parsed = safeParseQuestionPayload(pq.question.payload);
    if (!parsed.success) continue;
    const payload = parsed.data;
    const fromPayload = getAnswerSheetSlots(payload);
    const ids = fromPayload.length ? fromPayload : [String(pq.orderIndex)];
    for (const id of ids) {
      slots.push({
        id: String(id),
        number: Number(id) || pq.orderIndex,
        questionId: pq.questionId,
        payload,
        orderIndex: pq.orderIndex,
      });
    }
  }
  return slots.sort((a, b) => a.number - b.number);
}

const findings = [];
function fail(severity, detail) {
  findings.push({ severity, detail });
}

function assert(cond, severity, detail) {
  if (!cond) fail(severity, detail);
}

console.log('=== Aggressive grading / results QA ===\n');

// ---------- Unit matrix ----------
const unitCases = [
  {
    name: 'TFNG exact',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.RADIO_SELECT,
        prompt: 'x',
        options: [
          { id: 'TRUE', label: 'TRUE' },
          { id: 'FALSE', label: 'FALSE' },
          { id: 'NOT GIVEN', label: 'NOT GIVEN' },
        ],
        correct_answer: 'TRUE',
      };
      const g = gradeQuestion(payload, {
        primitive: QuestionPrimitive.RADIO_SELECT,
        selected_option_id: 'TRUE',
      });
      assert(g.isCorrect && g.marksAwarded === 1, 'critical', 'TFNG exact failed');
    },
  },
  {
    name: 'TFNG case mismatch id',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.RADIO_SELECT,
        prompt: 'x',
        options: [
          { id: 'TRUE', label: 'TRUE' },
          { id: 'FALSE', label: 'FALSE' },
          { id: 'NOT GIVEN', label: 'NOT GIVEN' },
        ],
        correct_answer: 'TRUE',
      };
      const g = gradeQuestion(payload, {
        primitive: QuestionPrimitive.RADIO_SELECT,
        selected_option_id: 'true',
      });
      assert(g.isCorrect, 'critical', 'TFNG lower-case selected_option_id should match');
    },
  },
  {
    name: 'TFNG ng alias',
    fn: () => {
      assert(
        textsMatch('NG', ['NOT GIVEN']),
        'major',
        'NG should match NOT GIVEN via normalize',
      );
    },
  },
  {
    name: 'text punctuation',
    fn: () => {
      assert(
        textsMatch('sea-grasses', ['seagrasses']),
        'major',
        'punctuation-insensitive text match failed (sea-grasses vs seagrasses)',
      );
    },
  },
  {
    name: 'text shared suffix slash',
    fn: () => {
      assert(
        textsMatch('big enough', ['big/ large enough']),
        'critical',
        'shared-suffix slash (big enough) failed',
      );
      assert(
        textsMatch('large enough', ['big/ large enough']),
        'critical',
        'shared-suffix slash (large enough) failed',
      );
    },
  },
  {
    name: 'text slash alt',
    fn: () => {
      assert(
        textsMatch('float', ['buoyancy / float']),
        'critical',
        'slash alternative matching failed',
      );
    },
  },
  {
    name: 'text paren alt',
    fn: () => {
      const expanded = expandAcceptedAnswers(['colour (color)']);
      assert(
        expanded.length >= 2 && textsMatch('color', expanded),
        'major',
        'parenthetical alternative matching failed',
      );
    },
  },
  {
    name: 'radio palette slot display parity',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.RADIO_SELECT,
        prompt: 'x',
        options: [
          { id: 'TRUE', label: 'TRUE' },
          { id: 'FALSE', label: 'FALSE' },
          { id: 'NOT GIVEN', label: 'NOT GIVEN' },
        ],
        correct_answer: 'TRUE',
      };
      const slots = [
        {
          id: '7',
          number: 7,
          questionId: 'q7',
          payload,
        },
      ];
      const answers = {
        q7: {
          primitive: QuestionPrimitive.RADIO_SELECT,
          selected_option_id: 'TRUE',
        },
      };
      const rows = buildResultRows(slots, answers);
      assert(rows[0].correct === true, 'critical', 'TRUE/TRUE must be green for radio slot id=7');
      assert(
        rows[0].yourAnswer === 'TRUE' && rows[0].correctAnswer === 'TRUE',
        'critical',
        'display labels should be TRUE/TRUE',
      );
    },
  },
  {
    name: 'empty answer not correct',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.RADIO_SELECT,
        prompt: 'x',
        options: [
          { id: 'TRUE', label: 'TRUE' },
          { id: 'FALSE', label: 'FALSE' },
        ],
        correct_answer: 'TRUE',
      };
      const g = gradeQuestion(payload, null);
      assert(!g.isCorrect && g.marksAwarded === 0, 'critical', 'null answer should score 0');
    },
  },
  {
    name: 'wrong primitive',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.RADIO_SELECT,
        prompt: 'x',
        options: [
          { id: 'TRUE', label: 'TRUE' },
          { id: 'FALSE', label: 'FALSE' },
        ],
        correct_answer: 'TRUE',
      };
      const g = gradeQuestion(payload, {
        primitive: QuestionPrimitive.TEXT_BLANK,
        blanks: { '1': 'TRUE' },
      });
      assert(!g.isCorrect, 'critical', 'wrong primitive must not score');
    },
  },
  {
    name: 'checkbox order independent',
    fn: () => {
      const payload = {
        primitive: QuestionPrimitive.CHECKBOX_MULTI,
        prompt: 'x',
        options: [
          { id: 'A', label: 'A' },
          { id: 'B', label: 'B' },
          { id: 'C', label: 'C' },
        ],
        correct_answers: ['A', 'C'],
        required_selections: 2,
        answer_slots: ['18', '19'],
      };
      const g = gradeQuestion(payload, {
        primitive: QuestionPrimitive.CHECKBOX_MULTI,
        selected_option_ids: ['C', 'A'],
      });
      assert(g.isCorrect && g.marksAwarded === 2, 'critical', 'checkbox shuffle should match');
    },
  },
];

for (const c of unitCases) {
  try {
    c.fn();
    console.log(`PASS  unit:${c.name}`);
  } catch (e) {
    fail('critical', `unit:${c.name} threw ${e.message}`);
    console.log(`THROW unit:${c.name} ${e.message}`);
  }
}

// ---------- Live DB papers ----------
const prisma = new PrismaClient();

const papers = await prisma.paper.findMany({
  where: { skill: { in: ['reading', 'listening'] } },
  include: {
    paperQuestions: {
      orderBy: { orderIndex: 'asc' },
      include: { question: true },
    },
  },
});

console.log(`\nScanning ${papers.length} papers from DB…\n`);

const stats = {
  papers: 0,
  questions: 0,
  slots: 0,
  perfectPass: 0,
  perfectFail: 0,
  displayParityBugs: 0,
  parseFails: 0,
  answerSchemaFails: 0,
  variantFails: 0,
  zeroMarkQuestions: 0,
  slotCoverageMismatch: 0,
};

for (const paper of papers) {
  stats.papers += 1;
  const parseIssues = [];
  const questions = [];

  for (const pq of paper.paperQuestions) {
    const parsed = safeParseQuestionPayload(pq.question.payload);
    if (!parsed.success) {
      stats.parseFails += 1;
      parseIssues.push({
        orderIndex: pq.orderIndex,
        error: parsed.error?.issues?.[0]?.message || 'parse fail',
      });
      fail(
        'critical',
        `[${paper.sourceKey}] Q#${pq.orderIndex} payload parse failed: ${parsed.error?.issues?.[0]?.message}`,
      );
      continue;
    }
    questions.push({ pq, payload: parsed.data });
  }

  const palette = buildPalette(paper.paperQuestions);
  stats.slots += palette.length;

  // Expected slot count ≈ 40 for full papers (soft)
  if (paper.skill === 'reading' && paper.paperQuestions.length >= 10) {
    if (palette.length < 20) {
      fail(
        'major',
        `[${paper.sourceKey}] only ${palette.length} answer-sheet slots (expected ~40 for full reading)`,
      );
      stats.slotCoverageMismatch += 1;
    }
  }

  const perfectAnswers = {};
  for (const { pq, payload } of questions) {
    stats.questions += 1;
    const ans = perfectAnswer(payload);
    if (!ans) {
      fail('critical', `[${paper.sourceKey}] Q#${pq.orderIndex} no perfect answer builder`);
      continue;
    }
    const schema = studentAnswerSchema.safeParse(ans);
    if (!schema.success) {
      stats.answerSchemaFails += 1;
      fail(
        'critical',
        `[${paper.sourceKey}] Q#${pq.orderIndex} perfect answer fails schema: ${schema.error?.issues?.[0]?.message}`,
      );
    }
    perfectAnswers[pq.questionId] = ans;

    const grade = gradeQuestion(payload, ans);
    const possible = marksPossibleForPayload(payload);
    if (possible === 0) {
      stats.zeroMarkQuestions += 1;
      fail('critical', `[${paper.sourceKey}] Q#${pq.orderIndex} marksPossible=0`);
    }
    if (grade.marksAwarded !== possible || !grade.isCorrect) {
      stats.perfectFail += 1;
      fail(
        'critical',
        `[${paper.sourceKey}] Q#${pq.orderIndex} (${payload.primitive}) perfect answer scored ${grade.marksAwarded}/${possible} isCorrect=${grade.isCorrect}`,
      );
    } else {
      stats.perfectPass += 1;
    }

    // Variants
    for (const v of mutatedVariants(payload, ans)) {
      const g = gradeQuestion(payload, v.answer);
      if (v.expectCorrect != null) {
        if (Boolean(g.isCorrect) !== v.expectCorrect) {
          stats.variantFails += 1;
          fail(
            'major',
            `[${paper.sourceKey}] Q#${pq.orderIndex} variant ${v.name}: expected isCorrect=${v.expectCorrect} got ${g.isCorrect}`,
          );
        }
      }
      if (v.expectPartialOk === true) {
        // at least the mutated blank should be correct if single blank, or marks > 0
        const firstSlot = gradeQuestion(payload, v.answer);
        if (firstSlot.marksAwarded < 1 && possible >= 1) {
          // For multi-blank, case change on first blank should still award >=1 if others perfect
          // Actually we only mutated first blank and kept others perfect — marksAwarded should be possible if match works
          const expectedMin = possible > 1 ? possible - 1 : 1;
          // If punctuation/case match works on first, marksAwarded === possible
          if (firstSlot.marksAwarded < possible) {
            // check if first blank alone matches with textsMatch
            stats.variantFails += 1;
            fail(
              'major',
              `[${paper.sourceKey}] Q#${pq.orderIndex} variant ${v.name}: marks ${firstSlot.marksAwarded}/${possible} (expected full credit for normalize)`,
            );
          }
        }
      }
      if (v.expectPartialOk === false) {
        if (g.marksAwarded === possible && possible > 0) {
          stats.variantFails += 1;
          fail(
            'major',
            `[${paper.sourceKey}] Q#${pq.orderIndex} variant ${v.name}: wrong answer got full marks`,
          );
        }
      }
    }
  }

  // Results overlay parity on perfect run
  const rows = buildResultRows(palette, perfectAnswers);
  let paperRaw = 0;
  for (const row of rows) {
    if (row.correct) paperRaw += 1;
    const yours = normalizeAnswerText(row.yourAnswer);
    const correctDisp = String(row.correctAnswer || '')
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const looksSame =
      yours &&
      correctDisp.some((c) => normalizeAnswerText(c) === yours);
    if (looksSame && !row.correct) {
      stats.displayParityBugs += 1;
      fail(
        'critical',
        `[${paper.sourceKey}] display-parity bug Q${row.number}: "${row.yourAnswer}" vs "${row.correctAnswer}" marked incorrect`,
      );
    }
    if (!looksSame && row.correct && row.yourAnswer && row.correctAnswer) {
      // soft: graded correct but displays differ — can be OK for multi-accepted
    }
    if (!row.correct && row.yourAnswer && row.correctAnswer && !looksSame) {
      // expected wrong on perfect? shouldn't happen
      fail(
        'critical',
        `[${paper.sourceKey}] perfect-run row Q${row.number} incorrect: yours="${row.yourAnswer}" key="${row.correctAnswer}" prim=${palette.find((s) => s.number === row.number)?.payload?.primitive}`,
      );
    }
  }

  // Aggregate grade vs row count
  let gradeSum = 0;
  let possibleSum = 0;
  for (const { pq, payload } of questions) {
    const g = gradeQuestion(payload, perfectAnswers[pq.questionId]);
    gradeSum += g.marksAwarded;
    possibleSum += g.marksPossible;
  }
  if (paperRaw !== gradeSum) {
    fail(
      'critical',
      `[${paper.sourceKey}] overlay correct-rows=${paperRaw} != gradeSum=${gradeSum} (possible=${possibleSum}, slots=${rows.length})`,
    );
  }

  console.log(
    `PAPER ${paper.sourceKey}: qs=${questions.length} slots=${palette.length} perfectMarks=${gradeSum}/${possibleSum} overlayGreen=${paperRaw}`,
  );
}

await prisma.$disconnect();

// ---------- Summary ----------
const critical = findings.filter((f) => f.severity === 'critical');
const major = findings.filter((f) => f.severity === 'major');
const minor = findings.filter((f) => f.severity === 'minor');

console.log('\n=== STATS ===');
console.log(JSON.stringify(stats, null, 2));
console.log(`\n=== FINDINGS: ${critical.length} critical, ${major.length} major, ${minor.length} minor ===`);
for (const f of [...critical, ...major, ...minor].slice(0, 80)) {
  console.log(`[${f.severity}] ${f.detail}`);
}
if (findings.length > 80) console.log(`… +${findings.length - 80} more`);

process.exit(critical.length ? 1 : 0);
