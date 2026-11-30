// Cierras la pestaña al acabar la sesión 1 y vuelves 1 minuto después: sale «Mientras no estabas: +0 de luz en 1 min» (un aviso que no da nada)
// y se monta encima de la ficha «Sesión 2», tapando su botón «¡Empezar!».
import { launch, newGame, quickStart, playSession, fail, pass, URL, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { ctx, page: first } = await newGame(b);
  await quickStart(first);
  await playSession(first, { taps: false });
  await first.waitForTimeout(3000);
  await first.close();                        // el jugador cierra la pestaña…
  await new Promise(r => setTimeout(r, 70000)); // …y vuelve un minuto después
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.locator('text=/Toca para empezar/').tap();
  await page.waitForTimeout(6000);
  const r = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.big-card, .modal-wrap')].find(e => /Mientras no estabas/.test(e.innerText) && e.getBoundingClientRect().height > 0);
    const go = document.querySelector('button[data-act="go"]');
    let goCovered = null;
    if (go) { const q = go.getBoundingClientRect(); const h = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); goCovered = !(h && go.contains(h)); }
    return card ? { text: card.innerText.replace(/\s+/g, ' '), goCovered } : null;
  });
  await page.screenshot({ path: `${SHOTS}/T11-mientras-no-estabas.png` });
  if (r && /\+0\b/.test(r.text)) fail(`aparece «${r.text}» (no ganaste nada)${r.goCovered ? ' y tapa el botón «¡Empezar!» de la ficha de la sesión' : ''}`);
  pass(r ? `aviso con contenido: ${r.text}` : 'no apareció el aviso vacío');
} finally { await b.close(); }
