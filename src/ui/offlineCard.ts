/**
 * When the «Mientras no estabas» card (modals.ts openOffline) has something to say (Gremlin v0.028 #5).
 *
 * The game announces every return (`offlineReturn`), also when nothing was earned: in the session loop the
 * dish only lives while you play (cycleBalance OFFLINE_DATOS = 0, CLARIDAD B-13), and the card read «+0 de luz
 * en 1 min» stacked over the next session's start card, covering its «¡Empezar!». A card only shows a gain the
 * player can see (its count-up would not read «+0»), and never in the session loop: the start card of the next
 * session is the welcome back there. (If sessions ever earn while away, that belongs on the start card.)
 */
import { fmt } from './format';

export interface OfflineReturn {
  /** Seconds away. */
  seconds: number;
  /** Luz (Essence) earned while away. */
  essence: number;
  /** The session loop runs (its start card greets the player). */
  sessions: boolean;
}

export function offlineCardShows(r: OfflineReturn): boolean {
  if (r.sessions) return false;
  if (!(r.seconds >= 1) || !(r.essence > 0)) return false;
  // The card's figure is `+fmt(essence)`: an amount that rounds down to «0» is no gain on screen.
  return fmt(r.essence, 'en') !== '0';
}
