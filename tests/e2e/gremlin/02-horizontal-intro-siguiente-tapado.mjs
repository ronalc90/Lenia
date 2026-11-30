// Regla: «ningún botón queda tapado». En móvil horizontal la intro no deja avanzar:
// la página 1 se salta sola y en la página 2 el botón «Siguiente» queda debajo de la tarjeta de la cinta.
import { launch, newGame, fail, pass, URL, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.locator('text=/Toca para empezar/').tap();
  await page.waitForTimeout(3500);
  const problems = [];
  const sawPage1 = await page.evaluate(() => window.__log.filter(l => /bl-intro-ln \| Muy al norte/.test(l)).map(l => parseFloat(l)));
  const sawPage2 = await page.evaluate(() => window.__log.filter(l => /bl-intro-ln \| La doctora Albor/.test(l)).map(l => parseFloat(l)));
  if (sawPage1.length && sawPage2.length && sawPage2[0] - sawPage1[0] < 1) problems.push(`la página 1 («Muy al norte…») solo estuvo ${((sawPage2[0] - sawPage1[0]) * 1000) | 0} ms en pantalla: un solo toque saltó dos páginas`);
  const hit = async () => page.evaluate(() => { const n = document.querySelector('button.bl-intro-next'); if (!n) return null; const r = n.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { box: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], free: !!h && n.contains(h), by: h ? (h.className || h.tagName).toString() : null }; });
  const h1 = await hit();
  const textBefore = await page.locator('.bl-intro').innerText();
  if (h1 && !h1.free) problems.push(`el botón «Siguiente» ${JSON.stringify(h1.box)} está tapado por «${h1.by}»`);
  if (h1) { await page.touchscreen.tap(h1.box[0] + h1.box[2] / 2, h1.box[1] + h1.box[3] / 2); await page.waitForTimeout(2500); }
  const textAfter = await page.locator('.bl-intro').innerText().catch(() => '');
  if (textAfter === textBefore) problems.push('tocar donde está «Siguiente» no avanza la intro');
  await page.screenshot({ path: `${SHOTS}/T02-horizontal-intro.png` });
  if (problems.length) fail(problems.join('; '));
  pass('la intro avanza en horizontal');
} finally { await b.close(); }
