import { describe, expect, it } from 'vitest';
import { nextBlockId } from '@/lib/block-id';

describe('nextBlockId', () => {
  it('never repeats, even for ids created in the same millisecond', () => {
    // `block-${Date.now()}` used to collide here, giving two CMS blocks the
    // same React key and making the editor drop or duplicate one of them.
    const ids = Array.from({ length: 1000 }, () => nextBlockId());
    expect(new Set(ids).size).toBe(1000);
  });

  it('is prefixed so ids stay recognisable in saved content', () => {
    expect(nextBlockId()).toMatch(/^block-\d+-\d+$/);
  });
});
