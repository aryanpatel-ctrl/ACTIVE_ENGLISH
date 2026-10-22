import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * docs/IMPROVEMENT_PLAN.md 5.16 and 5.18. A stylesheet that @imports a font from another site blocks
 * painting until that site answers, on every exam page. Fonts come from next/font (self-hosted at
 * build time). Public images stay small.
 */
const root = join(__dirname, '..');
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

describe('fonts', () => {
  it('no stylesheet imports anything from another site', () => {
    const offenders = walk(join(root, 'src'))
      .filter((f) => f.endsWith('.css'))
      .filter((f) => /@import\s+(url\()?\s*["']?https?:/i.test(readFileSync(f, 'utf8')))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('the families the exam uses are loaded through next/font', () => {
    const layout = readFileSync(join(root, 'src/app/layout.jsx'), 'utf8');
    for (const family of ['DM_Sans', 'Space_Grotesk', 'Quicksand']) expect(layout).toContain(family);
    expect(layout).toContain("from 'next/font/google'");
  });

  it('no component names a font family that nothing loads', () => {
    const src = walk(join(root, 'src')).filter((f) => /\.(jsx?|css)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(src).not.toMatch(/fontFamily:\s*['"`]"Quicksand"/); // use var(--font-quicksand)
    expect(src).not.toMatch(/font-family:\s*"Space Grotesk"/); // use var(--font-space-grotesk)
  });
});

describe('public images', () => {
  it('none is larger than 150 KB', () => {
    const big = walk(join(root, 'public'))
      .filter((f) => /\.(png|jpe?g|gif|webp)$/i.test(f))
      .filter((f) => statSync(f).size > 150 * 1024)
      .map((f) => `${relative(root, f)} ${Math.round(statSync(f).size / 1024)} KB`);
    expect(big).toEqual([]);
  });

  it('unused demo assets are not shipped', () => {
    const used = walk(join(root, 'src')).filter((f) => /\.(jsx?|css)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
    const files = walk(join(root, 'public', 'copperlane')).map((f) => f.split('/').pop());
    const unused = files.filter((name) => !used.includes(name));
    expect(unused).toEqual([]);
  });
});
