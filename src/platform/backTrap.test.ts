import { describe, expect, it } from 'vitest';
import { BackTrap, installBackTrap, TRAP_KEY, type BackHost } from './backTrap';

// Gremlin 2 #7 (T-atras-antes.png): in a phone's browser tab, with Settings open, Android's back gesture left the game
// for the previous page instead of closing the panel (Escape closed it).
describe('the back trap state machine (Gremlin 2 #7)', () => {
  it('a layer opens: one entry of ours goes on top; more layers add none', () => {
    const t = new BackTrap(false);
    expect(t.sync(false)).toBeNull();
    expect(t.sync(true)).toBe('push');
    expect(t.sync(true)).toBeNull();
  });

  it('back off our entry with a layer open closes the top layer', () => {
    const t = new BackTrap(false);
    t.sync(true);
    expect(t.popped(false, true)).toBe(true);
    t.closed(true);
    // Nothing open any more: the player is on the game's own entry, nothing to do.
    expect(t.sync(false)).toBeNull();
  });

  it('a layer closed another way (its ✕, Escape, a tap outside): our entry is taken away, and its popstate is ours', () => {
    const t = new BackTrap(false);
    t.sync(true);
    expect(t.sync(false)).toBe('pop');
    // Waits for its own pop before anything else.
    expect(t.sync(true)).toBeNull();
    expect(t.popped(false, true)).toBe(false);
    // A layer opened meanwhile gets its entry once the pop has landed.
    expect(t.sync(true)).toBe('push');
  });

  it('a reload left us on an old entry of ours with nothing open: it is taken away at once', () => {
    const t = new BackTrap(true);
    expect(t.sync(false)).toBe('pop');
    expect(t.popped(false, false)).toBe(false);
    expect(t.sync(false)).toBeNull();
  });

  it('a popstate onto an entry of ours with nothing open never strands the player: it is taken away', () => {
    const t = new BackTrap(false);
    // Forward (or an old entry from before a reload) onto a trap entry, nothing open.
    expect(t.popped(true, false)).toBe(false);
    expect(t.sync(false)).toBe('pop');
  });

  it('a layer that opened by itself waits for the player\'s next touch to get its entry (Chrome skips entries added without one)', () => {
    const t = new BackTrap(false);
    expect(t.sync(true, false)).toBeNull();
    expect(t.sync(true, false)).toBeNull();
    expect(t.sync(true, true)).toBe('push');
    // Taking our entry away needs no touch.
    expect(t.sync(false, false)).toBe('pop');
  });

  it('a back press that closes nothing does not trap again: the next back leaves', () => {
    const t = new BackTrap(false);
    t.sync(true);
    expect(t.popped(false, true)).toBe(true);
    t.closed(false);
    expect(t.sync(true)).toBeNull();
    // Once every layer is shut, the next layer is trapped again.
    expect(t.sync(false)).toBeNull();
    expect(t.sync(true)).toBe('push');
  });
});

/** A tab's session history: entry 0 is the page before the game, the game is on the last one. */
class FakeTab {
  i: number;
  left = false;
  pushes = 0;
  private queued = 0;
  private listeners: ((e: { state: unknown }) => void)[] = [];
  private raf: (() => void) | null = null;
  readonly history = {
    pushState: (s: unknown) => {
      this.entries.splice(this.i + 1);
      this.entries.push(s);
      this.i++;
      this.pushes++;
    },
    back: () => void this.queued++,
    get state(): unknown {
      return null;
    },
  };
  constructor(public entries: unknown[] = [null, null]) {
    this.i = entries.length - 1;
    const tab = this;
    Object.defineProperty(this.history, 'state', { get: () => tab.entries[tab.i] });
  }
  addEventListener(_t: 'popstate', f: (e: { state: unknown }) => void): void {
    this.listeners.push(f);
  }
  removeEventListener(_t: 'popstate', f: (e: { state: unknown }) => void): void {
    this.listeners = this.listeners.filter((x) => x !== f);
  }
  requestAnimationFrame(f: () => void): number {
    this.raf = f;
    return 1;
  }
  cancelAnimationFrame(): void {
    this.raf = null;
  }
  /** One animation frame, then the history traversals the page asked for (they land after the script runs). */
  frame(): void {
    this.raf?.();
    this.settle();
  }
  settle(): void {
    while (this.queued > 0) {
      this.queued--;
      this.go(-1);
    }
  }
  /** The player's back button. */
  back(): void {
    this.go(-1);
    this.settle();
  }
  private go(d: number): void {
    if (this.left) return;
    this.i += d;
    if (this.i < 1) {
      this.left = true;
      return;
    }
    for (const f of this.listeners) f({ state: this.entries[this.i] });
  }
}

/** Layers like the game's: a stack, the top one closes. */
function layers(): BackHost & { stack: string[] } {
  const stack: string[] = [];
  return { stack, anyOpen: () => stack.length > 0, closeTop: () => stack.pop() !== undefined };
}

function setup(entries?: unknown[]) {
  const tab = new FakeTab(entries);
  const l = layers();
  const off = installBackTrap(tab as unknown as Window, l);
  tab.frame();
  return { tab, l, off };
}

describe('back in a browser tab closes the top layer and stays in the game (Gremlin 2 #7)', () => {
  it('Settings open: back closes it and the game stays; the next back leaves', () => {
    const { tab, l } = setup();
    l.stack.push('settings');
    tab.frame();
    tab.back();
    expect(l.stack).toEqual([]);
    expect(tab.left).toBe(false);
    tab.frame();
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('two layers: back closes the top one, then the other, then leaves', () => {
    const { tab, l } = setup();
    l.stack.push('species', 'guide');
    tab.frame();
    tab.back();
    tab.frame();
    expect(l.stack).toEqual(['species']);
    tab.back();
    tab.frame();
    expect(l.stack).toEqual([]);
    expect(tab.left).toBe(false);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a layer closed with its ✕: one back press is enough to leave (the extra entry was consumed)', () => {
    const { tab, l } = setup();
    l.stack.push('settings');
    tab.frame();
    l.stack.pop();
    tab.frame();
    tab.frame();
    expect(tab.i).toBe(1);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('nothing open: the game never adds an entry, back leaves as before', () => {
    const { tab } = setup();
    for (let k = 0; k < 5; k++) tab.frame();
    expect(tab.pushes).toBe(0);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a reload on our old entry: it is taken away, so one back leaves', () => {
    // Our old entry sits on top of the game's (the reload happened while a panel was open).
    const { tab } = setup([null, null, { [TRAP_KEY]: true }]);
    expect(tab.i).toBe(1);
    expect(tab.history.state).toBeNull();
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a layer that will not close never strands the player: the second back leaves', () => {
    const tab = new FakeTab();
    const off = installBackTrap(tab as unknown as Window, { anyOpen: () => true, closeTop: () => false });
    tab.frame();
    tab.back();
    tab.frame();
    expect(tab.left).toBe(false);
    tab.back();
    expect(tab.left).toBe(true);
    off();
  });

  it('uninstalled: no more entries', () => {
    const { tab, l, off } = setup();
    off();
    l.stack.push('settings');
    tab.frame();
    expect(tab.pushes).toBe(0);
  });
});
