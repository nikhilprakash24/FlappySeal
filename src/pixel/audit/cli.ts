/** Runs simulations and reads run codes, outside a browser. Started by scripts/balance.mjs and scripts/runs.mjs. */

import { botStep, Game } from '../game';
import type { Style } from '../levels';
import { perksAt } from '../progress';
import { decodeRun, type RunRecord } from '../replay';
import { wayThrough } from './reach';
import { HUMANS, humanPlayer } from './player';

export interface Job { who: keyof typeof HUMANS | 'perfect'; animal: string; map: string; diff: string; dive?: number; style?: Style; seeds: number; from?: number; cap: number; seedList?: number[] }
export interface Played {
  seed: number; score: number; sec: number; hit: string; coins: number; diveCoins: number; hatches: number; portals: number; doubloons: number; bricks: number;
  /** Seconds between last changing area and the end, and whether the end came inside another area. */
  sinceArea: number; inArea: boolean;
  /** Times a side was pressed. */
  presses: number;
}

const none = (): void => { /* nothing to show */ };
export const seedOf = (i: number): number => (1000 + i * 7919) >>> 0;

function make(over: () => void, area: () => void = none): Game {
  return new Game(document.createElement('canvas'), 170, { onStart: none, onScore: none, onCoins: none, onLives: none, onGameOver: over, onArea: area });
}

export function simulate(j: Job): Played[] {
  const seeds = j.seedList ?? Array.from({ length: j.seeds }, (_, i) => seedOf(i + (j.from ?? 0)));
  return seeds.map((seed, n) => {
    let over = false;
    const g = make(() => { over = true; });
    g.start(j.animal, j.map, j.diff, seed, false, undefined, j.dive ?? 0, j.style);
    const act = j.who === 'perfect' ? (): void => botStep(g) : humanPlayer(g, HUMANS[j.who], seed * 7 + 1 + n + (j.from ?? 0) * 31);
    let i = 0;
    let changed = -1e9;
    let inside = false;
    let end = 0;
    for (; i < 60 * j.cap && !over; i++) {
      act();
      g.step();
      const s = g.debugState();
      if (s.state === 'playing') end = i;
      if (s.inGrotto !== inside) { inside = s.inGrotto; changed = i; }
    }
    const s = g.debugState();
    return { seed, score: s.score, sec: end / 60, hit: over ? s.lastHit : '', coins: s.coins, ...s.haul, hatches: g.hatches, sinceArea: (end - changed) / 60, inArea: inside, presses: g.lastRun().taps.filter((t) => t[1] !== 2).length };
  });
}

/** What a recorded run shows about the person: how it went, how they tapped and where they swam. */
export function study(run: RunRecord): object {
  let score = -1;
  const g = make(() => { score = g.debugState().score; });
  g.replay(run, perksAt(run.level), false);
  const off: number[] = [];
  let end = 0;
  for (let i = 0; i < run.steps + 400 && score < 0; i++) {
    g.step();
    const s = g.debugState();
    if (s.state === 'playing') { end = i; if (s.lane !== undefined) off.push(s.y + s.h / 2 - s.lane); }
  }
  const gaps = run.taps.slice(1).map(([at], i) => at - run.taps[i][0]).sort((a, b) => a - b);
  const mean = off.reduce((a, b) => a + b, 0) / (off.length || 1);
  // the same cave played by each simulated player, to see which one this person is most like
  const like: Record<string, number> = {};
  for (const who of Object.keys(HUMANS) as (keyof typeof HUMANS)[]) {
    const sims = simulate({ who, animal: run.animal, map: run.map, diff: run.difficulty, dive: run.dive, seeds: 0, cap: 180, seedList: Array(24).fill(run.seed) }).map((r) => r.score).sort((a, b) => a - b);
    like[who] = sims[12];
  }
  return {
    ...run, taps: run.taps.length, sec: +(end / 60).toFixed(1), replayed: score, hit: g.debugState().lastHit,
    downShare: +(run.taps.filter(([, up]) => !up).length / run.taps.length).toFixed(2),
    quickGap: gaps[Math.floor(gaps.length * 0.05)] ?? 0, usualGap: gaps[Math.floor(gaps.length / 2)] ?? 0,
    offset: +mean.toFixed(1), wander: +Math.sqrt(off.reduce((a, b) => a + (b - mean) ** 2, 0) / (off.length || 1)).toFixed(1), like,
  };
}

/* one line of JSON in, one line of JSON out */
if (typeof process !== 'undefined' && process.argv[2] === 'work') {
  process.on('message', (m: { id: number; job?: Job; code?: string; search?: Parameters<typeof wayThrough> }) => {
    let out: unknown;
    if (m.job) out = simulate(m.job);
    else if (m.search) out = wayThrough(...m.search);
    else { const run = decodeRun(m.code!); out = typeof run === 'string' ? run : study(run); }
    process.send!({ id: m.id, out });
  });
}
