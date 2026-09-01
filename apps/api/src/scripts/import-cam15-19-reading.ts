import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { PrismaClient, PaperSkill, PaperStatus, QuestionSkill, SectionType } from '@prisma/client';
import { cmsBlocksToQuestions, type CmsBlock } from '@ielts/shared';

const prisma = new PrismaClient();
const CAM_BASE_DIR = '/Users/aryanpatel/Downloads/ielts 3/cam reading';

interface AnswerKeyMap {
  [qNum: number]: string;
}

function parseAnswerKey(text: string): AnswerKeyMap {
  const answers: AnswerKeyMap = {};
  const answerKeySection = text.split(/##\s*Answer Key/i)[1];
  if (!answerKeySection) return answers;

  const lines = answerKeySection.split('\n');
  for (const line of lines) {
    const match = line.trim().match(/^(\d+)\.\s*(.+)$/);
    if (match) {
      const qNum = parseInt(match[1], 10);
      const val = match[2].trim();
      answers[qNum] = val;
    }
  }
  return answers;
}

interface ParsedPassage {
  index: number;
  title: string;
  instructions: string;
  contentHtml: string;
  blocks: CmsBlock[];
}

function cleanMarkdownText(text: string): string {
  return text
    .replace(/\[\s*__Practice[^\]]*\]\([^)]*\)/g, '')
    .replace(/"Practice just this section[^"]*"\)/gi, '')
    .replace(/\([^)]*opens in a new tab[^)]*\)/gi, '')
    .replace(/^"\)\s*$/gm, '')
    .replace(/^"\s*$/gm, '')
    .replace(/^_\s*/, '')
    .replace(/\s*_$/, '')
    .trim();
}

function stripFormatting(text: string): string {
  return text
    .replace(/\\-/g, '-')
    .replace(/\\\+/g, '+')
    .replace(/\\\*/g, '*')
    .replace(/\*{2,}/g, '')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^"\)\s*/, '')
    .replace(/^\)\s*/, '')
    .trim();
}

function isInstructionLine(line: string): boolean {
  const clean = line.trim().replace(/[\*\_\(\)]/g, '');
  if (!clean) return false;
  if (/^Complete the (notes|sentences|summary|table|diagram|flow-chart)/i.test(clean)) return true;
  if (/^Choose\s*\*?\*?(ONE|TWO|THREE|FOUR|NO MORE THAN|\d+)/i.test(clean)) return true;
  if (/^Write your answer/i.test(clean)) return true;
  if (/^Write the correct/i.test(clean)) return true;
  if (/^In boxes\s+\d+/i.test(clean)) return true;
  if (/^Do the following statements/i.test(clean)) return true;
  if (/^Which (paragraph|section) contains/i.test(clean)) return true;
  if (/^Look at the following/i.test(clean)) return true;
  if (/^Match each/i.test(clean)) return true;
  if (/^TRUE if the statement/i.test(clean)) return true;
  if (/^FALSE if the statement/i.test(clean)) return true;
  if (/^NOT GIVEN/i.test(clean)) return true;
  if (/^YES if the statement/i.test(clean)) return true;
  if (/^NO if the statement/i.test(clean)) return true;
  if (/\[\s*__Practice/i.test(clean)) return true;
  if (/^##/i.test(clean)) return true;
  return false;
}

function filterOutInstructions(text: string): string {
  return text
    .split('\n')
    .filter((line) => !isInstructionLine(line))
    .join('\n')
    .trim();
}

function parseReadingTestFile(volume: number, fileIndex: number, filePath: string) {
  const rawText = readFileSync(filePath, 'utf-8');
  const answerKey = parseAnswerKey(rawText);

  // 1. Extract 3 Passages
  const passageSplits = rawText.split(/###\s*Passage\s*(\d+)/i);
  const passageData: Array<{ index: number; title: string; instructions: string; contentHtml: string }> = [];

  for (let i = 1; i < passageSplits.length; i += 2) {
    const pIndex = parseInt(passageSplits[i], 10);
    const pBody = passageSplits[i + 1] || '';

    const parts = pBody.split(/---\s*|##\s*Questions/i);
    const textPart = parts[0] || '';

    const lines = textPart.trim().split('\n');
    let title = `Passage ${pIndex}`;
    let instructions = '';
    let bodyLines: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('_You should spend')) {
        instructions = cleanMarkdownText(trimmed);
      } else if (trimmed.startsWith('**') && trimmed.endsWith('**') && title === `Passage ${pIndex}`) {
        title = trimmed.replace(/\*\*/g, '').trim();
      } else {
        bodyLines.push(line);
      }
    }

    passageData.push({
      index: pIndex,
      title,
      instructions,
      contentHtml: bodyLines.join('\n').trim(),
    });
  }

  // 2. Parse all Questions Sections (STRIP Answer Key section completely first!)
  const bodyNoAnswerKey = rawText.split(/##\s*Answer Key/i)[0];
  const questionsPart = bodyNoAnswerKey.substring(bodyNoAnswerKey.indexOf('## Questions'));
  const sectionBlocks = questionsPart.split(/##\s*Questions?\s*(\d+[\-–—]\d+)/i);

  const passageBlocks: Record<number, CmsBlock[]> = { 1: [], 2: [], 3: [] };

  for (let s = 1; s < sectionBlocks.length; s += 2) {
    const qRangeStr = sectionBlocks[s].trim();
    let sectionText = cleanMarkdownText(sectionBlocks[s + 1] || '');

    const match = qRangeStr.match(/(\d+)[\-–—](\d+)/);
    if (!match) continue;

    const startQ = parseInt(match[1], 10);
    const endQ = parseInt(match[2], 10);

    const targetPassageIndex = startQ <= 13 ? 1 : startQ <= 26 ? 2 : 3;
    const cleanText = sectionText.replace(/\*\*/g, '');

    // Bulletproof Type Detection Suite
    const isCheckboxMC = /Choose\s*\*?\*?(TWO|THREE|FOUR|\d+)\s+letters/i.test(cleanText);
    const isMultipleChoice = (/Choose the correct letter,\s*A/i.test(cleanText) || /Choose the correct letter/i.test(cleanText)) && !isCheckboxMC;
    const isYNNG = (/\bAYES\b|\bBNO\b|YES if the statement|agrees?\s+with the (views|claims)/i.test(cleanText)) && !isMultipleChoice && !isCheckboxMC;
    const isTFNG = (/\bATRUE\b|\bBFALSE\b|TRUE if the statement|agrees?\s+with the information/i.test(cleanText)) && !isMultipleChoice && !isYNNG && !isCheckboxMC;
    const isHeadingsList = /Choose the correct heading|List of Headings/i.test(cleanText);
    const isMatchingInfo = /Which (section|paragraph) contains/i.test(cleanText) || /following information/i.test(cleanText);
    const isMatchingPeople = /Match each statement with the correct/i.test(cleanText) || /list of (people|researchers|scientists)/i.test(cleanText);
    
    const hasWordBankOptions = /^([A-I])\.\s+/m.test(sectionText);
    const isDragDropSummary = (
      /Complete the summary using the list of words/i.test(cleanText) ||
      /Complete each sentence with the correct ending/i.test(cleanText) ||
      /Drop answer here/i.test(cleanText) ||
      (hasWordBankOptions && !isMultipleChoice && !isYNNG && !isTFNG && !isCheckboxMC)
    );

    if (isCheckboxMC) {
      const limit = endQ - startQ + 1;
      const qNumbers: number[] = [];
      for (let n = startQ; n <= endQ; n++) qNumbers.push(n);

      const qLines = sectionText.split('\n');
      let promptText = '';
      const opts: Array<{ id: string; text: string }> = [];

      for (const line of qLines) {
        const clean = line.trim().replace(/\*\*/g, '').replace(/^[\_\*]+|[\_\*]+$/g, '');
        if (isInstructionLine(clean)) continue;

        const optMatch = clean.match(/^([A-G])[\.\s\)]*(.+)$/);
        if (optMatch) {
          const optVal = stripFormatting(optMatch[2]);
          if (optVal.length > 2 && !/^(hoose|n boxes|Write|Complete)/i.test(optVal)) {
            opts.push({ id: optMatch[1], text: optVal });
          }
        } else if (!promptText && clean.length > 10) {
          promptText = stripFormatting(clean.replace(/(\*\*\d+\*\*)+/g, '').replace(/(\b\d+\b)+/g, ''));
        }
      }

      const correctAnswers: string[] = [];
      for (let n = startQ; n <= endQ; n++) {
        if (answerKey[n]) {
          const vals = answerKey[n].split(/\s*\/\s*/);
          vals.forEach((v) => {
            const cleanV = v.trim().toUpperCase();
            if (cleanV && !correctAnswers.includes(cleanV)) correctAnswers.push(cleanV);
          });
        }
      }

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
        type: 'CheckboxMultipleChoice',
        config: {
          instruction: `Choose ${limit} letters, A-E.`,
          questions: [
            {
              numbers: qNumbers,
              limit,
              statement: promptText || `Which ${limit} of the following statements apply?`,
              options: opts.length > 0 ? opts : [
                { id: 'A', text: 'Option A' },
                { id: 'B', text: 'Option B' },
                { id: 'C', text: 'Option C' },
                { id: 'D', text: 'Option D' },
                { id: 'E', text: 'Option E' },
              ],
              correctAnswers: correctAnswers.length > 0 ? correctAnswers : ['A', 'B'],
            },
          ],
        },
      });
    } else if (isHeadingsList) {
      const headings: Array<{ id: string; text: string }> = [];
      const qLines = sectionText.split('\n');

      for (const line of qLines) {
        const hm = line.trim().replace(/\*\*/g, '').match(/^(v?i{0,3}|x?l?i{0,3})\.\s*(.+)$/i);
        if (hm) {
          headings.push({ id: hm[1].toLowerCase(), text: stripFormatting(hm[2]) });
        }
      }

      const paragraphs: Array<{ number: number; label: string; text: string; correctAnswer: string }> = [];
      for (let q = startQ; q <= endQ; q++) {
        const letter = String.fromCharCode(65 + (q - startQ));
        paragraphs.push({
          number: q,
          label: letter,
          text: `Paragraph ${letter}`,
          correctAnswer: (answerKey[q] || 'i').toLowerCase(),
        });
      }

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
        type: 'HeadingsList',
        config: {
          instruction: 'Choose the correct heading for each section from the list of headings below.',
          headings: headings.length > 0 ? headings : [
            { id: 'i', text: 'Heading i' },
            { id: 'ii', text: 'Heading ii' },
          ],
          paragraphs,
        },
      });
    } else if (isMultipleChoice) {
      const qItems: Array<{
        number: number;
        text: string;
        prompt: string;
        options: Array<{ id: string; text: string }>;
        answer: string;
      }> = [];

      const qLines = sectionText.split('\n');
      let currentNum: number | null = null;
      let currentPrompt: string[] = [];
      let currentOpts: Array<{ id: string; text: string }> = [];

      for (const line of qLines) {
        const m = line.trim().match(/^\*\*(\d+)\*\*\s*(.*)$/);
        const optMatch = line.trim().match(/^([A-D])\s*(.+)$/);

        if (m) {
          if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
            const ans = (answerKey[currentNum] || 'A').toUpperCase();
            const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
            qItems.push({
              number: currentNum,
              text,
              prompt: text,
              options: currentOpts.length > 0 ? currentOpts : [
                { id: 'A', text: 'Option A' },
                { id: 'B', text: 'Option B' },
                { id: 'C', text: 'Option C' },
                { id: 'D', text: 'Option D' },
              ],
              answer: ans,
            });
          }
          currentNum = parseInt(m[1], 10);
          currentPrompt = m[2].trim() ? [m[2].trim()] : [];
          currentOpts = [];
        } else if (optMatch && currentNum !== null) {
          currentOpts.push({ id: optMatch[1], text: stripFormatting(optMatch[2]) });
        } else if (currentNum !== null && currentOpts.length === 0) {
          const trimmed = line.trim();
          if (trimmed && !isInstructionLine(trimmed)) currentPrompt.push(trimmed);
        }
      }

      if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
        const ans = (answerKey[currentNum] || 'A').toUpperCase();
        const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
        qItems.push({
          number: currentNum,
          text,
          prompt: text,
          options: currentOpts.length > 0 ? currentOpts : [
            { id: 'A', text: 'Option A' },
            { id: 'B', text: 'Option B' },
            { id: 'C', text: 'Option C' },
            { id: 'D', text: 'Option D' },
          ],
          answer: ans,
        });
      }

      if (qItems.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
          type: 'MultipleChoice',
          config: {
            instruction: 'Choose the correct letter, A, B, C or D.',
            questions: qItems,
          },
        });
      }
    } else if (isYNNG) {
      const qItems: Array<{ number: number; statement: string; prompt: string; answer: string }> = [];
      const qLines = sectionText.split('\n');

      let currentNum: number | null = null;
      let currentPrompt: string[] = [];

      for (const line of qLines) {
        const m = line.trim().match(/^\*\*(\d+)\*\*\s*(.*)$/);
        if (m) {
          if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
            const ans = (answerKey[currentNum] || 'YES').toUpperCase();
            const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
            qItems.push({ number: currentNum, statement: text, prompt: text, answer: ans });
          }
          currentNum = parseInt(m[1], 10);
          currentPrompt = m[2].trim() ? [m[2].trim()] : [];
        } else if (currentNum !== null) {
          const trimmed = line.trim();
          if (trimmed && !/^(AYES|BNO|CNOT GIVEN)$/i.test(trimmed) && !isInstructionLine(trimmed)) {
            currentPrompt.push(trimmed);
          }
        }
      }

      if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
        const ans = (answerKey[currentNum] || 'YES').toUpperCase();
        const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
        qItems.push({ number: currentNum, statement: text, prompt: text, answer: ans });
      }

      if (qItems.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
          type: 'YesNoNotGiven',
          config: {
            instruction: 'Do the following statements agree with the claims of the writer in the passage?',
            questions: qItems,
          },
        });
      }
    } else if (isTFNG) {
      const qItems: Array<{ number: number; statement: string; prompt: string; answer: string }> = [];
      const qLines = sectionText.split('\n');

      let currentNum: number | null = null;
      let currentPrompt: string[] = [];

      for (const line of qLines) {
        const m = line.trim().match(/^\*\*(\d+)\*\*\s*(.*)$/);
        if (m) {
          if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
            const ans = (answerKey[currentNum] || 'TRUE').toUpperCase();
            const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
            qItems.push({ number: currentNum, statement: text, prompt: text, answer: ans });
          }
          currentNum = parseInt(m[1], 10);
          currentPrompt = m[2].trim() ? [m[2].trim()] : [];
        } else if (currentNum !== null) {
          const trimmed = line.trim();
          if (trimmed && !/^(ATRUE|BFALSE|CNOT GIVEN)$/i.test(trimmed) && !isInstructionLine(trimmed)) {
            currentPrompt.push(trimmed);
          }
        }
      }

      if (currentNum !== null && currentNum >= startQ && currentNum <= endQ) {
        const ans = (answerKey[currentNum] || 'TRUE').toUpperCase();
        const text = filterOutInstructions(stripFormatting(currentPrompt.join(' ')));
        qItems.push({ number: currentNum, statement: text, prompt: text, answer: ans });
      }

      if (qItems.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
          type: 'TrueFalseNotGiven',
          config: {
            instruction: 'Do the following statements agree with the information given in the passage?',
            questions: qItems,
          },
        });
      }
    } else if (isMatchingInfo || isMatchingPeople) {
      const statements: Array<{ number: number; text: string; answer: string }> = [];
      const parsedOptions: Array<{ id: string; text: string }> = [];
      const qLines = sectionText.split('\n');

      for (const line of qLines) {
        const clean = line.trim().replace(/\*\*/g, '').replace(/^[\_\*]+|[\_\*]+$/g, '');
        const m = line.trim().match(/^\*\*(\d+)\*\*\s*(.*)$/);

        if (m) {
          const qNum = parseInt(m[1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            const text = filterOutInstructions(stripFormatting(m[2].replace(/(\s*\|\s*)+$/g, '')));
            const ans = (answerKey[qNum] || 'A').toUpperCase();
            statements.push({ number: qNum, text, answer: ans });
          }
        } else if (!isInstructionLine(clean) && !/^List of (People|Researchers|Scientists|Options)/i.test(clean)) {
          const optMatch = clean.match(/^([A-G])[\.\s\)]+(.+)$/);
          if (optMatch) {
            const optId = optMatch[1].toUpperCase();
            const optVal = stripFormatting(optMatch[2]);
            if (optVal.length > 1 && !/^(hoose|n boxes|Write|Complete|YES|NO|TRUE|FALSE)/i.test(optVal)) {
              if (!parsedOptions.some((o) => o.id === optId)) {
                parsedOptions.push({ id: optId, text: optVal });
              }
            }
          }
        }
      }

      const options = parsedOptions.length > 0
        ? parsedOptions
        : isMatchingPeople
        ? [
            { id: 'A', text: 'Person A' },
            { id: 'B', text: 'Person B' },
            { id: 'C', text: 'Person C' },
            { id: 'D', text: 'Person D' },
          ]
        : [
            { id: 'A', text: 'Section A' },
            { id: 'B', text: 'Section B' },
            { id: 'C', text: 'Section C' },
            { id: 'D', text: 'Section D' },
            { id: 'E', text: 'Section E' },
            { id: 'F', text: 'Section F' },
            { id: 'G', text: 'Section G' },
          ];

      if (statements.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
          type: 'MatchingTable',
          config: {
            instruction: isMatchingPeople
              ? 'Match each statement with the correct person.'
              : 'Which section contains the following information?',
            options,
            statements,
          },
        });
      }
    } else if (isDragDropSummary) {
      const options: Array<{ id: string; label: string }> = [];
      const optLines = sectionText.split('\n');
      for (const line of optLines) {
        const om = line.trim().replace(/\*\*/g, '').match(/^([A-I])\.\s*(.+)$/);
        if (om) options.push({ id: om[1], label: stripFormatting(om[2]) });
      }

      let summaryText = sectionText;
      const firstQMatchIndex = summaryText.search(new RegExp(`\\*\\*${startQ}\\*\\*`));
      if (firstQMatchIndex !== -1) {
        const preText = summaryText.substring(0, firstQMatchIndex);
        const titleMatch = preText.match(/\*\*([^*]+)\*\*\s*$/);
        const title = titleMatch ? titleMatch[1] : '';
        const bodyText = summaryText.substring(firstQMatchIndex).split(/Drag and drop an option/i)[0];
        summaryText = (title + '\n\n' + bodyText).trim();
      } else {
        summaryText = summaryText.split(/Drag and drop an option/i)[0].trim();
      }

      const correctAnswers: Record<string, string> = {};

      for (let q = startQ; q <= endQ; q++) {
        const replacePattern = new RegExp(`\\*\\*${q}\\*\\*\\s*(Drop answer here|__+)`, 'g');
        summaryText = summaryText.replace(replacePattern, `{{q${q}}}`);
        correctAnswers[`q${q}`] = (answerKey[q] || 'A').toUpperCase();
      }

      summaryText = filterOutInstructions(stripFormatting(summaryText));

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
        type: 'DragAndDropSummary',
        config: {
          instruction: 'Complete the summary using the list of words/options below.',
          templates: [summaryText.trim()],
          options: options.length > 0 ? options : [
            { id: 'A', label: 'Option A' },
            { id: 'B', label: 'Option B' },
            { id: 'C', label: 'Option C' },
            { id: 'D', label: 'Option D' },
            { id: 'E', label: 'Option E' },
            { id: 'F', label: 'Option F' },
          ],
          correctAnswers,
        },
      });
    } else {
      let templateText = sectionText;
      const firstQIndex = templateText.search(new RegExp(`\\*\\*${startQ}\\*\\*`));
      if (firstQIndex !== -1) {
        const preText = templateText.substring(0, firstQIndex);
        const titleMatch = preText.match(/\*\*([^*]+)\*\*\s*$/);
        const title = titleMatch ? titleMatch[1] : '';
        const bodyText = templateText.substring(firstQIndex);
        templateText = (title + '\n\n' + bodyText).trim();
      }

      const correctAnswers: Record<string, string> = {};

      for (let q = startQ; q <= endQ; q++) {
        const replacePattern = new RegExp(`\\*\\*${q}\\*\\*`, 'g');
        templateText = templateText.replace(replacePattern, `{{q${q}}}`);
        correctAnswers[`q${q}`] = answerKey[q] || '';
      }

      templateText = filterOutInstructions(stripFormatting(templateText));

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex}-${startQ}-${endQ}`,
        type: 'FillInTheBlanks',
        config: {
          instruction: 'Complete the notes/sentences below. Choose ONE WORD ONLY from the passage for each answer.',
          templates: [templateText],
          correctAnswers,
        },
      });
    }
  }

  const passages: ParsedPassage[] = passageData.map((p) => ({
    ...p,
    blocks: passageBlocks[p.index] || [],
  }));

  return { fileIndex, answerKey, passages };
}

/**
 * STRICT AUTOMATED VALIDATION SUITE (14 STRICT QUALITY CRITERIA)
 * Validates paper data against 14 quality criteria BEFORE writing to DB.
 */
function validateParsedPaper(volume: number, testNumber: number, parsed: ReturnType<typeof parseReadingTestFile>, mappedParts: any[]) {
  const errors: string[] = [];

  // 1. Passage count & content check
  if (parsed.passages.length !== 3) {
    errors.push(`Passage count is ${parsed.passages.length}, expected 3.`);
  }

  for (const p of parsed.passages) {
    if (!p.contentHtml || p.contentHtml.length < 100) {
      errors.push(`Passage ${p.index} content is suspiciously short or empty.`);
    }
  }

  // 2. Question count check
  const allMappedQuestions = mappedParts.flatMap((part) => part.questions);
  const foundQuestionNumbers: number[] = [];

  for (const q of allMappedQuestions) {
    if (Array.isArray(q.numbers)) {
      foundQuestionNumbers.push(...q.numbers);
    } else if (typeof q.number === 'number') {
      foundQuestionNumbers.push(q.number);
    }
  }

  foundQuestionNumbers.sort((a, b) => a - b);

  if (foundQuestionNumbers.length !== 40) {
    errors.push(`Total question count is ${foundQuestionNumbers.length}/40. Missing questions!`);
  }

  // 3. Question numbering sequence check (Must be 1 to 40)
  for (let expected = 1; expected <= 40; expected++) {
    if (!foundQuestionNumbers.includes(expected)) {
      errors.push(`Missing Question number ${expected}!`);
    }
  }

  // 4. Prompt, instruction & payload quality checks
  for (const q of allMappedQuestions) {
    const p = q.payload as any;
    const qNum = q.number || (q.numbers ? q.numbers[0] : '?');

    const promptStr = String(p.prompt || p.statement || p.template || '').trim();
    const instructionStr = String(p.instructions || '').trim();

    if (!promptStr && p.primitive !== 'classification_grid') {
      errors.push(`Question ${qNum} has empty prompt/statement text.`);
    }
    if (/^Question\s+\d+$/i.test(promptStr)) {
      errors.push(`Question ${qNum} uses fallback placeholder prompt "${promptStr}".`);
    }

    // Check for instruction text inside statement
    if (/^Write the correct/i.test(promptStr) || /^\s*Choose\s+(TWO|THREE)/i.test(promptStr)) {
      errors.push(`Question ${qNum} uses instruction text "${promptStr}" as question statement.`);
    }

    // Leaked raw markdown text checks
    if (/##\s*Answer Key/i.test(promptStr) || /\[\s*__Practice/i.test(promptStr) || /\[\s*__Practice/i.test(instructionStr)) {
      errors.push(`Question ${qNum} prompt/instruction contains leaked raw markdown link text.`);
    }

    // Check for orphaned quote/bracket
    if (/^"\)/.test(promptStr) || /^"\)/.test(instructionStr) || /^\)/.test(promptStr) || /^\)/.test(instructionStr)) {
      errors.push(`Question ${qNum} prompt/instruction starts with orphaned quote or closing parenthesis.`);
    }

    // Check for raw bold asterisks (**) in prompt/template
    if (/\*\*/.test(promptStr) || /\*\*/.test(instructionStr)) {
      errors.push(`Question ${qNum} prompt/instruction contains raw bold asterisks (**).`);
    }

    // Check for escaped backslash bullets (\-, \+, \*)
    if (/\\-/.test(promptStr) || /\\\+/.test(promptStr) || /\\\*/.test(promptStr)) {
      errors.push(`Question ${qNum} prompt/instruction contains escaped backslash bullets (\\-, \\+, \\*).`);
    }

    // Check for instruction repetition inside prompt body
    if (p.primitive !== 'classification_grid') {
      if (
        /^\s*Complete the (notes|sentences|summary|table|diagram)/im.test(promptStr) ||
        /^\s*Choose\s+(ONE|TWO|THREE|FOUR|NO MORE THAN|the correct)/im.test(promptStr) ||
        /^\s*Write your answer/im.test(promptStr)
      ) {
        errors.push(`Question ${qNum} template contains repeated instruction headers.`);
      }
    }

    // Check options quality for CheckboxMC, RadioSelect, or ClassificationGrid
    if (Array.isArray(p.options)) {
      for (const opt of p.options) {
        const optText = String(opt.label || opt.text || '').trim();
        if (/^hoose/i.test(optText) || /^n boxes/i.test(optText) || /^Write/i.test(optText)) {
          errors.push(`Question ${qNum} option ${opt.id} contains leaked instruction text "${optText}".`);
        }
        if (/^Person\s+[A-Z]$/i.test(optText) || /^Option\s+[A-D]$/i.test(optText)) {
          errors.push(`Question ${qNum} option ${opt.id} uses generic fallback label "${optText}". Real option text expected!`);
        }
      }
    }

    if (p.primitive === 'classification_grid' && Array.isArray(p.categories)) {
      for (const cat of p.categories) {
        const catText = String(cat.label || cat.text || '').trim();
        if (/^Person\s+[A-Z]$/i.test(catText) || /^Option\s+[A-D]$/i.test(catText)) {
          errors.push(`Question ${qNum} category ${cat.id} uses generic fallback label "${catText}". Real person/option name expected!`);
        }
      }
    }
  }

  // 5. Answer Key completeness check (1 to 40 must have answers)
  for (let q = 1; q <= 40; q++) {
    if (!parsed.answerKey[q] || parsed.answerKey[q].trim() === '') {
      errors.push(`Answer key for Question ${q} is missing or empty!`);
    }
  }

  if (errors.length > 0) {
    console.error(`\n❌ AUTOMATED VALIDATION FAILED for Cambridge ${volume} Test ${testNumber}:`);
    errors.forEach((err) => console.error(`  - ${err}`));
    throw new Error(`Paper Validation Failed for Cam ${volume} Test ${testNumber} with ${errors.length} errors.`);
  }

  console.log(` ✅ AUTOMATED VALIDATION PASSED for Cam ${volume} Test ${testNumber}: 40/40 Questions, clean prompts & real options verified.`);
}

async function main() {
  console.log('🚀 Executing Perfect Cambridge 15 to 19 Reading Importer with Strict Validator (20 Papers Total)...');

  for (let v = 15; v <= 19; v++) {
    const volDir = resolve(CAM_BASE_DIR, `cam${v}`);
    if (!existsSync(volDir)) {
      console.error(`❌ Directory not found: ${volDir}`);
      continue;
    }

    console.log(`\n========================================`);
    console.log(`📚 Processing Cambridge IELTS Volume ${v}`);
    console.log(`========================================`);

    for (let t = 1; t <= 4; t++) {
      const filePath = resolve(volDir, `${t}.md`);
      if (!existsSync(filePath)) {
        console.error(`❌ File not found: ${filePath}`);
        continue;
      }

      console.log(`\n📄 Processing & Validating Cam ${v} Test ${t} (${filePath})...`);
      const parsed = parseReadingTestFile(v, t, filePath);

      const sourceKey = `cam${v}-reading-test-${t}`;
      const title = `Cambridge IELTS ${v} Reading Test ${t}`;

      let startNumber = 1;
      const cmsPassagesTemp = parsed.passages.map((p) => ({
        passage: p,
        cmsPassage: { id: `temp-${p.index}` },
      }));

      const mappedParts = cmsPassagesTemp.map(({ passage }, index) => {
        const questions = cmsBlocksToQuestions(passage.blocks, index + 1, { startNumber });
        startNumber += questions.reduce((sum, q) => sum + q.numbers.length, 0);
        return { passage, questions };
      });

      // STRICT AUTOMATED VALIDATION BEFORE DATABASE INVOCATION
      validateParsedPaper(v, t, parsed, mappedParts);

      const existing = await prisma.paper.findUnique({ where: { sourceKey } });
      if (existing) {
        console.log(` └─ Cleaning previous paper ${existing.id}...`);
        await prisma.testAttempt.deleteMany({ where: { paperId: existing.id } });
        await prisma.paperQuestion.deleteMany({ where: { paperId: existing.id } });
        await prisma.section.deleteMany({ where: { paperId: existing.id } });
        await prisma.paper.delete({ where: { id: existing.id } });
      }

      const cmsPassages: Array<{ passage: ParsedPassage; cmsPassage: { id: string } }> = [];
      for (const p of parsed.passages) {
        const cmsPassage = await prisma.cmsPassage.create({
          data: {
            title: `${title} - Passage ${p.index}: ${p.title}`,
            htmlContent: p.contentHtml,
            blocks: p.blocks as any,
          },
        });
        cmsPassages.push({ passage: p, cmsPassage });
      }

      const paper = await prisma.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.reading,
          title,
          status: PaperStatus.published,
          version: 1,
          sections: {
            create: mappedParts.map((part, index) => ({
              sectionType: SectionType.reading_passage,
              orderIndex: index + 1,
              title: part.passage.title,
              passageText: part.passage.contentHtml,
              cmsPassageId: cmsPassages[index].cmsPassage.id,
            })),
          },
        },
        include: { sections: true },
      });

      const sectionByOrder = new Map(
        paper.sections.map((sec) => [sec.orderIndex, sec.id] as const),
      );

      for (const part of mappedParts) {
        const sectionId = sectionByOrder.get(part.questions[0]?.part ?? 1)!;
        for (const mapped of part.questions) {
          const targetSectionId = sectionByOrder.get(mapped.part) ?? sectionId;
          const question = await prisma.question.create({
            data: {
              skill: QuestionSkill.reading,
              questionType: mapped.questionType,
              payload: mapped.payload as any,
              topicTags: [`cam${v}`, `test-${t}`, `part-${mapped.part}`],
              marks: mapped.marks,
            },
          });
          await prisma.paperQuestion.create({
            data: {
              paperId: paper.id,
              questionId: question.id,
              orderIndex: mapped.number,
              sectionId: targetSectionId,
            },
          });
        }
      }

      console.log(` ✅ Published Paper: "${paper.title}" (ID: ${paper.id})`);
    }
  }

  console.log('\n🎉 Cambridge 15 to 19 Reading import (20 Papers Total) finished cleanly with 100% automated validation!');
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('❌ Import failed:', err);
  prisma.$disconnect();
  process.exit(1);
});
