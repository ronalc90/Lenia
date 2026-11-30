/**
 * Sembrar beside the dish on a phone on its side (Gremlin 2 #1). At 568×320 the dish panel is ~160 px tall: the
 * Sembrar row, its (i) and the «Caben N más» chip sat on the round dish (76 % of the button inside it), and on a
 * wide screen the canvases stopped above the row's band (ui.css --bl-sow-band), so at 844×390 the dish was
 * Ø≈137 px over a black band. On a short landscape screen the row goes in a column at the right, between the dish
 * and the eraser's lane, and the dish takes the panel's whole height on the left of it.
 *
 * The canvases keep the panel's size (the bench fills it, no band); the camera's home view moves the dish left of
 * the column (Camera.homeOffsetX). Pure; ui.ts bindResize applies it.
 */

/** Layout sizes of the column, CSS px unless named (how a finger and an eye read it, not balance). */
export const SOW_SIDE = {
  /** A phone on its side, as the intro's short-landscape layout (intro.css): at least 4:3 and at most 500 px tall. */
  minAspect: 4 / 3,
  maxViewH: 500,
  /** The lane of the round buttons at the panel's edges (pause at the left, the eraser at the right): 10 + 48. */
  fabLanePx: 58,
  /** Air between the column and its neighbours: the dish, and the eraser's lane. */
  airPx: 8,
  /** The row's fixed part: Sembrar's seed, gap and paddings (40 + 10 + 30) and the (i) beside it (8 + 48). */
  rowPx: 136,
  /** Its widest words, «Llena (7 de 7)» (5.8 rem measured at v0.029), in rem so a large system font widens it. */
  textRem: 6,
} as const;

/** A phone on its side (the screen's CSS size): the Sembrar row goes beside the dish. */
export function sowBeside(viewW: number, viewH: number): boolean {
  return viewH > 0 && viewW >= viewH * SOW_SIDE.minAspect && viewH <= SOW_SIDE.maxViewH;
}

/** Width of the row at its widest (CSS px): Sembrar with «Llena (7 de 7)» and its (i). */
export function sowRowWidth(remPx: number): number {
  return SOW_SIDE.rowPx + SOW_SIDE.textRem * remPx;
}

/** Width of the column at the panel's right (CSS px): air by the dish, the row at its widest, air, the eraser's lane. */
export function sowSideWidth(remPx: number): number {
  return SOW_SIDE.airPx + sowRowWidth(remPx) + SOW_SIDE.airPx + SOW_SIDE.fabLanePx;
}

/** What ui.ts gives the camera and the stylesheet (CSS px). */
export interface SowSideLayout {
  /** The dish's centre at the home view, right of the panel's middle (negative: left): Camera.homeOffsetX. */
  offsetX: number;
  /** Where the row's room begins, from the panel's left edge (--bl-sow-left): after the dish and its air. */
  rowLeft: number;
  /** The row's room up to the eraser's lane (--bl-sow-w): the row, the mode pill and «Copiar» are centred in it. */
  rowW: number;
}

/**
 * The dish as tall as the panel (the camera fits the shorter side), ending before the column, and as near the
 * panel's middle as the column lets it be (clear of the pause button's lane when there is room). Null when the panel
 * has no room for such a dish beside the column: the row stays under the dish.
 */
export function sowSideLayout(panelW: number, panelH: number, remPx: number): SowSideLayout | null {
  const side = sowSideWidth(remPx);
  const room = panelW - side;
  if (!(panelH > 0) || room < panelH) return null;
  const r = panelH / 2;
  const cx = Math.min(room - r, Math.max(SOW_SIDE.fabLanePx + r, panelW / 2));
  return { offsetX: cx - panelW / 2, rowLeft: room + SOW_SIDE.airPx, rowW: sowRowWidth(remPx) };
}
