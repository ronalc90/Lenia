// Gremlin 2 #7: en una pestaña normal del navegador del móvil (Pixel 7), con Ajustes (⚙) abierto, el botón o el gesto
// «atrás» de Android sacaba del juego a la página anterior en vez de cerrar el panel (Escape sí lo cerraba).
// Con un panel abierto, «atrás» cierra el de arriba y sigue en el juego; sin nada abierto, «atrás» sale como siempre,
// también justo después de cerrar un panel con su ✕ (una sola pulsación, sin recargar nada).
import { devices } from 'playwright-core';
import { launch, newGame, quickStart, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b, { ...devices['Pixel 7'], locale: 'es-ES' });
  // «Atrás» necesita una página anterior: la del navegador antes de abrir el juego.
  await page.goto('about:blank');
  await quickStart(page);
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window.__mismaPagina = 1));
  const here = async () => page.url() !== 'about:blank' && (await page.evaluate(() => window.__mismaPagina === 1).catch(() => false));
  const back = async () => {
    await page.goBack({ timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(2000);
  };
  const settingsOpen = () => page.evaluate(() => [...document.querySelectorAll('.modal-wrap:not(.out) .modal')].some((m) => /Ajustes/.test(m.getAttribute('aria-label') || '')));
  const openSettings = async () => {
    await page.locator('button.hud-btn[aria-label="Ajustes"]').tap();
    await page.waitForTimeout(1500);
    if (!(await settingsOpen())) fail('no se pudo abrir Ajustes');
  };

  // 1. Ajustes abierto: «atrás» lo cierra y el juego sigue.
  await openSettings();
  await page.screenshot({ path: `${SHOTS}/T22-ajustes.png` });
  await back();
  if (!(await here())) fail(`con Ajustes abierto, «atrás» lleva a ${page.url()} (se sale del juego en vez de cerrar el panel)`);
  if (await settingsOpen()) fail('con Ajustes abierto, «atrás» no cerró Ajustes');

  // 2. El Bestiario (un cajón): igual.
  await page.locator('button.dock-bestiary').tap();
  await page.waitForTimeout(1500);
  const drawerOpen = () => page.evaluate(() => { const d = document.querySelector('.bl-drawer'); return !!d && !d.hidden; });
  if (!(await drawerOpen())) fail('no se pudo abrir el Bestiario');
  await back();
  if (!(await here())) fail(`con el Bestiario abierto, «atrás» lleva a ${page.url()} (se sale del juego en vez de cerrar el cajón)`);
  if (await drawerOpen()) fail('con el Bestiario abierto, «atrás» no lo cerró');

  // 3. Ajustes cerrado con su ✕: no queda nada abierto y UNA pulsación de «atrás» sale del juego.
  await openSettings();
  await page.locator('.modal-wrap:not(.out) .modal-close').first().tap();
  await page.waitForTimeout(2000);
  if (await settingsOpen()) fail('el ✕ no cerró Ajustes');
  if (!(await here())) fail('cerrar Ajustes con su ✕ recargó la página o salió del juego');
  await page.screenshot({ path: `${SHOTS}/T22-cerrado.png` });
  await back();
  if (page.url() !== 'about:blank') fail(`tras cerrar Ajustes con su ✕, la primera pulsación de «atrás» no salió del juego (sigue en ${page.url()}): queda una entrada de más en el historial`);
  pass('«atrás» cierra el panel abierto y, sin nada abierto, sale con una sola pulsación');
} finally {
  await b.close();
}
