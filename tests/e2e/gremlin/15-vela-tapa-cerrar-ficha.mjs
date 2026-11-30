// LENTO (~15-20 min: juega 8 sesiones). Cuando la Noche ya puede avanzar, al abrir/comprar una mejora en el Árbol
// la caja de VELA («¡La noche puede avanzar!…», «Anotado…») aparece encima de la ficha y tapa su botón «Cerrar» (×).
import { launch, newGame, quickStart, playSession, nextSession, fail, pass, SHOTS, tapVisible } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  for (let s = 1; s <= 8; s++) { if (s > 1) await nextSession(page); await playSession(page); await page.waitForTimeout(1500); }
  await page.waitForTimeout(1500);
  await tapVisible(page, '.ss-actions button[data-act="tree"], .ss-actions button.primary');
  await page.waitForTimeout(3000);
  const box = async (sel) => page.locator(sel).first().boundingBox({ timeout: 5000 }).catch(() => null);
  const tap = async (bb) => page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  // open Pulso (or the first affordable node) and buy one level
  const node = await box('button.rt-sbtn'); if (!node) fail('no hay mejoras para comprar');
  await tap(node); await page.waitForTimeout(1500);
  const buy = await box('section.rt-sheet button.rt-buy'); await tap(buy); await page.waitForTimeout(2500);
  let covered = null;
  for (let i = 0; i < 20 && !covered; i++) {
    covered = await page.evaluate(() => { const x = document.querySelector('section.rt-sheet.show button.rt-x'); if (!x) return null; const r = x.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (h && !x.contains(h) && h.closest('.sty-box')) return h.closest('.sty-box').innerText.replace(/\s+/g, ' '); return null; });
    if (!covered) await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${SHOTS}/T15-vela-tapa-cerrar.png` });
  if (covered) fail(`después de comprar, la caja de VELA («${covered}») tapa el botón «Cerrar» de la ficha`);
  pass('el botón Cerrar de la ficha queda libre');
} finally { await b.close(); }
