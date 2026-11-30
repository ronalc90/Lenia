// Primera visita al Árbol (iPhone 13 vertical): el nombre «Mundo 2 · Frío» sale cortado por el borde izquierdo
// y la pista «¡Toca el cuadro que brilla!» se pone encima de cuadros del Árbol (Cuaderno de campo, Cultivo, Pipeta).
import { launch, newGame, quickStart, playSession, fail, pass, SHOTS, tapVisible } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  await playSession(page);
  await page.waitForTimeout(2000);
  await tapVisible(page, '.ss-actions button[data-act="tree"], .ss-actions button.primary');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${SHOTS}/T09-arbol.png` });
  const r = await page.evaluate(() => {
    const out = [];
    for (const n of document.querySelectorAll('span.rt-name')) { const q = n.getBoundingClientRect(); if (q.width > 2 && (q.left < -1 || q.right > innerWidth + 1)) out.push(`el nombre «${n.textContent.trim()}» se sale de la pantalla (x ${Math.round(q.left)}…${Math.round(q.right)})`); }
    const hint = document.querySelector('.rt-hint'); const hr = hint && hint.getBoundingClientRect();
    if (hr && hr.width > 2 && getComputedStyle(hint).visibility !== 'hidden') {
      for (const node of document.querySelectorAll('button.rt-node')) { const q = node.getBoundingClientRect(); if (q.width < 2) continue; const ix = Math.max(0, Math.min(q.right, hr.right) - Math.max(q.left, hr.left)), iy = Math.max(0, Math.min(q.bottom, hr.bottom) - Math.max(q.top, hr.top)); if (ix * iy > 0.25 * q.width * q.height) out.push(`la pista «${hint.innerText.trim()}» tapa el cuadro «${node.getAttribute('aria-label')}»`); }
    }
    return out;
  });
  if (r.length) fail(r.join('; '));
  pass('el Árbol se ve entero');
} finally { await b.close(); }
