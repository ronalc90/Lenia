// Regla: «ningún botón queda tapado». Si pausas unos 2 s después de sembrar (antes de que la semilla caiga), el aviso «¡Semilla! ¡Gratis!»
// aparece encima del panel «En pausa»; con letra grande del sistema tapa el botón «Seguir».
// Letra grande simulada con CDP Page.setFontSizes (standard 24, fixed 20). Solo cuenta un aviso que se ve: desde v0.029
// la etiqueta espera, invisible, a que se vaya la tarjeta de pausa.
import { launch, newGame, quickStart, sowOnce, waitLog, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b, { fontSizes: { standard: 24, fixed: 20 } });
  await quickStart(page);
  await sowOnce(page);
  // pause a couple of seconds after sowing, before the seed lands (same timing as the run that found it)
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/T06-antes-de-pausar.png` });
  await page.waitForTimeout(800);
  await page.locator('button.fab-pause').tap();
  await page.locator('text=La placa y el reloj esperan.').waitFor();
  let res = null;
  for (let i = 0; i < 60; i++) {
    res = await page.evaluate(() => { const br = [...document.querySelectorAll('.mo-brief.show')].find(e => { const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05; }); const seg = [...document.querySelectorAll('.pause-card button')].find(b => /Seguir/.test(b.innerText)); if (!br || !seg) return null; const a = br.getBoundingClientRect(), c = seg.getBoundingClientRect(); const ix = Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)), iy = Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)); return { brief: br.innerText.replace(/\s+/g, ' '), overlap: Math.round(ix * iy), seguir: Math.round(c.width * c.height) }; });
    if (res && res.overlap > 0) break;
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `${SHOTS}/T06-semilla-tapa-seguir.png` });
  if (res && res.overlap > res.seguir * 0.3) fail(`el aviso «${res.brief}» tapa ${Math.round(100 * res.overlap / res.seguir)} % del botón «Seguir» del panel de pausa`);
  pass(res ? `solapamiento ${res.overlap}px²` : 'no apareció el aviso sobre el panel');
} finally { await b.close(); }
