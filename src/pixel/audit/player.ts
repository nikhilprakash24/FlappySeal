/**
 * A simulated player with human limits, for comparing settings.
 *
 * It uses the game's own route-following (`botStep`) but sees the world late, misjudges height, needs time
 * between taps and sometimes looks away. It is a yardstick, not a forecast: the presets are guesses until
 * they are fitted to runs people have sent. docs/BALANCE.md explains how.
 */

import { botStep, mulberry32, type Game } from '../game';

export interface Human {
  /** Steps between something happening and the player acting on it. 60 steps are one second. */
  delay: number;
  /** Typical error in judging height, in pixels. It drifts slowly rather than jumping about. */
  error: number;
  /** Fewest steps between two taps. */
  rest: number;
  /** Moments of inattention per minute, each `away` steps long. */
  lapses: number;
  away: number;
  /** How far above the ideal line it aims, in pixels, to make up for reacting late. */
  lift: number;
}

export const HUMANS: Record<'beginner' | 'regular' | 'skilled', Human> = {
  beginner: { delay: 19, error: 13, rest: 11, lapses: 7, away: 34, lift: 6 },
  regular: { delay: 15, error: 9, rest: 8, lapses: 4, away: 28, lift: 10 },
  skilled: { delay: 12, error: 6, rest: 7, lapses: 1.5, away: 22, lift: 6 },
};

type View = ReturnType<Game['debugState']>;

/** Returns a function that makes one step's decision for the game. */
export function humanPlayer(g: Game, h: Human, seed: number): () => void {
  const rnd = mulberry32(seed);
  const past: View[] = [];
  let drift = 0;
  let since = 99;
  let away = 0;
  const eyes = {
    debugState: (): View => {
      const now = past[past.length - 1];
      const seen = past[0];
      // people allow for their own delay, but only roughly: half the fall since then comes as a surprise.
      // Swim has no fall to make up for, so there they aim at the line itself
      const y = seen.y + seen.vy * h.delay * 0.5 + drift + (seen.style === 'swim' ? 0 : h.lift);
      // a hand knows what it is holding without having to see it
      return { ...seen, y, state: now.state, holding: now.holding, sinking: now.sinking };
    },
    tap: (dir: 'up' | 'down'): void => { if (since >= h.rest) { since = 0; g.tap(dir); } },
    release: (dir?: 'up' | 'down'): void => g.release(dir),
  } as unknown as Game;
  return () => {
    since++;
    past.push(g.debugState());
    if (past.length > h.delay + 1) past.shift();
    drift += (rnd() - 0.5) * h.error * 0.28 - drift * 0.02;
    if (away > 0) { away--; return; }
    if (rnd() < h.lapses / 3600) { away = h.away; return; }
    botStep(eyes);
  };
}
