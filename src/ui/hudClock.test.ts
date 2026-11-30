import { describe, expect, it } from 'vitest';

// Gremlin v0.028 #2–#4, the phone HUD's clock: at 320 px the 140-px pill sat 51 px over the LUZ counter and its
// «Sesión 1» was hidden; at 390 px it cut «⏸ EN PA…» / «SESSIO…»; with a large system font it cut «Sesión 1».
// What the stylesheet must keep (the boxes themselves are checked by tests/e2e/gremlin 04, 07, 08).
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const css = fsMod.readFileSync(new URL('./ui.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule {
  /** The enclosing at-rules, e.g. ['@media (max-width: 380px)']. */
  at: string[];
  selectors: string[];
  body: string;
}

/** Every style rule of the sheet with its at-rule context (a small reader: enough for this sheet). */
function rules(src: string): Rule[] {
  const out: Rule[] = [];
  const at: string[] = [];
  let buf = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '{') {
      const head = buf.trim().replace(/\s+/g, ' ');
      buf = '';
      if (head.startsWith('@')) {
        at.push(head);
        continue;
      }
      const end = src.indexOf('}', i);
      out.push({ at: [...at], selectors: head.split(',').map((s) => s.trim()), body: src.slice(i + 1, end) });
      i = end;
    } else if (c === '}') {
      at.pop();
      buf = '';
    } else buf += c;
  }
  return out;
}

const RULES = rules(css);
const decl = (r: Rule, prop: string): string | null => new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(r.body)?.[1].trim() ?? null;
const ruleFor = (selector: string, at: (a: string[]) => boolean = (a) => a.length === 0) => RULES.filter((r) => r.selectors.includes(selector) && at(r.at));

describe('the phone HUD clock (Gremlin v0.028 #2–#4)', () => {
  it('the reader sees the sheet', () => {
    expect(RULES.length).toBeGreaterThan(500);
  });

  it('no screen width hides the clock subtitle «Sesión 1» (only the wide screen\'s «Siembra para empezar» line goes)', () => {
    const hiding = RULES.filter((r) => decl(r, 'display') === 'none' && r.selectors.some((s) => /\.ss-time small(?!\.w)\b/.test(s) && !/small\.w/.test(s)));
    expect(hiding.map((r) => `${r.at.join(' ')} ${r.selectors.join(', ')}`)).toEqual([]);
  });

  it('the LUZ counter never shrinks under its own figures', () => {
    expect(ruleFor('.bl:not(.is-wide) .bl-hud .hud-ess').map((r) => decl(r, 'flex'))).toContain('none');
  });

  it('the pill is as wide as its slot, never as its label (no fixed width that runs over the counter)', () => {
    const pill = ruleFor('.bl:not(.is-wide) .hud-clock .ss-hud');
    expect(pill.map((r) => decl(r, 'width'))).toContain('100%');
    for (const r of pill) expect(decl(r, 'min-width') ?? '0').toMatch(/^0(px)?$/);
    expect(ruleFor('.bl:not(.is-wide) .hud-clock').map((r) => decl(r, 'container'))).toContain('hud-clock / inline-size');
  });

  it('the label is in sentence case without tracking (the upper-case one did not fit «⏸ EN PAUSA»)', () => {
    const small = ruleFor('.bl:not(.is-wide) .hud-clock .ss-time small');
    expect(small.map((r) => decl(r, 'text-transform'))).toContain('none');
    expect(small.map((r) => decl(r, 'letter-spacing'))).toContain('0');
  });

  it('a narrow slot drops the dial before it cuts a label, in rem (a large system font steps down sooner)', () => {
    const steps = RULES.filter((r) => r.at.some((a) => /^@container hud-clock \(max-width: [\d.]+rem\)$/.test(a)));
    expect(steps.some((r) => r.selectors.includes('.hud-clock .ss-dial') && decl(r, 'display') === 'none')).toBe(true);
  });
});
