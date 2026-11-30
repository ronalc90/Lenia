// Regla: «Nada se encima / textos cortados». El subtítulo del reloj no cabe: «⏸ EN PA…» al pausar y
// «SESSIO…» en inglés (iPhone 13 vertical, letra normal).
import { launch, newGame, quickStart, sowOnce, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const problems = [];
  const clipped = (page) => page.evaluate(() => { const s = document.querySelector('.ss-hudwrap small.s'); if (!s) return null; return { text: s.innerText.trim(), cut: s.scrollWidth > s.clientWidth + 1, sw: s.scrollWidth, cw: s.clientWidth }; });
  { // Spanish, paused
    const { page } = await newGame(b);
    await quickStart(page);
    await sowOnce(page);
    await page.waitForTimeout(1500);
    await page.locator('button.fab-pause').tap();
    await page.locator('text=La placa y el reloj esperan.').waitFor();
    await page.waitForTimeout(800);
    const c = await clipped(page);
    await page.screenshot({ path: `${SHOTS}/T04-reloj-pausa-es.png`, clip: { x: 0, y: 0, width: 390, height: 70 } });
    if (c && c.cut) problems.push(`ES en pausa: «${c.text}» necesita ${c.sw}px y solo tiene ${c.cw}px (se ve «EN PA…»)`);
  }
  { // English, playing
    const { page } = await newGame(b, { locale: 'en-US' });
    await quickStart(page);
    await sowOnce(page);
    await page.waitForTimeout(1500);
    const c = await clipped(page);
    await page.screenshot({ path: `${SHOTS}/T04-reloj-sesion-en.png`, clip: { x: 0, y: 0, width: 390, height: 70 } });
    if (c && c.cut) problems.push(`EN jugando: «${c.text}» necesita ${c.sw}px y solo tiene ${c.cw}px (se ve «SESSIO…»)`);
  }
  if (problems.length) fail(problems.join('; '));
  pass('el subtítulo del reloj cabe');
} finally { await b.close(); }
