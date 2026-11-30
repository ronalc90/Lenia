// Gremlin 2 #5: en un móvil de 320×568 el aviso «Nueva nota en la Bitácora» / «New note in the Journal» salía cortado:
// su caja era estrechísima (sobraba sitio a los lados) y el texto, que necesitaba 3 o 4 líneas, tenía 2 («New note i…»).
// Con la letra grande del sistema pasaba también con «Logro: Primera semilla». Ningún aviso corta su texto, y uno
// largo usa el ancho que hay. Juega en español, en inglés y en español con letra grande.
import { devices } from 'playwright-core';
import { launch, URL, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
const seen = [];
try {
  for (const run of [
    { lang: 'es', locale: 'es-ES' },
    { lang: 'en', locale: 'en-US' },
    { lang: 'es', locale: 'es-ES', big: true },
  ]) {
    const tag = `${run.lang}${run.big ? '-letra-grande' : ''}`;
    const ctx = await b.newContext({ ...devices['iPhone SE'], locale: run.locale });
    const page = await ctx.newPage();
    if (run.big) await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 24, fixed: 20 } });
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.locator('text=/Toca para empezar|Tap to begin/').tap();
    const skip = page.locator('button.bl-intro-skip:visible');
    await skip.waitFor({ timeout: 60000 });
    await page.waitForTimeout(800);
    await skip.tap();
    await page.waitForTimeout(3000);
    await page.locator('button.sow-btn').tap();
    const t0 = Date.now();
    let bad = null;
    while (Date.now() - t0 < 40000 && !bad) {
      const toasts = await page.evaluate(() =>
        [...document.querySelectorAll('.toasts > .toast:not(.out)')]
          .filter((e) => e.getBoundingClientRect().width > 0)
          .map((e) => {
            const tt = e.querySelector('.tt');
            const r = e.getBoundingClientRect();
            const q = tt.getBoundingClientRect();
            const dish = e.closest('.bl-dish').getBoundingClientRect();
            const lh = parseFloat(getComputedStyle(tt).lineHeight) || q.height;
            return { t: tt.innerText.replace(/\n/g, ' '), sh: tt.scrollHeight, ch: tt.clientHeight, sw: tt.scrollWidth, cw: tt.clientWidth, cut: q.bottom > r.bottom + 1 || q.right > r.right + 1 || r.left < -1 || r.right > innerWidth + 1, lines: Math.round(q.height / lh), w: Math.round(r.width), dishW: Math.round(dish.width) };
          }),
      );
      for (const x of toasts) {
        if (!seen.includes(`${tag}: «${x.t}»`)) seen.push(`${tag}: «${x.t}»`);
        if (x.sh > x.ch + 2 || x.sw > x.cw + 1 || x.cut) bad = `aviso cortado en 320×568 (${tag}): «${x.t}» necesita ${x.sh} px de alto y su caja mide ${x.ch} px`;
        else if (x.lines >= 3 && x.w < 0.8 * x.dishW) bad = `aviso estrecho en 320×568 (${tag}): «${x.t}» ocupa ${x.lines} líneas en una caja de ${x.w} px, con ${x.dishW} px de placa`;
        if (bad) await page.screenshot({ path: `${SHOTS}/T24-aviso-${tag}.png` });
      }
      if (!bad) await page.waitForTimeout(250);
    }
    await ctx.close();
    if (bad) fail(bad);
  }
  if (!seen.length) {
    console.log('INCONCLUSIVE: no salió ningún aviso en 40 s');
    process.exit(2);
  }
  pass(`ningún aviso cortado: ${seen.join('; ')}`);
} finally {
  await b.close();
}
