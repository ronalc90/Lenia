import { describe, expect, it } from 'vitest';
import { BOX_MIN_W, boxOnTop, boxTopClear, boxTopSpot, endsWithTree, KEEP_CLEAR_GAP, plateWords, sceneShowing, skipLabel, skipsTutorial, storyHold, storyLook } from './dock';

describe('VELA docks over a sheet without dimming it (owner bug B-10.2)', () => {
  it('docked: no dim, no scrim, no spotlight behind the sheet', () => {
    expect(storyLook('dock', false, false)).toEqual({ dim: 0, scrim: false, spotlight: false });
    expect(storyLook('dock', true, false)).toEqual({ dim: 0, scrim: false, spotlight: false });
    expect(storyLook('dock', false, true)).toEqual({ dim: 0, scrim: false, spotlight: false });
  });

  it('on the dish: lines dim the screen around their target, a task dims less, a choice gets its scrim', () => {
    expect(storyLook(null, false, false)).toEqual({ dim: 0.6, scrim: false, spotlight: true });
    expect(storyLook(null, true, false)).toEqual({ dim: 0.42, scrim: false, spotlight: true });
    expect(storyLook(null, false, true).scrim).toBe(true);
  });
});

describe('VELA never vanishes while her box changes side (integrator review of v0.019)', () => {
  it('a box hidden only to re-enter on the other side still counts as showing', () => {
    // The box leaves this frame and comes back on the next: the loop must run that next frame and the
    // host's hold (dock) must not drop meanwhile, or the line is never seen and the scene soft-locks.
    expect(sceneShowing({ box: false, reenter: true, task: false, choice: false })).toBe(true);
  });

  it('nothing shown and nothing waiting: the scene is not showing', () => {
    expect(sceneShowing({ box: false, reenter: false, task: false, choice: false })).toBe(false);
    expect(sceneShowing({ box: true, reenter: false, task: false, choice: false })).toBe(true);
    expect(sceneShowing({ box: false, reenter: false, task: true, choice: false })).toBe(true);
    expect(sceneShowing({ box: false, reenter: false, task: false, choice: true })).toBe(true);
  });
});

// QA-3 N6 (v0.026, shots 029, 049, 183): VELA's Tree lines «¡Ese late en verde! Lo puedes comprar. Tócalo.» and «Te lo
// dejo elegido para la próxima sesión.» came back on the dish after the Tree closed, over the Sembrar button.
describe('VELA\'s Tree lines stay in the Tree (QA-3 N6)', () => {
  it('QA-3: a Tree scene never shows over the dish', () => {
    for (const id of ['t_tree', 't_world', 'a1_night']) {
      expect(storyHold(id, { treeOpen: true, cardOpen: false })).toBe('dock');
      expect(storyHold(id, { treeOpen: false, cardOpen: false })).toBe('hide');
    }
  });

  it('QA-3: closing the Tree ends the Tree scene on screen (it does not wait for the next visit)', () => {
    expect(endsWithTree('t_tree', true, false)).toBe(true);
    expect(endsWithTree('t_tree', true, true)).toBe(false);
    expect(endsWithTree('t_intro', true, false)).toBe(false);
    expect(endsWithTree(null, true, false)).toBe(false);
  });

  it('the other scenes: hidden in the Tree and over a card, shown on the dish', () => {
    expect(storyHold('t_intro', { treeOpen: true, cardOpen: false })).toBe('hide');
    expect(storyHold('t_intro', { treeOpen: false, cardOpen: true })).toBe('hide');
    expect(storyHold('t_intro', { treeOpen: false, cardOpen: false })).toBeNull();
    expect(storyHold(null, { treeOpen: false, cardOpen: false })).toBeNull();
  });
});

// QA-4 N5: from session 2 a story beat (the Committee's telex, Albor's tapes) no longer plays on the dish before the
// clock: it plays in the Tree, between runs, docked at the top like the Tree's own lines, and ends with the Tree.
describe('story beats play in the Tree, between runs (QA-4 N5)', () => {
  it('QA-4 N5: a story beat docks in the Tree; a tutorial step about the dish stays hidden there', () => {
    expect(storyHold('a1_committee', { treeOpen: true, cardOpen: false, beat: true })).toBe('dock');
    expect(storyHold('t_bestiary', { treeOpen: true, cardOpen: false, beat: false })).toBe('hide');
    expect(storyHold('a1_committee', { treeOpen: false, cardOpen: true, beat: true })).toBe('hide');
  });

  it('QA-4 N5: closing the Tree ends a story beat too (it never follows the player onto the next run)', () => {
    expect(endsWithTree('a1_committee', true, false, true)).toBe(true);
    expect(endsWithTree('t_bestiary', true, false, false)).toBe(false);
  });
});

// QA-4 N15 (c1-018, c3-007): «Hola. Soy VELA…» sat at the bottom over «Sembrar» until tapped (and on a desktop while
// she said «Toca la semilla»). QA-4 N15 (c4-007): at 360 px «VELA · MC-7» ran into «Saltar tutorial ›».
describe('VELA\'s box never sits on the Sembrar button (QA-4 N15)', () => {
  const H = 844;
  const sow = { x: 100, y: 690, w: 150, h: 64 };
  it('QA-4 N15: a line with no target, or about the whole dish, goes on top while Sembrar is low', () => {
    expect(boxOnTop(null, false, sow, H)).toBe(true);
    expect(boxOnTop({ x: 0, y: 70, w: 390, h: 600 }, true, sow, H)).toBe(true);
    // Without the button (the classic loop, a card) the box stays at the bottom.
    expect(boxOnTop(null, false, null, H)).toBe(false);
  });

  it('a small target decides: low → top, high → bottom (it is never covered)', () => {
    expect(boxOnTop({ x: 120, y: 700, w: 140, h: 60 }, false, sow, H)).toBe(true);
    expect(boxOnTop({ x: 120, y: 200, w: 40, h: 40 }, false, sow, H)).toBe(false);
  });

  it('QA-4 N15: the skip label fits next to the name plate on a narrow phone', () => {
    for (const l of ['es', 'en'] as const) {
      expect(skipLabel(true, false)[l].short.length).toBeLessThanOrEqual(8);
      expect(skipLabel(true, true)[l].short.length).toBeLessThanOrEqual(10);
      expect(skipLabel(false, false)[l].long).toBe(skipLabel(false, false)[l].short);
    }
  });

  // v0.028: a player who sowed before VELA's first line never saw «Saltar tutorial ›» (only that line had it).
  it('«Saltar tutorial» is on VELA\'s first line, or on every tutorial box when that line was never watched', () => {
    const sc = (id: string, tutorial = true, replay = false) => ({ id, tutorial, replay });
    expect(skipsTutorial(sc('t_intro'), true)).toBe(true);
    expect(skipsTutorial(sc('t_born'), true)).toBe(false);
    expect(skipsTutorial(sc('t_born'), false)).toBe(true);
    expect(skipsTutorial(sc('t_clock'), false)).toBe(true);
    expect(skipsTutorial(sc('a1_night', false), false)).toBe(false);
    expect(skipsTutorial(sc('t_born', true, true), false)).toBe(false); // an archive replay skips only itself
    expect(skipsTutorial(null, false)).toBe(false);
  });
});

// Gremlin v0.028 #13 (T13-tutorial-tapa-pausa.png): in the tutorial «Hola. Soy VELA…» and «Está naciendo…» sat at the
// top over the dish's «Pausa» (top left) and «Limpiar placa» (top right), on a phone, with a big font and at 320 px.
describe('VELA\'s box at the top never covers the dish\'s corner buttons (Gremlin v0.028 #13)', () => {
  // iPhone 13 (390 × 664): the box under the HUD, the dish's 48-px corner buttons 10 px inside it, Sembrar low.
  const box = { x: 10, w: 370, h: 112 };
  const pause = { x: 18, y: 72, w: 48, h: 48 };
  const clean = { x: 324, y: 72, w: 48, h: 48 };
  const sow = { x: 94, y: 498, w: 147, h: 62 };
  const covers = (y: number, b: { x: number; y: number; w: number; h: number }) =>
    b.x < box.x + box.w && b.x + b.w > box.x && b.y < y + box.h && b.y + b.h > y;

  it('Gremlin #13: the box starts below «Pausa» and «Limpiar placa», and still ends above Sembrar', () => {
    const y = boxTopClear(64, box, [pause, clean], [sow]);
    expect(covers(y, pause)).toBe(false);
    expect(covers(y, clean)).toBe(false);
    expect(y).toBe(pause.y + pause.h + KEEP_CLEAR_GAP);
    expect(y + box.h).toBeLessThanOrEqual(sow.y - KEEP_CLEAR_GAP);
  });

  it('a button under one that already pushed it down («Centrar» under «Pausa») pushes it again', () => {
    const centre = { x: 18, y: 128, w: 110, h: 48 };
    const y = boxTopClear(64, box, [centre, pause, clean], [sow]);
    for (const b of [pause, clean, centre]) expect(covers(y, b)).toBe(false);
  });

  it('a big font: a taller box at 320 px still clears the buttons and Sembrar', () => {
    const narrow = { x: 10, w: 300, h: 190 };
    const y = boxTopClear(64, narrow, [{ x: 18, y: 72, w: 48, h: 48 }, { x: 254, y: 72, w: 48, h: 48 }], [{ x: 60, y: 420, w: 140, h: 62 }]);
    expect(y).toBe(128);
    expect(y + narrow.h).toBeLessThanOrEqual(420 - KEEP_CLEAR_GAP);
  });

  it('buttons beside the box (a wide screen) leave it where it is', () => {
    const wide = { x: 403, w: 560, h: 112 };
    expect(boxTopClear(64, wide, [{ x: 200, y: 72, w: 48, h: 48 }, { x: 1100, y: 72, w: 48, h: 48 }], [null])).toBe(64);
  });

  it('QA-4 N15 wins: with no room between the buttons and Sembrar, the box never reaches Sembrar', () => {
    const lowSow = { x: 94, y: 230, w: 147, h: 62 };
    const y = boxTopClear(64, box, [pause, clean], [lowSow]);
    expect(y + box.h).toBeLessThanOrEqual(lowSow.y - KEEP_CLEAR_GAP);
    expect(y).toBeGreaterThanOrEqual(64);
  });

  it('the small target the line points at (it sent the box to the top) stays uncovered too', () => {
    const creature = { x: 150, y: 250, w: 86, h: 86 };
    const y = boxTopClear(64, box, [pause, clean], [sow, creature]);
    expect(covers(y, creature)).toBe(false);
    // A target above the box's own place is not a floor (the box never goes above where it starts).
    expect(boxTopClear(64, box, [pause, clean], [{ x: 150, y: 10, w: 60, h: 40 }])).toBe(128);
  });
});

// Gremlin v0.029 #2 (T-tutorial-vela-tapa-pausa-horizontal.png): on a phone in landscape (568 × 320) «Hola. Soy VELA…»
// sat on «Pausa» and «Saltar tutorial ›» on «Limpiar placa»: «Sembrar» sits right under them, so the box could not go
// below them and stayed across the whole dish. And with the game paused in the tutorial, her box covered the pause card
// («En pausa / La placa y el reloj esperan»): only «Seguir» showed (844 × 390, and 320 × 568 with a big font).
describe('VELA\'s box never covers the dish\'s corner buttons in landscape, nor the pause card (Gremlin v0.029 #2)', () => {
  type R = { x: number; y: number; w: number; h: number };
  const hits = (a: R, b: R) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  // 568 × 320 as measured: the box under the HUD at 64, the dish from 69 to 227, its corner buttons 10 px inside it.
  const box = { x: 10, w: 548, h: 112 };
  const pause = { x: 18, y: 79, w: 48, h: 48 };
  const clean = { x: 502, y: 79, w: 48, h: 48 };
  const sow = { x: 182, y: 153, w: 149, h: 64 };
  const sameHeight = () => 112;

  it('Gremlin #2: in landscape the box narrows between «Pausa» and «Limpiar placa» and covers neither', () => {
    const s = boxTopSpot(64, box, [pause, clean], [sow], sameHeight);
    expect(hits({ x: s.x, y: s.y, w: s.w, h: 112 }, pause)).toBe(false);
    expect(hits({ x: s.x, y: s.y, w: s.w, h: 112 }, clean)).toBe(false);
    // It keeps its place under the HUD (never lower onto Sembrar) and as much width as the buttons leave.
    expect(s.y).toBe(64);
    expect(s.x).toBe(pause.x + pause.w + KEEP_CLEAR_GAP);
    expect(s.x + s.w).toBe(clean.x - KEEP_CLEAR_GAP);
  });

  it('a big font: the narrower, taller box (its height is measured at the new width) still clears the buttons', () => {
    const big = { x: 10, w: 548, h: 126 };
    const p = { ...pause, y: 104 };
    const c = { ...clean, y: 104 };
    const s = boxTopSpot(64, big, [p, c], [{ x: 165, y: 153, w: 182, h: 64 }], (w) => (w < 548 ? 154 : 126));
    for (const b of [p, c]) expect(hits({ x: s.x, y: s.y, w: s.w, h: 154 }, b)).toBe(false);
    expect(s.w).toBeGreaterThanOrEqual(BOX_MIN_W);
  });

  it('where it fits below the buttons (a phone upright) nothing changes: full width, below them', () => {
    const upright = { x: 10, w: 370, h: 112 };
    const p = { x: 18, y: 72, w: 48, h: 48 };
    const c = { x: 324, y: 72, w: 48, h: 48 };
    const low = { x: 94, y: 498, w: 147, h: 62 };
    expect(boxTopSpot(64, upright, [p, c], [low], sameHeight)).toEqual({ x: 10, y: boxTopClear(64, upright, [p, c], [low]), w: 370 });
    // A wide screen: the buttons are beside the box already.
    const wide = { x: 142, w: 560, h: 128 };
    expect(boxTopSpot(64, wide, [{ x: 22, y: 83, w: 48, h: 48 }, { x: 774, y: 83, w: 48, h: 48 }], [sow], () => 128)).toEqual({ x: 142, y: 64, w: 560 });
  });

  it('a gap between the buttons too narrow to read in keeps the full-width box (QA-4 N15 still wins over Sembrar)', () => {
    const upright = { x: 10, w: 370, h: 112 };
    const p = { x: 18, y: 72, w: 48, h: 48 };
    const c = { x: 324, y: 72, w: 48, h: 48 };
    const lowSow = { x: 94, y: 230, w: 147, h: 62 };
    expect(boxTopSpot(64, upright, [p, c], [lowSow], sameHeight)).toEqual({ x: 10, y: boxTopClear(64, upright, [p, c], [lowSow]), w: 370 });
  });

  it('only the button it would cover narrows it: «Limpiar placa» hidden, the box keeps the right side', () => {
    const s = boxTopSpot(64, box, [pause], [sow], sameHeight);
    expect(s.x).toBe(pause.x + pause.w + KEEP_CLEAR_GAP);
    expect(s.x + s.w).toBe(box.x + box.w);
  });

  it('Gremlin #2: with the player\'s pause card up, VELA waits behind it (one layer at a time, QA4 F-01)', () => {
    expect(storyHold('t_intro', { treeOpen: false, cardOpen: false, paused: true })).toBe('hide');
    expect(storyHold('t_born', { treeOpen: false, cardOpen: false, paused: true })).toBe('hide');
    expect(storyHold('t_intro', { treeOpen: false, cardOpen: false, paused: false })).toBeNull();
    // The Tree covers the dish and its pause card: its own scenes still dock there.
    expect(storyHold('t_tree', { treeOpen: true, cardOpen: false, paused: true })).toBe('dock');
  });
});

// Gremlin v0.029 #6 (T-vela-mc7-partido-320.png): on a 320-px phone the name plate broke inside its code, «VELA · MC-»
// over a lone «7» (in English and in Spanish); with a big system font, «VELA ·» over «MC-7».
describe('VELA\'s name plate never breaks inside a word (Gremlin v0.029 #6)', () => {
  it('Gremlin #6: «VELA · MC-7» can only break at its spaces: «MC-7» is one piece', () => {
    expect(plateWords('VELA · MC-7')).toEqual(['VELA', ' ', '·', ' ', 'MC-7']);
    expect(plateWords('VELA · MC-7').filter((p) => p.trim()).every((p) => !/\s/.test(p))).toBe(true);
  });

  it('the plate reads the same: the pieces put back together are the name, for every speaker', () => {
    for (const n of ['VELA · MC-7', 'Albor · cinta', 'Albor · tape', 'Comité', 'El Coro', '· · ·', 'Dra. Albor', 'Tú', ''])
      expect(plateWords(n).join('')).toBe(n);
  });
});
