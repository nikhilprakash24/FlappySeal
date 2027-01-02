/** The daily cave: one tunnel, animal and difficulty for everyone, worked out from the date alone. */

import { playableIds } from './animals';
import { LEVELS, mapIds, type Style } from './levels';
import { noBuild, type Build } from './upgrades';

export interface Daily { number: number; seed: number; map: string; animal: string; difficulty: string; level: number; dive: number; style: Style; build: Build }

/** Day 1. */
const FIRST = Date.UTC(2027, 0, 1);

/** Uses the player's own calendar date, so a new cave opens at their midnight. */
export function dailyFor(date: Date): Daily {
  const number = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - FIRST) / 86400000) + 1;
  const maps = mapIds().filter((id) => LEVELS.maps[id].tunnel);      // tunnels are the same on every screen size; open water is not
  const animals = playableIds();
  const wrap = (n: number, of: number): number => ((n % of) + of) % of;
  return {
    number,
    seed: Math.imul(number, 0x9e3779b1) >>> 0,
    map: maps[wrap(number * 3, maps.length)],
    // steps on by one more each time the maps come round, so pairs keep changing
    animal: animals[wrap(number * 5 + Math.floor(number / maps.length), animals.length)],
    difficulty: 'normal',
    level: 1,
    dive: 0,
    build: noBuild('swim'),
    style: 'swim',      // one mode, so everyone's scores compare
  };
}
