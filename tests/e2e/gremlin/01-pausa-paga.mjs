// Regla: «Tocar con el juego en pausa NO paga».
// Cada criatura guarda su luz en una burbuja azul que flota a su lado; tocarla la recoge. Con el juego en
// pausa (panel «En pausa · La placa y el reloj esperan» abierto) se toca la burbuja que se ve fuera del panel:
// la burbuja desaparece y la Luz sube. Si la burbuja queda debajo del panel se pulsa «Seguir» y se prueba otra
// vez; si la partida se acaba se empieza otra nueva (hasta 3).
import { launch, newGame, quickStart, sowOnce, waitLog, findOrbs, lightValue, reportShown, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
for (let game = 1; game <= 3; game++) {
  const { ctx, page } = await newGame(b);
  await quickStart(page);
  await sowOnce(page);
  await waitLog(page, /¡VIDA!/);
  await page.waitForTimeout(1000);
  const paused = page.locator('text=La placa y el reloj esperan.');
  const tapBox = async (loc) => { const bb = await loc.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  let orb = null;
  for (let attempt = 0; attempt < 6 && !orb; attempt++) {
    if (await reportShown(page)) break;
    await tapBox(page.locator('button.fab-pause'));
    await paused.waitFor({ timeout: 10000 });
    await page.waitForTimeout(800);
    const orbs = await findOrbs(page);
    // keep only bubbles drawn in the dish itself: not under the pause card nor under any notice/banner
    for (const o of orbs) { const free = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); if (!e || e.tagName !== 'CANVAS') return false; for (const el of document.querySelectorAll('.mo-brief, .toast, .pause-card, .dish-hint, .sty-box, .luz-gift')) { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (r.width > 0 && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 && x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) return false; } return true; }, o); if (free) { orb = o; break; } }
    if (!orb) { await tapBox(page.locator('.pause-card button:has-text("Seguir")')); await page.waitForTimeout(1200); }
  }
  if (!orb) { console.log(`partida ${game}: la burbuja de luz quedó debajo del panel; otra partida nueva`); await ctx.close(); continue; }
  await page.screenshot({ path: `${SHOTS}/T01-pausa-antes.png` });
  const before = await lightValue(page);
  for (let i = 0; i < 3; i++) { await page.touchscreen.tap(orb.x, orb.y); await page.waitForTimeout(700); }
  await page.waitForTimeout(800);
  const after = await lightValue(page);
  const stillPaused = await paused.isVisible();
  await page.screenshot({ path: `${SHOTS}/T01-pausa-paga.png` });
  await b.close();
  console.log(`burbuja en ${orb.x | 0},${orb.y | 0}; Luz ${before} → ${after}; sigue en pausa: ${stillPaused}`);
  if (stillPaused && after > before) fail(`con el panel «En pausa» abierto, tocar la burbuja de luz de la criatura subió la Luz de ${before} a ${after}`);
  pass(`en pausa la Luz siguió en ${before} (seguía en pausa: ${stillPaused})`);
}
await b.close();
console.log('INCONCLUSIVE: en 3 partidas la burbuja de luz quedó siempre debajo del panel de pausa; vuelve a ejecutar');
process.exit(2);
