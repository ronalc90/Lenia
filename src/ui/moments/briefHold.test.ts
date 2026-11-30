import { describe, expect, it } from 'vitest';
import { briefStep } from './briefHold';

// Gremlin v0.028 #6, seen again on v0.029 (T06-semilla-tapa-seguir.png): paused right after sowing, the brief label
// «¡Semilla! ¡Gratis!» came up over the pause card and covered «Seguir».
describe('a brief label waits behind the pause card', () => {
  it('under the player\'s pause card it holds, unseen, however long the pause', () => {
    expect(briefStep(true, 0.5, 3)).toBe('hold');
    expect(briefStep(true, 60, 3)).toBe('hold');
  });

  it('without the card it shows for its time, then ends', () => {
    expect(briefStep(false, 0.5, 3)).toBe('show');
    expect(briefStep(false, 3.1, 3)).toBe('end');
  });
});
