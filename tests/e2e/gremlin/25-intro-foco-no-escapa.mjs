// Gremlin 2 (observación del foco): durante la intro, Tab salía del cuadro de la intro y llegaba a los botones del juego
// que hay detrás (Luz, Bitácora, Silenciar). Con la intro abierta el teclado se queda en ella; sus botones («Siguiente»,
// «Saltar intro», el clic de un lector de pantalla) siguen funcionando y, al cerrarla, Tab vuelve a llegar al juego.
import { launch, URL, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  // Solo teclado: Enter pasa la portada.
  await page.locator('text=/Toca para empezar|Tap to begin/').waitFor({ timeout: 90000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter');
  await page.locator('.bl-intro').waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  /** What has the keyboard focus: inside the intro, nothing (the page), or a control outside it (its name). */
  const focus = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body || a === document.documentElement) return { where: 'page' };
      if (a.closest('.bl-intro')) return { where: 'intro' };
      return { where: 'out', name: (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().replace(/\s+/g, ' ').slice(0, 40) };
    });
  const escaped = new Set();
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(150);
    const f = await focus();
    if (f.where === 'out') escaped.add(f.name);
  }
  await page.screenshot({ path: `${SHOTS}/T25-intro-tab.png` });
  if (escaped.size) fail(`durante la intro, Tab sale del cuadro y llega a botones del juego que hay detrás: ${[...escaped].map((n) => `«${n}»`).join(', ')}`);

  // Sus botones siguen funcionando: «Siguiente» con el teclado y con el clic de un lector de pantalla (sin puntero).
  const panel = () => page.evaluate(() => document.querySelector('.bl-intro')?.getAttribute('data-panel'));
  const p0 = await panel();
  await page.locator('[data-testid="intro-next"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  const p1 = await panel();
  if (p1 === p0) fail('con la intro abierta, Enter sobre «Siguiente» no pasa la página');
  await page.evaluate(() => document.querySelector('[data-testid="intro-next"]').click());
  await page.waitForTimeout(1200);
  if ((await panel()) === p1) fail('el clic de un lector de pantalla en «Siguiente» no pasa la página');
  await page.locator('[data-testid="intro-skip"]').click();
  await page.waitForTimeout(2500);
  if (await page.evaluate(() => !!document.querySelector('.bl-intro:not(.out)'))) fail('«Saltar intro» no cierra la intro');

  // Cerrada la intro, el juego vuelve a recibir el teclado.
  let reached = null;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(120);
    const f = await focus();
    if (f.where === 'out') reached = f.name;
  }
  if (!reached) fail('después de la intro, Tab no llega a ningún botón del juego: el fondo sigue inerte');
  pass(`Tab no sale de la intro; después llega al juego («${reached}»)`);
} finally {
  await b.close();
}
