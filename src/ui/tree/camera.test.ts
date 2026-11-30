import { describe, expect, it } from 'vitest';
import { TREE_LAYOUT, TREE_NODES, treeStates, type TreeCtx } from '../../game/tree';
import { D, NODE_EXTENT, PHONE_Z_MIN, TAP_QUIET_MS, buyPressAllowed, buyableIds, nameShift, NAME_EDGE, nodeRect, openingCam, revealCam, scrollKeepingBuy, sheetShownAfterBuy, TILE_HALF, tapAllowed, type Area, type Cam, freeTop, gateLabelAngle, LABEL_EDGE } from './camera';

/** A 390 × 844 phone: the top bar and VELA take 150 px, the "Puedes comprar" strip 96 px. */
const PHONE: Area = { left: 0, top: 150, right: 390, bottom: 844 - 96 };
const LAPTOP: Area = { left: 0, top: 96, right: 1366, bottom: 768 - 90 };

const world = (id: string) => {
  const p = TREE_LAYOUT.get(id)!;
  return { x: p.x * D, y: p.y * D };
};
const inside = (r: { l: number; t: number; r: number; b: number }, a: Area) => r.l >= a.left - 0.5 && r.r <= a.right + 0.5 && r.t >= a.top - 0.5 && r.b <= a.bottom + 0.5;

/** Every first node of a route bought once and plenty of Datos: buyable nodes in every direction. */
function spread(datos: number, night = 1): TreeCtx {
  const levels: Record<string, number> = { lab: night };
  for (const n of TREE_NODES) if (n.step === 1 && n.branch !== 'core') levels[n.id] = 1;
  return { levels, datos, sessions: 12, species: 7 };
}

describe('the Tree camera (docs/CLARIDAD2.md §2.10)', () => {
  it('QA#12: selecting a visible node never moves the camera', () => {
    const cam: Cam = { x: 195, y: 420, z: 0.9 };
    for (const n of TREE_NODES) {
      const r = nodeRect(world(n.id), cam);
      if (!inside(r, PHONE)) continue;
      expect(revealCam(cam, world(n.id), PHONE), n.id).toBeNull();
    }
  });

  it('a node under the sheet moves the least it can (16 px inside), and never zooms', () => {
    const cam: Cam = { x: 195, y: 420, z: 0.9 };
    const sheetUp: Area = { ...PHONE, bottom: 420 };
    let moved = 0;
    for (const n of TREE_NODES) {
      if (inside(nodeRect(world(n.id), cam), sheetUp)) continue;
      const next = revealCam(cam, world(n.id), sheetUp);
      if (!next) continue;
      moved++;
      expect(next.z).toBe(cam.z);
      const r = nodeRect(world(n.id), next);
      expect(inside(r, sheetUp), n.id).toBe(true);
      // Minimal: one edge sits exactly 16 px inside the area, on the side it came from.
      const gaps = [r.l - sheetUp.left, sheetUp.right - r.r, r.t - sheetUp.top, sheetUp.bottom - r.b];
      if (Math.abs(next.y - cam.y) > 0.5) expect(Math.min(gaps[2], gaps[3])).toBeCloseTo(16, 5);
    }
    expect(moved).toBeGreaterThan(0);
  });

  it('opening the tree fits every buyable node on screen', () => {
    for (const area of [PHONE, LAPTOP])
      for (const ctx of [
        { levels: { lab: 1 }, datos: 28, sessions: 1, species: 1 },
        spread(60),
        spread(900),
        spread(5000, 2),
        spread(1e6, 3),
      ] as TreeCtx[]) {
        const states = treeStates(ctx);
        const ids = buyableIds(states);
        expect(ids.length).toBeGreaterThan(0);
        const cam = openingCam(states, area);
        for (const id of ids) expect(inside(nodeRect(world(id), cam), area), `${id} @ ${area.right}px, datos ${ctx.datos}`).toBe(true);
      }
  });

  it('a far-away World 4 is framed, not left at x = −6 (QA-CLARIDAD #38)', () => {
    const ctx = spread(5000, 2);
    const states = treeStates(ctx);
    const far = buyableIds(states).sort((a, b) => Math.hypot(world(b).x, world(b).y) - Math.hypot(world(a).x, world(a).y))[0];
    const r = nodeRect(world(far), openingCam(states, PHONE));
    expect(r.l).toBeGreaterThanOrEqual(0);
    expect(r.r).toBeLessThanOrEqual(390);
  });

  // QA-4 N18 (c1-157, c4-015): the Night-2 Tree opened with 18-px nodes on a 390-px phone (30 px at 360). On a phone the
  // camera never shows a node under 44 px; the opening frame shows the cheapest node to buy (the strip lists the rest).
  it('QA-4 N18: on a phone every node is at least 44 px and the cheapest node to buy is on screen', () => {
    expect(64 * PHONE_Z_MIN).toBeGreaterThanOrEqual(44);
    for (const ctx of [{ levels: { lab: 1 }, datos: 28, sessions: 1, species: 1 }, spread(60), spread(900), spread(5000, 2), spread(1e6, 3)] as TreeCtx[]) {
      const states = treeStates(ctx);
      const cam = openingCam(states, PHONE, PHONE_Z_MIN);
      expect(64 * cam.z, `datos ${ctx.datos}`).toBeGreaterThanOrEqual(44);
      const ids = buyableIds(states).filter((id) => id !== 'lab');
      const cheapest = ids.sort((a, b) => states.get(a)!.cost - states.get(b)!.cost)[0];
      if (cheapest) expect(inside(nodeRect(world(cheapest), cam), PHONE), `${cheapest}, datos ${ctx.datos}`).toBe(true);
    }
  });

  it('a tap right after a camera move is ignored', () => {
    expect(TAP_QUIET_MS).toBe(350);
    expect(tapAllowed(1000, 900)).toBe(false);
    expect(tapAllowed(1000, 1000 - TAP_QUIET_MS)).toBe(true);
    expect(tapAllowed(1000, -Infinity)).toBe(true);
  });

  it('a node box holds its 64-px tile and the name and price below it', () => {
    const r = nodeRect({ x: 0, y: 0 }, { x: 100, y: 100, z: 1 });
    expect(r.t).toBe(100 - NODE_EXTENT.above);
    expect(r.b).toBe(100 + NODE_EXTENT.below);
    expect(r.r - r.l).toBe(2 * NODE_EXTENT.half);
  });
});

// Integration play-through of the clarity pass: right after «Ir al Árbol» the Tree showed tiny nodes parked
// under the «Puedes comprar» strip (PC's run: "no nodes"). VELA's bubble was measured as the top bar while it
// still sat at the bottom of the screen on its way to the dock: the free area collapsed to a 60-px band.
describe('the free area of the Tree under VELA\'s docked bubble', () => {
  it('a bubble docked at the top pushes the frame down', () => {
    expect(freeTop(100, { top: 110, bottom: 190 }, 844)).toBe(200);
  });
  it('a bubble still at the bottom of the screen never squeezes the frame', () => {
    expect(freeTop(100, { top: 700, bottom: 830 }, 844)).toBe(110);
    expect(freeTop(100, { top: 300, bottom: 520 }, 844)).toBe(110);
  });
  it('without a bar the frame starts below the minimum inset', () => {
    expect(freeTop(0, null, 844)).toBe(78);
  });
});

// Integrator review v0.023 (shot 49): the «Noche 2» label sat on its dashed circle beyond the left edge and
// read «ne 2». A label slides along its circle until the whole of it is inside the free area.
describe('night labels on their dashed circles', () => {
  const PREFER = ((-90 + 5.5 * (360 / 7)) * Math.PI) / 180;
  const half = { w: 40, h: 12 };
  const box = (cam: Cam, r: number, a: number) => {
    const x = cam.x + Math.cos(a) * r * cam.z;
    const y = cam.y + Math.sin(a) * r * cam.z;
    return { l: x - half.w, r: x + half.w, t: y - half.h, b: y + half.h };
  };
  const inside = (b: { l: number; r: number; t: number; b: number }, a: Area) =>
    b.l >= a.left + LABEL_EDGE && b.r <= a.right - LABEL_EDGE && b.t >= a.top + LABEL_EDGE && b.b <= a.bottom - LABEL_EDGE;

  it('a label whose spot is off screen slides along its circle into view', () => {
    // Shot 49: the circle of night 2 is wider than the phone; its preferred spot is past the left edge.
    const cam: Cam = { x: 195, y: 450, z: 0.62 };
    const r = 3.2 * D;
    expect(inside(box(cam, r, PREFER), PHONE)).toBe(false);
    const a = gateLabelAngle(cam, r, half, PHONE, PREFER);
    expect(a).not.toBeNull();
    expect(inside(box(cam, r, a!), PHONE)).toBe(true);
  });

  it('a label that fits keeps its spot', () => {
    const cam: Cam = { x: 195, y: 450, z: 0.3 };
    const r = 3.2 * D;
    expect(gateLabelAngle(cam, r, half, PHONE, PREFER)).toBeCloseTo(PREFER, 6);
  });

  it('a circle with no point on screen hides its label instead of showing it cut', () => {
    const cam: Cam = { x: 195, y: 450, z: 1.9 };
    expect(gateLabelAngle(cam, 6 * D, half, PHONE, PREFER)).toBeNull();
  });
});

// QA-3 §2: the third of four fast taps landed on a sheet's «Comprar» and bought «Placa más grande». The slow phone
// handled it more than TAP_QUIET_MS after the sheet opened, but the finger had come down long before.
describe('«Comprar» needs its sheet on screen first (QA-3 §2)', () => {
  it('QA-3: a finger that came down before the sheet had been shown for a moment never buys, however late it is handled', () => {
    const sheetAt = 1000;
    expect(buyPressAllowed(sheetAt + 120, sheetAt, -Infinity)).toBe(false);
    expect(buyPressAllowed(sheetAt - 50, sheetAt, -Infinity)).toBe(false);
  });

  it('a deliberate press once the sheet has been up ≥ 300 ms buys', () => {
    expect(TAP_QUIET_MS).toBeGreaterThanOrEqual(300);
    expect(buyPressAllowed(1000 + TAP_QUIET_MS, 1000, -Infinity)).toBe(true);
  });

  it('nor right after the camera moved under it', () => {
    expect(buyPressAllowed(5000, 1000, 4900)).toBe(false);
  });
});

// Gremlin v0.028 #3 (T03-doble-toque-comprar.png, e27-afterdouble.png): a double tap on «Comprar Más tiempo · 2» (a
// finger that bounces) bought two levels, 2 + 3 = 5 Datos in under a second: the button became «· 3» under the finger.
describe('one tap-burst on «Comprar» buys one level (Gremlin v0.028 #3)', () => {
  const opened = 1000;
  const press1 = opened + 900;
  const bought = press1 + 60;
  // One purchase = one buy: the button's press guard re-arms from the purchase like a fresh sheet.
  const buys = (presses: number[], peekMs: number) => {
    let shownAt = opened;
    let n = 0;
    for (const p of presses)
      if (buyPressAllowed(p, shownAt, -Infinity)) {
        n++;
        shownAt = sheetShownAfterBuy(Math.max(p, bought), peekMs);
      }
    return n;
  };

  it('Gremlin #3: the second tap of a double tap does not buy a second level (phone peek or not)', () => {
    for (const peek of [0, 900]) {
      expect(buys([press1, press1 + 90], peek)).toBe(1);
      // A slow phone handles the second tap before the first one's purchase ends: its finger came down earlier.
      expect(buys([press1, press1 + 20], peek)).toBe(1);
      expect(buys([press1, press1 + 150, press1 + 280], peek)).toBe(1);
    }
  });

  it('a deliberate tap once the sheet is back buys the next level: three separate taps buy three levels', () => {
    expect(buys([press1, bought + TAP_QUIET_MS + 50, bought + 2 * (TAP_QUIET_MS + 50)], 0)).toBe(3);
    const peek = 900;
    expect(buys([press1, bought + peek + TAP_QUIET_MS + 20, bought + 2 * (peek + TAP_QUIET_MS + 20)], peek)).toBe(3);
  });

  it('on a phone «Comprar» is away while the sheet peeks: a tap during the peek never buys', () => {
    expect(buyPressAllowed(bought + 600, sheetShownAfterBuy(bought, 900), -Infinity)).toBe(false);
  });
});

// Gremlin 2 #8 (T-comprar-boton-salta.png, e16-before.png): on an iPhone 13 the sheet of «Más tiempo» is as tall as it
// may be; right after the first purchase «Gris es ahora…» became «¡Es tuya para siempre! La notarás en la próxima
// sesión.», two lines in a box, and «Comprar» jumped from y = 538 to 572: a quick second tap landed on that line.
describe('«Comprar» stays under the finger after a purchase (Gremlin 2 #8)', () => {
  it('a full sheet whose button was pushed 34 px down scrolls 34 px: the button is back where the finger is', () => {
    expect(scrollKeepingBuy(0, 120, 86, 400)).toBe(34);
    expect(scrollKeepingBuy(10, 120, 86, 400)).toBe(44);
  });

  it('a sheet that grew upward kept its button in place: no scroll', () => {
    expect(scrollKeepingBuy(0, 120, 120, 0)).toBe(0);
    expect(scrollKeepingBuy(25, 120, 120, 300)).toBe(25);
  });

  it('a button that moved up (a line got shorter) scrolls back, never past the top or the end', () => {
    expect(scrollKeepingBuy(40, 100, 118, 400)).toBe(22);
    expect(scrollKeepingBuy(5, 100, 118, 400)).toBe(0);
    expect(scrollKeepingBuy(0, 120, 60, 30)).toBe(30);
  });
});

// The first-purchase line: both texts share one grid cell, the one not shown kept invisible, so the slot is as tall as
// the taller one in any language, width and font size and the swap moves nothing (tree.css, treeView renderSheet).
const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const treeCss = fsMod.readFileSync(new URL('./tree.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
describe('the first-purchase line has its room before the purchase (Gremlin 2 #8)', () => {
  const css = treeCss;
  const rule = (sel: string): string => {
    const i = css.indexOf(sel + ' {');
    return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
  };

  it('«Gris es ahora…» and «¡Es tuya para siempre!…» are stacked in the same cell of one slot', () => {
    expect(rule('.rt-bahint-slot')).toMatch(/display:\s*grid/);
    expect(rule('.rt-bahint-slot > .rt-bahint')).toMatch(/grid-area:\s*1\s*\/\s*1/);
  });

  it('the line not shown keeps its room but is invisible', () => {
    expect(css).toMatch(/\.rt-bahint-slot:not\(\.bought\) > \.got,\s*\.rt-bahint-slot\.bought > \.rt-bahint:not\(\.got\)\s*\{\s*visibility:\s*hidden;/);
  });
});

// Gremlin v0.028 #9 (T09-arbol.png, e15-tree.png): the first visit to the Tree on an iPhone 13 (390 × 664) after session 1
// cut «Mundo 2 · Frío» at the left edge («undo 2 · Frío»), ran «Placa más grande» off the right one, and sank
// «Cuaderno de campo», «Cultivo» and «Pipeta» under the hint and the «Puedes comprar» strip.
describe('the first visit to the Tree shows its whole first ring, every name on screen (Gremlin v0.028 #9)', () => {
  const W = 390;
  // Under the two rows of the bar (they end at 112 px, + 10), above the «Puedes comprar» strip whose head is the first
  // visit's one-line hint (92 px, + 24): the hint no longer floats above the strip.
  const FIRST: Area = { left: 0, top: 112 + 10, right: W, bottom: 664 - 92 - 24 };
  const first = treeStates({ levels: { lab: 1 }, datos: 5, sessions: 1, species: 1 });
  const shown = [...first.values()].filter((st) => st.status !== 'hidden' && st.status !== 'mystery').map((st) => st.id);

  it('Gremlin #9: every tile is on screen above the hint and every name, slid in from the edge, is whole', () => {
    expect(shown.length).toBeGreaterThanOrEqual(8);
    const cam = openingCam(first, FIRST, PHONE_Z_MIN);
    expect(cam.z).toBeGreaterThanOrEqual(PHONE_Z_MIN);
    for (const id of shown) {
      const p = world(id);
      const r = nodeRect(p, cam);
      const cx = cam.x + p.x * cam.z;
      // The tile across, the tile and its name and price down: inside the free area.
      expect(cx - TILE_HALF * cam.z, id).toBeGreaterThanOrEqual(FIRST.left);
      expect(cx + TILE_HALF * cam.z, id).toBeLessThanOrEqual(FIRST.right);
      expect(r.t, id).toBeGreaterThanOrEqual(FIRST.top);
      expect(r.b, id).toBeLessThanOrEqual(FIRST.bottom);
      // The 104-px name, where it ends up.
      const half = NODE_EXTENT.half * cam.z;
      const dx = nameShift(cx, half, 0, W, TILE_HALF * cam.z);
      expect(cx + dx - half, id).toBeGreaterThanOrEqual(0);
      expect(cx + dx + half, id).toBeLessThanOrEqual(W);
    }
  });

  it('a name near the edge slides just enough to be whole; one in the middle or off screen stays', () => {
    expect(nameShift(29, 36, 0, W)).toBeCloseTo(36 - 29 + NAME_EDGE, 6);
    expect(nameShift(W - 29, 36, 0, W)).toBeCloseTo(-(36 - 29 + NAME_EDGE), 6);
    expect(nameShift(195, 36, 0, W)).toBe(0);
    // A tile cut by the edge still brings its whole name in; a tile out of sight keeps its name with it.
    expect(nameShift(-5, 36, 0, W, 22)).toBeCloseTo(36 + 5 + NAME_EDGE, 6);
    expect(nameShift(-40, 36, 0, W, 22)).toBe(0);
    expect(nameShift(W + 30, 36, 0, W, 22)).toBe(0);
  });

  it('a laptop keeps its frame: every buyable node and its whole name inside (unchanged)', () => {
    const cam = openingCam(first, LAPTOP);
    for (const id of buyableIds(first)) expect(inside(nodeRect(world(id), cam), LAPTOP), id).toBe(true);
  });
});
