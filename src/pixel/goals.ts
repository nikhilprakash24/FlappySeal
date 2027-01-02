/**
 * Goals and dive skill: small things to aim for, and the second dive each animal can earn.
 *
 * Three goals are open at a time: one for any run, one for an animal and one for a map. The numbers are in
 * goals.json and in `progression.skill` in animals.json. docs/PROGRESSION.md describes both.
 *
 * This is saved apart from the XP in progress.ts. Every published version shares one browser storage, and
 * 1.1.0 would read a new save format as damaged and start the player again.
 */

import { animal, playableIds, ROSTER, type AnimalId } from './animals';
import type { DiveSpec } from './dive';
import raw from './goals.json';
import { LEVELS, mapIds, type Style } from './levels';

export type GoalKind = keyof typeof raw.kinds;
export const GOALS = raw as { perTier: number; xp: number[]; kinds: Record<GoalKind, { text: string; one?: string; need: number[]; oneRun?: boolean }> };
const kinds = Object.keys(GOALS.kinds) as GoalKind[];

export interface Goal { kind: GoalKind; tier: number; have: number; animal?: AnimalId; map?: string }
export interface Extras {
  v: 1;
  goals: Goal[];
  /** Goals finished so far, which sets how big new ones are. */
  done: number;
  /** Dive skill earned by each animal. */
  skill: Record<AnimalId, number>;
  /** Animals set to use their second dive. */
  second: AnimalId[];
}
/** What one run did, as far as goals care. */
export type RunCounts = Record<GoalKind, number> & { animal: AnimalId; map: string };

const keyOf = (style: Style): string => (style === 'swim' ? 'flappyseal_px_extras_swim' : 'flappyseal_px_extras');
type Rnd = () => number;

export const goalNeed = (g: Goal): number => GOALS.kinds[g.kind].need[g.tier];
export const goalXp = (g: Goal): number => GOALS.xp[g.tier];
export function goalText(g: Goal): string {
  const { text, one } = GOALS.kinds[g.kind];
  return goalNeed(g) === 1 && one ? one : text.replace('#', String(goalNeed(g)));
}
export const goalWhere = (g: Goal): string => (g.animal ? `WITH THE ${animal(g.animal).name}` : g.map ? `IN ${LEVELS.maps[g.map].name}` : 'ANY ANIMAL, ANY MAP');
/** Only maps with a grotto have hatches. */
export const possible = (kind: GoalKind, map: string): boolean => kind !== 'hatches' || Boolean(LEVELS.maps[map]?.grotto);

const count = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
function valid(g: Goal | undefined, slot: number): g is Goal {
  return Boolean(g && kinds.includes(g.kind) && count(g.tier) && g.tier < GOALS.xp.length && count(g.have)
    && (slot === 1) === (g.animal !== undefined) && (slot === 2) === (g.map !== undefined)
    && (g.animal === undefined || playableIds().includes(g.animal)) && (g.map === undefined || (mapIds().includes(g.map) && possible(g.kind, g.map))));
}

/** Each half has its own goals and second dives. Swim starts from what version 1 had. */
export function loadExtras(style: Style = 'arcade'): Extras {
  const out: Extras = { v: 1, goals: [], done: 0, skill: {}, second: [] };
  try {
    const s = JSON.parse(localStorage.getItem(keyOf(style)) ?? localStorage.getItem(keyOf('arcade')) ?? 'null') as Partial<Extras> | null;
    if (s?.v !== 1) return out;
    if (count(s.done)) out.done = s.done;
    if (Array.isArray(s.goals) && s.goals.length === 3 && s.goals.every(valid)) out.goals = s.goals;
    for (const id of playableIds()) if (count(s.skill?.[id])) out.skill[id] = s.skill![id];
    if (Array.isArray(s.second)) out.second = playableIds().filter((id) => s.second!.includes(id));
  } catch { /* no storage, or damaged: start fresh */ }
  return out;
}
export function writeExtras(e: Extras, style: Style = 'arcade'): void { try { localStorage.setItem(keyOf(style), JSON.stringify(e)); } catch { /* storage unavailable */ } }

/**
 * A new goal for a place in the list. The animal goal avoids the animal with the most XP and the map goal
 * avoids the map just played, so they point somewhere else. `not` is the goal being replaced.
 */
export function newGoal(e: Extras, slot: number, open: AnimalId[], xp: Record<AnimalId, number>, rnd: Rnd, lastMap = '', not?: Goal): Goal {
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
  const g: Omit<Goal, 'kind'> = { tier: Math.min(GOALS.xp.length - 1, Math.floor(e.done / GOALS.perTier)), have: 0 };
  if (slot === 1) {
    const most = [...open].sort((a, b) => (xp[b] ?? 0) - (xp[a] ?? 0))[0];
    const others = open.filter((id) => id !== most);
    g.animal = pick(others.length ? others : open);
  }
  if (slot === 2) g.map = pick(mapIds().filter((id) => id !== lastMap && id !== not?.map));
  const taken = e.goals.filter((_, i) => i !== slot).map((o) => o.kind);
  return { kind: pick(kinds.filter((k) => !taken.includes(k) && k !== not?.kind && (!g.map || possible(k, g.map)))), ...g };
}

/** Makes sure three goals are open. */
export function fillGoals(e: Extras, open: AnimalId[], xp: Record<AnimalId, number>, rnd: Rnd): void {
  while (e.goals.length < 3) e.goals.push(newGoal(e, e.goals.length, open, xp, rnd));
}

export const fits = (g: Goal, animalId: AnimalId, map: string): boolean => (!g.animal || g.animal === animalId) && (!g.map || g.map === map) && possible(g.kind, map);
/** Progress on a goal once this run is added. */
export function progress(g: Goal, run: RunCounts): number {
  if (!fits(g, run.animal, run.map)) return g.have;
  return Math.min(goalNeed(g), GOALS.kinds[g.kind].oneRun ? Math.max(g.have, run[g.kind]) : g.have + run[g.kind]);
}

/** Adds a run to the goals. Returns the ones that moved; finished ones are replaced. */
export function applyRun(e: Extras, run: RunCounts, open: AnimalId[], xp: Record<AnimalId, number>, rnd: Rnd): { goal: Goal; done: boolean }[] {
  const moved: { goal: Goal; done: boolean }[] = [];
  e.goals.forEach((g, slot) => {
    const have = progress(g, run);
    if (have === g.have) return;
    const goal = { ...g, have };
    const done = have >= goalNeed(goal);
    moved.push({ goal, done });
    if (done) e.done++;
    e.goals[slot] = done ? newGoal(e, slot, open, xp, rnd, run.map, goal) : goal;
  });
  return moved;
}

export const skillNeed = (): number => ROSTER.progression.skill.need;
export const skillForRun = (run: Pick<RunCounts, 'diveCoins' | 'hatches'>): number => run.diveCoins * ROSTER.progression.skill.perDiveCoin + run.hatches * ROSTER.progression.skill.perHatch;
export const secondOpen = (e: Extras, id: AnimalId): boolean => (e.skill[id] ?? 0) >= skillNeed();
/** Which dive an animal uses: 0, or 1 once the second is earned and chosen. */
export const chosenDive = (e: Extras, id: AnimalId): number => (secondOpen(e, id) && e.second.includes(id) ? 1 : 0);
export const diveOf = (id: AnimalId, which: number): DiveSpec => (which === 1 ? animal(id).second ?? animal(id).dive : animal(id).dive);
