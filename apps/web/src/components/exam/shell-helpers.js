import { getAnswerSheetSlots } from '@ielts/shared';

/**
 * Presentation helpers shared by the Reading and Listening exam shells.
 *
 * These were duplicated byte-for-byte in both files. A fix applied to one
 * copy silently left the other wrong, which is exactly the kind of drift
 * that is invisible in review.
 */
// Block-level markup means the passage already carries its own layout. Bare
// <strong>/<em> do not — the importer leaves those inline inside blank-line
// separated paragraphs, which still need splitting into <p>.
const BLOCK_TAG = /<(p|div|table|section|article|ul|ol|h[1-6]|blockquote)\b/i;

export function passageToHtml(text) {
  const raw = String(text ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  if (!raw) return '';
  if (BLOCK_TAG.test(raw)) return raw;
  return lightMarkdownToHtml(raw);
}

export function lightMarkdownToHtml(markdown) {
  if (!markdown) return '';
  let text = String(markdown)
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();

  // Heading lines → passage subheads (engnovate style)
  text = text.replace(/^#{1,6}\s+\*\*(.+?)\*\*\s*$/gm, '@@SUB@@$1');
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '@@SUB@@$1');

  const escape = (s) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // `![alt](url)` survives escape() untouched — it has no HTML metacharacters —
  // so images can be restored afterwards. A url carrying a quote would break out
  // of the attribute, so those are left as literal text rather than rendered.
  const image = (s) =>
    s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (whole, alt, url) =>
      /^https?:\/\//i.test(url) && !url.includes('"')
        ? `<img src="${url}" alt="${alt.replace(/"/g, '')}" />`
        : whole,
    );

  // Cambridge passages mark footnotes with a trailing asterisk ("tenements*",
  // "bedrock**") and define them in a glossary at the end. A naive /\*(.+?)\*/
  // pairs those two markers and eats them, so emphasis delimiters must follow
  // markdown's flanking rules: never touching a word character on the outside,
  // never a space on the inside.
  // The closing character must not itself be an asterisk: `\S` matches `*`, so
  // a three-asterisk footnote marker (`(MSC)***`) parsed as one `*` wrapped in
  // emphasis and rendered as "(MSC)<em>*</em>".
  const BOLD = /(?<![\w*])\*\*(?=[^\s*])([\s\S]*?[^\s*])\*\*(?![\w*])/g;
  const ITALIC = /(?<![\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g;

  // Imported passages carry bare inline tags. Escaping would show them as
  // literal text, so they are masked out, the escape runs, and they come back.
  const KEEP = /<\/?(?:strong|em|b|i|sub|sup|u)\s*\/?>/gi;

  const inline = (s) => {
    const kept = [];
    const masked = s.replace(KEEP, (tag) => `@@T${kept.push(tag) - 1}@@`);
    return image(
      escape(masked)
        .replace(BOLD, '<strong>$1</strong>')
        .replace(ITALIC, '<em>$1</em>'),
    )
      .replace(/\n/g, '<br />')
      .replace(/@@T(\d+)@@/g, (_, i) => kept[Number(i)]);
  };

  // Cambridge passages carry the occasional data table (Table 1 in "Effects of
  // Noise", the word-pair figure in "Visual Symbols and the Blind"). They are
  // stored as pipe rows; without this they rendered as literal `| a | b |` text.
  const splitCells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const isSeparator = (line) => /^[\s|:-]+$/.test(line) && line.includes('-');

  const tableRows = (block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    // A lone `| a | b |` is a stranded header, not a table — leave it as text
    // so the gap stays visible instead of rendering an empty table.
    if (lines.length < 2 || !lines.every((l) => l.includes('|'))) return null;
    return lines;
  };

  const renderTable = (lines) => {
    const rows = lines.filter((l) => !isSeparator(l)).map(splitCells);
    const [head, ...body] = rows;
    // A trailing empty cell is invisible in the source text ("| Average | 38.4 |"
    // is a short row, not a malformed one), so pad rather than render ragged.
    const width = Math.max(head.length, ...body.map((r) => r.length));
    const pad = (r) => [...r, ...Array(Math.max(0, width - r.length)).fill('')];
    const th = pad(head).map((c) => `<th>${inline(c)}</th>`).join('');
    const trs = body
      .map((r) => `<tr>${pad(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
      .join('');
    return `<table class="ielts-reading-passage-table"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
  };

  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('@@SUB@@')) {
        const title = block.slice(7).replace(/\*\*/g, '').trim();
        return `<p class="ielts-reading-passage-subhead"><strong>${escape(title)}</strong></p>`;
      }
      const rows = tableRows(block);
      if (rows) return renderTable(rows);
      return `<p>${inline(block)}</p>`;
    })
    .join('');
}

export function formatTimer(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  if (s > 300) return `${mm} minutes`;
  return `${mm} minutes ${ss} seconds`;
}

export function slotAnswered(answer, slotId, payload) {
  if (!answer) return false;
  if ('selected_option_id' in answer) return Boolean(answer.selected_option_id);
  if ('selected_option_ids' in answer) {
    const need = payload?.required_selections ?? 1;
    return (answer.selected_option_ids?.length ?? 0) >= need;
  }
  if ('blanks' in answer) return Boolean(answer.blanks?.[slotId]);
  if ('assignments' in answer) return Boolean(answer.assignments?.[slotId]);
  return false;
}

export function headingForPayload(payload, fallbackNumber) {
  const slots = getAnswerSheetSlots(payload);
  if (slots.length > 1) return `Questions ${slots[0]}–${slots[slots.length - 1]}`;
  if (slots.length === 1) return `Question ${slots[0]}`;
  return `Question ${fallbackNumber}`;
}

/**
 * Group consecutive radio/checkbox items that share instructions into one
 * engnovate-style block (Questions 8–13 + instructions once + items).
 */
export function buildQuestionBlocks(questions) {
  const blocks = [];
  for (const item of questions) {
    const payload = item.question?.payload;
    const prim = payload?.primitive;
    const last = blocks[blocks.length - 1];
    const mergeable =
      prim === 'radio_select' || prim === 'checkbox_multi';
    const sameGroup =
      last?.kind === 'choice_group' &&
      mergeable &&
      last.primitive === prim &&
      (last.instructions || '') === (payload.instructions || '');

    if (sameGroup) {
      last.items.push(item);
      continue;
    }

    if (mergeable) {
      blocks.push({
        kind: 'choice_group',
        primitive: prim,
        instructions: payload.instructions || '',
        items: [item],
      });
      continue;
    }

    blocks.push({ kind: 'single', items: [item] });
  }
  return blocks;
}

export function blockHeading(block) {
  const items = block.items;
  if (block.kind === 'choice_group' && items.length > 1) {
    const first = items[0].orderIndex;
    const last = items[items.length - 1].orderIndex;
    return `Questions ${first}–${last}`;
  }
  return headingForPayload(items[0].question.payload, items[0].orderIndex);
}

