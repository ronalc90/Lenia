// Regla: «ningún texto se corta ni se parte mal». Gremlin 2 #6 (v0.029): en un móvil de 320 px, en inglés, la placa
// «VELA · MC-7» de la caja de VELA se parte en «VELA · MC-» y un «7» suelto (en español, igual); con letra grande del
// sistema, «VELA ·» y «MC-7». Lee la placa letra a letra (dónde cae cada una): con letra normal cabe en una línea; con
// letra grande puede partirse, pero solo entre palabras, nunca dentro de «MC-7», y ninguna letra queda tapada ni fuera.
import { launch, newGame, fail, pass, URL, SHOTS } from './_gremlin.mjs';

const BIG = { standard: 24, fixed: 20 };
const CASES = [
  { name: '320×568 en inglés', size: [320, 568], locale: 'en-US', oneLine: true },
  { name: '320×568 en español', size: [320, 568], locale: 'es-ES', oneLine: true },
  { name: '320×568 en español con letra grande', size: [320, 568], locale: 'es-ES', fontSizes: BIG },
  { name: '320×568 en inglés con letra grande', size: [320, 568], locale: 'en-US', fontSizes: BIG },
  { name: '568×320 en español con letra grande', size: [568, 320], locale: 'es-ES', fontSizes: BIG },
];

// Each letter of the plate on screen: its line (top), whether it is seen (hit-test on its centre) and inside the box.
const PLATE = () => {
  const want = 'VELA · MC-7';
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const all = [...document.querySelectorAll('body *')].filter((e) => norm(e.textContent) === want && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden');
  // The innermost element holding the whole plate (a ghost copy fading out is skipped: it is aria-hidden).
  const el = all.find((e) => !e.closest('[aria-hidden="true"]') && ![...e.children].some((c) => norm(c.textContent) === want));
  if (!el) return null;
  const box = el.closest('[role="dialog"]') || el.parentElement;
  const br = box.getBoundingClientRect();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const chars = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (let i = 0; i < n.data.length; i++) {
      const ch = n.data[i];
      if (!ch.trim()) { chars.push({ ch: ' ' }); continue; }
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const q = r.getBoundingClientRect();
      const h = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
      chars.push({ ch, top: Math.round(q.top), seen: !!h && (h === el || el.contains(h)), inside: q.left >= br.left - 0.5 && q.right <= br.right + 0.5 && q.left >= 0 && q.right <= innerWidth, by: h && !el.contains(h) ? (h.innerText || h.className || h.tagName).toString().trim().slice(0, 30) : '' });
    }
  }
  return chars;
};

const problems = [];
const b = await launch();
try {
  for (const c of CASES) {
    const [width, height] = c.size;
    const { ctx, page } = await newGame(b, { viewport: { width, height }, screen: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: c.locale, fontSizes: c.fontSizes });
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.locator('text=/Toca para empezar|Tap to begin/').tap();
    await page.locator('button:has-text("Saltar intro"), button:has-text("Skip intro")').first().tap();
    await page.getByTestId('tutorial-skip').waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForTimeout(2500);
    const chars = await page.evaluate(PLATE);
    await page.screenshot({ path: `${SHOTS}/T21-${width}x${height}-${c.locale.slice(0, 2)}${c.fontSizes ? '-grande' : ''}.png` });
    await ctx.close();
    if (!chars) {
      problems.push(`${c.name}: no encuentro la placa «VELA · MC-7»`);
      continue;
    }
    // Lines, top to bottom, as read on screen.
    const tops = [...new Set(chars.filter((x) => x.ch !== ' ').map((x) => x.top))].sort((p, q) => p - q);
    const lines = [];
    for (const t of tops) if (!lines.length || t - lines[lines.length - 1] > 3) lines.push(t);
    const lineOf = (x) => lines.findIndex((t) => Math.abs(x.top - t) <= 3);
    const rows = lines.map(() => '');
    let k = 0;
    for (const x of chars) {
      if (x.ch !== ' ') k = lineOf(x);
      rows[k] += x.ch;
    }
    const text = rows.map((r) => `«${r.trim()}»`).join(' / ');
    const code = chars.slice(chars.length - 4);
    if (c.oneLine && lines.length > 1) problems.push(`${c.name}: la placa «VELA · MC-7» ocupa ${lines.length} líneas (${text})`);
    else if (new Set(code.map(lineOf)).size > 1) problems.push(`${c.name}: la placa se parte dentro de «MC-7» (${text})`);
    const hid = chars.filter((x) => x.ch !== ' ' && !x.seen);
    if (hid.length) problems.push(`${c.name}: letras de la placa tapadas («${hid.map((x) => x.ch).join('')}» bajo «${hid[0].by}»)`);
    const out = chars.filter((x) => x.ch !== ' ' && !x.inside);
    if (out.length) problems.push(`${c.name}: letras de la placa fuera de la caja («${out.map((x) => x.ch).join('')}»)`);
  }
  if (problems.length) fail(problems.join('; '));
  pass('la placa «VELA · MC-7» cabe entera y nunca se parte dentro de «MC-7»');
} finally {
  await b.close();
}
