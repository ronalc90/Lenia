import { describe, expect, it } from 'vitest';
import { Camera } from '../core/camera';
import { sowBeside, sowRowWidth, sowSideLayout, sowSideWidth, SOW_SIDE } from './sowSide';

// Gremlin 2 #1: on a phone on its side (568×320) the round dish shrank to Ø≈158 px and «Caben N más», Sembrar and its
// (i) sat on it (76 % of the button inside the disc); at 844×390 the dish was Ø≈137 px over a black band. There, the
// row goes beside the dish and the dish takes the whole height of its panel.

/** The dish panels the game had at these screens (light theme margins, normal and large system font). */
const PHONES_ON_THEIR_SIDE = [
  { name: '568×320', w: 552, h: 158, rem: 16 },
  { name: '568×320, letra grande', w: 552, h: 133, rem: 24 },
  { name: '667×375', w: 643, h: 222, rem: 16 },
  { name: '844×390', w: 820, h: 237, rem: 16 },
  { name: '844×390, letra grande', w: 820, h: 212, rem: 24 },
  { name: '932×430', w: 908, h: 277, rem: 16 },
];

/** Where the camera draws the round dish on a canvas the size of the panel, with this home offset (CSS px). */
function dishOnScreen(w: number, h: number, offsetX: number): { cx: number; cy: number; glass: number; fit: number } {
  const cam = new Camera(232, 232, w, h);
  cam.homeOffsetX = offsetX;
  cam.setDish({ cx: 116, cy: 116, radius: 80 });
  const c = cam.gridToScreen(116, 116);
  const glass = 80 * cam.scale;
  return { cx: c.x, cy: c.y, glass, fit: glass * (1 + Camera.DISH_FIT_MARGIN) };
}

describe('Sembrar beside the dish on a phone on its side (Gremlin 2 #1)', () => {
  it('a phone on its side is the intro’s short landscape (at least 4:3, at most 500 px tall); a portrait phone, a tablet or a desktop is not', () => {
    for (const [w, h] of [
      [568, 320],
      [667, 375],
      [844, 390],
      [932, 430],
      [1366, 480],
    ])
      expect(sowBeside(w, h), `${w}×${h}`).toBe(true);
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [1366, 768],
      [1024, 768],
      [1920, 1080],
      [600, 500],
      [0, 0],
    ])
      expect(sowBeside(w, h), `${w}×${h}`).toBe(false);
  });

  it('the column holds the widest row («Llena (7 de 7)» beside its (i)) and the eraser’s lane, and follows the system font', () => {
    // Measured at v0.029: the button is 80 px of seed and padding plus its words, «Llena (7 de 7)» 93 px at 16 px and
    // 138 px at 24 px; then the (i) (8 + 48) and the eraser's lane (8 + 48 + 10), and air by the dish.
    for (const [rem, words] of [
      [16, 93],
      [24, 138],
    ]) {
      expect(sowRowWidth(rem)).toBeGreaterThanOrEqual(80 + words + 8 + 48);
      expect(sowSideWidth(rem)).toBeGreaterThanOrEqual(80 + words + 8 + 48 + 8 + 48 + 10 + 8);
    }
    expect(sowSideWidth(24)).toBeGreaterThan(sowSideWidth(16));
  });

  for (const p of PHONES_ON_THEIR_SIDE) {
    it(`${p.name}: the dish is as tall as its panel, ends before Sembrar’s column and clears the pause button`, () => {
      const l = sowSideLayout(p.w, p.h, p.rem);
      expect(l).not.toBeNull();
      const d = dishOnScreen(p.w, p.h, l!.offsetX);
      // As large as the height allows (no band under it, no row on it), and vertically centred.
      expect(2 * d.fit).toBeCloseTo(p.h, 5);
      expect(d.cy).toBeCloseTo(p.h / 2, 5);
      // Its glass, with the camera's margin, ends before the row's room (and its air).
      expect(d.cx + d.fit + SOW_SIDE.airPx).toBeLessThanOrEqual(l!.rowLeft + 0.5);
      // Clear of the pause button's lane at the left, and as near the middle as the column lets it be.
      expect(d.cx - d.glass).toBeGreaterThanOrEqual(SOW_SIDE.fabLanePx);
      expect(d.cx).toBeLessThanOrEqual(p.w / 2 + 0.5);
      // The row's room ends at the eraser's lane.
      expect(l!.rowW).toBe(sowRowWidth(p.rem));
      expect(l!.rowLeft + l!.rowW + SOW_SIDE.airPx + SOW_SIDE.fabLanePx).toBeCloseTo(p.w, 5);
    });
  }

  it('the dish stays in the middle when the column fits beside it as it is', () => {
    expect(sowSideLayout(1300, 300, 16)!.offsetX).toBe(0);
  });

  it('a panel with no room for a dish as tall as itself beside the column keeps the row under the dish', () => {
    expect(sowSideLayout(500, 300, 16)).toBeNull();
    expect(sowSideLayout(552, 0, 16)).toBeNull();
  });
});

// The stylesheet side of it: the canvases keep the panel's size and the row sits in the column.
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const css = fsMod.readFileSync(new URL('./ui.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const body = (selector: string): string => {
  const out: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) if (m[1].split(',').some((s) => s.trim() === selector)) out.push(m[2]);
  return out.join(';');
};

describe('the stylesheet of the phone on its side (Gremlin 2 #1)', () => {
  it('the wide screen’s band under the dish (the black band at 844×390) is not kept on a phone on its side', () => {
    expect(body('.bl.is-wide.sessions-cycle')).toBe('');
    expect(body('.bl.is-wide.sessions-cycle:not(.sow-side)')).toMatch(/--bl-sow-band:/);
    expect(body('.bl.is-wide.sessions-cycle:not(.sow-side) .bl-dish > canvas')).toMatch(/height:\s*calc\(100% - var\(--bl-sow-band\)\)/);
  });

  it('the Sembrar row and its chip sit in the column, left of the eraser (the grid keeps its lane)', () => {
    expect(body('.bl.sow-side .sow-wrap')).toMatch(/left:\s*var\(--bl-sow-left/);
  });

  it('the mode pill and «Copiar» take the row’s place in the column, not the dish', () => {
    for (const sel of ['.bl.sow-side .mode-pill', '.bl.sow-side.sow-on .copy-btn']) {
      expect(body(sel), sel).toMatch(/left:\s*calc\(var\(--bl-sow-left[^;]*var\(--bl-sow-w/);
      expect(body(sel), sel).toMatch(/max-width:\s*var\(--bl-sow-w/);
    }
  });
});
