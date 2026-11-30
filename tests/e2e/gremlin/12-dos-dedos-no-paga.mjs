// Regla: «Cada toque a una criatura es un Pulso que da Luz». Si tocas la criatura con dos dedos a la vez
// (como hace un niño), no sale ningún Pulso: 0 de luz. Con un dedo, en la misma partida, sí paga.
// Los toques se mandan como eventos táctiles reales (CDP Input.dispatchTouchEvent).
import { launch, newGame, quickStart, sowOnce, waitLog, findCreatures, lightValue, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { ctx, page } = await newGame(b);
  const cdp = await ctx.newCDPSession(page);
  const touch = async (pts) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  await quickStart(page);
  await sowOnce(page);
  await waitLog(page, /¡VIDA!/);
  await page.waitForTimeout(1500);
  let two = 0, one = 0;
  for (let i = 0; i < 5; i++) { const c = (await findCreatures(page))[0]; if (!c) continue; const l0 = await lightValue(page); await touch([[c.x, c.y], [c.x + 6, c.y + 6]]); await page.waitForTimeout(700); two += (await lightValue(page)) - l0; }
  for (let i = 0; i < 5; i++) { const c = (await findCreatures(page))[0]; if (!c) continue; const l0 = await lightValue(page); await touch([[c.x, c.y]]); await page.waitForTimeout(700); one += (await lightValue(page)) - l0; }
  await page.screenshot({ path: `${SHOTS}/T12-dos-dedos.png` });
  console.log(`5 toques con dos dedos: +${two} de luz; 5 toques con un dedo: +${one} de luz`);
  if (one === 0) { console.log('INCONCLUSIVE: tampoco pagó con un dedo (la criatura se fue o murió)'); process.exit(2); }
  if (two === 0) fail(`tocar la criatura con dos dedos a la vez no da nada (+0 en 5 toques), con un dedo sí (+${one})`);
  pass(`con dos dedos paga +${two}`);
} finally { await b.close(); }
