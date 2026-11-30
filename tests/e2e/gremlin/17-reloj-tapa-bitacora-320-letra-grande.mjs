// Regla: «el reloj no tapa nada y ningún botón queda tapado». En un iPhone SE (320×568) con la letra del sistema a
// 24 px (CDP Page.setFontSizes 24/20), el texto del reloj («0:15 / Sesión 1») se monta sobre el botón Bitácora: se pisan
// 1431 px² y el punto rojo de «nota nueva» queda debajo de los números (Gremlin 2, n.º 3; la Misión 1 por otro camino:
// ya no tapaba la Luz, ahora tapa la Bitácora). Se mira en español e inglés: el reloj no pisa ningún botón de arriba a la
// derecha ni el número de Luz.
import { launch, newGame, quickStart, fail, pass, SHOTS } from './_gremlin.mjs';
const CASES = [
  { lang: 'es-ES', tag: 'es' },
  { lang: 'en-US', tag: 'en' },
];
const b = await launch();
try {
  const problems = [];
  let seen = 0;
  for (const c of CASES) {
    const { ctx, page } = await newGame(b, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: c.lang, fontSizes: { standard: 24, fixed: 20 } });
    await quickStart(page);
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const box = (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; };
      const shown = (e) => { const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1) return false; for (let a = e; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
      // The clock's text: its m:ss figure and the label under it.
      const t = [...document.querySelectorAll('b')].find((x) => /^\d+:\d\d$/.test(x.textContent.trim()) && x.getBoundingClientRect().y < 100 && shown(x));
      if (!t) return null;
      const parts = [t, ...[...t.parentElement.querySelectorAll('small')].filter(shown)].map(box);
      const x0 = Math.min(...parts.map((p) => p.x)), y0 = Math.min(...parts.map((p) => p.y));
      const clock = { x: x0, y: y0, w: Math.max(...parts.map((p) => p.x + p.w)) - x0, h: Math.max(...parts.map((p) => p.y + p.h)) - y0, text: t.parentElement.innerText.replace(/\n/g, ' / ') };
      // The buttons up on the right (Bitácora, Ajustes, …) and their red dots; the Luz figure on the left.
      const buttons = [...document.querySelectorAll('header button')].filter((e) => shown(e) && box(e).x > clock.x).map((e) => ({ name: e.getAttribute('aria-label') || e.className, ...box(e) }));
      const dots = [...document.querySelectorAll('header button .dot')].filter(shown).map((e) => ({ name: 'punto rojo', ...box(e) }));
      const luzBtn = [...document.querySelectorAll('button')].find((x) => /^(Luz|Glow):/.test(x.getAttribute('aria-label') || ''));
      const num = luzBtn && [...luzBtn.querySelectorAll('span')].find((s) => /^\d+$/.test(s.textContent.trim()));
      return { clock, buttons, dots, luz: num ? { name: `número de Luz «${num.textContent.trim()}»`, ...box(num) } : null };
    });
    await page.screenshot({ path: `${SHOTS}/T17-reloj-320-letra-grande-${c.tag}.png`, clip: { x: 0, y: 0, width: 320, height: 110 } });
    await ctx.close();
    console.log(c.tag, JSON.stringify(r));
    if (!r || !r.buttons.length || !r.luz) continue;
    seen++;
    const inter = (a, q) => { const w = Math.min(a.x + a.w, q.x + q.w) - Math.max(a.x, q.x), h = Math.min(a.y + a.h, q.y + q.h) - Math.max(a.y, q.y); return w > 0 && h > 0 ? Math.round(w * h) : 0; };
    for (const q of [...r.buttons, ...r.dots, r.luz]) {
      const o = inter(r.clock, q);
      if (o > 0) problems.push(`(${c.tag}) el reloj «${r.clock.text}» pisa ${q.name} ${o} px²`);
    }
  }
  if (problems.length) fail(`en 320×568 con letra del sistema de 24 px: ${problems.join('; ')}`);
  if (seen < CASES.length) { console.log(`INCONCLUSIVE: no se vio el reloj, la Bitácora o la Luz en ${CASES.length - seen} de ${CASES.length} casos`); process.exit(2); }
  pass('en 320×568 con letra grande el reloj no pisa la Bitácora, Ajustes ni la Luz (es y en)');
} finally { await b.close(); }
