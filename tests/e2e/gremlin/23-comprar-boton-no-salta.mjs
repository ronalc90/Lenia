// Gremlin 2 #8: en la ficha del Árbol (iPhone 13), justo después de la primera compra la línea verde «Gris es ahora…»
// pasa a «¡Es tuya para siempre! La notarás en la próxima sesión.», que ocupa dos líneas y empuja «Comprar» 34 px hacia
// abajo (de y=538 a y=572). Un segundo toque rápido para comprar otro nivel cae en el texto. El botón no debe moverse.
// LANG_TEST=en y DEVICE="iPhone SE" lo prueban en inglés y en 320 px.
import { devices } from 'playwright-core';
import { launch, newGame, quickStart, playSession, datosInTree, fail, pass, SHOTS, tapVisible } from './_gremlin.mjs';
const en = process.env.LANG_TEST === 'en';
const dev = process.env.DEVICE || 'iPhone 13';
const b = await launch();
try {
  const { page } = await newGame(b, { ...devices[dev], locale: en ? 'en-US' : 'es-ES' });
  await quickStart(page);
  await playSession(page);
  await page.waitForTimeout(2000);
  await tapVisible(page, '.ss-actions button[data-act="tree"], .ss-actions button.primary');
  await page.waitForTimeout(2500);
  const d0 = await datosInTree(page);
  if (!(d0 >= 2)) {
    console.log(`INCONCLUSIVE: hacen falta 2 Datos para comprar «Más tiempo» (hay ${d0})`);
    process.exit(2);
  }
  const name = en ? 'More time' : 'Más tiempo';
  const strip = page.locator(`button.rt-sbtn:has-text("${name}")`).first();
  if (await strip.isVisible().catch(() => false)) await strip.tap();
  else await page.locator(`button.rt-node[aria-label^="${name}"]`).first().tap();
  // The button's top, while all of it is on screen (the sheet slides up and its blocks come in one by one; after a buy
  // it sinks to a peek and comes back).
  const buyY = () =>
    page.evaluate(() => {
      const e = document.querySelector('section.rt-sheet.show button.rt-buy');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight ? r.top : null;
    });
  // Where it rests: on screen and the same y three times in a row, 250 ms apart, after at least `minMs`.
  const settled = async (minMs) => {
    await page.waitForTimeout(minMs);
    const ys = [];
    for (let i = 0; i < 80; i++) {
      ys.push(await buyY());
      const l = ys.slice(-3);
      if (l.length === 3 && l.every((y) => y !== null && Math.abs(y - l[0]) < 0.5)) return l[0];
      await page.waitForTimeout(250);
    }
    return null;
  };
  const y0 = await settled(3000);
  if (y0 === null) fail('la ficha de «Más tiempo» no tiene botón «Comprar»');
  await page.screenshot({ path: `${SHOTS}/T23-antes.png` });
  const bb = await page.locator('section.rt-sheet.show button.rt-buy').boundingBox();
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  // After the sheet's peek (900 ms) and once more a few seconds later: the button rests where the finger is.
  const y1 = await settled(1500);
  if (y1 === null) fail('tras comprar, el botón «Comprar» no vuelve a quedarse quieto en la pantalla');
  await page.screenshot({ path: `${SHOTS}/T23-despues.png` });
  await page.waitForTimeout(4000);
  const y2 = (await buyY()) ?? -1;
  const lv = (await page.locator('section.rt-sheet.show .rt-sh-head').innerText()).replace(/\s+/g, ' ');
  console.log(`«Comprar»: y=${Math.round(y0)} antes, y=${Math.round(y1)} tras la compra, y=${Math.round(y2)} 4 s después; ficha: «${lv}»`);
  if (!/(Nivel|Level) 1/.test(lv)) {
    console.log('INCONCLUSIVE: la compra no se hizo');
    process.exit(2);
  }
  const worst = [y1, y2].reduce((m, y) => (Math.abs(y - y0) > Math.abs(m - y0) ? y : m), y0);
  if (Math.abs(worst - y0) > 2) fail(`tras comprar, el botón «Comprar» se movió de y=${Math.round(y0)} a y=${Math.round(worst)} (${Math.round(worst - y0)} px): un segundo toque rápido cae en el texto`);
  pass(`el botón «Comprar» no se mueve al comprar (y=${Math.round(y0)})`);
} finally {
  await b.close();
}
