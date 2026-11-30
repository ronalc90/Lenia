// Regla: «ningún botón encima de otro». En un móvil de 320 px (iPhone SE) el botón redondo (i) «¿Por qué cuesta
// esto?», al lado de Sembrar, se monta unos 8 px sobre el botón Borrar: se pisan 336 px² con letra normal y 1004 px²
// con la letra grande del sistema, y tocar el borde de uno puede acabar en el otro (Gremlin 2, n.º 4). Se mira en
// español e inglés, con letra normal y grande; los dos botones han de medir al menos 48 px.
import { launch, newGame, quickStart, fail, pass, SHOTS } from './_gremlin.mjs';
const CASES = [
  { lang: 'es-ES', big: false, tag: 'es, letra normal' },
  { lang: 'en-US', big: false, tag: 'en, letra normal' },
  { lang: 'es-ES', big: true, tag: 'es, letra grande' },
  { lang: 'en-US', big: true, tag: 'en, letra grande' },
];
const b = await launch();
try {
  const problems = [];
  let seen = 0;
  for (const c of CASES) {
    const { ctx, page } = await newGame(b, {
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: c.lang,
      ...(c.big ? { fontSizes: { standard: 24, fixed: 20 } } : {}),
    });
    await quickStart(page);
    await page.locator('button.sow-info').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    await page.locator('button.fab-erase').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 ? { x: q.x, y: q.y, w: q.width, h: q.height } : null; };
      return { info: box('button.sow-info'), erase: box('button.fab-erase') };
    });
    await page.screenshot({ path: `${SHOTS}/T18-info-borrar-320-${c.lang}-${c.big ? 'grande' : 'normal'}.png` });
    await ctx.close();
    console.log(c.tag, JSON.stringify(r));
    if (!r.info || !r.erase) continue;
    seen++;
    const { info: a, erase: e } = r;
    const w = Math.min(a.x + a.w, e.x + e.w) - Math.max(a.x, e.x), h = Math.min(a.y + a.h, e.y + e.h) - Math.max(a.y, e.y);
    const o = w > 0 && h > 0 ? Math.round(w * h) : 0;
    if (o > 0) problems.push(`(${c.tag}) el (i) y Borrar se pisan ${o} px²`);
    for (const [name, q] of [['el (i)', a], ['Borrar', e]]) if (q.w < 47.5 || q.h < 47.5) problems.push(`(${c.tag}) ${name} mide ${Math.round(q.w)}×${Math.round(q.h)} px, menos de 48`);
  }
  if (problems.length) fail(`en 320×568: ${problems.join('; ')}`);
  if (seen < CASES.length) { console.log(`INCONCLUSIVE: el (i) o Borrar no salieron en ${CASES.length - seen} de ${CASES.length} casos`); process.exit(2); }
  pass('el (i) y Borrar no se tocan en 320×568 (es y en, letra normal y grande)');
} finally { await b.close(); }
