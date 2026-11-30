// Shared helpers for the Gremlin black-box tests (adversarial QA of v0.028, docs: tests/e2e/gremlin/README.md).
// Everything here only looks at the screen (DOM text, element boxes, screenshots) and acts like a finger would: no
// debug handle, so they run against a production build or the live site. Each test starts in a fresh browser context.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, devices } from 'playwright-core';
import { findChromium } from '../vite-server.mjs';
export { devices };
/** The game under test: the runner (run.mjs) points it at a local build; alone it plays the live site. */
export const URL = process.env.BIOLUMA_URL || 'https://bioluma-xi.vercel.app';
export const SHOTS = process.env.GREMLIN_SHOTS || path.join(tmpdir(), 'bioluma-gremlin-shots');
mkdirSync(SHOTS, { recursive: true });
export async function launch() {
  return chromium.launch({ executablePath: findChromium(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
}
export function fail(msg) { console.log('FAIL: ' + msg); process.exit(1); }
export function pass(msg = '') { console.log('PASS' + (msg ? ': ' + msg : '')); process.exit(0); }
// Records every text that appears on screen, with a timestamp in seconds.
export const RECORDER = () => {
  window.__log = []; const t0 = performance.now();
  const rec = (n) => { const el = n.nodeType === 3 ? n.parentElement : n; if (!el || !el.isConnected) return; const t = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' '); if (!t || t.length > 200) return; window.__log.push(`${((performance.now() - t0) / 1000).toFixed(2)} ${el.tagName.toLowerCase()}.${(el.className && el.className.baseVal === undefined ? el.className : '').toString().split(' ')[0]} | ${t}`); };
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') rec(m.target); for (const n of m.addedNodes) rec(n); } }).observe(document, { subtree: true, childList: true, characterData: true });
};
export async function newGame(browser, opts = {}) {
  const { fontSizes, ...rest } = opts;
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'es-ES', ...rest });
  await ctx.addInitScript(RECORDER);
  const page = await ctx.newPage();
  if (fontSizes) { const cdp = await ctx.newCDPSession(page); await cdp.send('Page.setFontSizes', { fontSizes }); }
  return { ctx, page };
}
export async function waitLog(page, re, timeout = 150000) { await page.waitForFunction((src) => window.__log.some(l => new RegExp(src).test(l)), re.source, { timeout }); }
export async function tapBox(page, loc) { const bb = await loc.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
// Splash -> skip intro -> skip tutorial (two taps: the game asks "¿Seguro?")
export async function quickStart(page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.locator('text=/Toca para empezar|Tap to begin/').tap();
  await page.locator('button:has-text("Saltar intro"), button:has-text("Skip intro")').first().tap();
  const s = page.getByTestId('tutorial-skip');
  for (let attempt = 0; attempt < 3; attempt++) {
    await s.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    if (!(await s.isVisible().catch(() => false))) break;
    await page.waitForTimeout(1500);
    const bb = await s.boundingBox(); if (!bb) break;
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(250);
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(1500);
  }
}
export async function lightValue(page) {
  const a = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^(Luz|Glow):/.test(x.getAttribute('aria-label') || '')); return b ? b.getAttribute('aria-label') : ''; });
  const m = a.match(/:\s*([\d.,]+)/); return m ? parseFloat(m[1].replace(/\./g, '').replace(',', '.')) : NaN;
}
export async function sowOnce(page, { timeout = 60000 } = {}) {
  const sow = page.locator('button[aria-label^="Sembrar"], button[aria-label^="Sow"]').first();
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const lab = (await sow.getAttribute('aria-label').catch(() => '')) || '';
    if (/Gratis|de luz|Free|glow/i.test(lab) && !/Sin sitio|No room|Espera|Wait|Llena|Full/i.test(lab)) { const bb = await sow.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); return lab; }
    await page.waitForTimeout(400);
  }
  return null;
}
export async function reportShown(page) { return page.evaluate(() => [...document.querySelectorAll('.ss-actions')].some(a => a.getBoundingClientRect().height > 0 && getComputedStyle(a).visibility !== 'hidden')); }
// Glowing blobs (creatures) inside the dish, from a screenshot decoded in a helper tab. CSS px centres.
const helpers = new WeakMap();
export async function findCreatures(page, { minPx = 25, cyan = false } = {}) {
  const dish = await page.locator('canvas.gl-dish').boundingBox();
  const buf = await page.screenshot({ clip: dish, scale: 'css' });
  const browser = page.context().browser();
  let helper = helpers.get(browser); if (!helper || helper.isClosed()) { helper = await browser.newPage(); helpers.set(browser, helper); }
  const blobs = await helper.evaluate(async ({ b64, minPx, cyan }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height, S = 3, gw = Math.ceil(W / S), gh = Math.ceil(H / S); const grid = new Uint8Array(gw * gh);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 * 0.86;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if ((x - cx) ** 2 + (y - cy) ** 2 > R * R) continue; const i = (y * W + x) * 4; if (cyan ? (d[i + 1] > 170 && d[i + 2] > 200 && d[i] < 160) : (d[i + 2] > 140 && d[i + 2] - d[i] > 50)) grid[Math.floor(y / S) * gw + Math.floor(x / S)]++; }
    const seen = new Uint8Array(gw * gh), out = [];
    for (let k = 0; k < gw * gh; k++) {
      if (grid[k] < 2 || seen[k]) continue;
      const st = [k]; seen[k] = 1; let n = 0, sx = 0, sy = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      while (st.length) { const q = st.pop(); const qx = q % gw, qy = (q / gw) | 0; n += grid[q]; sx += qx * grid[q]; sy += qy * grid[q]; x0 = Math.min(x0, qx); x1 = Math.max(x1, qx); y0 = Math.min(y0, qy); y1 = Math.max(y1, qy);
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const nk = ny * gw + nx; if (!seen[nk] && grid[nk] >= 1) { seen[nk] = 1; st.push(nk); } } }
      if (n >= minPx) out.push({ x: (sx / n + 0.5) * S, y: (sy / n + 0.5) * S, n, w: (x1 - x0 + 1) * S, h: (y1 - y0 + 1) * S });
    }
    return out.sort((a, b) => b.n - a.n);
  }, { b64: buf.toString('base64'), minPx, cyan });
  return blobs.map(o => ({ ...o, x: dish.x + o.x, y: dish.y + o.y }));
}
// Play until the end-of-session report: sow once, tap the biggest creature every ~0.5 s.
export async function playSession(page, { taps = true, maxMs = 600000 } = {}) {
  const t0 = Date.now(); let n = 0;
  const meter = () => page.evaluate(() => { const m = document.querySelector('span.mp-meter'); return m ? m.innerText.trim() : ''; });
  // sow until the game shows the seed was taken (the «Caben N más» meter changes)
  for (let k = 0; k < 4; k++) {
    const m0 = await meter();
    if (!(await sowOnce(page))) continue;
    let ok = false;
    for (let w = 0; w < 20 && !ok; w++) { await page.waitForTimeout(500); ok = (await meter()) !== m0 || await reportShown(page); }
    if (ok) break;
  }
  while (Date.now() - t0 < maxMs) {
    if (await reportShown(page)) return n;
    if (taps) { const cs = await findCreatures(page).catch(() => []); if (cs.length) { await page.touchscreen.tap(cs[0].x, cs[0].y); n++; } }
    await page.waitForTimeout(500);
  }
  throw new Error('session did not end');
}
export async function nextSession(page) {
  // the report ignores taps while it is still counting up: wait, tap, and tap again if it is still there
  await page.waitForTimeout(3000);
  for (let k = 0; k < 5 && (await reportShown(page)); k++) {
    const bb = await visibleBox(page, '.ss-actions button[data-act="next"]');
    if (bb) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(2000);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    const cont = page.locator('button:has-text("Continuar"), button:has-text("Continue")').first();
    if (await cont.isVisible().catch(() => false)) { await cont.tap().catch(() => {}); await page.waitForTimeout(500); continue; }
    const go = page.locator('button[data-act="go"]').first();
    if (await go.isVisible().catch(() => false)) { await page.waitForTimeout(800); await go.tap({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800); if (!(await go.isVisible().catch(() => false))) return; }
    await page.waitForTimeout(400);
  }
}
export async function datosInTree(page) { return page.evaluate(() => { const s = [...document.querySelectorAll('small')].find(e => /^(DATOS|DATA)$/i.test(e.textContent.trim())); const b = s && s.parentElement.querySelector('b'); return b ? parseInt(b.textContent, 10) : NaN; }); }

// The glowing light bubble a creature keeps next to it (bright cyan sphere): what a tap collects.
export async function findOrbs(page) { return (await findCreatures(page, { minPx: 6, cyan: true })).filter(o => o.w <= 45 && o.h <= 45); }

// Box of the first element matching sel that is really on screen (old hidden copies are skipped).
export async function visibleBox(page, sel) {
  return page.evaluate((sel) => { for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); let ok = r.width > 0 && r.height > 0; for (let a = e; a && ok; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.visibility === 'hidden' || cs.display === 'none') ok = false; } if (ok) return { x: r.x, y: r.y, width: r.width, height: r.height }; } return null; }, sel);
}
export async function tapVisible(page, sel) { const bb = await visibleBox(page, sel); if (!bb) throw new Error('not on screen: ' + sel); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
