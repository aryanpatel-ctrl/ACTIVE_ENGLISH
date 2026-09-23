import { getAnswerSheetSlots } from '@ielts/shared';

/**
 * Presentation helpers shared by the Reading and Listening exam shells.
 *
 * These were duplicated byte-for-byte in both files. A fix applied to one
 * copy silently left the other wrong, which is exactly the kind of drift
 * that is invisible in review.
 */
export function passageToHtml(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  if (/<[a-z][\s\S]*>/i.test(raw)) {
    return raw.replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ');
  }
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

  const inline = (s) =>
    escape(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br />');

  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('@@SUB@@')) {
        const title = block.slice(7).replace(/\*\*/g, '').trim();
        return `<p class="ielts-reading-passage-subhead"><strong>${escape(title)}</strong></p>`;
      }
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

