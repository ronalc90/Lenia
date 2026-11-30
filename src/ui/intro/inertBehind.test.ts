import { describe, expect, it } from 'vitest';
import { inertBehind } from './inertBehind';

// Keyboard focus during the intro (Gremlin 2, observation): Tab left the intro's dialog and reached the game's buttons
// behind it (Luz, Bitácora, Silenciar). While the intro is open, everything else on the page is inert.
interface Fake {
  name: string;
  inert: boolean;
  parentElement: Fake | null;
  children: Fake[];
}
const node = (name: string, kids: Fake[] = [], inert = false): Fake => {
  const n: Fake = { name, inert, parentElement: null, children: kids };
  for (const k of kids) k.parentElement = n;
  return n;
};
const asEl = (n: Fake) => n as unknown as HTMLElement;

function page() {
  const intro = node('intro', [node('next'), node('skip')]);
  const game = node('game', [node('hud'), node('dock')]);
  const story = node('story');
  const hidden = node('already-inert', [], true);
  const app = node('app', [game, intro, story, hidden]);
  const boot = node('boot');
  const body = node('body', [app, boot]);
  return { intro, game, story, hidden, app, boot, body };
}

describe('the intro keeps the keyboard inside it', () => {
  it('everything beside the intro, and beside each of its ancestors up to <body>, is inert while it is open', () => {
    const p = page();
    inertBehind(asEl(p.intro), asEl(p.body));
    expect(p.game.inert).toBe(true);
    expect(p.story.inert).toBe(true);
    expect(p.boot.inert).toBe(true);
    // The intro, its own buttons and the path to it stay live.
    expect(p.intro.inert).toBe(false);
    expect(p.intro.children.every((c) => !c.inert)).toBe(true);
    expect(p.app.inert).toBe(false);
    expect(p.body.inert).toBe(false);
  });

  it('closing it gives the page back exactly as it was', () => {
    const p = page();
    const restore = inertBehind(asEl(p.intro), asEl(p.body));
    restore();
    expect(p.game.inert).toBe(false);
    expect(p.story.inert).toBe(false);
    expect(p.boot.inert).toBe(false);
    // What was inert before the intro stays inert.
    expect(p.hidden.inert).toBe(true);
    // A second call does nothing more.
    p.game.inert = true;
    restore();
    expect(p.game.inert).toBe(true);
  });
});
