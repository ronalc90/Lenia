/**
 * «Back» in a browser tab closes the top layer and the player stays in the game (Gremlin 2 #7: in a phone's browser,
 * with Settings open, Android's back gesture left for the previous page; Escape closed the panel).
 *
 * While a layer that Escape closes is open (Settings and the other modals, the Bestiary drawer, a creature card, the
 * Tree and its node sheet, a price or guide sheet, a Momento card: src/ui/backLayers.ts), the page keeps ONE history
 * entry of its own on top of the game's. Back pops it and the top layer closes. When the last layer closes some other
 * way (its ✕, Escape, a tap outside), the page goes back over its entry itself, so the next back press leaves at once.
 * With nothing open there is no entry of ours: the game never traps the history.
 *
 * `BackTrap` is the pure state machine (tested without a DOM); `installBackTrap` drives it on a window. The installed
 * Android app (PWA/TWA) and the native shells keep their own handling (./platform.ts initPlatform).
 */

/** Marks a history entry as one the game pushed (the installed Android app's trap uses the same key). */
export const TRAP_KEY = 'biolumaBackTrap';

/** What the page does to its history now: add its entry, go back over it, or nothing. */
export type BackStep = 'push' | 'pop' | null;

export class BackTrap {
  /** The history's current entry is one of ours (pushed now, or left by this page before a reload). */
  private onTrap: boolean;
  /** The page went back over its own entry: the popstate that comes next is that, not the player. */
  private popping = false;
  /** A back press closed nothing: no entry until every layer is shut, so the next press leaves (never stranded). */
  private stuck = false;

  /** `onTrap`: the page starts on an entry of ours (a reload while a layer was open). */
  constructor(onTrap: boolean) {
    this.onTrap = onTrap;
  }

  /**
   * What the history needs now that a layer is (or no layer is) open. Called every frame and after every popstate.
   * `mayPush`: the player touched the page just now. Chrome skips, on back, the entry a page was on when it added one
   * without a touch (its history-manipulation intervention), which would leave the game: a layer that opened by itself
   * (a Momento card) gets its entry at the player's next touch.
   */
  sync(open: boolean, mayPush = true): BackStep {
    if (!open) this.stuck = false;
    if (this.popping) return null;
    if (open && !this.onTrap && !this.stuck && mayPush) {
      this.onTrap = true;
      return 'push';
    }
    if (!open && this.onTrap) {
      this.popping = true;
      return 'pop';
    }
    return null;
  }

  /**
   * The tab moved to another entry of this page (popstate); `trap` = that entry is one of ours, `open` = a layer is
   * open. True when the player pressed back off our entry: the caller closes the top layer and reports it (closed).
   */
  popped(trap: boolean, open: boolean): boolean {
    const own = this.popping;
    const wasOnTrap = this.onTrap;
    this.popping = false;
    this.onTrap = trap;
    return !own && wasOnTrap && open;
  }

  /** Whether the top layer really closed after a back press. */
  closed(ok: boolean): void {
    if (!ok) this.stuck = true;
  }
}

/** The layers back closes (src/ui/backLayers.ts BackLayers). */
export interface BackHost {
  anyOpen(): boolean;
  /** Close the top layer; false when none closed. */
  closeTop(): boolean;
}

/** The part of a window the trap uses. */
type TrapWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'requestAnimationFrame' | 'cancelAnimationFrame'> & {
  history: Pick<History, 'pushState' | 'back' | 'state'>;
};

const isTrap = (s: unknown): boolean => typeof s === 'object' && s !== null && (s as Record<string, unknown>)[TRAP_KEY] === true;

/** The page has the player's transient activation now (a touch or a key in the last seconds); true where unknown. */
function touchedNow(w: Window): boolean {
  const ua = (w.navigator as (Navigator & { userActivation?: { isActive: boolean } }) | undefined)?.userActivation;
  return ua ? ua.isActive : true;
}

/**
 * Keep one entry of ours on the tab's history while a layer is open (see the top of this file). The layers are looked
 * at every animation frame, so however a layer opens or closes the history follows within a frame. Returns the
 * uninstaller.
 */
export function installBackTrap(w: Window, layers: BackHost): () => void {
  const win = w as unknown as TrapWindow;
  const trap = new BackTrap(isTrap(win.history.state));
  const run = (step: BackStep): void => {
    if (step === 'push') win.history.pushState({ [TRAP_KEY]: true }, '');
    else if (step === 'pop') win.history.back();
  };
  const onPop = (e: PopStateEvent): void => {
    if (trap.popped(isTrap(e.state), layers.anyOpen())) trap.closed(layers.closeTop());
    run(trap.sync(layers.anyOpen(), touchedNow(w)));
  };
  let raf = 0;
  const tick = (): void => {
    run(trap.sync(layers.anyOpen(), touchedNow(w)));
    raf = win.requestAnimationFrame(tick);
  };
  win.addEventListener('popstate', onPop as EventListener);
  raf = win.requestAnimationFrame(tick);
  return () => {
    win.removeEventListener('popstate', onPop as EventListener);
    win.cancelAnimationFrame(raf);
  };
}
