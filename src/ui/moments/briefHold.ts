/** What a brief label does this frame: wait unseen, show, or end. */
export type BriefStep = 'hold' | 'show' | 'end';

/**
 * One frame of a brief label (momentsUI): under the player's pause card it holds, unseen, and its time starts again
 * when the card goes (Gremlin v0.028 #6: «¡Semilla! ¡Gratis!» came up over the card and covered «Seguir»); otherwise
 * it shows for `lifeS` seconds of its age and then ends.
 */
export function briefStep(held: boolean, ageS: number, lifeS: number): BriefStep {
  if (held) return 'hold';
  return ageS > lifeS ? 'end' : 'show';
}
