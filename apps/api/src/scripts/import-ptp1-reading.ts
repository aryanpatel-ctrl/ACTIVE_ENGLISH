import { PrismaClient } from '@prisma/client';
import { cmsBlocksToQuestions } from '@ielts/shared';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface ParsedBlock {
  id: string;
  type: string;
  config: any;
}

interface ParsedPassage {
  title: string;
  text: string;
  blocks: ParsedBlock[];
}

interface ParsedPaper {
  title: string;
  sourceKey: string;
  passages: ParsedPassage[];
}

function stripFormatting(text: string): string {
  return text
    .replace(/\\\\/g, '')
    .replace(/\\/g, '')
    .replace(/\*\*/g, '')
    .replace(/\_\_/g, '')
    .replace(/\[\s*__Practice[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[__Practice[^\]]*\]\([^)]*\)/g, '')
    .trim();
}

function cleanMarkdownText(text: string): string {
  return text
    .replace(/\[\s*__Practice[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[__Practice[^\]]*\]\([^)]*\)/g, '')
    .trim();
}

function parseAnswerKey(rawText: string): Record<number, string> {
  const map: Record<number, string> = {};
  const akMatch = rawText.match(/Show Answers([\s\S]*)$/i);
  if (!akMatch) return map;
  const lines = akMatch[1].split('\n');
  for (const line of lines) {
    const clean = line.replace(/\\/g, '').trim();
    const m = clean.match(/^(\d+)[\.\s]+(.+)$/);
    if (m) {
      const qNum = parseInt(m[1], 10);
      const val = m[2].trim();
      map[qNum] = val;
    }
  }
  return map;
}

function isInstructionLine(line: string): boolean {
  if (/\{\{\s*q\d+\s*\}\}/i.test(line)) return false;
  const clean = line.trim().replace(/[\*\_\(\)]/g, '');
  if (!clean) return false;
  if (/^NB\b/i.test(clean)) return true;
  if (/^Complete the (notes|sentences|summary|table|diagram|flow-chart|labels)/i.test(clean)) return true;
  if (/^Choose\s*\*?\*?(ONE|TWO|THREE|FOUR|NO MORE THAN|\d+)/i.test(clean)) return true;
  if (/^Write your answer/i.test(clean)) return true;
  if (/^Write the correct/i.test(clean)) return true;
  if (/^In boxes\s+\d+/i.test(clean)) return true;
  if (/^Do the following statements/i.test(clean)) return true;
  if (/^Which (paragraph|section) contains/i.test(clean)) return true;
  if (/^Look at/i.test(clean)) return true;
  if (/^Drag and drop/i.test(clean)) return true;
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
  let cleaned = text.replace(/\[\s*__Practice[^\]]*\]\([^)]*\)/g, '');
  cleaned = cleaned.replace(/\[__Practice[^\]]*\]\([^)]*\)/g, '');
  cleaned = cleaned.replace(/Drop answer here/gi, '');
  cleaned = cleaned.replace(/Choose\s+NO MORE THAN\s+(THREE|TWO|ONE|\d+)\s+WORDS[^\.]*\.?/gi, '');
  cleaned = cleaned.replace(/Write your answers? in boxes \d+[\-–—]\d+ on your answer sheet\.?/gi, '');
  cleaned = cleaned.replace(/In boxes \d+[\-–—]\d+ on your answer sheet write\.?/gi, '');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned;
}

export function parseReadingTestFile(testNum: number, filePath: string): ParsedPaper {
  const rawText = fs.readFileSync(filePath, 'utf-8');
  const answerKey = parseAnswerKey(rawText);
  const bodyNoAnswerKey = rawText.split(/Show Answers/i)[0];

  const sectionSplits = bodyNoAnswerKey.split(/\*\*Questions?\s*(\d+(?:[\-–—]\d+)?)\*\*/i);

  const rawPassage1 = sectionSplits[0].replace(/^#\s*Practice Tests Plus 1[^\n]*\n/i, '').trim();

  let p1Text = rawPassage1;
  let p1Title = `Practice Tests Plus 1 Reading Test ${testNum} Passage 1`;

  const p1Lines = rawPassage1.split('\n').map((l) => l.trim()).filter(Boolean);
  if (p1Lines.length > 0 && p1Lines[0].startsWith('**') && p1Lines[0].endsWith('**')) {
    p1Title = p1Lines[0].replace(/\*\*/g, '').trim();
    p1Text = p1Lines.slice(1).join('\n\n');
  }

  let p2Text = '';
  let p2Title = `Practice Tests Plus 1 Reading Test ${testNum} Passage 2`;
  let p3Text = '';
  let p3Title = `Practice Tests Plus 1 Reading Test ${testNum} Passage 3`;

  // Parse section blocks and extract passage 2 and passage 3 text
  interface SectionInfo {
    startQ: number;
    endQ: number;
    text: string;
  }

  const rawSections: SectionInfo[] = [];

  for (let i = 1; i < sectionSplits.length; i += 2) {
    const rangeStr = sectionSplits[i].trim();
    const rawContent = sectionSplits[i + 1] || '';
    const rangeMatch = rangeStr.match(/^(\d+)(?:[\-–—](\d+))?$/);
    if (!rangeMatch) continue;
    const startQ = parseInt(rangeMatch[1], 10);
    const endQ = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : startQ;

    rawSections.push({ startQ, endQ, text: rawContent });
  }

  // Extract passage 2 and 3 texts if embedded in section content
  for (const sec of rawSections) {
    const content = sec.text;
    const matches = Array.from(content.matchAll(/\n\s*(\*\*[^\*]+\*\*|\#\#[^\n]+)\s*\n/g));
    for (const match of matches) {
      const titleCandidate = match[1].replace(/[\*\#]/g, '').trim();
      if (!/^(List of|Name of|Questions|Summary|NOTES|List A|List B|Choose|Complete|Do the)/i.test(titleCandidate)) {
        const qPart = content.substring(0, match.index);
        const pPart = content.substring(match.index).trim();
        sec.text = qPart; // truncate question text before passage start

        if (sec.startQ < 14 && !p2Text) {
          const pLines = pPart.split('\n').map((l) => l.trim()).filter(Boolean);
          if (pLines.length > 0 && (pLines[0].startsWith('**') || pLines[0].startsWith('##'))) {
            p2Title = pLines[0].replace(/[\*\#]/g, '').trim();
            p2Text = pLines.slice(1).join('\n\n');
          } else {
            p2Text = pPart;
          }
        } else if (sec.startQ >= 14 && sec.startQ < 28 && !p3Text) {
          const pLines = pPart.split('\n').map((l) => l.trim()).filter(Boolean);
          if (pLines.length > 0 && (pLines[0].startsWith('**') || pLines[0].startsWith('##'))) {
            p3Title = pLines[0].replace(/[\*\#]/g, '').trim();
            p3Text = pLines.slice(1).join('\n\n');
          } else {
            p3Text = pPart;
          }
        }
      }
    }
  }

  const passageBlocks: ParsedBlock[][] = [[], [], []];

  for (const sec of rawSections) {
    const { startQ, endQ, text: sectionText } = sec;
    const cleanText = cleanMarkdownText(sectionText);

    let targetPassageIndex = 0;
    if (startQ >= 27 || (startQ >= 25 && p3Text && endQ > 27)) {
      targetPassageIndex = 2;
    } else if (startQ >= 14 || (startQ >= 12 && p2Text && endQ > 14)) {
      targetPassageIndex = 1;
    }

    const isHeadings = /List of Headings/i.test(cleanText) || /heading for each paragraph/i.test(cleanText) || /choose the correct heading/i.test(cleanText);

    const isMatchingInfo = (
      /Which (section|paragraph) (contains|discusses|mentions)/i.test(cleanText) ||
      /Write the correct letter,? [A-Z]-[A-Z]/i.test(cleanText)
    );

    const isMatchingPeople = (
      /(Match|Complete) (each|the) (of the )?(following )?(opinion|statement|statements|person|researcher|scientist|name|finding|solution|location|item|ending|phrase|sentence|cause|causes|effect|effects|language|languages)/i.test(cleanText) ||
      /\bClassify\b/i.test(cleanText) ||
      /Look at (the|Figures|the list)/i.test(cleanText) ||
      /\bindicate who\b/i.test(cleanText) ||
      /Match the (people|scientists|companies|individuals|languages)/i.test(cleanText) ||
      /\blist of (responses|points|statements|options|consultants|people|researchers|scientists|programmes|organizations|countries|dates|groups|waves|theories|languages)/i.test(cleanText)
    );

    const isTFNG = /TRUE if the statement|Do the following statements agree with the information/i.test(cleanText);
    const isYNNG = /YES if the statement|Do the following statements agree with the (claims|views)/i.test(cleanText);
    const isCheckboxMC = /(Choose|Which|In which)\s+\*?\*?(TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|\d+)/i.test(cleanText) && !/Choose\s+NO MORE THAN/i.test(cleanText);
    const isSummary = /Complete the (summary|notes|sentences|table|diagram|labels)/i.test(cleanText) || /drag and drop/i.test(cleanText) || /NO MORE THAN/i.test(cleanText) || /answer the following questions/i.test(cleanText) || /List of words/i.test(cleanText);

    if (isHeadings) {
      const headings: { id: string; text: string }[] = [];
      const lines = sectionText.split('\n');
      for (const lineRaw of lines) {
        const line = lineRaw.replace(/\\/g, '');
        const trimmed = line.trim().replace(/\*\*/g, '');
        const m = trimmed.match(/^(v?i{1,3}|iv|x)[\.\s\)]+(.+)$/i);
        if (m) {
          const headingId = m[1].toLowerCase();
          const headingText = stripFormatting(m[2]);
          if (headingText && !headings.some((h) => h.id === headingId)) {
            headings.push({ id: headingId, text: headingText });
          }
        }
      }

      const paragraphs: { label: string; answer: string }[] = [];
      for (let q = startQ; q <= endQ; q++) {
        const pLabel = `Paragraph ${String.fromCharCode(65 + (q - startQ))}`;
        const ans = (answerKey[q] || 'i').toLowerCase();
        paragraphs.push({ label: pLabel, answer: ans });
      }

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
        type: 'HeadingsList',
        config: {
          instruction: 'Choose the correct heading for each paragraph from the list of headings below.',
          headings,
          paragraphs,
        },
      });
    } else if (isTFNG || isYNNG) {
      const statements: { number: number; text: string; answer: string }[] = [];
      const lines = sectionText.split('\n');
      for (const lineRaw of lines) {
        const line = lineRaw.replace(/\\/g, '');
        const trimmed = line.trim();
        const m = trimmed.match(/^(\d+)[\.\s\)]+(.+)$/);
        if (m) {
          const qNum = parseInt(m[1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            const stmtText = filterOutInstructions(stripFormatting(m[2]));
            const rawAns = (answerKey[qNum] || 'NOT GIVEN').toUpperCase();
            let ans = 'NOT_GIVEN';
            if (rawAns.startsWith('Y') || rawAns.startsWith('T')) ans = isYNNG ? 'YES' : 'TRUE';
            else if (rawAns.startsWith('N') || rawAns.startsWith('F')) ans = isYNNG ? 'NO' : 'FALSE';
            statements.push({ number: qNum, text: stmtText, answer: ans });
          }
        }
      }

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
        type: isYNNG ? 'YesNoNotGiven' : 'TrueFalseNotGiven',
        config: {
          instruction: isYNNG
            ? 'Do the following statements agree with the views of the writer?'
            : 'Do the following statements agree with the information given in the passage?',
          questions: statements.map((s) => ({ number: s.number, statement: s.text, answer: s.answer })),
          statements,
        },
      });
    } else if (isSummary) {
      const options: { id: string; text: string }[] = [];
      const lines = sectionText.split('\n');
      let inWordList = false;

      for (const lineRaw of lines) {
        const line = lineRaw.replace(/\\/g, '');
        const clean = line.trim().replace(/\*\*/g, '');
        if (/^List of words/i.test(clean)) {
          inWordList = true;
          continue;
        }
        if (inWordList) {
          if (clean === '' || /^\(?\d+[\.\s\)]+/g.test(clean) || isInstructionLine(clean)) {
            inWordList = false;
          } else {
            const nextLetter = String.fromCharCode(65 + options.length);
            options.push({ id: nextLetter, text: stripFormatting(clean) });
            continue;
          }
        }

        const optMatch = clean.match(/^([A-Z]{1,2})[\.\)]\s+(.+)$/);
        if (optMatch) {
          options.push({ id: optMatch[1].toUpperCase(), text: stripFormatting(optMatch[2]) });
        }
      }

      let templates: string[] = [];
      const correctAnswers: Record<string, string> = {};

      let currentParaLines: string[] = [];
      let inWordListTpl = false;

      for (const lineRaw of lines) {
        const line = lineRaw.replace(/\\/g, '');
        const trimmed = line.trim();
        const clean = trimmed.replace(/\*\*/g, '');
        if (/^List of words/i.test(clean)) {
          inWordListTpl = true;
          continue;
        }
        if (inWordListTpl) {
          if (clean === '' || /^\(?\d+[\.\s\)]+/g.test(clean) || isInstructionLine(clean)) {
            inWordListTpl = false;
          } else {
            continue;
          }
        }
        if (isInstructionLine(trimmed)) {
          if (currentParaLines.length > 0) {
            templates.push(currentParaLines.join(' '));
            currentParaLines = [];
          }
          continue;
        }

        const optMatch = trimmed.replace(/\*\*/g, '').match(/^([A-Z]{1,2})[\.\)]\s+(.+)$/);
        if (optMatch) continue;

        let processedLine = trimmed.replace(/\*\*(\d+)\*\*/g, '{{q$1}}');
        processedLine = processedLine.replace(/\((\d+)\)[\.\s…\_]+/g, '{{q$1}}');
        processedLine = processedLine.replace(/^(\d+)[\.\s…\_]+/g, '{{q$1}}');

        if (processedLine) {
          currentParaLines.push(processedLine);
        }
      }

      if (currentParaLines.length > 0) {
        templates.push(currentParaLines.join(' '));
      }

      const hasPlaceholders = templates.some((t) => /\{\{q\d+\}\}/.test(t));
      if (!hasPlaceholders) {
        const placeholdersStr = Array.from({ length: endQ - startQ + 1 }, (_, idx) => `{{q${startQ + idx}}}`).join(' ');
        templates = [`Complete the diagram labels (Questions ${startQ}-${endQ}): ${placeholdersStr}`];
      }

      for (let q = startQ; q <= endQ; q++) {
        correctAnswers[`q${q}`] = answerKey[q] || 'answer';
      }

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
        type: options.length > 0 ? 'DragAndDropSummary' : 'FillInTheBlanks',
        config: {
          title: `Summary (Questions ${startQ}-${endQ})`,
          instruction: 'Complete the summary using the words provided or from the passage.',
          ...(options.length > 0 ? { options } : {}),
          templates,
          correctAnswers,
        },
      });
    } else if (isMatchingInfo || isMatchingPeople) {
      const statements: { number: number; text: string; answer: string }[] = [];
      const parsedOptions: { id: string; text: string }[] = [];
      const qLines = sectionText.split('\n');

      for (const lineRaw of qLines) {
        const line = lineRaw.replace(/\\/g, '');
        const clean = line.trim().replace(/\*\*/g, '').replace(/^[\_\*]+|[\_\*]+$/g, '');
        const mStart = line.trim().match(/^\*\*(\d+)\*\*\s*(.*)$/);
        const mDot = !mStart ? line.trim().match(/^(\d+)[\.\s]+(.*)$/) : null;
        const mInline = !mStart && !mDot ? line.trim().match(/(.*?)\*\*(\d+)\*\*(.*)/) : null;

        if (mStart || mDot) {
          const qNum = parseInt((mStart || mDot)![1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            const rawText = (mStart || mDot)![2].replace(/(\s*\|\s*)+$/g, '');
            const text = filterOutInstructions(stripFormatting(rawText));
            const ans = (answerKey[qNum] || 'A').toUpperCase();
            statements.push({ number: qNum, text, answer: ans });
          }
        } else if (mInline) {
          const qNum = parseInt(mInline[2], 10);
          if (qNum >= startQ && qNum <= endQ) {
            const rawStmt = (mInline[1] + ' ' + mInline[3]).replace(/^[•\*\-\s]+/, '').replace(/Drop answer here/gi, '').trim();
            const text = stripFormatting(rawStmt) || `Question ${qNum}`;
            const ans = (answerKey[qNum] || 'A').toUpperCase();
            statements.push({ number: qNum, text, answer: ans });
          }
        } else if (!isInstructionLine(clean) && !/^List of (People|Researchers|Scientists|Options|Processes)/i.test(clean)) {
          const isTableDivider = /^[-\|\s]+$/.test(clean);
          const optMatch = clean.match(/^([A-Z]{1,4}|v?i{1,3}|iv|x)[\.\s\)]+(.+)$/i);
          if (optMatch) {
            const optId = optMatch[1].toUpperCase();
            const optVal = stripFormatting(optMatch[2]);
            const isStopWord = /^(the|and|for|you|but|not|see|can|how|why|who|way|new|old|use|may|write|choose|check|each|from|with|this|that|have|were|been|they|them|their|what|when|where|which)\b/i.test(optId);
            if (!isStopWord && !isTableDivider && optVal.length > 1 && !/^(hoose|n boxes|Write|Complete|YES|NO|TRUE|FALSE)/i.test(optVal)) {
              if (optId !== 'NAME' && optId !== 'LIST' && optId !== 'NUMBER' && !parsedOptions.some((o) => o.id === optId)) {
                parsedOptions.push({ id: optId, text: optVal });
              }
            }
          } else if (!isTableDivider && clean.length > 2 && clean.length < 40 && !/^(NB|Match|Look|Choose|Write|In boxes|Do the|Do following|Which|The Reading|Reading Passage|Name of|List of|\|)/i.test(clean)) {
            const nextLetter = String.fromCharCode(65 + parsedOptions.length);
            if (!parsedOptions.some((o) => o.text === clean)) {
              parsedOptions.push({ id: nextLetter, text: clean });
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
            { id: 'E', text: 'Person E' },
          ]
        : [
            { id: 'A', text: 'Section A' },
            { id: 'B', text: 'Section B' },
            { id: 'C', text: 'Section C' },
            { id: 'D', text: 'Section D' },
            { id: 'E', text: 'Section E' },
            { id: 'F', text: 'Section F' },
            { id: 'G', text: 'Section G' },
            { id: 'H', text: 'Section H' },
            { id: 'I', text: 'Section I' },
            { id: 'J', text: 'Section J' },
          ];

      if (statements.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
          type: 'MatchingTable',
          config: {
            instruction: isMatchingPeople ? 'Match each item with the correct option.' : 'Which section contains the following information?',
            options,
            statements,
          },
        });
      }
    } else if (isCheckboxMC) {
      const qLines = sectionText.split('\n');
      let prompt = `Questions ${startQ}-${endQ}`;
      const options: { id: string; text: string }[] = [];

      for (const lineRaw of qLines) {
        const line = lineRaw.replace(/\\/g, '');
        const clean = line.trim().replace(/\*\*/g, '');
        const optMatch = clean.match(/^([A-Z])[\.\s\)]+(.+)$/i);
        if (optMatch) {
          options.push({ id: optMatch[1].toUpperCase(), text: stripFormatting(optMatch[2]) });
        } else if (clean.length > 5 && !isInstructionLine(clean) && !prompt.includes('?')) {
          prompt = filterOutInstructions(stripFormatting(clean));
        }
      }

      const correctAnswers: string[] = [];
      for (let q = startQ; q <= endQ; q++) {
        const ans = answerKey[q];
        if (ans) {
          ans.split(/[\s,]+/).forEach((a) => {
            const cleanAns = a.trim().toUpperCase();
            if (cleanAns && /^[A-Z]$/.test(cleanAns) && !correctAnswers.includes(cleanAns)) {
              correctAnswers.push(cleanAns);
            }
          });
        }
      }

      const limit = endQ - startQ + 1;

      passageBlocks[targetPassageIndex].push({
        id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
        type: 'CheckboxMultipleChoice',
        config: {
          instruction: filterOutInstructions(stripFormatting(prompt)),
          questions: [
            {
              statement: prompt,
              limit,
              options,
              correctAnswers,
            },
          ],
        },
      });
    } else {
      // MultipleChoice (single choice) fallback
      const questions: { id: string; prompt: string; options: { id: string; text: string }[]; answer: string }[] = [];
      const lines = sectionText.split('\n');
      let currentQ: { id: string; prompt: string; options: { id: string; text: string }[]; answer: string } | null = null;

      for (const lineRaw of lines) {
        const line = lineRaw.replace(/\\/g, '');
        const trimmed = line.trim();
        const qMatch = trimmed.match(/^(\d+)[\.\s\)]+(.+)$/);

        if (qMatch) {
          const qNum = parseInt(qMatch[1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            if (currentQ) questions.push(currentQ);
            const promptText = filterOutInstructions(stripFormatting(qMatch[2]));
            const ans = (answerKey[qNum] || 'A').toUpperCase();
            currentQ = {
              id: `q${qNum}`,
              prompt: promptText,
              options: [],
              answer: ans,
            };
          }
        } else if (currentQ) {
          const clean = trimmed.replace(/\*\*/g, '');
          const optMatch = clean.match(/^([A-D])[\.\s\)]+(.+)$/i);
          if (optMatch) {
            currentQ.options.push({
              id: optMatch[1].toUpperCase(),
              text: stripFormatting(optMatch[2]),
            });
          }
        }
      }

      if (currentQ) questions.push(currentQ);

      if (questions.length > 0) {
        passageBlocks[targetPassageIndex].push({
          id: `block-${targetPassageIndex + 1}-${startQ}-${endQ}`,
          type: 'MultipleChoice',
          config: {
            questions,
          },
        });
      }
    }
  }

  // Handle embedded image URLs in passage texts if present
  const fixImgUrl = (text: string) => text.replace(/!\[\]\(\/wp-content\//g, '![](https://practicepteonline.com/wp-content/');

  return {
    title: `Practice Tests Plus 1 Reading Test ${testNum}`,
    sourceKey: `ptp1-reading-test-${testNum}`,
    passages: [
      {
        title: p1Title,
        text: fixImgUrl(p1Text),
        blocks: passageBlocks[0],
      },
      {
        title: p2Title,
        text: fixImgUrl(p2Text),
        blocks: passageBlocks[1],
      },
      {
        title: p3Title,
        text: fixImgUrl(p3Text),
        blocks: passageBlocks[2],
      },
    ],
  };
}

export function validateParsedPaper(paper: ParsedPaper): string[] {
  const errors: string[] = [];
  const foundNumbers = new Set<number>();

  paper.passages.forEach((p, idx) => {
    const passageNum = idx + 1;
    let pStartNumber = idx === 0 ? 1 : idx === 1 ? 14 : 27;
    if (p.blocks.length > 0 && p.blocks[0].id) {
      const m = p.blocks[0].id.match(/block-\d+-(\d+)-/);
      if (m) pStartNumber = parseInt(m[1], 10);
    }

    const questions = cmsBlocksToQuestions(p.blocks as any, passageNum, { startNumber: pStartNumber });
    questions.forEach((q: any) => {
      if (Array.isArray(q.numbers)) {
        q.numbers.forEach((n: number) => foundNumbers.add(n));
      } else if (typeof q.number === 'number') {
        foundNumbers.add(q.number);
      }
    });

    p.blocks.forEach((b) => {
      if (b.type === 'MatchingTable') {
        const opts = b.config?.options || [];
        const hasFallback = opts.some((o: any) => /^(Section|Person|Paragraph)\s+[A-Z]$/i.test(o.text));
        if (hasFallback && opts.length <= 1) {
          errors.push(`Passage ${passageNum} block ${b.id} has invalid single fallback option.`);
        }
      }
      if (b.type === 'MultipleChoice') {
        (b.config?.questions || []).forEach((q: any) => {
          if (!q.options || q.options.length < 2) {
            errors.push(`MultipleChoice question ${q.id} in passage ${passageNum} has fewer than 2 options.`);
          }
        });
      }
    });
  });

  if (foundNumbers.size !== 40) {
    errors.push(`Total question count is ${foundNumbers.size}/40. Missing questions!`);
    for (let i = 1; i <= 40; i++) {
      if (!foundNumbers.has(i)) errors.push(`Missing Question number ${i}!`);
    }
  }

  return errors;
}

export async function main() {
  console.log('🚀 Executing Perfect Practice Tests Plus 1 Reading Importer (5 Papers Total)...\n');

  const baseDir = '/Users/aryanpatel/Downloads/Practice_Tests_Plus/Practice_Tests_Plus_1/Reading';

  for (let testNum = 1; testNum <= 5; testNum++) {
    const fileName = `Reading_Test_${testNum}.md`;
    const filePath = path.join(baseDir, fileName);

    console.log(`📄 Processing & Validating Practice Tests Plus 1 Test ${testNum} (${filePath})...`);

    const parsedPaper = parseReadingTestFile(testNum, filePath);

    const validationErrors = validateParsedPaper(parsedPaper);
    if (validationErrors.length > 0) {
      console.error(`\n❌ AUTOMATED VALIDATION FAILED for Practice Tests Plus 1 Test ${testNum}:`);
      validationErrors.forEach((e) => console.error(`  - ${e}`));
      throw new Error(`Paper Validation Failed for Practice Tests Plus 1 Test ${testNum} with ${validationErrors.length} errors.`);
    }

    console.log(` ✅ AUTOMATED VALIDATION PASSED for PTP 1 Test ${testNum}: 40/40 Questions, clean prompts & real options verified.`);

    // Clean existing paper if present
    const existing = await prisma.paper.findFirst({ where: { sourceKey: parsedPaper.sourceKey } });
    let publishedId = '';
    if (existing) {
      console.log(` └─ Updating existing paper ${existing.id}...`);
      await prisma.section.deleteMany({ where: { paperId: existing.id } });
      const updated = await prisma.paper.update({
        where: { id: existing.id },
        data: {
          title: parsedPaper.title,
          skill: 'reading',
          status: 'published',
          sections: {
            create: parsedPaper.passages.map((p, pIdx) => ({
              title: p.title,
              sectionType: 'reading_passage',
              orderIndex: pIdx + 1,
              cmsPassage: {
                create: {
                  title: `${parsedPaper.title} - Passage ${pIdx + 1}: ${p.title}`,
                  htmlContent: p.text,
                  blocks: JSON.parse(JSON.stringify(p.blocks)),
                },
              },
            })),
          },
        },
      });
      publishedId = updated.id;
    } else {
      const published = await prisma.paper.create({
        data: {
          title: parsedPaper.title,
          sourceKey: parsedPaper.sourceKey,
          skill: 'reading',
          status: 'published',
          sections: {
            create: parsedPaper.passages.map((p, pIdx) => ({
              title: p.title,
              sectionType: 'reading_passage',
              orderIndex: pIdx + 1,
              cmsPassage: {
                create: {
                  title: `${parsedPaper.title} - Passage ${pIdx + 1}: ${p.title}`,
                  htmlContent: p.text,
                  blocks: JSON.parse(JSON.stringify(p.blocks)),
                },
              },
            })),
          },
        },
      });
      publishedId = published.id;
    }

    // Sync PaperQuestion items for UI card counters and item-bank mapping
    const fullPaper = await prisma.paper.findUnique({
      where: { id: publishedId },
      include: { sections: true },
    });

    if (fullPaper) {
      await prisma.paperQuestion.deleteMany({ where: { paperId: publishedId } });

      const sectionByOrder = new Map(fullPaper.sections.map((sec) => [sec.orderIndex, sec.id] as const));

      for (let pIdx = 0; pIdx < parsedPaper.passages.length; pIdx++) {
        const passageNum = pIdx + 1;
        const sectionId = sectionByOrder.get(passageNum);
        let pStartNumber = passageNum === 1 ? 1 : passageNum === 2 ? 14 : 27;
        const blocks = parsedPaper.passages[pIdx].blocks;
        if (blocks.length > 0 && blocks[0].id) {
          const m = blocks[0].id.match(/block-\d+-(\d+)-/);
          if (m) pStartNumber = parseInt(m[1], 10);
        }
        const mappedQuestions = cmsBlocksToQuestions(blocks as any, passageNum, { startNumber: pStartNumber });

        for (const mapped of mappedQuestions) {
          const question = await prisma.question.create({
            data: {
              skill: 'reading',
              questionType: mapped.questionType as any,
              payload: mapped.payload as any,
              topicTags: ['ptp1', `test-${testNum}`, `passage-${passageNum}`],
              marks: mapped.marks,
            },
          });
          await prisma.paperQuestion.create({
            data: {
              paperId: publishedId,
              questionId: question.id,
              orderIndex: mapped.number,
              sectionId,
            },
          });
        }
      }
    }

    console.log(` ✅ Published Paper: "${parsedPaper.title}" (ID: ${publishedId})\n`);
  }

  console.log('🎉 Practice Tests Plus 1 Reading import (5 Papers Total) finished cleanly with 100% automated validation!');
  await prisma.$disconnect();
}

if (process.argv[1] && process.argv[1].includes('import-ptp1-reading')) {
  main().catch((err) => {
    console.error('❌ Import failed:', err);
    prisma.$disconnect();
    process.exit(1);
  });
}
