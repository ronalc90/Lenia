// Regla: «ningún botón queda tapado». Gremlin 2 #2 (v0.029): con el móvil en horizontal (568×320) la primera caja de
// VELA («Hola. Soy VELA…») tapa «Pausa» y su «Saltar tutorial ›» tapa «Limpiar placa». Y si el jugador pausa durante el
// tutorial, la caja de VELA tapa la tarjeta «En pausa / La placa y el reloj esperan.» y solo se ve «Seguir» (844×390, y
// 320×568 con letra grande del sistema). Mira cada tamaño: los botones de las esquinas de la placa, la tarjeta de pausa
// entera por encima de VELA y, al pulsar «Seguir», VELA otra vez en pantalla.
import { launch, newGame, fail, pass, URL, SHOTS } from './_gremlin.mjs';

const CASES = [
  { name: '568×320 horizontal', viewport: { width: 568, height: 320 } },
  { name: '844×390 horizontal', viewport: { width: 844, height: 390 } },
  { name: '320×568 con letra grande', viewport: { width: 320, height: 568 }, fontSizes: { standard: 24, fixed: 20 } },
];

// What covers a button: nothing (null), or who sits on its centre / overlaps its box (VELA's box or her «Saltar»).
const COVERED = (sel) => {
  const b = document.querySelector(sel);
  if (!b || b.hidden) return null;
  const r = b.getBoundingClientRect();
  if (r.width === 0) return null;
  const name = b.getAttribute('aria-label') || sel;
  const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const who = (e) => (e.closest('.sty-skip') ? `«${e.closest('.sty-skip').innerText.trim()}» de VELA` : e.closest('.sty-box') ? 'la caja de VELA' : (e.className || e.tagName).toString().split(' ')[0]);
  if (h && !b.contains(h)) return `«${name}» tapado por ${who(h)}`;
  for (const v of document.querySelectorAll('.sty-box:not([hidden]):not([aria-hidden="true"])')) {
    const q = v.getBoundingClientRect();
    if (getComputedStyle(v).visibility === 'hidden' || q.width === 0) continue;
    const ix = Math.min(q.right, r.right) - Math.max(q.left, r.left);
    const iy = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
    if (ix > 0 && iy > 0) return `«${name}» pisado por la caja de VELA (${Math.round(ix * iy)} px²)`;
  }
  return null;
};

// The pause card's three parts, each seen at its centre (never under VELA's box).
const CARD = () => {
  const card = [...document.querySelectorAll('[role="dialog"]')].find((d) => /En pausa/.test(d.innerText) && d.getBoundingClientRect().height > 0);
  if (!card) return { missing: true };
  const parts = [...card.querySelectorAll('p, button')].filter((e) => /En pausa|La placa y el reloj esperan|Seguir/.test(e.innerText));
  const hidden = [];
  for (const e of parts) {
    const r = e.getBoundingClientRect();
    const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!h || !card.contains(h)) hidden.push(`«${e.innerText.trim().replace(/\s+/g, ' ')}» tapado por ${h?.closest('.sty-box') ? 'la caja de VELA' : (h?.className || '?').toString().split(' ')[0]}`);
  }
  return { missing: false, hidden };
};

const problems = [];
const b = await launch();
try {
  for (const c of CASES) {
    const { ctx, page } = await newGame(b, { viewport: c.viewport, screen: c.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true, fontSizes: c.fontSizes });
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.locator('text=/Toca para empezar/').tap();
    await page.locator('button:has-text("Saltar intro")').tap();
    await page.getByTestId('tutorial-skip').waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForTimeout(2500);
    const tag = c.viewport.width + 'x' + c.viewport.height + (c.fontSizes ? '-grande' : '');
    const corners = async () => (await Promise.all(['button.fab-pause', 'button.fab-clean'].map((s) => page.evaluate(COVERED, s)))).filter(Boolean);
    const cov = await corners();
    await page.screenshot({ path: `${SHOTS}/T20-${tag}.png` });
    for (const m of cov) problems.push(`${c.name}: ${m}`);
    // Pause during the tutorial: only with «Pausa» in reach (tapped like a finger, on its centre).
    if (cov.some((m) => /Pausa|Pause/.test(m))) {
      await ctx.close();
      continue;
    }
    const p = await page.locator('button.fab-pause').boundingBox();
    await page.touchscreen.tap(p.x + p.width / 2, p.y + p.height / 2);
    await page.waitForTimeout(1500);
    const card = await page.evaluate(CARD);
    await page.screenshot({ path: `${SHOTS}/T20-${tag}-pausa.png` });
    if (card.missing) problems.push(`${c.name}: al pulsar Pausa no sale la tarjeta «En pausa»`);
    else {
      for (const m of card.hidden) problems.push(`${c.name}, en pausa: ${m}`);
      // «Seguir» brings the game back, and VELA with it (her line was only waiting).
      const seg = await page.locator('[role="dialog"] button:has-text("Seguir")').boundingBox();
      if (seg) {
        await page.touchscreen.tap(seg.x + seg.width / 2, seg.y + seg.height / 2);
        await page.waitForTimeout(1500);
        const back = await page.evaluate(() => [...document.querySelectorAll('.sty-box:not([hidden]):not([aria-hidden="true"])')].some((v) => v.getBoundingClientRect().height > 0 && getComputedStyle(v).visibility !== 'hidden' && /VELA/.test(v.innerText)));
        if (!back) problems.push(`${c.name}: tras «Seguir» VELA no vuelve`);
        for (const m of await corners()) problems.push(`${c.name}, tras «Seguir»: ${m}`);
      }
    }
    await ctx.close();
  }
  if (problems.length) fail(problems.join('; '));
  pass('en horizontal y con letra grande VELA deja ver Pausa, Limpiar placa y la tarjeta de pausa');
} finally {
  await b.close();
}
