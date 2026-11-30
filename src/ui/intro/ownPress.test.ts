import { describe, expect, it } from 'vitest';
import { OwnPress } from './ownPress';

describe('the intro acts only on its own taps (Gremlin v0.028 #1)', () => {
  it('the click of the tap that closed the title screen does not turn page 1', () => {
    // The press went down on the title screen (the intro did not exist yet): only its click reaches the intro.
    const g = new OwnPress();
    expect(g.click()).toBe(false);
  });

  it('a tap on the intro acts, at once, and one press acts once', () => {
    const g = new OwnPress();
    g.press();
    expect(g.click()).toBe(true);
    expect(g.click()).toBe(false);
  });

  it('two deliberate taps turn two pages', () => {
    const g = new OwnPress();
    g.press();
    expect(g.click()).toBe(true);
    g.press();
    expect(g.click()).toBe(true);
  });

  it('a keyboard click always acts', () => {
    const g = new OwnPress();
    expect(g.click(true)).toBe(true);
  });
});
