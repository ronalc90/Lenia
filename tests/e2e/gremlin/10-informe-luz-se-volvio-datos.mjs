// El informe de la primera sesión dice «¡Primera sesión! Tu luz se volvió Datos.» aunque la línea de arriba
// dice que la luz dio «0 Datos» (menos de 25 de luz). El mensaje contradice la cuenta.
import { launch, newGame, quickStart, playSession, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b);
  await quickStart(page);
  await playSession(page, { taps: false });   // sin tocar: menos de 25 de luz
  await page.waitForTimeout(3000);
  const sheet = (await page.locator('.ss-rp-sheet').innerText()).replace(/\s+/g, ' ');
  const side = (await page.locator('.ss-rp-side').innerText()).replace(/\s+/g, ' ');
  await page.screenshot({ path: `${SHOTS}/T10-informe.png` });
  console.log('INFORME:', sheet, '|', side);
  const zero = /÷ 25 0 Datos/.test(sheet);
  if (zero && /Tu luz se volvió Datos/.test(side)) fail(`la luz dio 0 Datos («${(sheet.match(/Luz recogida \d+/) || [''])[0]} ÷ 25 0 Datos») pero VELA dice «Tu luz se volvió Datos»`);
  pass(zero ? 'el mensaje no dice que la luz se volvió Datos' : 'esta vez la luz llegó a 25 (no se puede comprobar)');
} finally { await b.close(); }
