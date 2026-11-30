import { describe, expect, it } from 'vitest';
import { BackTrap, DEPTH_KEY, installBackTrap, TRAP_KEY, trapDepth, type BackHost } from './backTrap';

// Gremlin 2 #7 (T-atras-antes.png): in a phone's browser tab, with Settings open, Android's back gesture left the game
// for the previous page instead of closing the panel (Escape closed it). ADR-032.
describe('the back trap state machine (Gremlin 2 #7)', () => {
  it('a layer opened by a touch gets one entry; one entry per layer, each after its own touch', () => {
    const t = new BackTrap(0);
    expect(t.sync(0)).toBeNull();
    t.touch();
    expect(t.sync(1)).toEqual({ kind: 'push', depth: 1 });
    expect(t.sync(1)).toBeNull();
    // A second layer over it: its own touch, its own entry.
    expect(t.sync(2)).toBeNull();
    t.touch();
    expect(t.sync(2)).toEqual({ kind: 'push', depth: 2 });
  });

  it('back off an entry of ours closes one layer per entry left', () => {
    const t = new BackTrap(0);
    t.touch();
    t.sync(1);
    t.touch();
    t.sync(2);
    expect(t.popped(1)).toBe(1);
    expect(t.sync(1)).toBeNull();
    expect(t.popped(0)).toBe(1);
    expect(t.sync(0)).toBeNull();
  });

  it('layers closed another way (✕, Escape, a tap outside): their entries are taken away, and that popstate is ours', () => {
    const t = new BackTrap(0);
    t.touch();
    t.sync(1);
    t.touch();
    t.sync(2);
    expect(t.sync(0)).toEqual({ kind: 'back', n: 2 });
    // Waits for its own pop before anything else.
    t.touch();
    expect(t.sync(1)).toBeNull();
    expect(t.popped(0)).toBe(0);
  });

  it('a reload left us on an old entry of ours with nothing open: it is taken away at once', () => {
    const t = new BackTrap(2);
    expect(t.sync(0)).toEqual({ kind: 'back', n: 2 });
    expect(t.popped(0)).toBe(0);
    expect(t.sync(0)).toBeNull();
  });

  it('forward onto an entry of ours with nothing open never strands the player: it is taken away', () => {
    const t = new BackTrap(0);
    expect(t.popped(1)).toBe(0);
    expect(t.sync(0)).toEqual({ kind: 'back', n: 1 });
  });

  it('no entry without a touch since the last push or arrival (Chrome skips such entries on back)', () => {
    const t = new BackTrap(0);
    // A Momento card that opened by itself waits for the player's next touch.
    expect(t.sync(1)).toBeNull();
    expect(t.sync(1)).toBeNull();
    t.touch();
    expect(t.sync(1)).toEqual({ kind: 'push', depth: 1 });
    // Arriving on an entry by a back press is no touch either.
    t.touch();
    t.popped(0);
    expect(t.sync(1)).toBeNull();
    // Taking our entries away needs no touch.
    expect(t.popped(1)).toBe(0);
    expect(t.sync(0)).toEqual({ kind: 'back', n: 1 });
  });

  it('a back press that closes nothing does not trap again: the next back leaves', () => {
    const t = new BackTrap(0);
    t.touch();
    t.sync(1);
    expect(t.popped(0)).toBe(1);
    t.closed(false);
    t.touch();
    expect(t.sync(1)).toBeNull();
    // Once every layer is shut, the next layer is trapped again.
    expect(t.sync(0)).toBeNull();
    t.touch();
    expect(t.sync(1)).toEqual({ kind: 'push', depth: 1 });
  });

  it('the depth of an entry: ours carry it; an old one of ours without it is one level; any other is 0', () => {
    expect(trapDepth({ [TRAP_KEY]: true, [DEPTH_KEY]: 3 })).toBe(3);
    expect(trapDepth({ [TRAP_KEY]: true })).toBe(1);
    expect(trapDepth(null)).toBe(0);
    expect(trapDepth({ other: 1 })).toBe(0);
  });
});

interface Entry {
  state: unknown;
  /** The player touched the page since arriving on this entry. */
  activated: boolean;
  /** Chrome's intervention: the page pushed from here without a touch; the back BUTTON skips this entry. */
  skippable: boolean;
}

/** A tab's session history: entry 0 is the page before the game, the game is on the last one. */
class FakeTab {
  i: number;
  left = false;
  pushes = 0;
  entries: Entry[];
  private queued: number[] = [];
  private pops: ((e: { state: unknown }) => void)[] = [];
  private ups: (() => void)[] = [];
  private raf: (() => void) | null = null;
  readonly history = {
    pushState: (s: unknown) => {
      if (!this.entries[this.i].activated) this.entries[this.i].skippable = true;
      this.entries.splice(this.i + 1);
      this.entries.push({ state: s, activated: false, skippable: false });
      this.i++;
      this.pushes++;
    },
    back: () => void this.queued.push(-1),
    go: (d: number) => void this.queued.push(d),
    state: null as unknown,
  };
  constructor(states: unknown[] = [null, null]) {
    this.entries = states.map((state) => ({ state, activated: false, skippable: false }));
    this.i = states.length - 1;
    Object.defineProperty(this.history, 'state', { get: () => this.entries[this.i].state });
  }
  addEventListener(t: string, f: (e: { state: unknown }) => void): void {
    if (t === 'popstate') this.pops.push(f);
    if (t === 'pointerup') this.ups.push(f as () => void);
  }
  removeEventListener(_t: string, f: (e: { state: unknown }) => void): void {
    this.pops = this.pops.filter((x) => x !== f);
    this.ups = this.ups.filter((x) => x !== f);
  }
  requestAnimationFrame(f: () => void): number {
    this.raf = f;
    return 1;
  }
  cancelAnimationFrame(): void {
    this.raf = null;
  }
  /** The player's finger lifts off the page: activation on the current entry. */
  tap(): void {
    this.entries[this.i].activated = true;
    for (const f of this.ups) f();
  }
  /** One animation frame, then the history traversals the page asked for (they land after the script runs). */
  frame(): void {
    this.raf?.();
    while (this.queued.length) this.go(this.queued.shift()!, false);
  }
  /** The player's back button: it skips the entries Chrome marked. */
  back(): void {
    this.go(-1, true);
    while (this.queued.length) this.go(this.queued.shift()!, false);
  }
  private go(d: number, button: boolean): void {
    if (this.left) return;
    let j = this.i + d;
    if (button) while (j >= 1 && this.entries[j].skippable) j--;
    if (j < 1) {
      this.left = true;
      return;
    }
    this.i = j;
    this.entries[j].activated = false;
    for (const f of this.pops) f({ state: this.entries[j].state });
  }
}

/** Layers like the game's: a stack, the top one closes. */
function layers(): BackHost & { stack: string[] } {
  const stack: string[] = [];
  return { stack, openCount: () => stack.length, closeTop: () => stack.pop() !== undefined };
}

function setup(states?: unknown[]) {
  const tab = new FakeTab(states);
  const l = layers();
  const off = installBackTrap(tab as unknown as Window, l);
  tab.frame();
  /** The player taps something that opens a layer. */
  const open = (name: string) => {
    tab.tap();
    l.stack.push(name);
    tab.frame();
  };
  return { tab, l, off, open };
}

describe('back in a browser tab closes the top layer and stays in the game (Gremlin 2 #7)', () => {
  it('Settings open: back closes it and the game stays; the next back leaves', () => {
    const { tab, l, open } = setup();
    open('settings');
    tab.back();
    expect(l.stack).toEqual([]);
    expect(tab.left).toBe(false);
    tab.frame();
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('the Tree and a node sheet, read for a long time: back closes the sheet, back closes the Tree, back leaves (code review v0.029 #1)', () => {
    const { tab, l, open } = setup();
    open('tree');
    open('sheet');
    for (let k = 0; k < 300; k++) tab.frame(); // reading, no touch
    tab.back();
    tab.frame();
    expect(l.stack).toEqual(['tree']);
    expect(tab.left).toBe(false);
    tab.back();
    tab.frame();
    expect(l.stack).toEqual([]);
    expect(tab.left).toBe(false);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a layer closed with its ✕: one back press is enough to leave (its entry was taken away)', () => {
    const { tab, l, open } = setup();
    open('settings');
    l.stack.pop();
    tab.frame();
    tab.frame();
    expect(tab.i).toBe(1);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('two layers closed at once (a tap outside both): both entries go in one step', () => {
    const { tab, l, open } = setup();
    open('drawer');
    open('species');
    l.stack.length = 0;
    tab.frame();
    expect(tab.i).toBe(1);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a layer that opened by itself gets its entry at the next touch, and back still closes it', () => {
    const { tab, l } = setup();
    l.stack.push('moment');
    for (let k = 0; k < 10; k++) tab.frame();
    expect(tab.pushes).toBe(0);
    tab.tap();
    tab.frame();
    expect(tab.pushes).toBe(1);
    tab.back();
    expect(l.stack).toEqual([]);
    expect(tab.left).toBe(false);
  });

  it('nothing open: the game never adds an entry, back leaves as before', () => {
    const { tab } = setup();
    for (let k = 0; k < 5; k++) {
      tab.tap();
      tab.frame();
    }
    expect(tab.pushes).toBe(0);
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a reload on old entries of ours: they are taken away, so one back leaves', () => {
    const { tab } = setup([null, null, { [TRAP_KEY]: true, [DEPTH_KEY]: 1 }, { [TRAP_KEY]: true, [DEPTH_KEY]: 2 }]);
    expect(tab.i).toBe(1);
    expect(tab.history.state).toBeNull();
    tab.back();
    expect(tab.left).toBe(true);
  });

  it('a layer that will not close never strands the player: the second back leaves', () => {
    const tab = new FakeTab();
    const off = installBackTrap(tab as unknown as Window, { openCount: () => 1, closeTop: () => false });
    tab.tap();
    tab.frame();
    tab.back();
    tab.tap();
    tab.frame();
    expect(tab.left).toBe(false);
    tab.back();
    expect(tab.left).toBe(true);
    off();
  });

  it('uninstalled: no more entries', () => {
    const { tab, l, off } = setup();
    off();
    tab.tap();
    l.stack.push('settings');
    tab.frame();
    expect(tab.pushes).toBe(0);
  });
});
