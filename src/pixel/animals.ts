/**
 * Typed access to animals.json: every animal, how it handles, how it dives, where it is solid, how it
 * is unlocked, and the levelling numbers. docs/ANIMALS_AND_DIVES.md explains every field.
 */

import raw from './animals.json';
import { diveLength, type DiveSpec } from './dive';
import { bounds, type HitRect } from './hitbox';
import { LEVELS, type Style } from './levels';

export type AnimalId = string;

/** Multipliers on the shared physics in levels.json `feel`. Animals share these; they do not each get their own. */
export interface Handling { gravity: number; up: number; down: number; maxV: number }

export interface AnimalConfig {
  name: string;
  short?: string;
  blurb?: string;
  /** "planned" animals have a handling type and a dive but no picture yet, and stay off the menu. */
  status: 'playable' | 'planned';
  handling: string;
  level?: string;
  size?: string;
  stats?: { weight: number; power: number; agility: number };
  /** Every condition named must be met. `best` is the high score, `levels` the sum of all animal levels. */
  unlock?: { best?: number; levels?: number };
  dive: DiveSpec;
  /** Earned with dive skill, then chosen on the animal screen. Different, never simply better. */
  second?: DiveSpec;
  /** Solid parts, in sprite pixels from its top-left. */
  hitboxes?: HitRect[];
  sprite?: { colors: Record<string, string>; rows: string[] };
}

/** One line in a half's upgrade list. `each` is added to the named effect per rank; `cost` has one price per rank. */
export interface Upgrade {
  id: string; name: string; text: string;
  effect: 'mercySeconds' | 'cooldownScale' | 'hearts' | 'reach' | 'carry' | 'wind' | 'ride' | 'fortune' | 'feather';
  each: number; cost: number[];
}
export interface Progression {
  xp: { perPoint: number; perCoin: number; perGrotto: number; perPortal?: number; perDoubloon?: number; difficulty: Record<string, number> };
  curve: { base: number; growth: number; maxLevel: number };
  /** Dive skill: what a run earns, and how much opens an animal's second dive. */
  skill: { perDiveCoin: number; perHatch: number; need: number };
  upgrades: Record<Style, Upgrade[]>;
  /** Titles by level, and the colour of the bubbles they leave. */
  ranks: { level: number; name: string; trail: string }[];
}

export interface AnimalFile {
  handling: Record<string, Handling>;
  progression: Progression;
  animals: Record<string, AnimalConfig>;
}

const OVERRIDE_KEY = 'flappyseal_px_animals_override';
const shipped = (): AnimalFile => JSON.parse(JSON.stringify(raw)) as AnimalFile;

function load(): AnimalFile {
  try {
    const saved = localStorage.getItem(OVERRIDE_KEY);
    if (saved) {
      const file = JSON.parse(saved) as AnimalFile;
      // numbers saved before second dives existed: keep them and fill in the rest
      const ours = shipped();
      file.progression.skill ??= ours.progression.skill;
      file.progression.upgrades ??= ours.progression.upgrades;
      file.progression.ranks ??= ours.progression.ranks;
      for (const [id, a] of Object.entries(file.animals)) if (!a.second && ours.animals[id]?.second) a.second = ours.animals[id].second;
      if (!animalProblems(file).length) return file;
    }
  } catch { /* no storage, or a bad override: fall back to the shipped file */ }
  return shipped();
}

/** The live roster. The tuning board edits this object in place. */
export const ROSTER: AnimalFile = load();

export function saveAnimalOverride(): void {
  try { localStorage.setItem(OVERRIDE_KEY, JSON.stringify(ROSTER)); } catch { /* storage unavailable */ }
}
export function usingAnimalOverride(): boolean {
  try { return localStorage.getItem(OVERRIDE_KEY) !== null; } catch { return false; }
}
export function clearAnimalOverride(): void {
  try { localStorage.removeItem(OVERRIDE_KEY); } catch { /* storage unavailable */ }
  replaceRoster(shipped());
}
export function replaceRoster(file: AnimalFile): void { Object.assign(ROSTER, JSON.parse(JSON.stringify(file))); }

export const playableIds = (): AnimalId[] => Object.keys(ROSTER.animals).filter((id) => ROSTER.animals[id].status === 'playable');
export const animal = (id: AnimalId): AnimalConfig => ROSTER.animals[id] ?? ROSTER.animals.seal;

/** Physics in game pixels per step. */
export function animalPhysics(id: AnimalId, style: Style = 'arcade'): Handling & { drag: number; climb: number } {
  const f = LEVELS.feel;
  const h = ROSTER.handling[animal(id).handling];
  const up = f.impulse * h.up;
  if (style === 'swim') {
    const w = LEVELS.swim;
    return { gravity: -w.lift, up: w.stroke * h.up, down: w.dive * h.down, maxV: f.maxV * h.maxV, drag: w.drag, climb: up * f.climbShare };
  }
  return { gravity: f.gravity * h.gravity, up, down: f.impulse * h.down, maxV: f.maxV * h.maxV, drag: f.drag, climb: up * f.climbShare };
}

/** Problems in the roster that would otherwise only show up mid-game. */
export function animalProblems(file: AnimalFile): string[] {
  const out: string[] = [];
  const pictures = new Set<string>();
  for (const [id, a] of Object.entries(file.animals)) {
    const bad = (text: string): void => { out.push(`${id}: ${text}`); };
    if (!file.handling[a.handling]) bad(`unknown handling "${a.handling}"`);
    for (const d of a.second ? [a.dive, a.second] : [a.dive]) {
      const signature = JSON.stringify([d.path ?? 'push', d.surge ?? 1, d.guard ?? false]);
      if (pictures.has(signature)) bad(`dive ${d.name} is a copy of another dive`); else pictures.add(signature);
      if (d.path) {
        if (d.path.length < 2 || d.path[0][0] !== 0) bad('dive path needs two or more keys, the first at step 0');
        if (d.path.some((k, i) => i > 0 && k[0] <= d.path![i - 1][0])) bad('dive path steps must increase');
      }
      if (d.commit > diveLength(d)) bad('dive commit is longer than the dive');
      if (d.smash[0] > d.smash[1] || d.smash[1] > diveLength(d)) bad('dive smash window falls outside the dive');
    }
    if (a.status !== 'playable') continue;
    if (!a.second) bad('playable animals need a second dive');
    if (!a.sprite || !a.hitboxes?.length) { bad('playable animals need a sprite and hitboxes'); continue; }
    const { rows, colors } = a.sprite;
    if (rows.some((r) => r.length !== rows[0].length)) bad('sprite rows differ in length');
    for (const ch of new Set(rows.join(''))) if (ch !== '.' && !colors[ch]) bad(`sprite uses "${ch}" with no colour`);
    let solid = 0;
    let filled = 0;
    for (const b of a.hitboxes) {
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { solid++; if ((rows[y]?.[x] ?? '.') !== '.') filled++; }
    }
    if (filled / solid < 0.9) bad(`only ${Math.round((filled / solid) * 100)}% of the hitboxes lie on the picture (90% needed)`);
    if (bounds(a.hitboxes).h > 12) bad('hitboxes are taller than 12 px, which the tunnels are not built for');
  }
  return out;
}
