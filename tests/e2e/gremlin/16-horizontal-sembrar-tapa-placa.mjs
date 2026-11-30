// Regla: «nada se encima, ningún botón queda tapado»; las criaturas viven en la placa y hay que poder tocarlas. Con el
// móvil en horizontal (568×320), la placa redonda se encoge a Ø≈158 px y el chip «Caben N más», el botón Sembrar y su
// (i) quedan encima del disco (el 76 % de Sembrar cae dentro). En 844×390 la placa mide Ø≈137 px y debajo queda una
// franja negra (Gremlin 2, n.º 1). Se mira en 568×320 con letra normal y grande y en 844×390: ni Sembrar, ni su (i),
// ni el chip encima de la placa; la placa tan alta como su panel (sin franja negra debajo).
// La placa se busca en la captura (el disco oscuro de agar sobre la mesa clara), no se supone en el centro del lienzo.
import { launch, newGame, quickStart, fail, pass, SHOTS } from './_gremlin.mjs';

const CASES = [
  { w: 568, h: 320, big: false, tag: '568×320' },
  { w: 568, h: 320, big: true, tag: '568×320, letra grande' },
  { w: 844, h: 390, big: false, tag: '844×390' },
];

/** The round dish in a screenshot of the dish panel: the largest dark disc (agar) on the light bench, CSS px. */
async function findDish(page) {
  const info = await page.evaluate(() => {
    const c = document.querySelector('canvas.gl-dish');
    const panel = c?.parentElement;
    if (!c || !panel) return null;
    const r = c.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    // Everything drawn over the dish that is dark too (buttons, chips, VELA's box, notices) is left out of the search;
    // not the layers that span the screen.
    const masks = [];
    for (const e of document.querySelectorAll('button, .mp-meter, .mode-pill, .toast, .bl-objective, .dish-hint, [class^="sty-"], [class*=" sty-"]')) {
      const q = e.getBoundingClientRect();
      if (q.width < 1 || q.height < 1 || q.width * q.height > 0.5 * r.width * r.height) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      masks.push([q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]);
    }
    return { canvas: { x: r.x, y: r.y, width: r.width, height: r.height }, panel: { x: p.x, y: p.y, w: p.width, h: p.height }, masks };
  });
  if (!info) return null;
  const buf = await page.screenshot({ clip: info.canvas, scale: 'css' });
  const helper = await page.context().browser().newPage();
  const disc = await helper.evaluate(async ({ b64, masks }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    const luma = (x, y) => { const i = (y * W + x) * 4; return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; };
    const hidden = (x, y) => masks.some(([l, t, r, b]) => x >= l - 2 && x <= r + 2 && y >= t - 2 && y <= b + 2);
    // The glass's edge: where the dark agar meets the light bench, seen from outside (a creature's glow is inside).
    // From each side of each row and column, the first dark pixel with bench just before it; then a circle through
    // those points (least squares), twice, dropping the points far from the first circle.
    const DARK = 70, BENCH = 120, GAP = 3;
    const pts = [];
    const scan = (n, len, at) => {
      for (let i = 0; i < n; i += 2) for (const dir of [1, -1]) {
        for (let k = dir > 0 ? GAP : len - 1 - GAP; k >= GAP && k < len - GAP; k += dir) {
          const [x, y] = at(i, k), [px, py] = at(i, k - dir * GAP);
          if (hidden(x, y) || hidden(px, py)) break;
          if (luma(x, y) < DARK) { if (luma(px, py) > BENCH) pts.push([x, y]); break; }
        }
      }
    };
    scan(H, W, (i, k) => [k, i]);
    scan(W, H, (i, k) => [i, k]);
    const fit = (ps) => {
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sz = 0, sxz = 0, syz = 0;
      for (const [x, y] of ps) { const z = x * x + y * y; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sz += z; sxz += x * z; syz += y * z; }
      const n = ps.length;
      const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
      const A = [sxx, sxy, sx, sxy, syy, sy, sx, sy, n], v = [-sxz, -syz, -sz], D0 = det3(A);
      if (!(Math.abs(D0) > 1e-9)) return null;
      const col = (j) => A.map((a, k) => (k % 3 === j ? v[(k / 3) | 0] : a));
      const [Dd, Ee, Ff] = [0, 1, 2].map((j) => det3(col(j)) / D0);
      const cx = -Dd / 2, cy = -Ee / 2, r2 = cx * cx + cy * cy - Ff;
      return r2 > 0 ? { cx, cy, r: Math.sqrt(r2) } : null;
    };
    if (pts.length < 12) return null;
    let circle = fit(pts);
    if (!circle) return null;
    const near = pts.filter(([x, y]) => Math.abs(Math.hypot(x - circle.cx, y - circle.cy) - circle.r) < 4);
    if (near.length >= 12) circle = fit(near) ?? circle;
    return { ...circle, points: pts.length };
  }, { b64: buf.toString('base64'), masks: info.masks });
  await helper.close();
  if (!disc) return null;
  return { ...info, disc: { cx: info.canvas.x + disc.cx, cy: info.canvas.y + disc.cy, r: disc.r } };
}

const b = await launch();
try {
  const problems = [];
  let seen = 0;
  for (const c of CASES) {
    const { ctx, page } = await newGame(b, {
      viewport: { width: c.w, height: c.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: 'light',
      ...(c.big ? { fontSizes: { standard: 24, fixed: 20 } } : {}),
    });
    await quickStart(page);
    await page.locator('button.sow-btn').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const found = await findDish(page);
    const boxes = await page.evaluate(() => Object.fromEntries([['Sembrar', 'button.sow-btn'], ['su (i)', 'button.sow-info'], ['el chip «Caben N más»', '.sow-wrap .mp-meter']].map(([n, s]) => {
      const e = document.querySelector(s); const q = e && e.getBoundingClientRect();
      return [n, q && q.width > 0 && q.height > 0 ? { x: q.x, y: q.y, w: q.width, h: q.height } : null];
    })));
    await page.screenshot({ path: `${SHOTS}/T16-horizontal-${c.w}x${c.h}${c.big ? '-grande' : ''}.png` });
    await ctx.close();
    console.log(c.tag, JSON.stringify({ disc: found?.disc, canvas: found?.canvas, panel: found?.panel, boxes }));
    if (!found || !boxes.Sembrar) continue;
    seen++;
    const { disc, canvas, panel } = found;
    for (const [name, q] of Object.entries(boxes)) {
      if (!q) continue;
      let inside = 0, n = 0;
      for (let x = q.x; x < q.x + q.w; x += 2) for (let y = q.y; y < q.y + q.h; y += 2) { n++; if ((x - disc.cx) ** 2 + (y - disc.cy) ** 2 < disc.r * disc.r) inside++; }
      if (inside / n >= 0.05) problems.push(`(${c.tag}) ${name} queda ${Math.round((100 * inside) / n)} % encima de la placa (disco Ø${Math.round(2 * disc.r)} px)`);
    }
    // As large as the remaining area allows: the dish as tall as its panel (the glass and its margin take ~10 %).
    if (2 * disc.r < 0.85 * panel.h) problems.push(`(${c.tag}) la placa mide Ø${Math.round(2 * disc.r)} px en un panel de ${Math.round(panel.h)} px de alto`);
    const band = Math.round(panel.y + panel.h - (canvas.y + canvas.height));
    if (band > 2) problems.push(`(${c.tag}) franja negra de ${band} px bajo la placa`);
  }
  if (problems.length) fail(`en horizontal: ${problems.join('; ')}`);
  if (seen < CASES.length) { console.log(`INCONCLUSIVE: no se encontró la placa o Sembrar en ${CASES.length - seen} de ${CASES.length} casos`); process.exit(2); }
  pass('en horizontal ni Sembrar, ni su (i), ni el chip tapan la placa, que es tan alta como su panel');
} finally { await b.close(); }
