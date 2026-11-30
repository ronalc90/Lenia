/**
 * The layers «back» closes, like Escape does (Gremlin 2 #7): each one says how to tell it is open and how to close it,
 * at its stacking level; back closes the highest one that is open. src/platform/backTrap.ts keeps one history entry
 * while any is open, so back in a browser tab closes the top layer instead of leaving the game.
 */

/** Stacking levels, as art.css's --bl-z-* tokens (and each layer's z-index): what is drawn on top closes first. */
export const BACK_Z = {
  /** A creature's card, on the dish (under the HUD's layers). */
  card: 20,
  /** The Bestiary drawer (--bl-z-sheet). */
  drawer: 30,
  /** The research Tree (tree.css .rt) and, just above it, its node sheet. */
  tree: 40,
  treeSheet: 41,
  /** A Momento card (moments.css .mo: --bl-z-dialogue + 2). */
  moment: 52,
  /** The price and behaviour-guide sheets (moments.css .mo-sp-layer: --bl-z-dialogue + 5). */
  sheet: 55,
  /** Settings, the Journal and the other modals; the store and the wardrobe (--bl-z-modal). */
  modal: 60,
  /** A sheet inside a modal: the store's item detail, over the store. */
  modalInner: 61,
} as const;

interface Layer {
  z: number;
  /** Registration order: of two at the same level, the later one was opened over the other. */
  n: number;
  isOpen(): boolean;
  close(): void;
  /** How many it counts for while open: a host of stacked modals counts each (one back press each). */
  count?: () => number;
}

export class BackLayers {
  private readonly layers: Layer[] = [];
  private n = 0;

  /** A layer back can close; `count`: how many layers it holds while open (stacked modals), 1 by default. Returns its remover. */
  add(z: number, isOpen: () => boolean, close: () => void, count?: () => number): () => void {
    const l: Layer = { z, n: this.n++, isOpen, close, count };
    this.layers.push(l);
    return () => {
      const i = this.layers.indexOf(l);
      if (i >= 0) this.layers.splice(i, 1);
    };
  }

  anyOpen(): boolean {
    for (const l of this.layers) if (l.isOpen()) return true;
    return false;
  }

  /** How many layers are open: one back press each (src/platform/backTrap.ts keeps one history entry per layer). */
  openCount(): number {
    let n = 0;
    for (const l of this.layers) if (l.isOpen()) n += Math.max(1, l.count?.() ?? 1);
    return n;
  }

  /** Close the highest open layer (one of a stack); false when none was open or nothing closed. */
  closeTop(): boolean {
    let top: Layer | null = null;
    for (const l of this.layers) if (l.isOpen() && (!top || l.z > top.z || (l.z === top.z && l.n > top.n))) top = l;
    if (!top) return false;
    const before = this.openCount();
    top.close();
    return this.openCount() < before;
  }
}

/** The game's one list (main.ts hands it to the platform's back trap). */
export const backLayers = new BackLayers();
