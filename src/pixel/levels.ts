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
  /** How much the move asks of the player: 0 a rest, 1 ordinary, 2 a peak. Worked out from the move's fields when left out. */
  demand?: number;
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
  /** Sharp-cornered wave: the tunnel runs straight up, then straight down. Height; uses `wavelength`. */
  zigzag?: Range;
  /** The drift happens in this many ledges instead of one smooth slope. */
  ledges?: Range;
  /** A current along the whole stretch, added to gravity each step. Negative lifts. */
  flow?: Range;
  /** Pixels between coins laid along the safe path, and how far the line weaves off it. */
  coinLine?: number;
  coinWeave?: Range;
  /** A cracked hatch in the floor this wide. The safe path dips to it, and a dive breaks it open. */
  hatch?: Range;
}

export interface TunnelConfig {
  /** Game pixels shown across the screen: larger is more zoomed out. */
  view: number;
  worldHeight: number;
  playerX: number;
  /** The run never scrolls so fast that the player sees less than this many seconds ahead. */
  minLookAhead?: number;
  /** Rests and peaks. `restEvery`: pixels between rest stretches (0 for none). `restLength`: how long a rest is. `breather`: obstacle multiplier for the stretch after a peak. Leave the block out for plain weighted picks. */
  pacing?: { restEvery: number; restLength: Range; breather: number };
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
  /** Pipes that lead to other areas and back. */
  portals?: PortalConfig;
  /** This map's own numbers for doubloons and bricks, on top of the shared `treasure`. */
  treasure?: { doubloon?: Partial<TreasureConfig['doubloon']>; brick?: Partial<TreasureConfig['brick']> };
  /** Which grotto lies under this map's hatches, and how long it is. */
  grotto?: { id: string; length: number };
}

export interface PortalConfig {
  /** Where they may lead. Each one picks at random, never the same area twice running. Empty turns portals off. */
  areas: string[];
  /** Distance to the first one, and from each one to the next. They keep coming for the whole run. */
  first: Range;
  every: Range;
  /** Pixels swum in the area before coming back. */
  length: number;
  /** Pixels further on that the animal comes out. 0, 0 is where it went in. Tunnel maps only. */
  forward: Range;
}

export interface TreasureConfig {
  /** `every`: pixels between them, 0 is off. `points`: added to the score. `risk`: 0 on the safe path, 1 at the edge of the clear corridor. */
  doubloon: { every: Range; points: number; risk: Range };
  /** `row`: bricks side by side. `popChance`: how often a bump sends out a doubloon. `ahead`: how far in front it lands. `bounce`: knock-back as a share of a push. */
  brick: { every: Range; row: Range; points: number; popChance: number; ahead: number; bounce: number };
}

export interface Difficulty {
  name: string;
  gap: number;
  speed: number;
  spacing: number;
  hazards: number;
  currents: number;
  /** Lives added to the map's own. */
  lives?: number;
  /** Multiplier on how long a run takes to reach full speed and the tightest corridor. Above 1 is gentler. */
  ramp?: number;
}

/** Numbers for how swimming, bumping and being hurt feel, shared by every animal and map. */
export interface Feel {
  /** Harbor seal physics in pixels per step; animals multiply these through their handling type. */
  gravity: number;
  impulse: number;
  maxV: number;
  drag: number;
  /** Share of the swim-up push the generator counts on as a steady climb. */
  climbShare: number;
  /** Speed after bumping the roof or the floor, as a share of the dive or swim-up push. */
  roofBounce: number;
  floorBounce: number;
  /** The same after losing a life on an open-water map. */
  hurtBounce: number;
  /** Reach of an animal beyond its hitboxes when picking up coins. */
  coinReach: number;
  /** Steps between the last hit and the game-over screen. */
  deathSteps: number;
  /** Share of the distance to its target the camera covers per step. */
  cameraEase: number;
  /** Steps of the closing and opening circle when entering or leaving a grotto. */
  warpSteps: number;
  /** Seconds of safety on returning from a grotto. */
  returnMercy: number;
}

/** The two ways to play. Arcade is gravity and quick taps; in Swim the water carries the animal and dives do the work. */
export type Style = 'arcade' | 'swim';

/** Swim mode. Speeds are pixels per step for a balanced animal; its handling multiplies them. */
export interface SwimConfig {
  /** Gentle rise when nothing is pressed, added to speed each step. */
  lift: number;
  /** Share of speed kept each step. Lower stops sooner. */
  drag: number;
  /** Speed of one stroke, of holding the swim side, and of a plain dive. */
  stroke: number;
  hold: number;
  dive: number;
  /** Speed of sinking while the dive side is held after the dive itself. */
  sink: number;
  /** Presses shorter than this many steps are taps: the stroke or dive plays to its end. Longer ones end on letting go. */
  tapSteps: number;
  /** Share of the rising or sinking speed left on letting go. */
  settle: number;
  /** Forward speed as a share of the map's: gliding with nothing pressed, and during a dive. Strokes and holds give 1. */
  cruise: number;
  rush: number;
  /** Share of the extra forward speed lost each step. */
  ease: number;
  /** Multiplier on the speeds of dives that follow a pattern: with no gravity they would otherwise overshoot. */
  pattern: number;
  /** Share kept of the rise at the end of a dive (penguin, dolphin), so a dive always ends deeper than it began. */
  rebound: number;
  /** Share of a current's push that is felt; there is no gravity to work against, so it goes further. */
  current: number;
  /** Multiplier on the clear corridor. */
  gap: number;
  /** Multipliers on the distance between obstacles, and on how far the safe path swings round them: fewer, longer moves. */
  spacing: number;
  swing: number;
  /** Added to every tunnel map's move table in this mode. */
  moves: MoveEntry[];
}

/** Dives and currents, in both modes. */
export interface RideConfig {
  /** Points for riding a sinking current, once per current. */
  points: number;
  /** Speed multiplier while riding. */
  surge: number;
  /** Steps of diving inside it before it counts. */
  after: number;
  /** Share of a rising current that a dive still feels. */
  cut: number;
}

/** What a level asks at one end of the scale. Pairs are the values at the start and the finish of the level. */
export interface Heat { speed: Range; gap: Range; open: Range; spacing: number; hazards: number }
/** One level: a fixed cave with a finish. */
export interface StageConfig {
  name: string;
  map: string;
  /** The cave, for each mode. */
  seed: Record<Style, number>;
  /** For each mode, 0 is as gentle as its `cool`, 1 as hard as its `hot`. Set by `npm run gradient -- fit`. */
  heat: Record<Style, number>;
  /** Pixels to the finish. */
  length: number;
}
export interface JourneyConfig {
  lives: number;
  mercy: number;
  /** Share of a level's coins that earns the third star. */
  coinShare: number;
  /** Chance of a coin trail after an obstacle, and coins in one. */
  coinChance: number;
  coinCount: Range;
  /** Pixels swum in a grotto under a level's hatch: a detour, so shorter than in an endless run. */
  grottoLength: number;
  /** Heat from which pinches, spikes and zigzags appear. */
  peaksFrom: number;
  scale: Record<Style, { cool: Heat; hot: Heat }>;
  /** What the fit aims for: times hit per run, averaged over the three simulated players. `dip` is how much easier than the trend a world starts, and how much harder it ends. */
  aim: Record<Style, { first: number; last: number; curve: number; dip: number }>;
  stages: StageConfig[];
}

export interface LevelFile {
  journey: JourneyConfig;
  feel: Feel;
  swim: SwimConfig;
  ride: RideConfig;
  treasure: TreasureConfig;
  /** Areas reached through hatches and portals. Same fields as a map; every one is a tunnel, shown at the size of the map it is entered from. */
  grottoes: Record<string, MapConfig>;
  fairness: { reach: number; floatClearance: number };
  difficulties: Record<string, Difficulty>;
  maps: Record<string, MapConfig>;
}

const OVERRIDE_KEY = 'flappyseal_px_levels_override';

/** Saved settings over the shipped ones, so a file from before a map or field existed still works. */
export function mergeLevels(base: LevelFile, mine: LevelFile): LevelFile {
  return { ...base, ...mine, feel: { ...base.feel, ...mine.feel }, swim: { ...base.swim, ...mine.swim }, ride: { ...base.ride, ...mine.ride }, maps: { ...base.maps, ...Object.fromEntries(Object.entries(mine.maps).map(([id, m]) => [id, { ...base.maps[id], ...m, portals: m.portals?.areas ? m.portals : base.maps[id]?.portals }])) }, grottoes: { ...base.grottoes, ...mine.grottoes } };
}

function load(): LevelFile {
  try {
    const saved = localStorage.getItem(OVERRIDE_KEY);
    if (saved) {
      // settings saved before a field, map or grotto existed keep working: the shipped ones fill the holes
      const base = JSON.parse(JSON.stringify(raw)) as LevelFile;
      const mine = JSON.parse(saved) as LevelFile;
      return mergeLevels(base, mine);
    }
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
  for (const [id, m] of [...Object.entries(file.maps), ...Object.entries(file.grottoes)]) {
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
    if (m.grotto) {
      const g = file.grottoes[m.grotto.id];
      if (!g?.tunnel) out.push(`${id}: unknown grotto "${m.grotto.id}"`);
      else if (!m.tunnel) out.push(`${id}: only tunnel maps can have a grotto under a hatch`);
    }
    if (m.portals) {
      for (const a of m.portals.areas) if (!file.grottoes[a]?.tunnel) out.push(`${id}: a portal leads to unknown area "${a}"`);
      if (m.portals.every[0] < 300) out.push(`${id}: portals need at least 300 px between them`);
    }
    for (const mv of m.tunnel?.moves ?? []) {
      if (mv.hatch && !m.grotto) out.push(`${id}: move "${mv.move}" has a hatch but the map names no grotto`);
      if (mv.flow && Math.max(...mv.flow.map(Math.abs)) > file.feel.gravity * 0.6 + 1e-9) out.push(`${id}: move "${mv.move}" has a flow stronger than 0.6 of gravity`);
    }
    if (m.tunnel) {
      if (!m.tunnel.moves.some((mv) => mv.weight > 0 && !(mv.fromDistance! > 0))) out.push(`${id}: no tunnel move is available at the start`);
      if (m.tunnel.open[1] < m.gap.min * m.tunnel.tightest) out.push(`${id}: tunnel opening ends smaller than the tightest allowed`);
    }
  }
  file.journey.stages.forEach((s, i) => {
    if (!file.maps[s.map]?.tunnel) out.push(`level ${i + 1}: "${s.map}" is not a tunnel map`);
    if (!Object.values(s.heat).every((h) => h >= 0 && h <= 1)) out.push(`level ${i + 1}: heat must be from 0 to 1`);
    if (!(s.length >= 400)) out.push(`level ${i + 1}: length must be 400 or more`);
  });
  if (!(file.swim.cruise > 0)) out.push('swim: cruise must be above 0, so the animal always moves forward');
  for (const mv of file.swim.moves) if (mv.flow && Math.max(...mv.flow.map(Math.abs)) > file.feel.gravity * 0.6 + 1e-9) out.push(`swim: move "${mv.move}" has a flow stronger than 0.6 of gravity`);
  return out;
}
