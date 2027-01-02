/**
 * Levels: runs earn XP for the animal that swam them, in the half of the game it was swum in.
 *
 * Each level gives a point to spend on upgrades (upgrades.ts). docs/PROGRESSION.md describes both.
 */

import { ROSTER, animal, playableIds, type AnimalId } from './animals';
import type { Style } from './levels';

export interface Save { v: 1; xp: Record<AnimalId, number> }
export interface RunResult { score: number; coins: number; grottoes: number; difficulty: string; portals?: number; doubloons?: number }

/** Arcade keeps the place version 1 used, so it carries on from there. */
const keyOf = (style: Style): string => (style === 'swim' ? 'flappyseal_px_progress_swim' : 'flappyseal_px_progress');

/** XP needed to go from `level` to the next one. */
export function xpToNext(level: number): number {
  const c = ROSTER.progression.curve;
  return Math.round(c.base * level ** c.growth);
}

/** Level reached with this much XP, and how far into it. At the top level `need` is 0. */
export function levelFor(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let into = Math.max(0, xp);
  while (level < ROSTER.progression.curve.maxLevel && into >= xpToNext(level)) into -= xpToNext(level++);
  return level >= ROSTER.progression.curve.maxLevel ? { level, into: 0, need: 0 } : { level, into, need: xpToNext(level) };
}

export function xpForRun(run: RunResult): number {
  const x = ROSTER.progression.xp;
  return Math.round((run.score * x.perPoint + run.coins * x.perCoin + run.grottoes * x.perGrotto + (run.portals ?? 0) * (x.perPortal ?? 0) + (run.doubloons ?? 0) * (x.perDoubloon ?? 0)) * (x.difficulty[run.difficulty] ?? 1));
}

/** The first time Swim is opened it starts from what version 1 had earned, when both halves shared it. */
export function loadSave(style: Style = 'arcade'): Save {
  try {
    const s = JSON.parse(localStorage.getItem(keyOf(style)) ?? localStorage.getItem(keyOf('arcade')) ?? 'null') as Save | null;
    if (s?.v === 1 && s.xp && typeof s.xp === 'object') {
      return { v: 1, xp: Object.fromEntries(Object.entries(s.xp).filter(([, n]) => Number.isFinite(n) && n >= 0)) };
    }
  } catch { /* no storage, or damaged: start fresh */ }
  return { v: 1, xp: {} };
}
export function writeSave(s: Save, style: Style = 'arcade'): void { try { localStorage.setItem(keyOf(style), JSON.stringify(s)); } catch { /* storage unavailable */ } }

export const levelOf = (s: Save, id: AnimalId): number => levelFor(s.xp[id] ?? 0).level;
/** Sum of all animal levels, which later animals ask for. An animal never played counts as 0. */
export const totalLevels = (s: Save): number => playableIds().reduce((n, id) => n + ((s.xp[id] ?? 0) > 0 ? levelOf(s, id) : 0), 0);

/** Adds a run's XP, and any from goals, and reports what changed. */
export function awardRun(s: Save, id: AnimalId, run: RunResult, fromGoals = 0): { gained: number; from: number; to: number } {
  const from = levelOf(s, id);
  const gained = xpForRun(run) + fromGoals;
  s.xp[id] = (s.xp[id] ?? 0) + gained;
  return { gained, from, to: levelOf(s, id) };
}

export function isUnlocked(id: AnimalId, best: number, s: Save): boolean {
  const u = animal(id).unlock ?? {};
  return best >= (u.best ?? 0) && totalLevels(s) >= (u.levels ?? 0);
}
/** What is still missing, in words and as a fraction for a bar. */
export function unlockGoal(id: AnimalId, best: number, s: Save): { text: string; have: number; need: number } {
  const u = animal(id).unlock ?? {};
  if (best < (u.best ?? 0)) return { text: `SCORE ${u.best}`, have: best, need: u.best! };
  return { text: `${u.levels ?? 0} ANIMAL LEVELS`, have: totalLevels(s), need: u.levels ?? 0 };
}
