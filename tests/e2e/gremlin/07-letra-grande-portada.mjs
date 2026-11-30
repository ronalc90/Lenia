// Letra grande del sistema (simulada con CDP Page.setFontSizes standard 24 / fixed 20, iPhone 13 vertical):
// la portada corta «ESTACIÓN VIGILIA · TURN…», el título «BIOLUMA» se sale de la pantalla y el reloj corta «Sesión 1».
import { launch, newGame, quickStart, fail, pass, URL, SHOTS } from './_gremlin.mjs';
const b = await launch();
try {
  const { page } = await newGame(b, { fontSizes: { standard: 24, fixed: 20 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${SHOTS}/T07-letra-grande-portada.png` });
  const problems = [];
  const landing = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('.splash *')) {
      const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim(); if (!own) continue;
      const r = el.getBoundingClientRect(); if (r.width < 2) continue;
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.push(`«${own}» cortado (${el.scrollWidth}px en ${el.clientWidth}px)`);
      if (r.left < -1 || r.right > innerWidth + 1) out.push(`«${own}» se sale de la pantalla (${Math.round(r.left)}…${Math.round(r.right)} de ${innerWidth}px)`);
    }
    return out;
  });
  problems.push(...landing);
  await quickStart(page);
  const clock = await page.evaluate(() => { const s = document.querySelector('.ss-hudwrap small.s'); return s && s.scrollWidth > s.clientWidth + 1 ? `reloj: «${s.innerText.trim()}» cortado (${s.scrollWidth}px en ${s.clientWidth}px)` : null; });
  if (clock) problems.push(clock);
  await page.screenshot({ path: `${SHOTS}/T07-letra-grande-hud.png`, clip: { x: 0, y: 0, width: 390, height: 90 } });
  if (problems.length) fail(problems.join('; '));
  pass('todo cabe con letra grande');
} finally { await b.close(); }
