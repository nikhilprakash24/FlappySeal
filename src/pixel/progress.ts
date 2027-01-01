/**
 * Levelling, first version: runs earn XP for the animal that swam them.
 *
 * Levels never change speed, climb or hitboxes, so a tunnel is as fair at level 1 as at level 20 and
 * scores stay comparable. docs/PROGRESSION.md describes this and the full system planned on top of it.
 */

import { ROSTER, animal, playableIds, type AnimalId } from './animals';

export interface Save { v: 1; xp: Record<AnimalId, number> }
export interface RunResult { score: number; coins: number; grottoes: number; difficulty: string; portals?: number; doubloons?: number }
export interface Perks { mercySeconds: number; cooldownScale: number }

const KEY = 'flappyseal_px_progress';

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

export function perksAt(level: number): Perks {
  const p = ROSTER.progression.perks;
  return { mercySeconds: (level - 1) * p.mercySecondsPerLevel, cooldownScale: Math.max(0.5, 1 - (level - 1) * p.cooldownCutPerLevel) };
}

export function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
    if (s?.v === 1 && s.xp && typeof s.xp === 'object') {
      return { v: 1, xp: Object.fromEntries(Object.entries(s.xp).filter(([, n]) => Number.isFinite(n) && n >= 0)) };
    }
  } catch { /* no storage, or damaged: start fresh */ }
  return { v: 1, xp: {} };
}
export function writeSave(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }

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

/** `done` is how many of the game's levels are finished. */
export function isUnlocked(id: AnimalId, best: number, s: Save, done = 0): boolean {
  const u = animal(id).unlock ?? {};
  return (best >= (u.best ?? 0) || done >= (u.stage ?? Infinity)) && totalLevels(s) >= (u.levels ?? 0);
}
/** What is still missing, in words and as a fraction for a bar. */
export function unlockGoal(id: AnimalId, best: number, s: Save, done = 0): { text: string; have: number; need: number } {
  const u = animal(id).unlock ?? {};
  if (best < (u.best ?? 0) && done < (u.stage ?? Infinity)) return { text: `SCORE ${u.best}${u.stage ? ` OR FINISH LEVEL ${u.stage}` : ''}`, have: best, need: u.best! };
  return { text: `${u.levels ?? 0} ANIMAL LEVELS`, have: totalLevels(s), need: u.levels ?? 0 };
}
