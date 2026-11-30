import { describe, expect, it } from 'vitest';

// Gremlin v0.028 #4: with a large system font (24 px) the title screen cut its label to «ESTACIÓN VIGILIA · TURN…»
// and «BIOLUMA» ran off a 390-px screen (0…396 px). What the stylesheets must keep (tests/e2e/gremlin 07 checks the
// boxes).
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const read = (f: string) => fsMod.readFileSync(new URL(f, import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const splashCss = read('./splash.css');
const uiCss = read('./ui.css');

/** The declarations of every rule for exactly `selector` at the top level of `css`, and in `@media` blocks. */
function blocks(css: string, selector: string): { media: string; body: string }[] {
  const out: { media: string; body: string }[] = [];
  const re = /(@media[^{]*)\{|([^{}@]+)\{([^}]*)\}|\}/g;
  const stack: string[] = [];
  for (let m = re.exec(css); m; m = re.exec(css)) {
    if (m[1]) stack.push(m[1].trim());
    else if (m[2] !== undefined) {
      if (m[2].split(',').some((s) => s.trim() === selector)) out.push({ media: stack.join(' '), body: m[3] });
    } else stack.pop();
  }
  return out;
}

describe('the title screen fits a large system font (Gremlin v0.028 #4)', () => {
  it('the instrument label wraps onto a second line instead of ending in «…»', () => {
    const plate = blocks(splashCss, '.splash-plate').map((b) => b.body).join(';');
    expect(plate).toMatch(/top:/);
    expect(plate).not.toMatch(/white-space:\s*nowrap/);
    expect(plate).not.toMatch(/text-overflow:\s*ellipsis/);
  });

  it('the wordmark takes a smaller token on a screen narrower than it, measured in em (it follows the font)', () => {
    const steps = blocks(uiCss, '.splash-word').filter((b) => /max-width:\s*[\d.]+em/.test(b.media));
    expect(steps.length).toBeGreaterThan(0);
    for (const s of steps) expect(s.body).toMatch(/font-size:\s*var\(--bl-fs-(display|headline|title)\)/);
  });
});
