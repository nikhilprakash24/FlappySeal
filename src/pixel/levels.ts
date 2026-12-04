/**
 * Typed access to levels.json, the tuning file for maps and difficulties.
 * docs/PIXEL_LEVEL_TUNING.md explains every field.
 */

import raw from './levels.json';
import type { ThemeId } from './art';

export type Range = [number, number];

export interface PieceEntry {
  piece: string;
  weight: number;
  /** Hazards have their weight multiplied by the difficulty's `hazards`. */
  hazard?: boolean;
  /** Earliest obstacle number (0-based) at which this piece may appear. */
  from?: number;
  /** For floating pieces: height range as a fraction of the water column, 0 = top, 1 = seabed. */
  y?: Range;
  [param: string]: unknown;
}

export interface MapConfig {
  name: string;
  short: string;
  theme: ThemeId;
  scroll: { start: number; max: number; perObstacle: number };
  gap: { start: number; min: number; shrinkPerObstacle: number; edgeMargin: number };
  openers: { count: number; piece: string };
  spacing: { afterGap: Range; afterFloat: Range };
  pieces: PieceEntry[];
  currents: { chance: number; from?: number; width: Range; up: Range; down: Range; upChance: number };
}

export interface Difficulty {
  name: string;
  gap: number;
  speed: number;
  spacing: number;
  hazards: number;
  currents: number;
}

export const LEVELS = raw as unknown as {
  difficulties: Record<string, Difficulty>;
  maps: Record<string, MapConfig>;
};

export const MAP_IDS = Object.keys(LEVELS.maps);
export const DIFFICULTY_IDS = Object.keys(LEVELS.difficulties);

/** Problems in the tuning file that would otherwise only show up mid-game. */
export function levelProblems(knownPieces: string[], knownThemes: string[]): string[] {
  const out: string[] = [];
  for (const [id, m] of Object.entries(LEVELS.maps)) {
    if (!knownThemes.includes(m.theme)) out.push(`${id}: unknown theme "${m.theme}"`);
    if (!knownPieces.includes(m.openers.piece)) out.push(`${id}: unknown opener piece "${m.openers.piece}"`);
    for (const p of m.pieces) {
      if (!knownPieces.includes(p.piece)) out.push(`${id}: unknown piece "${p.piece}"`);
      if (!(p.weight >= 0)) out.push(`${id}: piece "${p.piece}" needs a weight of 0 or more`);
    }
    if (!m.pieces.some((p) => p.weight > 0 && (p.from ?? 0) <= m.openers.count)) {
      out.push(`${id}: no piece is available right after the openers`);
    }
    if (m.gap.min > m.gap.start) out.push(`${id}: gap.min is larger than gap.start`);
  }
  return out;
}
