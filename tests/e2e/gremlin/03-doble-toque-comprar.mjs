// Misión 1: «Pulsar comprar dos veces seguidas muy rápido». Un doble toque (dos toques seguidos, como un dedo
// que rebota) en «Comprar Más tiempo» compra DOS niveles: gasta 2 + 3 = 5 Datos en vez de 2.
import { launch, newGame, quickStart, playSession, nextSession, datosInTree, fail, pass, SHOTS, tapVisible } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  await playSession(page);            // sesión 1 (≥ 4 Datos)
  await nextSession(page);
  await playSession(page);            // sesión 2 (≥ 3 Datos más: «Nunca menos de 3»)
  await page.waitForTimeout(2000);
  await tapVisible(page, '.ss-actions button[data-act="tree"], .ss-actions button.primary');
  await page.waitForTimeout(2500);
  const d0 = await datosInTree(page);
  await page.locator('button.rt-sbtn:has-text("Más tiempo")').tap();
  await page.waitForTimeout(1500);
  const lv0 = (await page.locator('.rt-sh-head').innerText()).replace(/\s+/g, ' ');
  // wait until the sheet has finished sliding up (the buy button stops moving)
  let buy = null;
  for (let i = 0; i < 40; i++) { const a = await page.locator('button.rt-buy').boundingBox(); await page.waitForTimeout(250); const c = await page.locator('button.rt-buy').boundingBox(); if (a && c && Math.abs(a.y - c.y) < 0.5) { buy = c; break; } }
  await page.touchscreen.tap(buy.x + buy.width / 2, buy.y + buy.height / 2);
  await page.touchscreen.tap(buy.x + buy.width / 2, buy.y + buy.height / 2);
  await page.waitForTimeout(2500);
  const d1 = await datosInTree(page);
  const lv1 = (await page.locator('.rt-sh-head').innerText()).replace(/\s+/g, ' ');
  await page.screenshot({ path: `${SHOTS}/T03-doble-toque-comprar.png` });
  console.log(`antes: ${d0} Datos, «${lv0}»; después del doble toque: ${d1} Datos, «${lv1}»`);
  if (d0 < 5) { console.log('INCONCLUSIVE: hacen falta 5 Datos para que se note'); process.exit(2); }
  if (/Nivel 2/.test(lv1) || d0 - d1 > 2) fail(`un doble toque en «Comprar» compró dos niveles (${lv0} → ${lv1}) y gastó ${d0 - d1} Datos en vez de 2`);
  pass(`un doble toque compró un solo nivel (gastó ${d0 - d1})`);
} finally { await b.close(); }
