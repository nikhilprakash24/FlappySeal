/**
 * Levels: fixed caves with a finish, in rising order of difficulty.
 *
 * A level takes its look, obstacles and moves from a tunnel map and everything that makes it hard from one
 * number per mode, its `heat`. The list is `journey` in levels.json. docs/LEVELS.md explains how the heats were set.
 * No drawing and no DOM in here.
 */

import { LEVELS, type Difficulty, type Heat, type MapConfig, type MoveEntry, type Range, type StageConfig, type Style } from './levels';

export const stageCount = (): number => LEVELS.journey.stages.length;
/** Levels count from 1. Undefined for 0, which means an endless run. */
export const stageOf = (n: number): StageConfig | undefined => LEVELS.journey.stages[n - 1];

const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
export function heatAt(u: number, style: Style): Heat {
  const { cool, hot } = LEVELS.journey.scale[style];
  const pair = (key: 'speed' | 'gap' | 'open'): Range => [mix(cool[key][0], hot[key][0], u), mix(cool[key][1], hot[key][1], u)];
  return { speed: pair('speed'), gap: pair('gap'), open: pair('open'), spacing: mix(cool.spacing, hot.spacing, u), hazards: mix(cool.hazards, hot.hazards, u) };
}

const peak = (m: MoveEntry): boolean => Boolean(m.squeeze || m.teeth || m.zigzag);

/** The level's own version of its map. Portals are left out, so its length is the length. */
export function stageMap(s: StageConfig, style: Style): MapConfig {
  const j = LEVELS.journey;
  const base = LEVELS.maps[s.map];
  const heat = s.heat[style];
  const h = heatAt(heat, style);
  const t = base.tunnel!;
  return {
    ...base, lives: j.lives, mercy: j.mercy, portals: undefined,
    grotto: base.grotto && { ...base.grotto, length: j.grottoLength },
    scroll: { ...base.scroll, start: h.speed[0], max: h.speed[1] },
    gap: { ...base.gap, start: h.gap[0], min: h.gap[1] },
    coins: { ...base.coins, chance: j.coinChance, from: 0, count: j.coinCount },
    // in an endless run new obstacles wait for a while; a level is short, so the wait shrinks as levels get harder
    pieces: base.pieces.map((p) => ({ ...p, from: Math.round((p.from ?? 0) * (1 - heat)) })),
    tunnel: {
      ...t, rampDistance: s.length, open: h.open,
      moves: t.moves.filter((m) => !peak(m) || heat >= j.peaksFrom).map((m) => ({ ...m, weight: m.hatch ? m.weight / 2 : m.weight, fromDistance: Math.min(m.fromDistance ?? 0, 300) })),
    },
  };
}

export function stageDiff(s: StageConfig, style: Style): Difficulty {
  const h = heatAt(s.heat[style], style);
  return { name: 'LEVEL', gap: 1, speed: 1, spacing: h.spacing, hazards: h.hazards, currents: 1 };
}

/* ---- progress ---- */

/** Stars won, as bits: 1 finished, 2 without losing a life, 4 enough coins. Each mode has its own. */
export interface Trail { v: 1; stars: Record<Style, number[]> }
const KEY = 'flappyseal_px_journey';

export const starBits = (r: { won: boolean; unhurt: boolean; coins: number; coinGoal: number }): number => (r.won ? 1 + (r.unhurt ? 2 : 0) + (r.coins >= r.coinGoal ? 4 : 0) : 0);
export const starCount = (bits: number): number => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);

export function loadTrail(): Trail {
  const out: Trail = { v: 1, stars: { swim: [], arcade: [] } };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Trail> | null;
    if (s?.v === 1) for (const style of ['swim', 'arcade'] as Style[]) {
      const list = s.stars?.[style];
      if (Array.isArray(list)) out.stars[style] = Array.from(list, (n) => (Number.isInteger(n) && n >= 0 && n <= 7 ? n : 0));
    }
  } catch { /* no storage, or damaged: start fresh */ }
  return out;
}
export function writeTrail(t: Trail): void { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* storage unavailable */ } }

export const starsOn = (t: Trail, style: Style, n: number): number => t.stars[style][n - 1] ?? 0;
/** The furthest level that may be played. Finishing a level in either mode opens the next one in both. */
export function openStage(t: Trail): number {
  let n = 1;
  while (n < stageCount() && ((starsOn(t, 'swim', n) | starsOn(t, 'arcade', n)) & 1)) n++;
  return n;
}
/** Levels finished in a row from the first, in either mode. */
export const stagesDone = (t: Trail): number => { const n = openStage(t); return (starsOn(t, 'swim', n) | starsOn(t, 'arcade', n)) & 1 ? n : n - 1; };
/** Where PLAY goes: the first level not finished in this mode, or the last one. */
export function nextStage(t: Trail, style: Style): number {
  for (let n = 1; n <= openStage(t); n++) if (!(starsOn(t, style, n) & 1)) return n;
  return openStage(t);
}
/** Keeps every star ever won on a level. Returns the ones that are new. */
export function addStars(t: Trail, style: Style, n: number, bits: number): number {
  const had = starsOn(t, style, n);
  while (t.stars[style].length < n) t.stars[style].push(0);
  t.stars[style][n - 1] = had | bits;
  return bits & ~had;
}
