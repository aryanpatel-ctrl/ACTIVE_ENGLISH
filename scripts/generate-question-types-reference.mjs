import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { cmsBlocksToQuestions } from '@ielts/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const prisma = new PrismaClient();

// Question types catalog specifications
const CATALOG_SPECS = [
  {
    id: 'true_false_not_given',
    name: 'True / False / Not Given (TFNG)',
    official_type: 'true_false_not_given',
    primitive: 'radio_select',
    cms_block_type: 'TrueFalseNotGiven',
    approach: 'Factual verification against the passage. Candidates evaluate whether each statement agrees with, contradicts, or has no information in the text.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 3,
    block_id: 'block-3-27-30',
    q_range: '27-30',
    instructions_summary: 'Do the following statements agree with the information given in the passage? In boxes 27-30, write TRUE, FALSE, or NOT GIVEN.',
    syntax_tips: [
      'Questions block must start with "## Questions X-Y"',
      'Must contain the instruction line "Do the following statements agree with the information given in the passage?"',
      'Must contain the legend: TRUE if the statement agrees..., FALSE if..., NOT GIVEN if...',
      'Each question starts with bold question number: "**27** Taxonomic research involves..."',
      'Answer key at end: "27. TRUE"'
    ]
  },
  {
    id: 'yes_no_not_given',
    name: 'Yes / No / Not Given (YNNG)',
    official_type: 'yes_no_not_given',
    primitive: 'radio_select',
    cms_block_type: 'YesNoNotGiven',
    approach: 'Claims and views verification. Candidates evaluate whether each statement agrees with the claims or opinions of the writer.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 2,
    block_id: 'block-2-18-21',
    q_range: '18-21',
    instructions_summary: 'Do the following statements agree with the claims of the writer in the passage? In boxes 18-21, write YES, NO, or NOT GIVEN.',
    syntax_tips: [
      'Questions block must start with "## Questions X-Y"',
      'Must contain instruction line mentioning "claims of the writer" or "views of the writer"',
      'Must contain the legend: YES if the statement agrees..., NO if..., NOT GIVEN if...',
      'Each question starts with bold number: "**18** Disease-spreading pests..."',
      'Answer key at end: "18. YES"'
    ]
  },
  {
    id: 'multiple_choice_one_direct',
    name: 'Multiple Choice (Single Answer - Direct Question)',
    official_type: 'multiple_choice_one',
    primitive: 'radio_select',
    cms_block_type: 'MultipleChoice',
    approach: 'Standard direct question with 4 options (A, B, C, D). Candidates choose exactly one correct letter.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 1,
    block_id: 'block-1-10-13',
    q_range: '10-13',
    instructions_summary: 'Choose the correct letter, A, B, C or D. Write the correct letter in boxes 10-13 on your answer sheet.',
    syntax_tips: [
      'Must contain instruction: "Choose the correct letter, A, B, C or D."',
      'Each question prompt starts with bold number: "**10** Research has shown that in maths classes in Japanese schools..."',
      'Options lines formatted as letter followed by text: "A  they have a lot of practical work."',
      'Answer key format: "10. B"'
    ]
  },
  {
    id: 'multiple_choice_one_stem',
    name: 'Multiple Choice (Single Answer - Sentence Stem)',
    official_type: 'multiple_choice_one',
    primitive: 'radio_select',
    cms_block_type: 'MultipleChoice',
    approach: 'Incomplete sentence stem followed by 4 possible completions (A, B, C, D). Candidates select the option that accurately finishes the statement.',
    paper_key: 'cam3-reading-test-4',
    sec_num: 1,
    block_id: 'block-1-11-13',
    q_range: '11-13',
    instructions_summary: 'Choose the correct letter, A, B, C or D.',
    syntax_tips: [
      'Instruction: "Choose the correct letter, A, B, C or D."',
      'Prompt is an incomplete sentence stem ending with ellipses or open clause: "**11** The first European settlers in Australia were..."',
      'Options: "A  soldiers.", "B  prisoners.", etc.',
      'Answer key format: "11. B"'
    ]
  },
  {
    id: 'multiple_choice_multi_two',
    name: 'Multiple Choice (Pick Two - Checkbox)',
    official_type: 'multiple_choice_multi',
    primitive: 'checkbox_multi',
    cms_block_type: 'CheckboxMultipleChoice',
    approach: 'Multi-selection question spanning multiple question numbers. Candidates select 2 options from 5 choices (A-E). Both answers count as individual marks.',
    paper_key: 'cam1-reading-test-3',
    sec_num: 3,
    block_id: 'block-3-35-38',
    q_range: '35-38',
    instructions_summary: 'Choose TWO letters, A-E. Write the correct letters in boxes on your answer sheet.',
    syntax_tips: [
      'Instruction header must include "Choose TWO letters" or "Which TWO of the following"',
      'Range spans two numbers (e.g. Questions 35 and 36)',
      'Option lines: "A  First point", "B  Second point", ..., "E  Fifth point"',
      'Answer key contains two letters: "35. A" and "36. D" (order-independent in grading)'
    ]
  },
  {
    id: 'multiple_choice_multi_three',
    name: 'Multiple Choice (Pick Three - Checkbox)',
    official_type: 'multiple_choice_multi',
    primitive: 'checkbox_multi',
    cms_block_type: 'CheckboxMultipleChoice',
    approach: 'Multi-selection question spanning 3 question numbers. Candidates select 3 options from 7 choices (A-G).',
    paper_key: 'cam5-reading-test-1',
    sec_num: 1,
    block_id: 'block-1-1-3',
    q_range: '1-3',
    instructions_summary: 'Choose THREE letters, A-G. Which THREE of the following statements are true?',
    syntax_tips: [
      'Instruction header must include "Choose THREE letters" or "Which THREE of the following"',
      'Question range spans 3 numbers: "## Questions 1-3"',
      'Options list: A through G',
      'Answer key lists each letter: "1. D", "2. E", "3. G"'
    ]
  },
  {
    id: 'matching_headings',
    name: 'Matching Headings',
    official_type: 'matching_headings',
    primitive: 'classification_grid',
    cms_block_type: 'HeadingsList',
    approach: 'List of headings given in Roman numerals (i to ix). Candidates identify the correct central heading for each paragraph/section (A, B, C...) in the passage.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 1,
    block_id: 'block-1-1-5',
    q_range: '1-5',
    instructions_summary: 'Reading Passage 1 has five sections, A-E. Choose the correct heading for each section from the list of headings below.',
    syntax_tips: [
      'Section starts with "List of Headings"',
      'Headings formatted with Roman numerals: "i  Heading text", "ii  Heading text"',
      'Section questions list the target paragraphs: "**1** Section A", "**2** Section B"',
      'In passage, insert {{q1}}, {{q2}} placeholder tokens at paragraph openings for interactive drop zones',
      'Answer key format: "1. vii", "2. i", "3. v", etc.'
    ]
  },
  {
    id: 'matching_information',
    name: 'Matching Information (Which Section Contains)',
    official_type: 'matching_information',
    primitive: 'classification_grid',
    cms_block_type: 'MatchingTable',
    approach: 'Specific information statements matched to passage sections/paragraphs (A-G). Often includes NB note: "You may use any letter more than once".',
    paper_key: 'cam6-reading-test-1',
    sec_num: 1,
    block_id: 'block-1-1-7',
    q_range: '1-7',
    instructions_summary: 'Which section contains the following information? Write the correct letter, A-G, in boxes 1-7.',
    syntax_tips: [
      'Must contain instruction: "Which section contains the following information?" or "Which paragraph contains..."',
      'May include "NB You may use any letter more than once."',
      'Each item starts with bold number: "**1** a reference to the exchange of expertise between different sports"',
      'Answer key: "1. B", "2. C", etc.'
    ]
  },
  {
    id: 'matching_features_people',
    name: 'Matching Features (People / Researchers)',
    official_type: 'matching_features',
    primitive: 'classification_grid',
    cms_block_type: 'MatchingTable',
    approach: 'Match statements, findings, or theories to a list of named individuals, researchers, or scientists (A-D).',
    paper_key: 'cam4-reading-test-1',
    sec_num: 3,
    block_id: 'block-3-30-32',
    q_range: '30-32',
    instructions_summary: 'Look at the following statements (Questions 30-32) and the list of researchers below. Match each statement with the correct researcher.',
    syntax_tips: [
      'Instruction mentions "Match each statement with the correct researcher" or "List of People/Researchers"',
      'Box of people/options: "A  Person Name", "B  Person Name", etc.',
      'Statements: "**30** Statement text here."',
      'Answer key: "30. B", "31. C", "32. A"'
    ]
  },
  {
    id: 'matching_features_classification',
    name: 'Matching Features (Classification of Categories / Methods)',
    official_type: 'matching_features',
    primitive: 'classification_grid',
    cms_block_type: 'MatchingTable',
    approach: 'Classify statements according to distinct methods, historical eras, geographic regions, or experimental groups (A, B, C, D).',
    paper_key: 'cam8-reading-test-4',
    sec_num: 3,
    block_id: 'block-3-31-36',
    q_range: '31-36',
    instructions_summary: 'Classify the following statements according to the method of collecting ants, A-D.',
    syntax_tips: [
      'Instruction starts with "Classify the following statements according to..."',
      'List of categories: "A  hand collecting", "B  using bait", etc.',
      'Statements list: "**31** It is preferable to take specimens from groups of ants."',
      'Answer key: "31. A", "32. C", "33. B"'
    ]
  },
  {
    id: 'summary_completion_list',
    name: 'Summary Completion (with Options / Word Bank)',
    official_type: 'summary_completion_list',
    primitive: 'drag_drop_bank',
    cms_block_type: 'DragAndDropSummary',
    approach: 'Summary paragraph with blanks and an accompanying box of words/phrases (Options A-H). Students drag and drop options or type their corresponding letter.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 2,
    block_id: 'block-2-22-26',
    q_range: '22-26',
    instructions_summary: 'Complete the summary using the list of words/options below. Write the correct letter, A-H, in boxes 22-26.',
    syntax_tips: [
      'Instruction includes "Complete the summary using the list of words" or "list of phrases"',
      'Provide word bank: "A  Option 1", "B  Option 2", etc.',
      'Summary text template with blanks marked as "**22** Drop answer here" or "{{q22}}"',
      'Answer key: "22. D", "23. G", "24. B"'
    ]
  },
  {
    id: 'matching_sentence_endings',
    name: 'Matching Sentence Endings',
    official_type: 'matching_sentence_endings',
    primitive: 'drag_drop_bank',
    cms_block_type: 'DragAndDropSummary',
    approach: 'Incomplete sentence beginnings matched to a box of complete endings (A-H). Tests ability to understand relationships between main ideas.',
    paper_key: 'cam1-reading-test-2',
    sec_num: 3,
    block_id: 'block-3-38-41',
    q_range: '38-41',
    instructions_summary: 'Complete each sentence with the correct ending, A-H, below. Write the correct letter, A-H, in boxes 38-41.',
    syntax_tips: [
      'Instruction: "Complete each sentence with the correct ending, A-H, below."',
      'Sentence stems: "**38** The information in the completed sentences should..."',
      'Box of endings: "A  local people and their environment.", "B  the expectations of tourists."',
      'Answer key: "38. D", "39. B", etc.'
    ]
  },
  {
    id: 'note_completion',
    name: 'Note Completion (Bulleted Hierarchical Notes)',
    official_type: 'note_completion',
    primitive: 'text_blank',
    cms_block_type: 'FillInTheBlanks',
    approach: 'Structured notes containing bullet points, headings, and blanks. Candidates extract exact words from the passage adhering to word count limits.',
    paper_key: 'cam9-reading-test-3',
    sec_num: 2,
    block_id: 'block-2-18-22',
    q_range: '18-22',
    instructions_summary: 'Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.',
    syntax_tips: [
      'Instruction: "Complete the notes below. Choose NO MORE THAN TWO WORDS/ONE WORD ONLY..."',
      'Bulleted template with headings and blank markers "**18**" or "{{q18}}"',
      'Answer key lists accepted words and slashes for variations: "18. blades / rotor blades"'
    ]
  },
  {
    id: 'sentence_completion_typed',
    name: 'Sentence Completion (Typed Blanks)',
    official_type: 'sentence_completion',
    primitive: 'text_blank',
    cms_block_type: 'FillInTheBlanks',
    approach: 'Standalone sentences with gaps that candidates must fill using words directly lifted from the text.',
    paper_key: 'cam2-reading-test-4',
    sec_num: 3,
    block_id: 'block-3-27-32',
    q_range: '27-32',
    instructions_summary: 'Complete the sentences below with words taken from Reading Passage 3. Use NO MORE THAN THREE WORDS for each answer.',
    syntax_tips: [
      'Instruction: "Complete the sentences below with words taken from Reading Passage..."',
      'Numbered sentences with blanks: "**27** The passage compares the Project in scale to the ______."',
      'Answer key with variants: "27. Apollo space program / Apollo Project"'
    ]
  },
  {
    id: 'table_completion',
    name: 'Table Completion (Structured Grid)',
    official_type: 'table_completion',
    primitive: 'text_blank',
    cms_block_type: 'TableCompletion',
    approach: 'Tabular matrix with column headers and cell rows containing numbered blanks. Focuses on categorization and structured factual comparison.',
    paper_key: 'cam8-reading-test-2',
    sec_num: 1,
    block_id: 'block-1-1-5',
    q_range: '1-5',
    instructions_summary: 'Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer.',
    syntax_tips: [
      'Instruction: "Complete the table below. Choose NO MORE THAN TWO WORDS..."',
      'Table in markdown format with pipes `|` and headers `| Method | Advantages | Disadvantages |`',
      'Cells contain blank markers `{{q1}}` or `(1)`',
      'Answer key format: "1. spinning", "2. unblemished", etc.'
    ]
  },
  {
    id: 'flowchart_completion',
    name: 'Flow-Chart Completion (Sequential Stages)',
    official_type: 'flowchart_completion',
    primitive: 'text_blank',
    cms_block_type: 'FillInTheBlanks',
    approach: 'Visual flowchart representing a sequence of events, chemical process, or mechanism with directional connectors and blanks.',
    paper_key: 'cam6-reading-test-3',
    sec_num: 3,
    block_id: 'block-3-38-40',
    q_range: '38-40',
    instructions_summary: 'Complete the flow-chart below. Choose NO MORE THAN TWO WORDS from the passage for each answer.',
    syntax_tips: [
      'Instruction: "Complete the flow-chart below. Choose NO MORE THAN TWO WORDS..."',
      'Template text uses directional arrows: `↓`, `→`, `↙ | ↘` to indicate process flow',
      'Blanks embedded as `{{q38}}` or `**38**`',
      'Answer key: "38. glucose", "39. free radicals", "40. preservation"'
    ]
  },
  {
    id: 'diagram_label_completion',
    name: 'Diagram Label Completion (Illustrated Apparatus)',
    official_type: 'diagram_label_completion',
    primitive: 'text_blank',
    cms_block_type: 'FillInTheBlanks',
    approach: 'Technical illustration, equipment, or specimen diagram with numbered arrows. Candidates label each numbered component using words from the passage.',
    paper_key: 'cam8-reading-test-4',
    sec_num: 3,
    block_id: 'block-3-37-40',
    q_range: '37-40',
    instructions_summary: 'Label the diagram below. Choose NO MORE THAN TWO WORDS from the passage for each answer.',
    syntax_tips: [
      'Instruction: "Label the diagram below. Choose NO MORE THAN TWO WORDS..."',
      'Config includes `image_urls: ["https://..."]` or `<img src="...">` tag in template',
      'Callout numbers mapped to blanks: "37 {{q37}}", "38 {{q38}}"',
      'Answer key: "37. heat", "38. leaf litter", "39. screen", "40. alcohol"'
    ]
  },
  {
    id: 'short_answer',
    name: 'Short Answer Questions',
    official_type: 'short_answer',
    primitive: 'text_blank',
    cms_block_type: 'FillInTheBlanks',
    approach: 'Direct questions asking for specific factual answers without options. Answers must adhere strictly to the word limit.',
    paper_key: 'cam4-reading-test-1',
    sec_num: 2,
    block_id: 'block-2-22-26',
    q_range: '22-26',
    instructions_summary: 'Answer the questions below using NO MORE THAN THREE WORDS from the passage for each answer.',
    syntax_tips: [
      'Instruction: "Answer the questions below using NO MORE THAN THREE WORDS from the passage for each answer."',
      'Each question is a full question sentence: "**22** Which of the senses is described here as being involved in mating?"',
      'Blanks placed at the end or inline: "{{q22}}"',
      'Answer key: "22. touch / sense of touch"'
    ]
  }
];

function buildTxtSourceExample(spec, sec, block) {
  const pTitle = sec.cmsPassage?.title || sec.title;
  const pText = (sec.passageText || sec.cmsPassage?.htmlContent || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 450);

  let questionsBlockBody = '';
  const cfg = block.config || {};

  if (spec.cms_block_type === 'TrueFalseNotGiven' || spec.cms_block_type === 'YesNoNotGiven') {
    const isTF = spec.cms_block_type === 'TrueFalseNotGiven';
    const legend = isTF
      ? `TRUE if the statement agrees with the information\nFALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this`
      : `YES if the statement agrees with the claims of the writer\nNO if the statement contradicts the claims of the writer\nNOT GIVEN if it is impossible to say what the writer thinks about this`;

    const qs = (cfg.questions || []).map(q => `**${q.number}** ${q.statement || q.prompt}`).join('\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\nIn boxes ${spec.q_range} on your answer sheet, write\n\n${legend}\n\n${qs}`;
  } else if (spec.cms_block_type === 'MultipleChoice') {
    const qs = (cfg.questions || []).map(q => {
      const opts = (q.options || []).map(o => `   ${o.id}  ${o.text}`).join('\n');
      return `**${q.number}** ${q.prompt || q.text}\n${opts}`;
    }).join('\n\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n${qs}`;
  } else if (spec.cms_block_type === 'CheckboxMultipleChoice') {
    const qObj = (cfg.questions || [])[0] || {};
    const opts = (qObj.options || []).map(o => `   ${o.id}  ${o.text}`).join('\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n${qObj.statement || ''}\n\n${opts}`;
  } else if (spec.cms_block_type === 'HeadingsList') {
    const headings = (cfg.headings || cfg.options || []).map(h => `   ${h.id}  ${h.text}`).join('\n');
    const paras = (cfg.paragraphs || []).map(p => `**${p.number}** ${p.text || p.label}`).join('\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\nList of Headings\n${headings}\n\n${paras}`;
  } else if (spec.cms_block_type === 'MatchingTable') {
    const opts = (cfg.options || []).map(o => `   ${o.id}  ${o.text}`).join('\n');
    const stmts = (cfg.statements || []).map(s => `**${s.number}** ${s.text}`).join('\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n${opts}\n\n${stmts}`;
  } else if (spec.cms_block_type === 'DragAndDropSummary') {
    const opts = (cfg.options || []).map(o => `   ${o.id}  ${o.label || o.text}`).join('\n');
    const tpl = (cfg.templates || []).join('\n\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n${tpl}\n\nOptions List:\n${opts}`;
  } else if (spec.cms_block_type === 'TableCompletion') {
    const headers = (cfg.headers || []).join(' | ');
    const divider = (cfg.headers || []).map(() => '---').join(' | ');
    const rows = (cfg.rows || []).map(r => r.join(' | ')).join('\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n| ${headers} |\n| ${divider} |\n${rows.split('\n').map(l => `| ${l} |`).join('\n')}`;
  } else {
    // FillInTheBlanks
    const tpl = (cfg.templates || []).join('\n\n');
    questionsBlockBody = `${cfg.instruction || spec.instructions_summary}\n\n${tpl}`;
  }

  // Answer key lines
  let answerKeyLines = [];
  if (cfg.correctAnswers) {
    answerKeyLines = Object.entries(cfg.correctAnswers).map(([k, v]) => `${k.replace(/^q/, '')}. ${v}`);
  } else if (cfg.questions) {
    answerKeyLines = cfg.questions.flatMap(q => {
      if (Array.isArray(q.numbers) && Array.isArray(q.correctAnswers)) {
        return q.numbers.map((num, i) => `${num}. ${q.correctAnswers[i] || q.correctAnswers[0]}`);
      }
      return [`${q.number}. ${q.answer || ''}`];
    });
  } else if (cfg.statements) {
    answerKeyLines = cfg.statements.map(s => `${s.number}. ${s.answer}`);
  } else if (cfg.paragraphs) {
    answerKeyLines = cfg.paragraphs.map(p => `${p.number}. ${p.correctAnswer}`);
  }

  return `### Passage ${sec.orderIndex}
_You should spend about 20 minutes on Questions from this section._
**${pTitle}**

${pText}...

---

## Questions ${spec.q_range}
${questionsBlockBody}

## Answer Key
${answerKeyLines.join('\n')}`;
}

async function generate() {
  console.log('Connecting to database and extracting 18 real question types...');

  const questionTypesReference = [];

  for (const spec of CATALOG_SPECS) {
    const sec = await prisma.section.findFirst({
      where: {
        paper: { sourceKey: spec.paper_key },
        orderIndex: spec.sec_num,
      },
      include: {
        cmsPassage: true,
        paper: true,
      },
    });

    if (!sec) {
      console.error(`Section not found for ${spec.id} (${spec.paper_key} sec ${spec.sec_num})`);
      continue;
    }

    const block = (sec.cmsPassage?.blocks || []).find((b) => b.id === spec.block_id) || (sec.cmsPassage?.blocks || [])[0];

    // Compute live converted QuestionPayload using @ielts/shared
    let liveQuestions = [];
    try {
      liveQuestions = cmsBlocksToQuestions([block], sec.orderIndex, {
        startNumber: parseInt(spec.q_range.split('-')[0], 10),
        renumber: false,
        passageHtml: sec.cmsPassage?.htmlContent || sec.passageText || '',
      });
    } catch (e) {
      console.warn(`Conversion warning on ${spec.id}:`, e.message);
    }

    const sampleCbtQuestion = liveQuestions[0] || null;

    const rawTxtExample = buildTxtSourceExample(spec, sec, block);

    questionTypesReference.push({
      id: spec.id,
      name: spec.name,
      official_ielts_type: spec.official_type,
      cbt_runtime_primitive: spec.primitive,
      cms_block_type: spec.cms_block_type,
      approach_description: spec.approach,
      database_source: {
        paper_title: sec.paper.title,
        paper_source_key: sec.paper.sourceKey,
        section_number: sec.orderIndex,
        section_title: sec.cmsPassage?.title || sec.title,
        question_range: spec.q_range,
      },
      passage: {
        title: sec.cmsPassage?.title || sec.title,
        word_count_estimate: (sec.passageText || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
        excerpt_plain_text: (sec.passageText || sec.cmsPassage?.htmlContent || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600) + '...',
        excerpt_html: (sec.cmsPassage?.htmlContent || sec.passageText || '').slice(0, 600) + '...',
      },
      txt_source_format: {
        description: 'Exact plain-text / markdown structure required in source files for automated importing.',
        syntax_guidelines: spec.syntax_tips,
        raw_text_example: rawTxtExample,
      },
      cms_block_json: block,
      cbt_question_payload_example: sampleCbtQuestion ? sampleCbtQuestion.payload : null,
      grading_rules: {
        marks_per_item: 1,
        evaluation_mode:
          spec.primitive === 'radio_select' || spec.primitive === 'classification_grid'
            ? 'exact_key_match'
            : spec.primitive === 'checkbox_multi'
            ? 'multi_key_subset_match'
            : spec.primitive === 'drag_drop_bank'
            ? 'option_id_or_label_match'
            : 'normalized_fuzzy_text_match',
        case_sensitive: false,
        accepted_separators: 'Slash (/) indicates alternative acceptable answers',
      },
    });

    console.log(`✓ Processed ${spec.name}`);
  }

  const finalDocument = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'IELTS Academic Reading Complete Question Types & Source File Authoring Reference',
    version: '1.0.0',
    generated_at: new Date().toISOString(),
    architecture_overview: {
      authoring_pipeline: 'Raw Markdown/Text Source (.txt/.md) -> CMS Block JSON (cmsPassage.blocks) -> CBT QuestionPayload (Runtime Primitives) -> Interactive CBT Shell',
      source_file_structure: [
        'Each paper contains 3 Passages, starting with "### Passage 1", "### Passage 2", "### Passage 3"',
        'Under each passage header, an optional italic time instruction: "_You should spend about 20 minutes on Questions X-Y..._"',
        'Passage title is wrapped in bold: "**Passage Title**"',
        'Passage body follows with standard paragraphs. Section letters (A, B, C...) must be bolded if referenced by matching questions.',
        'A horizontal divider "---" or "## Questions X-Y" separates passage from questions.',
        'Each question block starts with "## Questions X-Y" followed by explicit instructions.',
        'The paper concludes with a mandatory "## Answer Key" section listing numbered answers: "1. TRUE", "2. B", etc.'
      ],
      cbt_primitives_summary: {
        radio_select: 'Single choice from mutually exclusive options (MCQ, True/False/Not Given, Yes/No/Not Given)',
        checkbox_multi: 'Multi-selection with checkboxes where candidate chooses N letters (Pick Two / Pick Three)',
        classification_grid: 'Interactive table matrix for Matching Headings, Matching Information, Matching Features',
        drag_drop_bank: 'Interactive draggable word bank for Summary Completion with options and Sentence Endings',
        text_blank: 'Inline inputs with real-time autogrow for Notes, Sentences, Tables, Flowcharts, Diagrams, Short Answer',
        diagram_label: 'Diagram illustration with numbered callouts and text inputs'
      }
    },
    question_types_count: questionTypesReference.length,
    question_types: questionTypesReference,
  };

  const targetPath = path.join(root, 'ielts_question_types_reference.json');
  writeFileSync(targetPath, JSON.stringify(finalDocument, null, 2), 'utf-8');
  console.log(`\nSuccessfully wrote master reference file to: ${targetPath}`);
}

generate()
  .catch((err) => {
    console.error('Generation failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
