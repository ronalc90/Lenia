import { describe, expect, it } from 'vitest';
import { offlineCardShows } from './offlineCard';

describe('the «Mientras no estabas» card (Gremlin v0.028 #5)', () => {
  it('a return that earned nothing shows no card', () => {
    expect(offlineCardShows({ seconds: 70, essence: 0, sessions: false })).toBe(false);
  });

  it('a gain that rounds to «+0» on the card shows no card', () => {
    expect(offlineCardShows({ seconds: 600, essence: 0.04, sessions: false })).toBe(false);
  });

  it('the session loop never shows it: the next session start card is the welcome back', () => {
    expect(offlineCardShows({ seconds: 70, essence: 0, sessions: true })).toBe(false);
    expect(offlineCardShows({ seconds: 3600, essence: 500, sessions: true })).toBe(false);
  });

  it('a real gain away from the session loop is told', () => {
    expect(offlineCardShows({ seconds: 3 * 3600, essence: 12_400, sessions: false })).toBe(true);
    expect(offlineCardShows({ seconds: 90, essence: 0.5, sessions: false })).toBe(true);
  });
});
