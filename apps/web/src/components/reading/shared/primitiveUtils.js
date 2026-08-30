/** Shared helpers for Reading CBT primitives (payload → display). */

export function optionLetter(option) {
  return String(option?.id ?? '').trim();
}

export function optionBody(option) {
  const letter = optionLetter(option);
  const label = String(option?.label ?? '').trim();
  if (!label || label === letter) return '';
  if (label.startsWith(`${letter}  `)) return label.slice(letter.length + 2).trim();
  if (label.startsWith(`${letter}.`)) return label.slice(letter.length + 1).trim();
  if (label.startsWith(`${letter} `)) return label.slice(letter.length + 1).trim();
  return label;
}

/** Single letter/roman code suitable for the gray circle badge. */
export function isOptionCode(value) {
  const v = String(value ?? '').trim();
  return /^[A-Z]$/i.test(v) || /^[ivx]+$/i.test(v);
}

/**
 * Cambridge/engnovate display: circle shows A/B/C; body shows TRUE / option text.
 * TFNG ids are TRUE/FALSE/NOT GIVEN — promote them to A/B/C + label.
 */
export function optionDisplay(option, index = 0) {
  const id = optionLetter(option);
  const body = optionBody(option);
  if (isOptionCode(id)) {
    return { code: id.toUpperCase(), text: body };
  }
  
  const upperId = id.toUpperCase();
  if (["TRUE", "FALSE", "NOT GIVEN", "NOT_GIVEN", "YES", "NO"].includes(upperId)) {
    return { code: String.fromCharCode(65 + index), text: body || id };
  }

  return {
    code: String.fromCharCode(65 + index),
    text: body || id,
  };
}

/**
 * Split a template string on `(id)` markers that match known blank ids.
 * Returns [{ type:'text', value }, { type:'blank', id }]
 */
export function splitTemplateByBlankIds(template, blankIds) {
  const ids = new Set((blankIds || []).map(String));
  const parts = [];
  const re = /\(([^)]+)\)\s*[.…\-–—_]*/g;
  let last = 0;
  let m;
  const text = String(template ?? '');
  while ((m = re.exec(text))) {
    const id = String(m[1]).trim();
    parts.push({ type: 'text', value: text.slice(last, m.index) });
    if (ids.has(id)) parts.push({ type: 'blank', id });
    else parts.push({ type: 'text', value: m[0] });
    last = m.index + m[0].length;
  }
  parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

export function hasInlineBlanks(parts) {
  return parts.some((p) => p.type === 'blank');
}

/** Split long IELTS instructions into Cambridge-style short paragraphs. */
export function instructionParagraphs(instructions) {
  const text = String(instructions ?? '').trim();
  if (!text) return [];
  const parts = text
    .split(/\n+/)
    .flatMap((line) =>
      line
        .split(/(?<=\.)\s+(?=(?:Choose|Write|Do|TRUE|YES|Complete|NB|Note|Look)\b)/i)
        .map((s) => s.trim())
        .filter(Boolean),
    );
  return parts.length ? parts : [text];
}

export function isEmphasizedInstruction(line) {
  return /ONE WORD ONLY|NO MORE THAN|from the passage for each answer/i.test(line);
}

export function isNbInstruction(line) {
  return /^NB\b/i.test(String(line ?? '').trim());
}
