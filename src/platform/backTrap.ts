/**
 * «Back» in a browser tab closes the top layer and the player stays in the game (Gremlin 2 #7: in a phone's browser,
 * with Settings open, Android's back gesture left for the previous page; Escape closed the panel). ADR-032.
 *
 * Each layer that Escape closes (Settings and the other modals, the Bestiary drawer, a creature card, the Tree and its
 * node sheet, a price or guide sheet, a Momento card: src/ui/backLayers.ts) gets ONE history entry of the page's own
 * when it opens, stacked on the game's; each back press pops one entry and closes the top layer, so two layers take two
 * presses (code review v0.029 #1: with one shared entry, the second press left the game with the Tree still open).
 * Layers closed some other way (their ✕, Escape, a tap outside) make the page go back over their entries itself, so with
 * nothing open there is no entry of ours and one press leaves.
 *
 * Chrome skips, on the back button, an entry from which the page pushed another without the player's touch since
 * arriving on it (its history-manipulation intervention): back would then leave the game. So an entry is pushed only
 * after a touch or a key since the page's last push or arrival (`touch`); a layer that opened by itself (a Momento card)
 * gets its entry at the player's next touch.
 *
 * `BackTrap` is the pure state machine (tested without a DOM); `installBackTrap` drives it on a window. The installed
 * Android app (PWA/TWA) and the native shells keep their own handling (./platform.ts initPlatform).
 */

/** Marks a history entry as one the game pushed (the installed Android app's trap uses the same key). */
export const TRAP_KEY = 'biolumaBackTrap';
/** How many of the page's entries are at or under this one (1 = the first one above the game's own entry). */
export const DEPTH_KEY = 'biolumaBackDepth';

/** What the page does to its history now: add one entry (at this depth), go back over `n` of its entries, or nothing. */
export type BackStep = { kind: 'push'; depth: number } | { kind: 'back'; n: number } | null;

export class BackTrap {
  /** The page's own entries at and under the current one (0: on the game's own entry). */
  private depth: number;
  /** The page went back over its own entries: the popstate that comes next is that, not the player. */
  private popping = false;
  /** A back press closed nothing: no new entry until every layer is shut, so the next press leaves (never stranded). */
  private stuck = false;
  /** The player touched the page (or pressed a key) since its last push or arrival on an entry. */
  private touched = false;

  /** `depth`: the page starts on an entry of its own at this depth (a reload while layers were open), else 0. */
  constructor(depth: number) {
    this.depth = Math.max(0, Math.floor(depth));
  }

  /** A touch or a key press (not Escape: it gives the page no user activation). */
  touch(): void {
    this.touched = true;
  }

  /** What the history needs now that `open` layers are open. Called every frame and after every popstate. */
  sync(open: number): BackStep {
    if (open <= 0) this.stuck = false;
    if (this.popping) return null;
    const want = this.stuck ? Math.min(open, this.depth) : open;
    if (want > this.depth && this.touched) {
      this.touched = false;
      this.depth++;
      return { kind: 'push', depth: this.depth };
    }
    if (want < this.depth) {
      const n = this.depth - want;
      this.popping = true;
      this.depth = want;
      return { kind: 'back', n };
    }
    return null;
  }

  /**
   * The tab moved to another entry of this page (popstate), at `depth` (0 = the game's own entry or one not ours).
   * Returns how many layers the player's back press closes (the caller closes them top first and reports with `closed`).
   */
  popped(depth: number): number {
    const own = this.popping;
    const before = this.depth;
    this.popping = false;
    this.touched = false;
    this.depth = Math.max(0, Math.floor(depth));
    return own ? 0 : Math.max(0, before - this.depth);
  }

  /** Whether the layer a back press was meant to close really closed. */
  closed(ok: boolean): void {
    if (!ok) this.stuck = true;
  }
}

/** The layers back closes (src/ui/backLayers.ts BackLayers). */
export interface BackHost {
  /** How many layers are open. */
  openCount(): number;
  /** Close the top layer; false when none closed. */
  closeTop(): boolean;
}

/** The part of a window the trap uses. */
type TrapWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'requestAnimationFrame' | 'cancelAnimationFrame'> & {
  history: Pick<History, 'pushState' | 'back' | 'go' | 'state'>;
};

/** The depth of a history entry's state: its own depth when it is one of the page's entries, else 0. */
export function trapDepth(s: unknown): number {
  if (typeof s !== 'object' || s === null) return 0;
  const r = s as Record<string, unknown>;
  if (r[TRAP_KEY] !== true) return 0;
  const d = r[DEPTH_KEY];
  // An entry from v0.029's first build (one shared entry) carries no depth: it is one level.
  return typeof d === 'number' && Number.isFinite(d) && d >= 1 ? Math.floor(d) : 1;
}

/**
 * Keep one entry of ours on the tab's history per open layer (see the top of this file). The layers are counted every
 * animation frame, so however a layer opens or closes the history follows within a frame. Returns the uninstaller.
 */
export function installBackTrap(w: Window, layers: BackHost): () => void {
  const win = w as unknown as TrapWindow;
  const trap = new BackTrap(trapDepth(win.history.state));
  const run = (step: BackStep): void => {
    if (!step) return;
    if (step.kind === 'push') win.history.pushState({ [TRAP_KEY]: true, [DEPTH_KEY]: step.depth }, '');
    else if (step.n === 1) win.history.back();
    else win.history.go(-step.n);
  };
  const onPop = (e: PopStateEvent): void => {
    for (let n = trap.popped(trapDepth(e.state)); n > 0; n--) {
      const ok = layers.closeTop();
      trap.closed(ok);
      if (!ok) break;
    }
    run(trap.sync(layers.openCount()));
  };
  const onTouch = (): void => trap.touch();
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') trap.touch();
  };
  let raf = 0;
  const tick = (): void => {
    run(trap.sync(layers.openCount()));
    raf = win.requestAnimationFrame(tick);
  };
  win.addEventListener('popstate', onPop as EventListener);
  // Capture: a layer that stops the event still counts the touch. pointerup is when a touch gives the page activation.
  win.addEventListener('pointerup', onTouch as EventListener, true);
  win.addEventListener('keydown', onKey as EventListener, true);
  raf = win.requestAnimationFrame(tick);
  return () => {
    win.removeEventListener('popstate', onPop as EventListener);
    win.removeEventListener('pointerup', onTouch as EventListener, true);
    win.removeEventListener('keydown', onKey as EventListener, true);
    win.cancelAnimationFrame(raf);
  };
}
