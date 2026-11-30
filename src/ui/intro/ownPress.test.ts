import { describe, expect, it } from 'vitest';
import { CARRY_OVER_MS, OwnPress } from './ownPress';

describe('the intro acts only on its own taps (Gremlin v0.028 #1)', () => {
  it('the click of the tap that closed the title screen does not turn page 1', () => {
    // The press went down on the title screen (the intro did not exist yet): only its click reaches the intro.
    const g = new OwnPress(0);
    expect(g.click(false, 40)).toBe(false);
  });

  it('a tap on the intro acts, at once', () => {
    const g = new OwnPress(0);
    g.press();
    expect(g.click(false, 10)).toBe(true);
  });

  it('two deliberate taps turn two pages', () => {
    const g = new OwnPress(0);
    g.press();
    expect(g.click(false, 300)).toBe(true);
    g.press();
    expect(g.click(false, 600)).toBe(true);
  });

  it('a keyboard click always acts', () => {
    const g = new OwnPress(0);
    expect(g.click(true, 5)).toBe(true);
  });

  // Code review v0.029: a screen reader may send a click with no pointer events; refusing every such click left
  // «Siguiente» and «Saltar intro» dead for that player. Only the one carried-over click, right after opening, is refused.
  it('a click with no press acts once the carried-over moment has passed (a screen reader)', () => {
    const g = new OwnPress(0);
    expect(g.click(false, CARRY_OVER_MS + 1)).toBe(true);
    expect(g.click(false, CARRY_OVER_MS + 900)).toBe(true);
  });

  it('only one click is ever refused', () => {
    const g = new OwnPress(0);
    expect(g.click(false, 20)).toBe(false);
    expect(g.click(false, 60)).toBe(true);
  });
});
