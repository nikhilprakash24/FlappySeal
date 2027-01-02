/**
 * Upgrades: what levels are for. Each level gives an animal one point to spend, and each half of the game has
 * its own list. There are never enough points for everything, so two players' seals differ.
 *
 * The lists and numbers are under `progression.upgrades` in animals.json. docs/PROGRESSION.md describes them.
 * An upgrade never changes the cave, the speed or the hitboxes: the same seed is the same cave for every build.
 */

import { ROSTER, type AnimalId, type Upgrade } from './animals';
import type { Style } from './levels';

/** Ranks bought, in the order of the half's list. */
export type Build = number[];
/** What a build does to a run. */
export interface Perks {
  /** Extra safe time after a hit. */
  mercySeconds: number;
  /** Multiplier on the dive's recharge. */
  cooldownScale: number;
  hearts: number;
  /** Extra pixels of reach for coins. */
  reach: number;
  /** Swim: how much more the water guides the animal in tunnels, and the share taken off the price of a heart. */
  carry: number;
  wind: number;
  /** Extra points for a ride, and for each brick and doubloon. */
  ride: number;
  fortune: number;
  /** Arcade: share of gravity taken away. */
  feather: number;
}
export const NO_PERKS: Readonly<Perks> = { mercySeconds: 0, cooldownScale: 1, hearts: 0, reach: 0, carry: 0, wind: 0, ride: 0, fortune: 0, feather: 0 };

export const upgradesOf = (style: Style): Upgrade[] => ROSTER.progression.upgrades[style];
export const noBuild = (style: Style): Build => upgradesOf(style).map(() => 0);
export const costOf = (style: Style, build: Build): number => upgradesOf(style).reduce((n, u, i) => n + u.cost.slice(0, build[i]).reduce((a, b) => a + b, 0), 0);
export const pointsAt = (level: number): number => Math.max(0, level - 1);
export const pointsLeft = (style: Style, build: Build, level: number): number => pointsAt(level) - costOf(style, build);

export function validBuild(style: Style, build: unknown, level: number): build is Build {
  const list = upgradesOf(style);
  return Array.isArray(build) && build.length === list.length && build.every((n, i) => Number.isInteger(n) && n >= 0 && n <= list[i].cost.length) && pointsLeft(style, build as Build, level) >= 0;
}

/** Price of the next rank, or 0 when it is full. */
export const nextCost = (style: Style, build: Build, i: number): number => upgradesOf(style)[i].cost[build[i]] ?? 0;
export function buy(style: Style, build: Build, level: number, i: number): Build {
  const cost = nextCost(style, build, i);
  return cost > 0 && cost <= pointsLeft(style, build, level) ? build.map((n, j) => (j === i ? n + 1 : n)) : build;
}

export function perksOf(style: Style, build: Build): Perks {
  const p: Perks = { ...NO_PERKS };
  upgradesOf(style).forEach((u, i) => { p[u.effect] += u.each * (build[i] ?? 0); });
  p.cooldownScale = Math.max(0.3, p.cooldownScale);
  return p;
}

/** Title and bubble colour for a level. */
export const rankAt = (level: number): { level: number; name: string; trail: string } => [...ROSTER.progression.ranks].reverse().find((r) => level >= r.level) ?? ROSTER.progression.ranks[0];

/* ---------- saving: by name, so the lists may be reordered ---------- */

const KEY = 'flappyseal_px_upgrades';
type Saved = { v: 1 } & Record<Style, Record<AnimalId, Record<string, number>>>;
export function loadUpgrades(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (s?.v === 1 && s.swim && typeof s.swim === 'object' && s.arcade && typeof s.arcade === 'object') return s;
  } catch { /* no storage, or damaged: every point is free to spend again */ }
  return { v: 1, swim: {}, arcade: {} };
}
/** An animal's build. Anything that no longer fits its level is handed back as points. */
export function buildOf(s: Saved, style: Style, id: AnimalId, level: number): Build {
  const mine = s[style][id];
  const build = upgradesOf(style).map((u) => mine?.[u.id] ?? 0);
  return validBuild(style, build, level) ? build : noBuild(style);
}
export function keepBuild(s: Saved, style: Style, id: AnimalId, build: Build): void {
  s[style][id] = Object.fromEntries(upgradesOf(style).map((u, i) => [u.id, build[i]]));
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
