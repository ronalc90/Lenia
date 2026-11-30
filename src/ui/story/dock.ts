import { S } from './strings';

/**
 * How VELA's layer looks over the screen under it (owner bug, docs/ARTE-PULIDO.md B-10.2). 'dock' = a
 * screen of its own is up (the Tree and its sheets): her bubble sits above it like a note pinned on top,
 * and nothing of hers dims, covers or spotlights that screen, so the sheet's own button keeps its colour.
 */
export type StoryHold = 'hide' | 'dock' | null;

export interface StoryLook {
  /** Backdrop darkness of the spotlight (0 = none). */
  dim: number;
  /** The soft scrim behind a choice. */
  scrim: boolean;
  /** Ring and arrow around the line's target. */
  spotlight: boolean;
}

export function storyLook(held: StoryHold, task: boolean, choice: boolean): StoryLook {
  if (held === 'dock') return { dim: 0, scrim: false, spotlight: false };
  return { dim: task ? 0.42 : 0.6, scrim: choice, spotlight: true };
}

/**
 * Is any part of the scene on screen, or about to be? `reenter`: the box left this frame to come back on
 * the other side on the next one. It counts as showing, so the story loop runs that next frame and the
 * host's hold (dock) does not drop and flip the box back (integrator review of v0.019: a soft-lock).
 */
export function sceneShowing(s: { box: boolean; reenter: boolean; task: boolean; choice: boolean }): boolean {
  return s.box || s.reenter || s.task || s.choice;
}

/** Story scenes about the research tree: they play in the Tree, docked at the top (QA4 F-01), and nowhere else. */
export const TREE_SCENES: ReadonlySet<string> = new Set(['t_tree', 't_world', 'a1_night']);

/** What covers the dish right now, as the host's hold sees it. */
export interface HoldScreen {
  treeOpen: boolean;
  /** A session card («¡Tiempo!», the report, the start card), a busy flow or the welcome card. */
  cardOpen: boolean;
  /**
   * The scene is a story beat, not a tutorial step (QA-4 N5): from session 2 beats play in the Tree, between runs,
   * docked like the Tree's own lines. Absent = a tutorial step (it belongs to the dish).
   */
  beat?: boolean;
  /**
   * The player's pause card is up over the dish (Gremlin v0.029 #2: in the tutorial her box covered «En pausa / La
   * placa y el reloj esperan» and only «Seguir» showed). The scene waits behind it, as behind a card.
   */
  paused?: boolean;
}

/**
 * One layer at a time (QA4 F-01): in the Tree only the scenes about the Tree, docked at the top; over a card,
 * nothing. A Tree scene never shows over the dish (QA-3 N6: «¡Ese late en verde! … Tócalo.» and «Te lo dejo
 * elegido…» followed the player back to the dish and sat on Sembrar).
 */
export function storyHold(id: string | null, s: HoldScreen): StoryHold {
  const tree = !!id && TREE_SCENES.has(id);
  if (s.treeOpen) return tree || (!!id && !!s.beat) ? 'dock' : 'hide';
  if (tree || s.cardOpen || s.paused) return 'hide';
  return null;
}

/**
 * The Tree just closed with one of its scenes, or a story beat (`beat`, QA-4 N5), on: it ends there (a choice is put
 * off and comes back in the Tree); it never follows the player onto the next run.
 */
export function endsWithTree(id: string | null, treeWasOpen: boolean, treeOpen: boolean, beat = false): boolean {
  return treeWasOpen && !treeOpen && !!id && (TREE_SCENES.has(id) || beat);
}

/** A box on screen (px of the story layer). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Does VELA's box go on top? A small target decides (the box never covers it: low → top, high → bottom). A line
 * with no target, or about the whole dish (`big`), goes on top while the Sembrar button sits low (`sow`): QA-4 N15,
 * «Hola. Soy VELA…» sat over «Sembrar» until the player tapped her. `H` = the layer's height.
 */
export function boxOnTop(target: Box | null, big: boolean, sow: Box | null, H: number): boolean {
  if (target && !big) return target.y + target.h / 2 > H * 0.55;
  return !!sow && sow.w > 0 && sow.y + sow.h / 2 > H * 0.55;
}

/** Air between VELA's box and a button it keeps clear of (px). */
export const KEEP_CLEAR_GAP = 8;

/**
 * Where VELA's box starts when it sits at the top (px of the story layer): at `top` (under the HUD), or lower, below
 * every button of the screen under her it would cover there (Gremlin v0.028 #13: «Hola. Soy VELA…» and «Está
 * naciendo…» sat on the dish's «Pausa» and «Limpiar placa»). Buttons beside the box (a wide screen) leave it where it
 * is. It never goes so low that it reaches what lies below it (`floors`: the Sembrar button, QA-4 N15, and the small
 * target the line points at, which sent the box to the top): those win.
 */
export function boxTopClear(top: number, box: { x: number; w: number; h: number }, buttons: readonly Box[], floors: readonly (Box | null)[], gap = KEEP_CLEAR_GAP): number {
  const across = (b: Box) => b.w > 0 && b.h > 0 && b.x < box.x + box.w && b.x + b.w > box.x;
  let y = top;
  // Top to bottom, so a button under one that pushed the box down pushes it again (Centrar under Pausa).
  for (const b of [...buttons].sort((p, q) => p.y - q.y)) if (across(b) && b.y < y + box.h + gap && b.y + b.h + gap > y) y = b.y + b.h + gap;
  for (const f of floors) if (f && across(f) && f.y > top && y + box.h + gap > f.y) y = Math.max(top, f.y - gap - box.h);
  return y;
}

/** The narrowest VELA's box gets between the dish's corner buttons (px): its width on a 320-px phone. */
export const BOX_MIN_W = 300;

/** Where VELA's box sits at the top: left edge `x`, top `y` and width `w` (px of the story layer). */
export interface TopSpot {
  x: number;
  y: number;
  w: number;
}

const overlap = (a: Box, b: Box) => a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0 && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Where VELA's box sits at the top: below the buttons it would cover (boxTopClear); or, when what lies below them
 * keeps it from going there, narrower, between them, at the same height (Gremlin v0.029 #2: on a phone in landscape
 * «Sembrar» sits right under «Pausa» and «Limpiar placa», and the box stayed across the dish on both, its «Saltar
 * tutorial ›» on «Limpiar placa»). Only the side of a covered button gives way. `heightAt(w)` is the box's height at
 * width `w` (a narrower box wraps more). A gap narrower than `minW` keeps the full-width box: too narrow to read.
 */
export function boxTopSpot(
  top: number,
  box: { x: number; w: number; h: number },
  buttons: readonly Box[],
  floors: readonly (Box | null)[],
  heightAt: (w: number) => number,
  gap = KEEP_CLEAR_GAP,
  minW = BOX_MIN_W,
): TopSpot {
  const y = boxTopClear(top, box, buttons, floors, gap);
  const covered = buttons.filter((b) => overlap(b, { x: box.x, y, w: box.w, h: box.h }));
  const full = { x: box.x, y, w: box.w };
  if (!covered.length) return full;
  const mid = box.x + box.w / 2;
  let left = box.x;
  let right = box.x + box.w;
  for (const b of covered) {
    if (b.x + b.w / 2 < mid) left = Math.max(left, b.x + b.w + gap);
    else right = Math.min(right, b.x - gap);
  }
  const w = right - left;
  if (w < minW) return full;
  const h = heightAt(w) || box.h;
  const y2 = boxTopClear(top, { x: left, w, h }, buttons, floors, gap);
  // A taller box may reach a button lower down: then nothing is gained.
  return buttons.some((b) => overlap(b, { x: left, y: y2, w, h })) ? full : { x: left, y: y2, w };
}

/**
 * The name plate in pieces: its words, each set whole on screen (white-space: nowrap), and the spaces between them,
 * the only places it may break (Gremlin v0.029 #6: at 320 px «VELA · MC-7» broke after the hyphen, «MC-» over «7»).
 * Joined, the pieces are the name again.
 */
export function plateWords(name: string): string[] {
  return name.split(/(\s+)/).filter((p) => p !== '');
}

/**
 * Does «Saltar» skip the WHOLE tutorial here (two taps) rather than this one scene? On VELA's first line; and on every
 * tutorial box when that line was never watched (v0.028: a player who sowed before it could play lost its button, and
 * story.ts counts it done unwatched). An archive replay only skips itself.
 */
export function skipsTutorial(scene: { id: string; tutorial: boolean; replay: boolean } | null, introWatched: boolean): boolean {
  if (!scene || scene.replay || !scene.tutorial) return false;
  return scene.id === 't_intro' || !introWatched;
}

/**
 * The «Saltar» button's label, long and short (QA-4 N15: at 360 px «Saltar tutorial ›» ran into «VELA · MC-7»; a
 * narrow box shows the short one). `tutorial`: it skips the whole tutorial; `sure`: the second tap it asks for.
 */
export function skipLabel(tutorial: boolean, sure: boolean): Record<'es' | 'en', { long: string; short: string }> {
  const long = sure ? S.skipTutorialSure : tutorial ? S.skipTutorial : S.skip;
  const short = sure ? S.skipSureShort : S.skip;
  return { es: { long: long.es, short: short.es }, en: { long: long.en, short: short.en } };
}
