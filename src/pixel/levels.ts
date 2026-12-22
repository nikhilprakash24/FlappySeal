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
  /** For floating pieces: preferred height range as a fraction of the water column, 0 = top, 1 = seabed. */
  y?: Range;
  [param: string]: unknown;
}

/** One kind of tunnel stretch. Fields a move does not set fall back to plain values. */
export interface MoveEntry {
  move: string;
  weight: number;
  /** Earliest distance, in pixels travelled, at which this move may appear. */
  fromDistance?: number;
  /** Length of the stretch in pixels. */
  length?: Range;
  /** How far the middle of the tunnel moves up or down over the stretch. */
  drift?: Range;
  dir?: 'up' | 'down';
  /** Height of a wave the tunnel follows, and the distance between crests. */
  wave?: Range;
  wavelength?: Range;
  /** Multiplier on the usual opening (above 1 is a chamber). */
  open?: Range;
  /** 0 to 1: how far the stretch pinches toward the tightest allowed opening. */
  squeeze?: Range;
  /** 0 to 1: how far spikes reach across the free space; with their spacing and half-width in pixels. */
  teeth?: Range;
  toothGap?: Range;
  toothWidth?: Range;
  /** Multiplier on how many obstacles appear; 0 keeps the stretch empty. */
  obstacles?: number;
}

export interface TunnelConfig {
  /** Game pixels shown across the screen: larger is more zoomed out. */
  view: number;
  worldHeight: number;
  playerX: number;
  /** Rock contact shallower than this many pixels only slides the animal along; deeper contact counts as a hit. */
  graze?: number;
  /** The run never scrolls so fast that the player sees less than this many seconds ahead. */
  minLookAhead?: number;
  /** "hurt": touching rock costs a life. "bounce": rock only pushes back. */
  walls: 'hurt' | 'bounce';
  /** Distance over which speed, corridor and opening move from their start to their end values. */
  rampDistance: number;
  /** Usual roof-to-floor height at the start and at the end of the ramp. */
  open: Range;
  /** The tunnel never pinches below corridor x this. */
  tightest: number;
  /** Least rock kept at the top and bottom of the world. */
  rockMin: number;
  roughness: number;
  /** How far toward a wall the lane swings to get past an obstacle, as a share of the free space. */
  laneSwing: Range;
  score: { pxPerPoint: number; perObstacle: number };
  moves: MoveEntry[];
}

export interface MapConfig {
  name: string;
  short: string;
  theme: ThemeId;
  /** Hits a run can absorb. 1 means the first hit ends the run. */
  lives: number;
  /** Seconds of safety after losing a life. */
  mercy: number;
  scroll: { start: number; max: number; perObstacle: number };
  gap: { start: number; min: number; shrinkPerObstacle: number; edgeMargin: number };
  openers: { count: number; piece: string };
  spacing: { afterGap: Range; afterFloat: Range };
  pieces: PieceEntry[];
  currents: { chance: number; from?: number; width: Range; up: Range; down: Range; upChance: number };
  coins: { chance: number; from?: number; count: Range; step: number; risk: Range };
  /** Present on tunnel maps; open-water (classic) maps leave it out. */
  tunnel?: TunnelConfig;
}

export interface Difficulty {
  name: string;
  gap: number;
  speed: number;
  spacing: number;
  hazards: number;
  currents: number;
}

export interface LevelFile {
  /** `hitInset`: pixels shaved off each side of the animal's solid area on tunnel maps, so near misses stay misses. */
  fairness: { reach: number; floatClearance: number; hitInset?: number };
  difficulties: Record<string, Difficulty>;
  maps: Record<string, MapConfig>;
}

const OVERRIDE_KEY = 'flappyseal_px_levels_override';

function load(): LevelFile {
  try {
    const saved = localStorage.getItem(OVERRIDE_KEY);
    if (saved) return JSON.parse(saved) as LevelFile;
  } catch { /* no storage, or a bad override: fall back to the shipped file */ }
  return JSON.parse(JSON.stringify(raw)) as LevelFile;
}

/** The live tuning data. The tuning board edits this object in place. */
export const LEVELS: LevelFile = load();
export const SHIPPED_LEVELS = raw as unknown as LevelFile;

export const mapIds = (): string[] => Object.keys(LEVELS.maps);
export const difficultyIds = (): string[] => Object.keys(LEVELS.difficulties);

/** True when the game is running on settings saved from the tuning board, not the shipped file. */
export function usingOverride(): boolean {
  try { return localStorage.getItem(OVERRIDE_KEY) !== null; } catch { return false; }
}

export function saveOverride(): void {
  try { localStorage.setItem(OVERRIDE_KEY, JSON.stringify(LEVELS)); } catch { /* storage unavailable */ }
}

export function clearOverride(): void {
  try { localStorage.removeItem(OVERRIDE_KEY); } catch { /* storage unavailable */ }
  const fresh = JSON.parse(JSON.stringify(raw)) as LevelFile;
  for (const key of Object.keys(LEVELS) as (keyof LevelFile)[]) delete (LEVELS as unknown as Record<string, unknown>)[key];
  Object.assign(LEVELS, fresh);
}

/** Problems in the tuning data that would otherwise only show up mid-game. */
export function levelProblems(knownPieces: string[], knownThemes: string[], file: LevelFile = LEVELS): string[] {
  const out: string[] = [];
  for (const [id, m] of Object.entries(file.maps)) {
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
    if (!(m.lives >= 1)) out.push(`${id}: lives must be 1 or more`);
    if (m.tunnel) {
      if (!m.tunnel.moves.some((mv) => mv.weight > 0 && !(mv.fromDistance! > 0))) out.push(`${id}: no tunnel move is available at the start`);
      if (m.tunnel.open[1] < m.gap.min * m.tunnel.tightest) out.push(`${id}: tunnel opening ends smaller than the tightest allowed`);
    }
  }
  return out;
}
