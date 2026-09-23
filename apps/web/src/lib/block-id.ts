let counter = 0;

/**
 * Editor-local id for a CMS block.
 *
 * Lives outside any component because React's compiler rules treat Date.now()
 * inside a component or hook body as impure. Keeping a monotonic counter also
 * fixes a real collision: `block-${Date.now()}` repeats when two blocks are
 * added within the same millisecond, which gives two blocks the same React key.
 */
export function nextBlockId(): string {
  counter += 1;
  return `block-${Date.now()}-${counter}`;
}
