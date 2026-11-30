import { describe, expect, it } from 'vitest';
import { TOAST_CALM_MS, TOAST_GAP, TOAST_READ_MS, TOAST_SETTLE_MS, TOAST_SLOT_H, toastGestureResult, toastMayEnter, toastNarrowTop, toastWide, toastWideTop, toastYieldAction, toastYields } from './toasts';

describe('toasts close when tapped (owner bug B-10.4)', () => {
  it('a tap on a toast without an action closes it', () => {
    expect(toastGestureResult({ dx: 2, dy: 1, onAction: false }, false)).toBe('dismiss');
  });

  it('a tap on an achievement toast closes it; its "Ver" button opens the card', () => {
    expect(toastGestureResult({ dx: 0, dy: 0, onAction: false }, true)).toBe('dismiss');
    expect(toastGestureResult({ dx: 0, dy: 0, onAction: true }, true)).toBe('action');
  });

  it('a swipe up of more than 24 px closes it', () => {
    expect(toastGestureResult({ dx: 4, dy: -30, onAction: false }, false)).toBe('dismiss');
  });

  it('a finger that slides sideways (scrolling, aiming) does nothing', () => {
    expect(toastGestureResult({ dx: 40, dy: 3, onAction: false }, false)).toBe('none');
  });
});

describe('a toast never sits on VELA\'s line', () => {
  it('an info toast on screen steps aside when something starts talking', () => {
    expect(toastYields('info', true)).toBe(true);
    expect(toastYields('good', true)).toBe(true);
  });

  it('nothing talking: it stays; a warning always stays', () => {
    expect(toastYields('info', false)).toBe(false);
    expect(toastYields('warn', true)).toBe(false);
    expect(toastYields('bad', true)).toBe(false);
  });
});

describe('toasts never bounce in and out (owner: «los mensajes rebotan y no paran de rebotar»)', () => {
  it('a toast on screen is never sent away to come back (QA-3): it stays until read, then gives way for good', () => {
    expect(toastYieldAction('info', true, 10)).toBe('stay');
    expect(toastYieldAction('info', true, TOAST_READ_MS)).toBe('leave');
    expect(toastYieldAction('good', false, 5000)).toBe('stay');
  });

  it('warnings never step aside', () => {
    expect(toastYieldAction('warn', true, TOAST_READ_MS)).toBe('stay');
    expect(toastYieldAction('bad', true, 99999)).toBe('stay');
  });

  it('a waiting toast enters only after the screen was calm for a while (a flickering «talking» cannot ping-pong it)', () => {
    expect(toastMayEnter(false, 1000, 1000 - TOAST_CALM_MS + 1)).toBe(false);
    expect(toastMayEnter(false, 1000, 1000 - TOAST_CALM_MS)).toBe(true);
    expect(toastMayEnter(true, 1000, 999)).toBe(true);
  });

  it('a new toast lets the VELA line of the same event speak first (TOAST_SETTLE_MS)', () => {
    expect(toastMayEnter(false, 1000, -Infinity, 1000 - TOAST_SETTLE_MS + 1)).toBe(false);
    expect(toastMayEnter(false, 1000, -Infinity, 1000 - TOAST_SETTLE_MS)).toBe(true);
    expect(toastMayEnter(true, 1000, -Infinity, 1000)).toBe(true);
  });
});

const fsMod = (await import('node:' + 'fs')) as unknown as { readFileSync(p: string, enc: 'utf8'): string };
const css = fsMod.readFileSync(new URL('./ui.css', import.meta.url).pathname, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Gremlin 2 #5 (T-aviso-cortado-320-en.png): on a 320-px phone the toast between the dish's top corner buttons was
// 184 px wide and clamped to two lines: «New note i…», «Nueva nota en la…»; with a large system font also «Logro: Primera
// semilla». A toast never clips its text: one that needs more lines there takes the dish's width, under the buttons.
describe('a toast never clips its text (Gremlin 2 #5)', () => {
  it('a text that fits in two lines between the corner buttons stays there', () => {
    expect(toastWide(18, 18)).toBe(false);
    expect(toastWide(36.4, 18.2)).toBe(false);
  });

  it('one that needs three or four lines there takes the dish\'s width', () => {
    expect(toastWide(54.6, 18.2)).toBe(true);
    expect(toastWide(76, 19)).toBe(true);
  });

  it('the wide toast goes under the corner buttons, and never above the objective', () => {
    expect(toastWideTop(52, 58)).toBe(58 + TOAST_GAP);
    expect(toastWideTop(52, 114)).toBe(114 + TOAST_GAP);
    expect(toastWideTop(96, 58)).toBe(96);
  });

  it('with VELA\'s box hanging at the top of the dish, the wide toast goes under her box, not behind it', () => {
    // 320×568 tutorial: «Nueva nota en la Bitácora» sat at 121 px, under her box (127…239 px), unseen.
    expect(toastWideTop(52, 53, 171)).toBe(171 + TOAST_GAP);
    // No box at the top (0): as before.
    expect(toastWideTop(52, 53, 0)).toBe(53 + TOAST_GAP);
  });

  it('a toast in its slot that VELA\'s box reaches into goes under her box too (code review v0.029 #7)', () => {
    // Landscape: her narrowed box sits between the corner buttons, in the toast's slot (dish px).
    expect(toastNarrowTop(52, { top: 4, bottom: 116 })).toBe(116 + TOAST_GAP);
    // Portrait 320 px: her box starts just under the corner buttons, inside the slot's band.
    expect(toastNarrowTop(52, { top: 59, bottom: 171 })).toBe(171 + TOAST_GAP);
    // Her box well below the slot, or none: the toast keeps its slot.
    expect(toastNarrowTop(52, { top: 52 + TOAST_SLOT_H + 1, bottom: 260 })).toBe(52);
    expect(toastNarrowTop(52, null)).toBe(52);
  });

  const rules = (sel: string) => css.split(sel + ' {').slice(1).map((r) => r.slice(0, r.indexOf('}')));

  it('its text is never cut: no line clamp, no ellipsis, long words break', () => {
    const tt = rules('.toast .tt');
    expect(tt.length).toBeGreaterThan(0);
    for (const r of tt) {
      expect(r).not.toMatch(/line-clamp|text-overflow:\s*ellipsis|overflow:\s*hidden|white-space:\s*nowrap/);
    }
    expect(tt.join(';')).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('the wide toast has the dish\'s width under its corner buttons', () => {
    const wide = rules('.bl-dish .toasts.wide').join(';');
    expect(wide).toMatch(/top:\s*var\(--toast-top-wide/);
    expect(wide).toMatch(/max-width:\s*calc\(100% - /);
  });
});
