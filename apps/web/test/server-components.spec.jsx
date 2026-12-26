import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * docs/IMPROVEMENT_PLAN.md 5.19. A component with no state or event handlers does not need to ship
 * its code to the browser. These marketing sections are pure markup, so they render on the server.
 */
const root = join(__dirname, '..', 'src', 'components', 'home');

describe.each(['Hero.jsx', 'PlatformStack.jsx', 'Testimonials.jsx'])('%s', (file) => {
  const source = readFileSync(join(root, file), 'utf8');

  it('is a server component', () => {
    expect(source).not.toMatch(/^\s*['"]use client['"]/m);
  });

  it('has nothing in it that needs the browser', () => {
    expect(source).not.toMatch(/\buse(State|Effect|Ref|Memo|Callback|Reducer|ActionState|Router|Pathname)\b/);
    expect(source).not.toMatch(/\bon(Click|Change|Submit|Focus|Blur|Key\w+)\s*=/);
  });
});
