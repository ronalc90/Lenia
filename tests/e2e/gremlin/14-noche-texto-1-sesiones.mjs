// LENTO (~15-18 min: juega 7 sesiones). Tras 7 sesiones sin especie, la ficha «Hacia la Noche 2» del Árbol dice
// «Aún no: falta 1 especie (o juega 1 sesiones)»: plural con 1.
import { launch, newGame, quickStart, playSession, nextSession, fail, pass, SHOTS, tapVisible } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  for (let s = 1; s <= 7; s++) {
    if (s > 1) await nextSession(page);
    await playSession(page);
    console.log(`sesión ${s} terminada`);
  }
  await page.waitForTimeout(3000);
  await tapVisible(page, '.ss-actions button[data-act="tree"], .ss-actions button.primary');
  await page.waitForTimeout(3000);
  // VELA may talk first; the night node sits in the centre of the Tree
  const node = await page.locator('button[aria-label^="Nueva noche"]').boundingBox();
  await page.touchscreen.tap(node.x + node.width / 2, node.y + node.height / 2);
  await page.waitForTimeout(2500);
  const t = await page.evaluate(() => [...document.querySelectorAll('section.rt-sheet button.rt-notyet, section.rt-sheet button.rt-buy')].map(b => b.innerText.replace(/\s+/g, ' ')).join(' | '));
  const box = await page.evaluate(() => { const b = document.querySelector('section.rt-sheet .rt-box'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
  await page.screenshot({ path: `${SHOTS}/T14-noche-1-sesiones.png` });
  console.log('ficha de la Noche:', box, '|', t);
  const bad = t.match(/\b1 sesiones\b|\b1 especies\b/);
  if (bad) fail(`la ficha de la Noche dice «${t}» («${bad[0]}»)`);
  pass(`texto: ${t}`);
} finally { await b.close(); }
