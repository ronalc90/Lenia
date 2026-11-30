// Pantalla pequeña (320×568, móvil): el reloj de la barra de arriba se monta encima del número de Luz
// (el «25» queda medio tapado) y el subtítulo «Sesión 1» desaparece. Regla: «Nada se encima».
import { launch, newGame, quickStart, sowOnce, fail, pass, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await quickStart(page);
  await sowOnce(page);
  await page.waitForTimeout(2000);
  const r = await page.evaluate(() => {
    const hud = [...document.querySelectorAll('button')].find(x => /^(Luz|Glow):/.test(x.getAttribute('aria-label') || ''));
    const num = hud && [...hud.querySelectorAll('span')].find(s => /^\d+$/.test(s.textContent.trim()));
    const clock = document.querySelector('.ss-hudwrap');
    if (!num || !clock) return null;
    // the visible pill of the clock = the widest child with a background
    const pill = [...clock.querySelectorAll('*')].concat([clock]).map(e => e.getBoundingClientRect()).filter(q => q.width > 60 && q.height > 30).sort((a, b) => a.width - b.width)[0] || clock.getBoundingClientRect();
    const a = num.getBoundingClientRect();
    const ix = Math.max(0, Math.min(a.right, pill.right) - Math.max(a.left, pill.left)), iy = Math.max(0, Math.min(a.bottom, pill.bottom) - Math.max(a.top, pill.top));
    const sub = clock.querySelector('small.s'); const sr = sub ? sub.getBoundingClientRect() : null;
    return { num: num.textContent.trim(), numBox: [a.left | 0, a.right | 0], pill: [pill.left | 0, pill.right | 0], overlapPx: Math.round(ix), subVisible: !!sr && sr.width > 2 && sr.height > 2 && getComputedStyle(sub).display !== 'none' && getComputedStyle(sub).visibility !== 'hidden' };
  });
  await page.screenshot({ path: `${SHOTS}/T08-pantalla-pequena-hud.png`, clip: { x: 0, y: 0, width: 320, height: 70 } });
  console.log(JSON.stringify(r));
  const problems = [];
  if (r && r.overlapPx > 2) problems.push(`el reloj (x ${r.pill[0]}…${r.pill[1]}) tapa ${r.overlapPx}px del número de Luz «${r.num}» (x ${r.numBox[0]}…${r.numBox[1]})`);
  if (r && !r.subVisible) problems.push('el subtítulo «Sesión 1» del reloj no se ve');
  if (problems.length) fail(problems.join('; '));
  pass('la barra de arriba cabe en 320px');
} finally { await b.close(); }
