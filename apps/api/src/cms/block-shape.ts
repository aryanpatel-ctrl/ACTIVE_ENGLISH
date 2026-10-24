/**
 * What a published paper's exam depends on, apart from wording.
 *
 * A published paper's exam is drawn from its passage's live blocks, while its questions are graded
 * from the copy stored when it was published. Each question on screen is matched to its stored
 * question by number. So wording (passage text, prompts, option text, instructions) may be
 * corrected at any time, but anything that changes WHICH questions exist must not change under
 * students who may be sitting it:
 *   - block types, ids and numbers, in order;
 *   - how many entries each list has;
 *   - the {{qN}} blanks inside any text (templates, table cells, the passage itself), because the
 *     exam counts and renders its blanks from them;
 *   - the blank names an answer key is stored under, and numeric settings (numbers, limit, marks).
 * Answer VALUES are compared separately (blockAnswers), so the refusal can say why.
 */
const SKELETON_SCALARS = new Set(['id', 'number', 'type', 'limit', 'marks', 'numbers']);
const ANSWER_KEYS = new Set(['correctAnswer', 'answer', 'correctAnswers', 'answers']);
const TOKEN = /\{\{[^}]*\}\}/g;

function byKey([a]: [string, unknown], [b]: [string, unknown]) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The {{...}} placeholders in a piece of text, in order. */
export function placeholderTokens(text: unknown): string {
  return typeof text === 'string' ? (text.match(TOKEN) ?? []).join('') : '';
}

export function blockSkeleton(blocks: unknown): string {
  const out: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      const tokens = placeholderTokens(value);
      if (tokens) out.push(`${path}~${tokens}`);
    } else if (Array.isArray(value)) {
      out.push(`${path}[${value.length}]`);
      for (const item of value) walk(item, path);
    } else if (value && typeof value === 'object') {
      // Sorted: Postgres jsonb hands keys back in its own order (shorter names first), not the order
      // the builder wrote them in, and the order of keys says nothing about the questions.
      for (const [key, nested] of Object.entries(value as Record<string, unknown>).sort(byKey)) {
        if (SKELETON_SCALARS.has(key) && (typeof nested === 'string' || typeof nested === 'number')) {
          out.push(`${path}.${key}=${nested}`);
        } else if (key === 'correctAnswers' && nested && typeof nested === 'object' && !Array.isArray(nested)) {
          out.push(`${path}.correctAnswers{${Object.keys(nested as object).sort().join(',')}}`);
        } else if (nested && typeof nested === 'object' || typeof nested === 'string') {
          walk(nested, `${path}.${key}`);
        }
      }
    }
  };
  walk(blocks ?? [], '');
  return out.join('|');
}

/** Every answer value in the blocks, in a stable order (see blockSkeleton). */
export function blockAnswers(blocks: unknown): string {
  const out: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
    } else if (value && typeof value === 'object') {
      for (const [key, nested] of Object.entries(value as Record<string, unknown>).sort(byKey)) {
        if (ANSWER_KEYS.has(key)) out.push(`${path}.${key}=${JSON.stringify(nested ?? null)}`);
        else walk(nested, `${path}.${key}`);
      }
    }
  };
  walk(blocks ?? [], '');
  return out.join('|');
}
