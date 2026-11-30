// Regla: «ningún botón queda tapado». En el tutorial (móvil vertical), la caja de VELA se pone encima de los
// botones «Pausa» y «Limpiar placa» de la placa.
import { launch, newGame, fail, pass, URL, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.locator('text=/Toca para empezar/').tap();
  await page.locator('button:has-text("Saltar intro")').tap();
  await page.getByTestId('tutorial-skip').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(2500);
  const cov = await page.evaluate(() => ['button.fab-pause', 'button.fab-clean'].map(sel => { const b = document.querySelector(sel); const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return h && !b.contains(h) ? `«${b.getAttribute('aria-label')}» tapado por ${h.closest('.sty-box') ? 'la caja de VELA' : h.className}` : null; }).filter(Boolean));
  await page.screenshot({ path: `${SHOTS}/T13-tutorial-tapa-pausa.png` });
  if (cov.length) fail(cov.join('; '));
  pass('los botones de la placa se ven');
} finally { await b.close(); }
