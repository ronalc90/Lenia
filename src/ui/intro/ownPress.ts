/**
 * The intro acts only on its own taps (Gremlin v0.028 #1). The title screen closes on the pointerdown of «Toca
 * para empezar» and the intro opens in that same handler, so the click that ends the press lands on the intro:
 * in landscape «Toca para empezar» sits over the picture, which turns the page, and page 1 was gone in ~10 ms.
 *
 * Right after the intro opens, a click whose press did not go down on the intro is that carried-over click and is
 * refused, once. Unlike the 350-ms screen guard (pressGuard.ts), a deliberate tap right after the intro opens («Saltar
 * intro») still works. A keyboard click (no pointer) always acts, and so does any later click with no press (code
 * review v0.029: a screen reader may click with no pointer events; refusing those left the intro's buttons dead).
 */

/**
 * How long after the intro opens the carried-over click can still arrive (ms). It ends the same tap, so it comes
 * within a frame or two; the margin covers a phone busy starting the game (0.5–2 s between the events of one tap were
 * measured on a loaded software-GL test machine). A screen reader's click comes later: its player listens first.
 */
export const CARRY_OVER_MS = 2500;

export class OwnPress {
  /** A press went down on this surface and its click has not come yet. */
  private down = false;
  /** The carried-over click may still come (until the first click, or CARRY_OVER_MS). */
  private armed = true;

  /** `openedAt`: when the intro opened (ms, the clock `click` is given). */
  constructor(private readonly openedAt: number) {}

  /** A pointer went down on the surface. */
  press(): void {
    this.down = true;
  }

  /** The click that ends a press: may it act? `keyboard` = no pointer was involved (Enter / Space); `now` in ms. */
  click(keyboard: boolean, now: number): boolean {
    if (keyboard) return true;
    const carried = this.armed && !this.down && now - this.openedAt < CARRY_OVER_MS;
    this.armed = false;
    this.down = false;
    return !carried;
  }
}
