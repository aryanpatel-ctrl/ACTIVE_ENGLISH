/**
 * The skeleton of a passage's or listening part's blocks: block types, and every id and number in
 * them, in order. Wording (passage text, prompts, option text, instructions) is not part of it.
 *
 * A published paper's exam is drawn from its passages' live blocks, and each question on screen is
 * matched to its stored question by number. So text may be corrected at any time, but adding,
 * removing, reordering or retyping questions under students who are sitting would show one
 * question and grade another. Comparing skeletons tells the two kinds of edit apart.
 */
const SKELETON_KEYS = new Set(['id', 'number', 'type']);

export function blockSkeleton(blocks: unknown): string {
  const out: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      out.push(`${path}[${value.length}]`);
      for (const item of value) walk(item, path);
    } else if (value && typeof value === 'object') {
      // Sorted: Postgres jsonb hands keys back in its own order (shorter names first), not the order
      // the builder wrote them in, and the order of keys says nothing about the questions.
      for (const [key, nested] of Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        if (SKELETON_KEYS.has(key) && (typeof nested === 'string' || typeof nested === 'number')) {
          out.push(`${path}.${key}=${nested}`);
        } else if (nested && typeof nested === 'object') {
          walk(nested, `${path}.${key}`);
        }
      }
    }
  };
  walk(blocks ?? [], '');
  return out.join('|');
}
