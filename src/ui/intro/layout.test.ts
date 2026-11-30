import { describe, expect, it } from 'vitest';

// Gremlin v0.028 #1: on a phone on its side (844×390) page 2's tape card covered «Siguiente» and taps on it did
// nothing; page 3's buttons fell below the screen. A short landscape screen has its own layout, where the
// buttons never shrink and the lines scroll inside their box rather than run over the buttons.
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const css = fsMod.readFileSync(new URL('./intro.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the first `@media` block whose query matches `query`. */
function mediaBlock(query: RegExp): string | null {
  const re = /@media([^{]*)\{/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    if (!query.test(m[1])) continue;
    let depth = 1;
    let i = re.lastIndex;
    for (; i < css.length && depth > 0; i++) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0;
    return css.slice(re.lastIndex, i - 1);
  }
  return null;
}

/** The declarations of `selector` inside `block` (all its rules, joined). */
function decls(block: string, selector: string): string {
  const out: string[] = [];
  const re = /([^{}]+)\{([^}]*)\}/g;
  for (let m = re.exec(block); m; m = re.exec(block)) if (m[1].split(',').some((s) => s.trim() === selector)) out.push(m[2]);
  return out.join(';');
}

describe('the intro on a phone on its side (Gremlin v0.028 #1)', () => {
  const short = mediaBlock(/min-aspect-ratio[^)]*\)\s*and\s*\(max-height:\s*500px/);

  it('a short landscape screen has its own layout: picture and text side by side', () => {
    expect(short, 'no @media (min-aspect-ratio) and (max-height: 500px) block').not.toBeNull();
    expect(decls(short!, '.bl-intro')).toMatch(/grid-template-columns:/);
  });

  it('the buttons never shrink and the lines scroll inside their own box, never over «Siguiente»', () => {
    expect(decls(short!, '.bl-intro-nav')).toMatch(/flex:\s*none/);
    const lines = decls(short!, '.bl-intro-lines');
    expect(lines).toMatch(/min-height:\s*0/);
    expect(lines).toMatch(/overflow-y:\s*auto/);
  });
});
