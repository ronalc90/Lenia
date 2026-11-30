/**
 * The intro acts only on its own taps (Gremlin v0.028 #1). The title screen closes on the pointerdown of «Toca
 * para empezar» and the intro opens in that same handler, so the click that ends the press lands on the intro:
 * in landscape «Toca para empezar» sits over the picture, which turns the page, and page 1 was gone in ~10 ms.
 *
 * A click acts only when its press went down on the intro itself. Unlike the 350-ms screen guard (pressGuard.ts),
 * a deliberate tap right after the intro opens («Saltar intro») still works: only the carried-over click is
 * refused. A keyboard click (no pointer) always acts.
 */
export class OwnPress {
  /** A press went down on this surface and its click has not come yet. */
  private down = false;

  /** A pointer went down on the surface. */
  press(): void {
    this.down = true;
  }

  /** The click that ends a press: may it act? `keyboard` = no pointer was involved (Enter / Space). */
  click(keyboard = false): boolean {
    if (keyboard) return true;
    const ok = this.down;
    this.down = false;
    return ok;
  }
}
