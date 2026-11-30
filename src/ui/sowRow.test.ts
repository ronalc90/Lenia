import { describe, expect, it } from 'vitest';

// Gremlin 2 #4: at 320 px the Sembrar row (the button and its round (i) «¿Por qué cuesta esto?») was centred on the
// dish and its (i) sat 8 px inside the eraser (336 px²; 1004 px² with a large system font): a tap on one could land on
// the other. What the stylesheet must keep (tests/e2e/gremlin 18 checks the boxes at 320 px, es/en, normal/large font).
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const css = fsMod.readFileSync(new URL('./ui.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every rule for exactly `selector`, with the at-rules around it. */
function rulesFor(selector: string): { at: string; body: string }[] {
  const out: { at: string; body: string }[] = [];
  const stack: string[] = [];
  const re = /(@[^{]*)\{|([^{}@]+)\{([^}]*)\}|\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    if (m[1]) stack.push(m[1].trim());
    else if (m[2] !== undefined) {
      if (m[2].split(',').some((s) => s.trim() === selector)) out.push({ at: stack.join(' '), body: m[3] });
    } else stack.pop();
  }
  return out;
}
const top = (selector: string) => rulesFor(selector).filter((r) => r.at === '').map((r) => r.body).join(';');
const decl = (body: string, prop: string) => new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(body)?.[1].trim() ?? null;

/** The eraser: a 48-px round button 10 px from the dish's right edge. */
const ERASER = top('.fab-erase');
const FAB = top('.fab.round');

describe('the Sembrar row keeps clear of the eraser (Gremlin 2 #4)', () => {
  it('the eraser is where the row expects it: 48 px wide, 10 px from the right edge', () => {
    expect(decl(FAB, 'width')).toBe('48px');
    expect(decl(ERASER, 'right')).toBe('10px');
  });

  it('the row is a box in a grid across the dish’s bottom, between two flexible sides', () => {
    const wrap = top('.sow-wrap');
    expect(decl(wrap, 'display')).toBe('grid');
    expect(decl(wrap, 'left')).toBe('10px');
    expect(decl(wrap, 'right')).toBe(decl(ERASER, 'right'));
    expect(decl(wrap, 'transform')).toBeNull();
    // Centred while both sides have room; the right side never thinner than the eraser and the air beside it, so the
    // row slides left of it instead of under it.
    const cols = decl(wrap, 'grid-template-columns') ?? '';
    const m = /^minmax\(0,\s*1fr\)\s+auto\s+minmax\((\d+)px,\s*1fr\)$/.exec(cols);
    expect(m, cols).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(48 + 8);
    expect(decl(top('.sow-row'), 'grid-column')).toBe('2');
  });

  it('the chip «Caben N más» stays centred over Sembrar and its (i), out of the grid’s sizing', () => {
    const chip = top('.sow-row > .mp-meter');
    expect(decl(chip, 'position')).toBe('absolute');
    expect(decl(chip, 'left')).toBe('50%');
    expect(decl(top('.sow-row'), 'position')).toBe('relative');
  });

  it('a row too wide for its dish tightens the button and lets its words take a second line, never run under the eraser', () => {
    const narrow = rulesFor('.bl:not(.sow-side) .sow-btn').filter((r) => /^@container sow \(max-width: [\d.]+px\) or \(max-width: [\d.]+rem\)$/.test(r.at));
    expect(narrow.length, 'no @container sow (max-width: …px) or (max-width: …rem) rule for .sow-btn').toBeGreaterThan(0);
    const b = narrow.map((r) => r.body).join(';');
    expect(decl(b, 'min-height')).toBe('64px');
    expect(decl(b, 'height')).toBe('auto');
    const sub = rulesFor('.bl:not(.sow-side) .sow-btn .sow-sub').filter((r) => r.at.startsWith('@container sow'));
    expect(sub.map((r) => decl(r.body, 'white-space'))).toContain('normal');
    expect(decl(top('.sow-wrap'), 'container')).toBe('sow / inline-size');
  });
});
