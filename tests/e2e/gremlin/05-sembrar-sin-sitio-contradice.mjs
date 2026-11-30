// El botón dice «Sembrar · Sin sitio» mientras el contador de al lado dice «Caben 2 más» / «Cabe 1 más».
// Los dos mensajes se contradicen y el botón parpadea entre «Sin sitio» y «Gratis»/«4 de luz».
import { launch, newGame, quickStart, sowOnce, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  await sowOnce(page);
  const seen = [];
  let shot = false;
  for (let i = 0; i < 150; i++) {
    const s = await page.evaluate(() => { const sub = document.querySelector('small.sow-sub'); const m = document.querySelector('span.mp-meter'); return { sub: sub ? sub.innerText.trim() : '', meter: m ? m.innerText.trim() : '' }; });
    if (/Sin sitio/i.test(s.sub) && /Caben? \d+ más/.test(s.meter)) { seen.push(`«Sembrar · ${s.sub}» junto a «${s.meter}»`); if (!shot) { await page.screenshot({ path: `${SHOTS}/T05-sin-sitio-vs-caben.png` }); shot = true; } }
    if (seen.length >= 3) break;
    await page.waitForTimeout(200);
  }
  if (seen.length) fail(`el botón dice que no hay sitio y el contador dice que sí: ${[...new Set(seen)].join(' | ')}`);
  pass('nunca se contradicen');
} finally { await b.close(); }
