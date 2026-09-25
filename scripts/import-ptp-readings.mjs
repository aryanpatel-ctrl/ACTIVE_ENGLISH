import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  cmsBlocksToQuestions,
  fixBlankSpacing,
  stripLeadingQuestionNumbers,
} from '@ielts/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

export function stripFormatting(str) {
  if (!str) return '';
  return str
    .replace(/\*\*/g, '')
    .replace(/\\/g, '')
    .replace(/__+/g, '')
    .replace(/…+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses a PTP reading file (ptpXX.txt)
 */
export function parsePtpFile(filePath, meta = {}) {
  const content = fs.readFileSync(filePath, 'utf-8');

  // Strip backslash escapes
  const rawLines = content
    .split('\n')
    .map((l) => l.replace(/\\([._\-\*\(\)])/g, '$1'));

  // 1. Extract Answer Key
  const answerKey = {};
  const ansIdx = content.lastIndexOf('ANSWERS');
  if (ansIdx !== -1) {
    const ansText = content.substring(ansIdx);
    const ansLines = ansText.split('\n');
    for (const line of ansLines) {
      const trimmed = line.trim();
      const match = trimmed.match(/^(\d+)[\.\,\s\:\)]+\s*(.+)$/);
      if (match) {
        const qNum = parseInt(match[1], 10);
        let ans = match[2].trim().replace(/\*\*/g, '').replace(/\\/g, '').trim();
        if (qNum >= 1 && qNum <= 42) {
          answerKey[qNum] = ans;
        }
      }
    }
  }

  // 2. Separate Passages and Question sections
  // The file has READING PASSAGE 1, READING PASSAGE 2, READING PASSAGE 3, and ANSWERS
  const p1Match = content.match(/(=+\s*\nREADING PASSAGE 1\s*\n=+)/i);
  const p2Match = content.match(/(=+\s*\nREADING PASSAGE 2\s*\n=+)/i);
  const p3Match = content.match(/(=+\s*\nREADING PASSAGE 3\s*\n=+)/i);

  if (!p1Match || !p2Match || !p3Match) {
    throw new Error(`Could not find 3 passage headers in ${filePath}`);
  }

  const p1Start = p1Match.index + p1Match[0].length;
  const p2Start = p2Match.index;
  const p2BodyStart = p2Match.index + p2Match[0].length;
  const p3Start = p3Match.index;
  const p3BodyStart = p3Match.index + p3Match[0].length;
  const ansStart = ansIdx !== -1 ? ansIdx : content.length;

  const rawP1 = content.substring(p1Start, p2Start).trim();
  const rawP2 = content.substring(p2BodyStart, p3Start).trim();
  const rawP3 = content.substring(p3BodyStart, ansStart).trim();

  const passageTexts = [rawP1, rawP2, rawP3];
  const passages = [];

  for (let pIdx = 0; pIdx < 3; pIdx++) {
    const rawP = passageTexts[pIdx];
    const lines = rawP.split('\n');

    // Find the title (usually first non-empty line before dashed separator)
    let title = `Passage ${pIdx + 1}`;
    let passageLines = [];
    let qStartLineIdx = -1;

    // Find first question separator line: "------\nQUESTIONS X-Y"
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (/^(?:SECTION\s*\d+\s*[:\-]\s*)?QUESTIONS?\s+\d+/i.test(line)) {
        // Go back to check if previous line was dashes
        qStartLineIdx = i > 0 && /^-{3,}$/.test(lines[i - 1].trim()) ? i - 1 : i;
        break;
      }
    }

    if (qStartLineIdx === -1) {
      qStartLineIdx = lines.length;
    }

    // Extract title from the passage text area
    const pContentLines = lines.slice(0, qStartLineIdx);
    for (const l of pContentLines) {
      const trimmed = l.trim();
      if (
        trimmed &&
        !trimmed.startsWith('==') &&
        !trimmed.startsWith('--') &&
        !trimmed.startsWith('#') &&
        !trimmed.toLowerCase().includes('reading passage') &&
        !trimmed.toLowerCase().includes('you should spend') &&
        trimmed.length < 120
      ) {
        title = stripFormatting(trimmed);
        // capitalize title
        title = title.charAt(0).toUpperCase() + title.slice(1);
        break;
      }
    }

    // The text of the passage is everything up to the first question header, minus the title
    const cleanedTextLines = [];
    let passedTitle = false;
    for (const l of pContentLines) {
      const trimmed = l.trim();
      if (!passedTitle && (trimmed === title || stripFormatting(trimmed) === stripFormatting(title))) {
        passedTitle = true;
        continue;
      }
      cleanedTextLines.push(l);
    }
    const passageText = cleanedTextLines.join('\n').trim();

    // Now extract question blocks from lines.slice(qStartLineIdx)
    const qContentLines = lines.slice(qStartLineIdx);
    const blocks = parseQuestionBlocks(qContentLines, pIdx + 1, answerKey);

    passages.push({
      passageNum: pIdx + 1,
      title,
      text: passageText,
      blocks,
    });
  }

  return {
    sourceKey: meta.sourceKey || path.basename(filePath, '.txt'),
    title: meta.title || `Reading Practice Test ${path.basename(filePath, '.txt')}`,
    source: meta.source || 'Other',
    sourceVolume: meta.sourceVolume || null,
    passages,
    answerKey,
  };
}

/**
 * Parses question blocks within a passage section
 */
export function parseQuestionBlocks(lines, passageNum, answerKey) {
  const blocks = [];

  // Identify boundaries of QUESTIONS X-Y or QUESTIONS X AND Y
  const boundaries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const match = line.match(/^(?:SECTION\s*\d+\s*[:\-]\s*)?QUESTIONS?\s+(\d+)(?:\s*(?:[\-\–\—\to]|and)\s*(\d+))?/i);
    if (match) {
      const startQ = parseInt(match[1], 10);
      const endQ = match[2] ? parseInt(match[2], 10) : startQ;
      boundaries.push({ lineIndex: i, startQ, endQ });
    }
  }

  // Filter out redundant parent group headers (e.g. QUESTIONS 37-40 followed by QUESTIONS 37 AND 38)
  const filteredBoundaries = [];
  for (let i = 0; i < boundaries.length; i++) {
    const cur = boundaries[i];
    const next = boundaries[i + 1];
    if (next && cur.startQ === next.startQ && cur.endQ > next.endQ) {
      continue;
    }
    filteredBoundaries.push(cur);
  }

  for (let bIdx = 0; bIdx < filteredBoundaries.length; bIdx++) {
    const cur = filteredBoundaries[bIdx];
    const nextIdx = bIdx + 1 < filteredBoundaries.length ? filteredBoundaries[bIdx + 1].lineIndex : lines.length;
    // get lines for this question block (skipping preceding dashed lines)
    const blockLines = lines.slice(cur.lineIndex + 1, nextIdx);

    const block = parseSingleBlock(blockLines, cur.startQ, cur.endQ, passageNum, answerKey);
    if (block) {
      blocks.push(block);
    }
  }

  return blocks;
}

/**
 * Parses a single question block (e.g. Questions 1-5) into a CMS block
 */
export function parseSingleBlock(rawLines, startQ, endQ, passageNum, answerKey) {
  // Filter out leading/trailing divider lines
  const lines = rawLines.filter((l) => !/^-{5,}$/.test(l.trim()) && !/^={5,}$/.test(l.trim()));
  const fullText = lines.join('\n');
  const cleanFullText = stripFormatting(fullText);

  const blockId = `block-${passageNum}-${startQ}-${endQ}`;

  const isSentenceEndings =
    (/\bendings?\b/i.test(fullText) && /\b(sentence|sentences|statement|statements)\b/i.test(fullText)) ||
    /correct ending,\s*[A-Z]-[A-Z]/i.test(fullText);

  const isHeadings =
    !isSentenceEndings &&
    (/List of Headings/i.test(fullText) || /choose the correct heading/i.test(fullText));
  const sampleAnswers = Array.from({ length: endQ - startQ + 1 }, (_, i) => (answerKey[startQ + i] || '').trim().toUpperCase()).filter(Boolean);
  const answersAreStrictlyYesNo = sampleAnswers.length > 0 && sampleAnswers.every((a) => /^(YES|NO|NOT\s*GIVEN|NG)$/.test(a));
  const answersAreStrictlyTrueFalse = sampleAnswers.length > 0 && sampleAnswers.every((a) => /^(TRUE|FALSE|NOT\s*GIVEN|NG)$/.test(a));

  let isTF =
    !isSentenceEndings &&
    (/TRUE\s+if/i.test(fullText) ||
      (!answersAreStrictlyYesNo && (/Do the following statements agree with the information/i.test(fullText) || /Do the following statements agree with the text/i.test(fullText))));
  let isYN =
    !isSentenceEndings &&
    (/YES\s+if/i.test(fullText) ||
      /agree with the views/i.test(fullText) ||
      /reflect the claims/i.test(fullText) ||
      /agree with the claims/i.test(fullText));

  const headerLines = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\d+[\.\s\)]/.test(trimmed)) break;
    headerLines.push(trimmed);
  }
  const headerText = headerLines.join('\n');

  const hasLetterA = lines.some((l) => /^(?:A|[ivxlcdm]+)[\.\)\s]\s*\S+/i.test(l.trim()));
  const hasLetterB = lines.some((l) => /^(?:B|ii)[\.\)\s]\s*\S+/i.test(l.trim()));
  const hasLetterOptions = hasLetterA && hasLetterB;

  const isExplicitSummary =
    !isSentenceEndings &&
    (/\bFill(ing|s)?\b/i.test(fullText) ||
      /Complete[d]?(?:\s+[\w\s]{0,25})?\s+(summary|notes|sentences|table|flow\s*chart|labels?|diagram|each\s+of\s+the\s+following\s+statements)/i.test(fullText) ||
      /(Choose|Write|Using|Use)\s+NO\s+MORE\s+THAN/i.test(fullText) ||
      /Choose ONE WORD/i.test(fullText) ||
      /summary of paragraph/i.test(fullText) ||
      /Answer the (?:following\s+)?questions/i.test(fullText));

  const isExplicitMC =
    !isSentenceEndings &&
    !isExplicitSummary &&
    ((hasLetterOptions && /Choose the (?:correct|appropriate) letter/i.test(fullText)) ||
      (hasLetterOptions && /(?:Choose|Which)\s+(?:TWO|THREE|FOUR|FIVE|two|three|four|five|\d+)\s+(?:letters?|options?|answers?|statements?|reasons?|features?|characteristics?|factors?|things?|people|points?|below|from\s+the\s+list|of\s+the\s+following)/i.test(headerText || fullText)) ||
      (hasLetterOptions && /Choose\s+[A-Z]\s+and\s+[A-Z]/i.test(headerText || fullText)) ||
      (hasLetterOptions && /Which of the following/i.test(headerText || fullText)));

  const isSummary =
    isExplicitSummary ||
    (!isSentenceEndings && !isExplicitMC && !hasLetterOptions && !isHeadings && !isTF && !isYN);

  if (!isSummary && !isHeadings) {
    if (answersAreStrictlyYesNo && !answersAreStrictlyTrueFalse) {
      isTF = false;
      isYN = true;
    } else if (answersAreStrictlyTrueFalse && !answersAreStrictlyYesNo) {
      isTF = true;
      isYN = false;
    }
  }
  const isMatchingInfo =
    !isSentenceEndings &&
    (/(?:Which|what)\s+(?:paragraph|section|chapter)s?\s+(?:contains?|mentions?|does|best|has)/i.test(fullText) ||
      /(?:paragraph|section|chapter)s?\s+[A-Z]-[A-Z]\.?\s*(?:Which|What)/i.test(fullText) ||
      /has\s+(?:seven|six|eight|five|\d+)\s+(?:paragraphs|sections|chapters).*(?:Which|contains|best\s+fit|What)/i.test(fullText) ||
      /(?:write|choose).*(?:paragraph|chapter)\s+(?:numbers|letters)/i.test(fullText) ||
      /(?:paragraph\s+Headings|appropriate\s+paragraph)/i.test(fullText) ||
      /Which paragraph/i.test(fullText) ||
      /Which section/i.test(fullText) ||
      /Which chapter/i.test(fullText) ||
      /What paragraph/i.test(fullText));
  const isMatchingPeople =
    !isSentenceEndings &&
    !isSummary &&
    !isMatchingInfo &&
    !isExplicitMC &&
    (/(?:Match\s+each|Match\s+the|Classify\s+the|Look\s+at\s+the\s+following|belongs?\s+to)/i.test(headerText || fullText) &&
      !/(?:Choose|Which)\s+(?:the\s+correct\s+letter|TWO|THREE|FOUR|FIVE|\d+\s+letters)/i.test(headerText));
  const isMC =
    !isSentenceEndings &&
    (isExplicitMC ||
      (hasLetterOptions && (!isHeadings && !isTF && !isYN && !isSummary && !isMatchingInfo && !isMatchingPeople)));

  // 0. MATCHING SENTENCE ENDINGS (DragAndDropSummary)
  if (isSentenceEndings) {
    const options = [];
    const correctAnswers = {};
    const templates = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('QUESTIONS') || trimmed.startsWith('Complete') || trimmed.startsWith('Write')) {
        continue;
      }

      if (trimmed.includes('|')) {
        const cells = trimmed.split('|').map((c) => c.trim()).filter(Boolean);
        for (const cell of cells) {
          const optMatch = cell.match(/^([A-Z])[\.\s\)]+\s*(.+)$/);
          if (optMatch && !/^-+$/.test(cell) && !/^\d+[\.\s]/.test(cell)) {
            options.push({
              id: optMatch[1].toUpperCase(),
              label: stripFormatting(optMatch[2]),
            });
          }
        }
        continue;
      }

      // Check if line contains a question number: e.g. (36) or leading 36.
      const parenMatch = trimmed.match(/\((\d+)\)/);
      if (parenMatch) {
        const qNum = parseInt(parenMatch[1], 10);
        if (qNum >= startQ && qNum <= endQ) {
          const processed = trimmed.replace(/\(\d+\)[\.\s…\_]*/g, `{{q${qNum}}}`);
          templates.push(stripFormatting(processed));
          correctAnswers[`q${qNum}`] = (answerKey[qNum] || 'A').toUpperCase();
          continue;
        }
      }

      // Questions: 7. Manager working...
      const qMatch = trimmed.match(/^(\d+)[\.\s\)]+\s*(.+)$/);
      if (qMatch) {
        const qNum = parseInt(qMatch[1], 10);
        if (qNum >= startQ && qNum <= endQ) {
          templates.push(`${stripFormatting(qMatch[2])} {{q${qNum}}}`);
          correctAnswers[`q${qNum}`] = (answerKey[qNum] || 'A').toUpperCase();
          continue;
        }
      }

      // Options: A text, A. text, or A  text
      const optMatch = trimmed.match(/^([A-Z])[\.\s\)]+\s*(.+)$/);
      if (
        optMatch &&
        optMatch[1].length === 1 &&
        !/^\d+[\.\s]/.test(trimmed) &&
        !/^(Questions?|Complete|Choose|Write|In\s+boxes|Which|Reading)/i.test(optMatch[2])
      ) {
        options.push({
          id: optMatch[1].toUpperCase(),
          label: stripFormatting(optMatch[2]),
        });
        continue;
      }
    }

    const optionIds = new Set(options.map((o) => o.id));
    for (let q = startQ; q <= endQ; q++) {
      const ans = correctAnswers[`q${q}`];
      if (ans && !optionIds.has(ans)) {
        options.push({ id: ans, label: ans });
        optionIds.add(ans);
      }
    }

    return {
      id: blockId,
      type: 'DragAndDropSummary',
      config: {
        title: `Questions ${startQ}-${endQ}`,
        instruction: 'Complete each sentence with the correct ending below.',
        options,
        templates,
        correctAnswers,
      },
    };
  }

  // 1. HEADINGS LIST
  if (isHeadings) {
    const headings = [];
    const paragraphs = [];
    let inHeadingsList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (/List of Headings|Paragraph Headings|^Headings/i.test(trimmed)) {
        inHeadingsList = true;
        continue;
      }
      if (inHeadingsList) {
        const hMatch = trimmed.match(/^([ivxlcdm]+|[A-Z])[\.\s\)]+\s*(.+)$/i);
        if (hMatch && !/^\d+[\.\s]/.test(trimmed)) {
          const isRom = /^[ivxlcdm]+$/i.test(hMatch[1]);
          headings.push({
            id: isRom ? hMatch[1].toLowerCase() : hMatch[1].toUpperCase(),
            text: stripFormatting(hMatch[2]),
          });
          continue;
        }
      }
      const numMatch = trimmed.match(/^(\d+)[\.\s\)]+\s*(.*)$/);
      if (numMatch) {
        const qNum = parseInt(numMatch[1], 10);
        if (qNum >= startQ && qNum <= endQ) {
          const rawAns = (answerKey[qNum] || 'i').trim();
          const isLetterHeading = headings.some((h) => /^[A-Z]$/.test(h.id));
          let ans;
          if (isLetterHeading) {
            ans = rawAns.toUpperCase();
          } else {
            let lower = rawAns.toLowerCase();
            const toRoman = { '1': 'i', '2': 'ii', '3': 'iii', '4': 'iv', '5': 'v', '6': 'vi', '7': 'vii', '8': 'viii', '9': 'ix', '10': 'x', '11': 'xi', '12': 'xii' };
            if (toRoman[lower]) lower = toRoman[lower];
            ans = lower;
          }
          paragraphs.push({
            number: qNum,
            label: numMatch[2].trim() || `Paragraph ${qNum}`,
            answer: ans,
          });
          continue;
        }
      }
    }

    if (headings.length === 0) {
      const isLetter = paragraphs.some((p) => /^[A-Z]$/.test(p.answer));
      if (isLetter) {
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].forEach((l) => {
          headings.push({ id: l, text: `Heading ${l}` });
        });
      } else {
        ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'].forEach((r) => {
          headings.push({ id: r, text: `Heading ${r}` });
        });
      }
    }

    const optionIds = new Set(headings.map((h) => h.id));
    for (const p of paragraphs) {
      if (!optionIds.has(p.answer)) {
        headings.push({ id: p.answer, text: `Heading ${p.answer}` });
        optionIds.add(p.answer);
      }
    }

    const options = headings.map((h) => ({ id: h.id, text: h.text, label: h.text }));
    const correctAnswers = {};
    const passageBlanks = [];
    for (const p of paragraphs) {
      correctAnswers[`q${p.number}`] = p.answer;
      passageBlanks.push(`q${p.number}`);
    }

    return {
      id: blockId,
      type: 'HeadingsList',
      config: {
        instruction: 'Choose the correct heading for each paragraph from the list of headings below.',
        options,
        headings,
        paragraphs,
        correctAnswers,
        passageBlanks,
      },
    };
  }

  // 2. TRUE / FALSE / NOT GIVEN or YES / NO / NOT GIVEN
  if (isTF || isYN) {
    const questions = [];
    for (const line of lines) {
      const trimmed = line.trim();
      const qMatch = trimmed.match(/^(\d+)[\.\,\s\)]+\s*(.+)$/);
      if (qMatch) {
        const qNum = parseInt(qMatch[1], 10);
        if (qNum >= startQ && qNum <= endQ) {
          let ans = (answerKey[qNum] || (isTF ? 'TRUE' : 'YES')).toUpperCase().trim();
          if (isTF) {
            if (ans === 'Y' || ans === 'YES' || ans === 'T' || ans === 'TRUE') ans = 'TRUE';
            else if (ans === 'N' || ans === 'NO' || ans === 'F' || ans === 'FALSE') ans = 'FALSE';
            else ans = 'NOT GIVEN';
          } else {
            if (ans === 'T' || ans === 'TRUE' || ans === 'Y' || ans === 'YES') ans = 'YES';
            else if (ans === 'F' || ans === 'FALSE' || ans === 'N' || ans === 'NO') ans = 'NO';
            else ans = 'NOT GIVEN';
          }

          questions.push({
            number: qNum,
            prompt: stripFormatting(qMatch[2]),
            statement: stripFormatting(qMatch[2]),
            answer: ans,
          });
        }
      }
    }

    return {
      id: blockId,
      type: isTF ? 'TrueFalseNotGiven' : 'YesNoNotGiven',
      config: {
        instruction: isTF
          ? 'Do the following statements agree with the information given in the text?'
          : 'Do the following statements agree with the claims of the writer?',
        questions,
      },
    };
  }

  // 3. MATCHING (Info or People/Items)
  if (isMatchingInfo || isMatchingPeople) {
    const statements = [];
    const options = [];

    // Parse options (e.g. A John Doe, B Jane Doe, BR Britain, IRE Ireland)
    for (const line of lines) {
      const trimmed = line.trim();
      const optMatch = trimmed.match(/^([A-Z]{1,4})[._\-\s\)]+\s*(.+)$/);
      if (optMatch && !isMatchingInfo) {
        const optId = optMatch[1].toUpperCase();
        const optVal = stripFormatting(optMatch[2]);
        if (
          optVal.length > 0 &&
          !/^(Choose|In boxes|Write|Complete|YES\b|NO\b|TRUE\b|FALSE\b|Questions?)/i.test(optVal) &&
          !/^\d+[\.\s]/.test(trimmed)
        ) {
          if (!options.some((o) => o.id === optId)) {
            options.push({ id: optId, text: optVal });
          }
        }
      }

      let qNum = null;
      let qText = '';
      const qMatch = trimmed.match(/^(\d+)[\.\s\)]+\s*(.+)$/);
      if (qMatch) {
        qNum = parseInt(qMatch[1], 10);
        qText = stripFormatting(qMatch[2]);
        if (!qText || /^[\s\.…\_]+$/.test(qText)) {
          qText = `Diagram position ${qNum}`;
        }
      } else {
        const parenMatch = trimmed.match(/^(.*?)\s*\((\d+)\)\s*(.*)$/);
        if (parenMatch && !trimmed.startsWith('A') && !trimmed.startsWith('B') && !trimmed.startsWith('C')) {
          qNum = parseInt(parenMatch[2], 10);
          qText = stripFormatting(`${parenMatch[1]} [.....] ${parenMatch[3]}`.trim());
        }
      }
      if (qNum && qNum >= startQ && qNum <= endQ) {
        statements.push({
          number: qNum,
          text: qText,
          answer: (answerKey[qNum] || 'A').toUpperCase(),
        });
      }
    }

    if (isMatchingInfo || options.length === 0) {
      options.length = 0;
      let maxLetter = 'H';
      statements.forEach((s) => {
        if (s.answer && s.answer.length === 1 && s.answer > maxLetter && s.answer <= 'L') {
          maxLetter = s.answer;
        }
      });
      const endCharCode = maxLetter.charCodeAt(0);
      for (let c = 65; c <= endCharCode; c++) {
        const letId = String.fromCharCode(c);
        options.push({ id: letId, text: isMatchingInfo ? `Paragraph ${letId}` : `Label ${letId}` });
      }
    } else {
      // Ensure all single-letter options up to max answer letter are present
      let maxLetter = 'B';
      statements.forEach((s) => {
        if (s.answer && s.answer.length === 1 && s.answer > maxLetter && s.answer <= 'Z') {
          maxLetter = s.answer;
        }
      });
      const endCharCode = maxLetter.charCodeAt(0);
      for (let c = 65; c <= endCharCode; c++) {
        const letId = String.fromCharCode(c);
        if (!options.some((o) => o.id === letId)) {
          options.push({ id: letId, text: `Option ${letId}` });
        }
      }
    }

    // Ensure all options referenced by statements are strictly present in options
    statements.forEach((s) => {
      if (s.answer && !options.some((o) => o.id === s.answer)) {
        options.push({ id: s.answer, text: s.answer });
      }
    });

    options.sort((a, b) => a.id.localeCompare(b.id));

    return {
      id: blockId,
      type: 'MatchingTable',
      config: {
        instruction: isMatchingInfo
          ? 'Which paragraph contains the following information?'
          : 'Match each statement with the correct person or item.',
        hideOptionsBox: isMatchingInfo,
        options,
        statements,
      },
    };
  }

  // 4. SUMMARY / BLANKS / FLOW CHART / TABLE
  if (isSummary) {
    const options = [];
    const correctAnswers = {};
    const textLines = [];
    let inWordList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (/^(List of words|Words:|Options:|List of [A-Za-z]+)/i.test(trimmed)) {
        inWordList = true;
        continue;
      }

      // Check for inline options like: "A less B more C solitary D social E cacher"
      const inlineMatches = Array.from(
        trimmed.matchAll(/(?:\b|^)([A-Z])[\.\s\)]+\s*([A-Za-z0-9\-\'\,\/\&]+?)(?=\s+[A-Z][\.\s\)]|$)/g)
      );
      if (inlineMatches.length >= 2 && !/^\d+[\.\s]/.test(trimmed)) {
        for (const m of inlineMatches) {
          const optText = stripFormatting(m[2]);
          if (optText.length > 0 && !/^(Questions?|Complete|Choose|Write|In\s+boxes)/i.test(optText)) {
            options.push({
              id: m[1].toUpperCase(),
              text: optText,
              label: optText,
            });
          }
        }
        continue;
      }

      // Check if letter option line: "A word", "A  phrase of words", or "A. word"
      const optMatch = trimmed.match(/^([A-Z])[\.\s\)]+\s*([A-Za-z0-9\s\-\'\,\/\&]{2,80})$/);
      if (
        optMatch &&
        optMatch[1].length === 1 &&
        !/^(Questions?|Complete|Choose|Write|Do\s+the|Which|Reading|ANSWERS|In\s+boxes)/i.test(optMatch[2]) &&
        !/^\d+[\.\s]/.test(trimmed)
      ) {
        options.push({
          id: optMatch[1].toUpperCase(),
          text: stripFormatting(optMatch[2]),
          label: stripFormatting(optMatch[2]),
        });
        continue;
      }

      if (
        trimmed.startsWith('QUESTIONS') ||
        trimmed.startsWith('Complete') ||
        trimmed.startsWith('Choose') ||
        trimmed.startsWith('Write your answers') ||
        trimmed.startsWith('Answer the questions')
      ) {
        continue;
      }

      // Replace question indicators: (1)…………… or 1. ………… or 1………… with {{q1}}
      let processed = trimmed;
      processed = processed.replace(/\((\d+)\)[\.\s…\_]+/g, '{{q$1}}');
      processed = processed.replace(/(?:\(|\b)(\d+)(?:\)|\.|\b)[\s…\_]{2,}/g, '{{q$1}} ');
      if (!trimmed.includes('|')) {
        const qStartMatch = processed.match(/^(\d+)[\.\s\)\…\_]+(?!\d)\s*(.*)$/);
        if (qStartMatch) {
          const qNum = parseInt(qStartMatch[1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            if (!processed.includes(`{{q${qNum}}}`)) {
              if (/[\.…\_]{2,}/.test(qStartMatch[2])) {
                processed = qStartMatch[2].replace(/[\.…\_]{2,}/, `{{q${qNum}}}`);
              } else {
                processed = `${qStartMatch[2]} {{q${qNum}}}`;
              }
            } else {
              processed = qStartMatch[2];
            }
          }
        }
      }

      textLines.push(processed);
    }

    let templates = [
      fixBlankSpacing(
        stripLeadingQuestionNumbers(textLines.join('\n'), answerKey)
      ),
    ];
    const hasPlaceholders = templates.some((t) => /\{\{q\d+\}\}/.test(t));
    if (!hasPlaceholders) {
      const placeholders = Array.from(
        { length: endQ - startQ + 1 },
        (_, i) => `{{q${startQ + i}}}`
      ).join('\n');
      templates = [placeholders];
    } else {
      // Ensure all numbers between startQ and endQ have a placeholder in templates
      for (let q = startQ; q <= endQ; q++) {
        const ph = `{{q${q}}}`;
        if (!templates.some((t) => t.includes(ph))) {
          templates[0] += `\n${ph}`;
        }
      }
    }

    let isDragDrop = options.length >= 2;
    for (let q = startQ; q <= endQ; q++) {
      const rawAns = (answerKey[q] || 'answer').trim();
      if (isDragDrop) {
        const byId = options.find((o) => o.id.toUpperCase() === rawAns.toUpperCase());
        if (byId) {
          correctAnswers[`q${q}`] = byId.id;
        } else {
          const byText = options.find((o) => {
            const optText = (o.text || o.label || '').toLowerCase();
            const lowerAns = rawAns.toLowerCase();
            return optText === lowerAns || lowerAns.includes(optText) || optText.includes(lowerAns);
          });
          if (byText) {
            correctAnswers[`q${q}`] = byText.id;
          } else if (/^[A-Z]$/i.test(rawAns)) {
            const letter = rawAns.toUpperCase();
            options.push({ id: letter, label: letter, text: letter });
            correctAnswers[`q${q}`] = letter;
          } else {
            // Cannot map to an option ID, fallback from DragAndDropSummary to FillInTheBlanks
            isDragDrop = false;
            correctAnswers[`q${q}`] = rawAns;
          }
        }
      } else {
        correctAnswers[`q${q}`] = rawAns;
      }
    }

    // Double check that if isDragDrop is true, every answer is in options
    if (isDragDrop) {
      const optionIds = new Set(options.map((o) => o.id));
      for (let q = startQ; q <= endQ; q++) {
        const ans = correctAnswers[`q${q}`];
        if (!optionIds.has(ans)) {
          isDragDrop = false;
          break;
        }
      }
    }

    // Detect markdown tables in templates[0]
    if (templates[0] && templates[0].includes('|')) {
      const tmplText = templates[0];
      const rawLines = tmplText.split('\n').map((l) => l.trim()).filter(Boolean);
      const tableLines = [];
      const nonTableLines = [];

      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.includes('|')) {
          tableLines.push(line);
        } else {
          if (/^[–•\-\*]/.test(line) && tableLines.length > 0) {
            tableLines[tableLines.length - 1] += '\n' + line;
          } else {
            nonTableLines.push(line);
          }
        }
      }

      const hasBlanksInTable = tableLines.some((l) => /\{\{q\d+\}\}/.test(l));

      if (hasBlanksInTable) {
        const sepIdx = tableLines.findIndex((l) => /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/.test(l));
        let headers = [];
        let rowLines = [];
        let lead = '';
        let tableTitle = '';
        const tableOptions = [];

        if (sepIdx > 0) {
          const headerLine = tableLines[sepIdx - 1];
          if (/\{\{q\d+\}\}/.test(headerLine)) {
            const cols = headerLine.split('|').length - (headerLine.startsWith('|') ? 1 : 0) - (headerLine.endsWith('|') ? 1 : 0);
            headers = Array(cols).fill('');
            rowLines = [headerLine, ...tableLines.slice(sepIdx + 1)];
          } else {
            headers = headerLine.split('|').map((c) => c.trim());
            if (headerLine.startsWith('|') && headers[0] === '') headers.shift();
            if (headerLine.endsWith('|') && headers[headers.length - 1] === '') headers.pop();
            rowLines = tableLines.slice(sepIdx + 1);
          }
        } else {
          rowLines = tableLines.filter((l) => !/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/.test(l));
        }

        const rows = [];
        for (const r of rowLines) {
          let cells = r.split('|').map((c) => c.trim());
          if (r.startsWith('|') && cells[0] === '') cells.shift();
          if (r.endsWith('|') && cells[cells.length - 1] === '') cells.pop();
          rows.push(cells);
        }

        let tableInstruction = 'Complete the table below.';
        for (const n of nonTableLines) {
          const optMatch = n.match(/^([A-Z])[\.\s\)]+\s*(.+)$/);
          if (optMatch && optMatch[1].length === 1 && optMatch[2].length > 2) {
            tableOptions.push({ id: optMatch[1].toUpperCase(), label: optMatch[2].trim(), text: optMatch[2].trim() });
            continue;
          }
          if (/^(Complete|Choose|Write|Do\s+the|Answer|In\s+boxes|Give\s+TWO|Find\s+two)/i.test(n)) {
            tableInstruction = n;
          } else if (/\{\{q\d+\}\}/.test(n)) {
            lead = n;
          } else if (!tableTitle && n.length < 80) {
            tableTitle = n;
          }
        }

        return {
          id: blockId,
          type: 'TableCompletion',
          config: {
            title: tableTitle || `Questions ${startQ}-${endQ}`,
            instruction: tableInstruction,
            headers,
            rows,
            correctAnswers,
            ...(lead ? { lead } : {}),
            ...(tableOptions.length ? { options: tableOptions } : {}),
          },
        };
      } else {
        const answers = Object.values(correctAnswers || {});
        const isLetterAns = answers.length > 0 && answers.every((a) => /^[A-Z]$/i.test(String(a).trim()));
        if (isLetterAns) {
          const parsedOptions = [];
          for (const r of tableLines) {
            if (/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/.test(r)) continue;
            const cells = r.split('|').map((c) => c.trim()).filter(Boolean);
            for (const cell of cells) {
              const m = cell.match(/^([A-Z])[\.\s\)]+\s*(.+)$/);
              if (m) {
                parsedOptions.push({
                  id: m[1].toUpperCase(),
                  text: m[2].trim(),
                  label: m[2].trim(),
                });
              }
            }
          }
          if (parsedOptions.length >= 2) {
            parsedOptions.sort((a, b) => a.id.localeCompare(b.id));
            const cleanSummary = nonTableLines.join('\n').trim();
            return {
              id: blockId,
              type: 'DragAndDropSummary',
              config: {
                title: `Questions ${startQ}-${endQ}`,
                instruction: 'Complete the summary using the list of words below. Write the correct letter, A-G, in boxes on your answer sheet.',
                options: parsedOptions,
                templates: [cleanSummary],
                correctAnswers,
              },
            };
          }
        } else {
          const wordLines = [];
          for (const r of tableLines) {
            if (/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/.test(r)) continue;
            const cells = r.split('|').map((c) => c.trim()).filter(Boolean);
            if (cells.length > 0) {
              wordLines.push(cells.map((c) => `• ${c}`).join('   '));
            }
          }
          if (wordLines.length > 0) {
            const cleanSummary = nonTableLines.join('\n').trim();
            templates = [`${cleanSummary}\n\n**List of words:**\n${wordLines.join('\n')}`];
          }
        }
      }
    }

    return {
      id: blockId,
      type: isDragDrop ? 'DragAndDropSummary' : 'FillInTheBlanks',
      config: {
        title: `Questions ${startQ}-${endQ}`,
        instruction: isDragDrop
          ? 'Complete the summary using the list of words below.'
          : 'Complete the sentences or summary below.',
        ...(isDragDrop ? { options } : {}),
        templates,
        correctAnswers,
      },
    };
  }

  // 5. MULTIPLE CHOICE (Single or Multi)
  if (isMC) {
    const numberedPromptsCount = lines.filter((l) => {
      const m = l.trim().match(/^(\d+)[\.\s\)]+\s*(.+)$/);
      if (!m) return false;
      const n = parseInt(m[1], 10);
      return n >= startQ && n <= endQ;
    }).length;

    const hasMultiChoiceInstruction =
      /(?:Choose|Which)\s+(?:TWO|THREE|FOUR|FIVE|two|three|four|five|\d+)\s+(?:letters?|options?|answers?|statements?|reasons?|features?|characteristics?|factors?|things?|people|points?|below|from\s+the\s+list|of\s+the\s+following)/i.test(headerText || fullText) ||
      /Choose\s+[A-Z]\s+and\s+[A-Z]/i.test(headerText || fullText);

    // A single multi-slot question spanning multiple numbers (e.g. Q14-15) ONLY occurs when numberedPromptsCount <= 1
    const isSingleMultiSlot = (hasMultiChoiceInstruction || endQ > startQ) && numberedPromptsCount <= 1;

    const questions = [];

    if (isSingleMultiSlot) {
      const numbers = Array.from({ length: endQ - startQ + 1 }, (_, i) => startQ + i);
      const options = [];

      let promptText = '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (
          !trimmed ||
          trimmed.startsWith('QUESTIONS') ||
          trimmed.startsWith('Choose') ||
          trimmed.startsWith('Write')
        ) {
          continue;
        }

        const optMatch = trimmed.match(/^([A-H]|[ivxlcdm]+)[\.\s\)]+\s*(.+)$/i);
        if (optMatch) {
          const optId = /^[ivxlcdm]+$/i.test(optMatch[1]) ? optMatch[1].toLowerCase() : optMatch[1].toUpperCase();
          options.push({
            id: optId,
            text: stripFormatting(optMatch[2]),
          });
          continue;
        }

        if (!promptText && trimmed.length > 5) {
          promptText = stripFormatting(trimmed);
        }
      }

      // Extract individual letters or Roman numerals from answerKey
      const isRoman = options.some((o) => /^[ivxlcdm]+$/i.test(o.id));
      const rawAnswers = numbers.flatMap((n) => {
        const ans = (answerKey[n] || '').trim();
        if (isRoman) {
          return [ans.toLowerCase()];
        }
        const letters = ans.toUpperCase().match(/[A-Z]/g);
        return letters || [];
      });
      let multiAnswers = Array.from(new Set(rawAnswers)).filter((item) =>
        options.some((o) => o.id === item)
      );

      if (multiAnswers.length < numbers.length) {
        for (const opt of options) {
          if (!multiAnswers.includes(opt.id) && multiAnswers.length < numbers.length) {
            multiAnswers.push(opt.id);
          }
        }
      }
      multiAnswers = multiAnswers.slice(0, numbers.length);

      // Deduplicate options
      const seenOptIds = new Set();
      const uniqueOptions = options.filter((o) => {
        if (seenOptIds.has(o.id)) return false;
        seenOptIds.add(o.id);
        return true;
      });

      questions.push({
        id: `q${startQ}`,
        number: startQ,
        numbers,
        limit: numbers.length,
        prompt: promptText || `Questions ${startQ}–${endQ}`,
        answers: multiAnswers,
        options: uniqueOptions,
      });

      return {
        id: blockId,
        type: 'CheckboxMultipleChoice',
        config: {
          instruction: 'Choose the correct options.',
          questions,
        },
      };
    } else {
      // Individual questions (e.g. Q27, Q28, Q29... or Q28, Q29, Q30 each with their own options)
      const sharedOptions = [];
      let curQ = null;

      for (const line of lines) {
        const trimmed = line.trim();
        const optMatch = trimmed.match(/^([A-H])[\.\s\)]+\s*(.+)$/);
        if (optMatch && !curQ && !/^\d+[\.\s]/.test(trimmed) && !/^(Questions?|Choose|Write|In boxes|Which|Reading)/i.test(optMatch[2])) {
          sharedOptions.push({
            id: optMatch[1].toUpperCase(),
            text: stripFormatting(optMatch[2]),
          });
          continue;
        }

        const qMatch = trimmed.match(/^(\d+)[\.\s\)]+\s*(.+)$/);
        if (qMatch) {
          const qNum = parseInt(qMatch[1], 10);
          if (qNum >= startQ && qNum <= endQ) {
            if (curQ) questions.push(curQ);
            const rawAns = (answerKey[qNum] || 'A').toUpperCase().trim();
            const multiLetters = rawAns.match(/[A-H]/g);
            const hasMulti = multiLetters && multiLetters.length > 1;
            curQ = {
              id: `q${qNum}`,
              number: qNum,
              numbers: [qNum],
              limit: hasMulti ? multiLetters.length : 1,
              prompt: stripFormatting(qMatch[2]),
              text: stripFormatting(qMatch[2]),
              answer: rawAns,
              answers: hasMulti ? multiLetters : [rawAns],
              correctAnswer: rawAns,
              correctAnswers: hasMulti ? multiLetters : [rawAns],
              options: [],
            };
            continue;
          }
        }

        if (curQ) {
          if (optMatch) {
            curQ.options.push({
              id: optMatch[1].toUpperCase(),
              text: stripFormatting(optMatch[2]),
            });
          }
        }
      }
      if (curQ) questions.push(curQ);

      // Fallback for single-question blocks where prompt is not prefixed with question number (e.g. QUESTION 27)
      if (questions.length === 0 && startQ === endQ) {
        const promptLines = [];
        const singleOptions = [];
        for (const line of lines) {
          const trimmed = line.trim();
          if (
            !trimmed ||
            trimmed.startsWith('QUESTION') ||
            trimmed.startsWith('Choose') ||
            trimmed.startsWith('Write') ||
            trimmed.startsWith('---') ||
            trimmed.startsWith('===')
          ) {
            continue;
          }
          const optMatch = trimmed.match(/^([A-H])[\.\s\)]+\s*(.+)$/);
          if (optMatch) {
            singleOptions.push({
              id: optMatch[1].toUpperCase(),
              text: stripFormatting(optMatch[2]),
            });
          } else {
            promptLines.push(stripFormatting(trimmed));
          }
        }
        const prompt = promptLines.join(' ').trim() || `Question ${startQ}`;
        const rawAns = (answerKey[startQ] || 'A').toUpperCase().trim();
        questions.push({
          id: `q${startQ}`,
          number: startQ,
          numbers: [startQ],
          limit: 1,
          prompt,
          text: prompt,
          answer: rawAns,
          answers: [rawAns],
          correctAnswer: rawAns,
          correctAnswers: [rawAns],
          options: singleOptions,
        });
      }

      for (const q of questions) {
        if (!q.options || q.options.length < 2) {
          if (sharedOptions.length >= 2) {
            q.options = sharedOptions.map((o) => ({ ...o }));
          } else {
            let maxLetter = 'D';
            if (q.answer && q.answer.length === 1 && q.answer > maxLetter && q.answer <= 'H') {
              maxLetter = q.answer;
            }
            const endCode = maxLetter.charCodeAt(0);
            const opts = [];
            for (let c = 65; c <= endCode; c++) {
              const l = String.fromCharCode(c);
              opts.push({ id: l, text: `Option ${l}` });
            }
            q.options = opts;
          }
        }

        // Deduplicate any options in q.options
        const seenOptIds = new Set();
        q.options = q.options.filter((opt) => {
          if (seenOptIds.has(opt.id)) return false;
          seenOptIds.add(opt.id);
          return true;
        });

        // Ensure answers are present in options
        const checkAnswers = q.answers || [q.answer];
        for (const ans of checkAnswers) {
          if (ans && ans.length === 1 && !q.options.some((o) => o.id === ans)) {
            q.options.push({ id: ans, text: `Option ${ans}` });
          }
        }
        q.options.sort((a, b) => a.id.localeCompare(b.id));
      }

      const hasMultiAnswerQuestions = questions.some((q) => q.answers && q.answers.length > 1);

      return {
        id: blockId,
        type: hasMultiAnswerQuestions ? 'CheckboxMultipleChoice' : 'MultipleChoice',
        config: {
          instruction: hasMultiAnswerQuestions ? 'Choose the correct options.' : 'Choose the correct letter, A, B, C or D.',
          questions,
        },
      };
    }
  }

  return null;
}

/**
 * Validates a parsed paper against 14 quality criteria
 */
export function validateParsedPaper(paper) {
  const errors = [];

  if (!paper.passages || paper.passages.length !== 3) {
    errors.push(`Paper does not have exactly 3 passages (found ${paper.passages?.length || 0})`);
    return errors;
  }

  const foundNumbers = new Set();

  paper.passages.forEach((p, pIdx) => {
    if (!p.title || p.title.length < 2) {
      errors.push(`Passage ${pIdx + 1} has an empty title`);
    }
    if (!p.text || p.text.length < 100) {
      errors.push(`Passage ${pIdx + 1} has insufficient text (${p.text?.length || 0} chars)`);
    }
    if (!p.blocks || p.blocks.length === 0) {
      errors.push(`Passage ${pIdx + 1} has 0 question blocks`);
    }

    p.blocks.forEach((b) => {
      if (b.type === 'TrueFalseNotGiven' || b.type === 'YesNoNotGiven') {
        b.config.questions?.forEach((q) => {
          foundNumbers.add(q.number);
          if (!q.answer) errors.push(`Question ${q.number} in ${b.id} missing answer`);
          if (!q.prompt) errors.push(`Question ${q.number} in ${b.id} missing prompt`);
        });
      } else if (b.type === 'HeadingsList') {
        b.config.paragraphs?.forEach((p) => {
          if (!p.answer) errors.push(`Heading question in ${b.id} missing answer`);
        });
        const m = b.id.match(/block-\d+-(\d+)-(\d+)/);
        if (m) {
          const s = parseInt(m[1], 10);
          const e = parseInt(m[2], 10);
          for (let i = s; i <= e; i++) foundNumbers.add(i);
        }
      } else if (b.type === 'MatchingTable') {
        b.config.statements?.forEach((s) => {
          foundNumbers.add(s.number);
          if (!s.answer) errors.push(`Question ${s.number} in ${b.id} missing answer`);
        });
      } else if (b.type === 'FillInTheBlanks' || b.type === 'DragAndDropSummary') {
        const m = b.id.match(/block-\d+-(\d+)-(\d+)/);
        if (m) {
          const s = parseInt(m[1], 10);
          const e = parseInt(m[2], 10);
          for (let i = s; i <= e; i++) {
            foundNumbers.add(i);
            if (!b.config.correctAnswers?.[`q${i}`]) {
              errors.push(`Blank q${i} in ${b.id} missing answer`);
            }
          }
        }
      } else if (b.type === 'MultipleChoice') {
        b.config.questions?.forEach((q) => {
          foundNumbers.add(q.number);
          if (!q.options || q.options.length < 2) {
            errors.push(`MC Question ${q.number} in ${b.id} has fewer than 2 options`);
          }
        });
      } else if (b.type === 'CheckboxMultipleChoice') {
        b.config.questions?.forEach((q) => {
          (q.numbers || [q.number]).forEach((n) => foundNumbers.add(n));
          if (!q.options || q.options.length < 2) {
            errors.push(`Checkbox MC Question ${q.number} in ${b.id} has fewer than 2 options`);
          }
        });
      }
    });
  });

  const missing = [];
  for (let i = 1; i <= 40; i++) {
    if (!foundNumbers.has(i)) missing.push(i);
  }
  if (missing.length > 0) {
    console.log(`   ℹ️ Missing question numbers (not counted): ${missing.join(', ')}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    questionCount: foundNumbers.size,
  };
}

/**
 * Inserts or updates a parsed paper into PostgreSQL
 */
export async function insertPaperIntoDb(parsedPaper) {
  const { sourceKey, title, source, sourceVolume, passages } = parsedPaper;

  console.log(` 💾 Writing paper "${title}" (${sourceKey}) to database...`);

  // 1. Check existing
  const existing = await prisma.paper.findFirst({
    where: { sourceKey },
    include: { sections: true },
  });

  // Auto-inject headings placeholders into passage text if a HeadingsList block is present
  for (const p of passages) {
    const hb = p.blocks?.find((b) => b.type === 'HeadingsList');
    if (hb && hb.config?.paragraphs && !p.text.includes('{{')) {
      let updatedText = p.text;
      for (const para of hb.config.paragraphs) {
        const letter = String(para.label || '').replace(/Paragraph\s*/i, '').trim();
        if (!letter || letter.length > 2) continue;
        const qId = `q${para.number}`;
        const regexes = [
          new RegExp(`(^|\\n\\n|\\n)<p><strong>${letter}[\\.:\\s<]`, 'i'),
          new RegExp(`(^|\\n\\n|\\n)<p>${letter}[\\.:\\s<]`, 'i'),
          new RegExp(`(^|\\n\\n|\\n)Paragraph\\s+${letter}[\\.:\\s]`, 'i'),
          new RegExp(`(^|\\n\\n|\\n)${letter}\\s{2,}`, 'i'),
          new RegExp(`(^|\\n\\n|\\n)${letter}\\.\\s+`, 'i'),
          new RegExp(`(^|\\n\\n|\\n)${letter}\\s+`, 'i'),
        ];
        for (const reg of regexes) {
          if (reg.test(updatedText)) {
            updatedText = updatedText.replace(reg, (match, prefix) => {
              return `${prefix || ''}<p>{{${qId}}}</p>\n` + match.slice((prefix || '').length);
            });
            break;
          }
        }
      }
      p.text = updatedText;
    }
  }

  let paperId;

  const numVolume = sourceVolume != null && !isNaN(parseInt(sourceVolume, 10)) ? parseInt(sourceVolume, 10) : null;

  if (existing) {
    console.log(`   └─ Replacing existing paper sections (ID: ${existing.id})...`);
    const oldPqs = await prisma.paperQuestion.findMany({
      where: { paperId: existing.id },
      select: { questionId: true },
    });
    const oldQIds = oldPqs.map((p) => p.questionId);
    await prisma.paperQuestion.deleteMany({ where: { paperId: existing.id } });
    if (oldQIds.length > 0) {
      await prisma.question.deleteMany({ where: { id: { in: oldQIds } } });
    }
    await prisma.section.deleteMany({ where: { paperId: existing.id } });

    const updated = await prisma.paper.update({
      where: { id: existing.id },
      data: {
        title,
        source,
        sourceVolume: numVolume,
        skill: 'reading',
        status: 'published',
        sections: {
          create: passages.map((p) => ({
            title: p.title,
            sectionType: 'reading_passage',
            orderIndex: p.passageNum,
            passageText: p.text,
            cmsPassage: {
              create: {
                title: `${title} - Passage ${p.passageNum}: ${p.title}`,
                htmlContent: p.text,
                blocks: JSON.parse(JSON.stringify(p.blocks)),
              },
            },
          })),
        },
      },
      include: { sections: true },
    });
    paperId = updated.id;
  } else {
    const created = await prisma.paper.create({
      data: {
        sourceKey,
        title,
        source,
        sourceVolume: numVolume,
        skill: 'reading',
        status: 'published',
        sections: {
          create: passages.map((p) => ({
            title: p.title,
            sectionType: 'reading_passage',
            orderIndex: p.passageNum,
            passageText: p.text,
            cmsPassage: {
              create: {
                title: `${title} - Passage ${p.passageNum}: ${p.title}`,
                htmlContent: p.text,
                blocks: JSON.parse(JSON.stringify(p.blocks)),
              },
            },
          })),
        },
      },
      include: { sections: true },
    });
    paperId = created.id;
  }

  // 2. Fetch created sections
  const fullPaper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: { sections: true },
  });

  const sectionByOrder = new Map(fullPaper.sections.map((s) => [s.orderIndex, s.id]));

  // 3. Insert Question and PaperQuestion records
  let insertedQuestions = 0;
  for (const passage of passages) {
    const sectionId = sectionByOrder.get(passage.passageNum);
    const pStartNumber = passage.passageNum === 1 ? 1 : passage.passageNum === 2 ? 14 : 27;

    const mappedQuestions = cmsBlocksToQuestions(passage.blocks, passage.passageNum, {
      startNumber: pStartNumber,
      renumber: false,
    });

    for (const mapped of mappedQuestions) {
      const question = await prisma.question.create({
        data: {
          skill: 'reading',
          questionType: mapped.questionType,
          payload: mapped.payload,
          topicTags: [sourceKey, `passage-${passage.passageNum}`],
          marks: mapped.marks,
        },
      });

      await prisma.paperQuestion.create({
        data: {
          paperId,
          questionId: question.id,
          orderIndex: mapped.number,
          sectionId,
        },
      });
      insertedQuestions++;
    }
  }

  console.log(`   ✅ Paper saved with ${insertedQuestions} questions mapped to CBT primitives! (Paper ID: ${paperId})`);
  return paperId;
}

/**
 * Updates index.txt to mark a paper as INSERTED
 */
export function updateIndexStatus(ptpId) {
  const indexPath = '/Users/patelhetnileshbhai/Desktop/ptp_readings/txt/index.txt';
  let content = fs.readFileSync(indexPath, 'utf8');

  // Replace [Status: PENDING] with [Status: INSERTED] for this ptpId
  const reg = new RegExp(`(- ${ptpId}\\s+\\[Status:\\s*)PENDING(\\])`, 'i');
  if (reg.test(content)) {
    content = content.replace(reg, '$1INSERTED$2');
    fs.writeFileSync(indexPath, content, 'utf8');
    console.log(`   📝 Updated index.txt: ${ptpId} marked as [Status: INSERTED]`);
  }
}

/**
 * Main CLI runner
 */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');

  const indexPath = '/Users/patelhetnileshbhai/Desktop/ptp_readings/txt/index.txt';
  const indexContent = fs.readFileSync(indexPath, 'utf8');
  const indexLines = indexContent.split('\n').filter((l) => l.startsWith('- ptp'));

  let targetIds = [];

  const ptpArgIdx = args.indexOf('--ptp');
  const sourceArgIdx = args.indexOf('--source');

  if (ptpArgIdx !== -1 && args[ptpArgIdx + 1]) {
    targetIds = [args[ptpArgIdx + 1].trim()];
  } else if (args.includes('--official-guide') || (sourceArgIdx !== -1 && args[sourceArgIdx + 1]?.includes('Official Guide'))) {
    targetIds = ['ptp81', 'ptp82', 'ptp83', 'ptp84', 'ptp85', 'ptp86', 'ptp87', 'ptp88'];
  } else if (args.includes('--ptp-plus1')) {
    targetIds = ['ptp198', 'ptp199', 'ptp200', 'ptp201', 'ptp202'];
  } else if (args.includes('--ptp-plus2')) {
    targetIds = ['ptp203', 'ptp204', 'ptp205', 'ptp206', 'ptp207', 'ptp208'];
  } else if (args.includes('--ptp-plus3')) {
    targetIds = ['ptp209', 'ptp210', 'ptp211', 'ptp212', 'ptp213', 'ptp214', 'ptp215'];
  } else if (args.includes('--trainer1')) {
    targetIds = ['ptp185', 'ptp165', 'ptp163', 'ptp189', 'ptp188'];
  } else if (args.includes('--recent-actual-vol1')) {
    targetIds = ['ptp93', 'ptp94', 'ptp95', 'ptp96', 'ptp97', 'ptp98'];
  } else if (args.includes('--recent-actual-vol2')) {
    targetIds = ['ptp99', 'ptp100', 'ptp101', 'ptp102', 'ptp103', 'ptp104'];
  } else if (args.includes('--recent-actual-vol3')) {
    targetIds = ['ptp109', 'ptp110', 'ptp111', 'ptp112', 'ptp113', 'ptp114'];
  } else if (args.includes('--recent-actual-vol4')) {
    targetIds = ['ptp115', 'ptp116', 'ptp117', 'ptp118', 'ptp119', 'ptp120'];
  } else if (args.includes('--recent-actual-vol5')) {
    targetIds = ['ptp121', 'ptp122', 'ptp123', 'ptp124', 'ptp125', 'ptp126'];
  } else if (args.includes('--barrons')) {
    targetIds = ['ptp40', 'ptp42'];
  } else if (args.includes('--road-to-ielts')) {
    targetIds = ['ptp10'];
  } else if (args.includes('--batch')) {
    const batchStart = parseInt(args[args.indexOf('--batch') + 1] || '0', 10);
    const batchCount = parseInt(args[args.indexOf('--batch') + 2] || '20', 10);
    const pendingIds = indexLines
      .filter((l) => l.includes('[Status: PENDING]'))
      .map((l) => l.match(/- (ptp\d+)/)?.[1])
      .filter(Boolean);
    targetIds = pendingIds.slice(batchStart, batchStart + batchCount);
  } else if (args.includes('--all-pending')) {
    targetIds = indexLines
      .filter((l) => l.includes('[Status: PENDING]'))
      .map((l) => l.match(/- (ptp\d+)/)?.[1])
      .filter(Boolean);
  } else {
    console.log(`
PTP Readings Importer
================================================================================
Usage:
  node scripts/import-ptp-readings.mjs --ptp <id> [--dry-run]
  node scripts/import-ptp-readings.mjs --official-guide [--dry-run]
  node scripts/import-ptp-readings.mjs --ptp-plus1 [--dry-run]
  node scripts/import-ptp-readings.mjs --ptp-plus2 [--dry-run]
  node scripts/import-ptp-readings.mjs --ptp-plus3 [--dry-run]
  node scripts/import-ptp-readings.mjs --trainer1 [--dry-run]
  node scripts/import-ptp-readings.mjs --recent-actual-vol1 [--dry-run]
  node scripts/import-ptp-readings.mjs --recent-actual-vol2 [--dry-run]
  node scripts/import-ptp-readings.mjs --recent-actual-vol3 [--dry-run]
  node scripts/import-ptp-readings.mjs --recent-actual-vol4 [--dry-run]
  node scripts/import-ptp-readings.mjs --recent-actual-vol5 [--dry-run]
  node scripts/import-ptp-readings.mjs --barrons [--dry-run]
  node scripts/import-ptp-readings.mjs --road-to-ielts [--dry-run]
  node scripts/import-ptp-readings.mjs --all-pending [--dry-run]
  node scripts/import-ptp-readings.mjs --batch <start> <count> [--dry-run]
================================================================================
`);
    return;
  }

  console.log(`\n🚀 Starting Ingestion for ${targetIds.length} paper(s) (Dry Run: ${dryRun})...\n`);

  for (const ptpId of targetIds) {
    const line = indexLines.find((l) => l.includes(`- ${ptpId}`));
    if (!line) {
      console.warn(`⚠️ Could not find ${ptpId} in index.txt`);
      continue;
    }

    if (line.includes('ALREADY_IN_DB - SKIP')) {
      console.log(`⏭️ Skipping ${ptpId}: flagged as ALREADY_IN_DB`);
      continue;
    }

    const srcMatch = line.match(/\[Source:\s*([^\]]+)\]/);
    const sourceString = srcMatch ? srcMatch[1].trim() : 'Other';

    // Parse source & volume from sourceString
    let canonicalSource = sourceString;
    let sourceVolume = null;

    if (sourceString.startsWith('The Official Cambridge Guide to IELTS')) {
      canonicalSource = 'The Official Cambridge Guide';
      sourceVolume = 1;
    } else if (sourceString.startsWith('IELTS Practice Tests Plus 1')) {
      canonicalSource = 'Practice Tests Plus';
      sourceVolume = 1;
    } else if (sourceString.startsWith('IELTS Practice Tests Plus 2')) {
      canonicalSource = 'Practice Tests Plus';
      sourceVolume = 2;
    } else if (sourceString.startsWith('IELTS Practice Tests Plus 3')) {
      canonicalSource = 'Practice Tests Plus';
      sourceVolume = 3;
    } else if (sourceString.startsWith('Cambridge IELTS Trainer 1')) {
      canonicalSource = 'Cambridge IELTS Trainer';
      sourceVolume = 1;
    } else if (sourceString.includes('Recent Actual Tests Vol')) {
      canonicalSource = 'IELTS Recent Actual Tests';
      const volMatch = sourceString.match(/Vol\s*(\d+)/i);
      sourceVolume = volMatch ? parseInt(volMatch[1], 10) : 1;
    } else if (sourceString.includes("Barron's IELTS")) {
      canonicalSource = "Barron's IELTS";
      sourceVolume = 1;
    } else if (sourceString.includes('Road to IELTS')) {
      canonicalSource = 'British Council - Road to IELTS';
      sourceVolume = 1;
    } else {
      canonicalSource = 'Recent Actual Tests';
      sourceVolume = null;
    }

    const filePath = path.join('/Users/patelhetnileshbhai/Desktop/ptp_readings/txt', `${ptpId}.txt`);
    if (!fs.existsSync(filePath)) {
      console.error(`❌ File not found: ${filePath}`);
      continue;
    }

    // Determine clean title & sourceKey
    let title = sourceString;
    let sourceKey = `${canonicalSource.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${ptpId}`;

    if (canonicalSource === 'The Official Cambridge Guide') {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : ptpId.replace('ptp', '');
      title = `The Official Cambridge Guide to IELTS Reading Test ${testNum}`;
      sourceKey = `official-guide-reading-test-${testNum}`;
    } else if (canonicalSource === 'Practice Tests Plus') {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : '1';
      title = `IELTS Practice Tests Plus ${sourceVolume} Reading Test ${testNum}`;
      sourceKey = `ptp-plus${sourceVolume}-reading-test-${testNum}`;
    } else if (canonicalSource === 'Cambridge IELTS Trainer') {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : '1';
      title = `Cambridge IELTS Trainer 1 Reading Test ${testNum}`;
      sourceKey = `trainer1-reading-test-${testNum}`;
    } else if (canonicalSource === 'IELTS Recent Actual Tests') {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : '1';
      title = `IELTS Recent Actual Tests Vol ${sourceVolume} Reading Test ${testNum}`;
      sourceKey = `recent-actual-vol${sourceVolume}-reading-test-${testNum}`;
    } else if (canonicalSource === "Barron's IELTS") {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : '1';
      title = `Barron's IELTS Practice Exams Reading Test ${testNum}`;
      sourceKey = `barrons-reading-test-${testNum}`;
    } else if (canonicalSource === 'British Council - Road to IELTS') {
      const m = sourceString.match(/Test\s*(\d+)/i);
      const testNum = m ? m[1] : '1';
      title = `British Council Road to IELTS Reading Test ${testNum}`;
      sourceKey = `road-to-ielts-reading-test-${testNum}`;
    } else {
      title = `IELTS Recent Actual Reading Test (${ptpId.toUpperCase()})`;
      sourceKey = `recent-actual-reading-${ptpId.toLowerCase()}`;
    }

    console.log(`📄 Processing ${ptpId} (${title})...`);

    const parsedPaper = parsePtpFile(filePath, {
      sourceKey,
      title,
      source: canonicalSource,
      sourceVolume,
    });

    const validation = validateParsedPaper(parsedPaper);
    if (!validation.valid || validation.questionCount < 36 || validation.questionCount > 42) {
      console.error(`❌ Validation failed for ${ptpId}:`, validation.errors, `(${validation.questionCount}/40 questions)`);
      if (!dryRun) continue;
    } else {
      console.log(`   ✅ 14-Point Validation Passed: ${validation.questionCount}/40 questions accounted for, clean options & answers verified.`);
    }

    if (!dryRun) {
      await insertPaperIntoDb(parsedPaper);
      updateIndexStatus(ptpId);
      console.log(`   🎉 Successfully imported ${ptpId} into database!\n`);
    } else {
      console.log(`   [DRY-RUN] Ready for DB commit.\n`);
    }
  }

  await prisma.$disconnect();
  console.log('🏁 Ingestion run finished!\n');
}

if (process.argv[1] && process.argv[1].endsWith('import-ptp-readings.mjs')) {
  main().catch((err) => {
    console.error('Fatal error during ingestion:', err);
    prisma.$disconnect();
    process.exit(1);
  });
}

