/**
 * The pixel build's game loop: one low-resolution canvas, fixed 60 Hz steps.
 * Everything about what appears where comes from levels.json, through the Generator.
 */

import { animalPhysics, ROSTER, animal as animalConfig } from './animals';
import {
  animalArt, drawAnimal, drawCoin, drawCurrent, drawDarkness, drawTunnel, FLOOR_H, PIECES, THEMES, TUNNEL_SKINS,
  type AnimalArt, type AnimalId, type Ctx, type Obstacle, type Rect,
} from './art';
import { Dive, diveTrace } from './dive';
import { diveOf } from './goals';
import { overlap, pose, rockContact, touches } from './hitbox';
import { stageDiff, stageMap, stageOf } from './journey';
import { LEVELS, type Difficulty, type MapConfig, type PieceEntry, type Range, type Style } from './levels';
import type { RunRecord } from './replay';
import type { Cue } from './sound';
import { drawBoxes, drawBrick, drawDoubloon, drawFlow, drawHatch, drawPipe } from './themes';
import { brickBox, mouthOf, nextDoor, Treasure, type Door } from './treasure';
import { TunnelGen } from './tunnel';

export { animalPhysics } from './animals';

export const VIEW_W = 78;
const PLAYER_X = 12;
const STEP = 1 / 60;

type State = 'ready' | 'playing' | 'dying' | 'won' | 'over';
interface Current { x: number; w: number; force: number }
interface Coin { x: number; y: number }

export interface GameEvents {
  onStart(): void;
  onScore(score: number): void;
  onCoins(coins: number): void;
  onLives(lives: number): void;
  onGameOver(score: number, coins: number, grottoes: number): void;
  /** Another area was entered, through a hatch or a portal. */
  onArea?(name: string, through: 'hatch' | 'portal'): void;
  /** Points that did not come from distance or obstacles. */
  onBonus?(what: 'doubloon' | 'brick' | 'ride', points: number): void;
  /** Something worth hearing happened. */
  onCue?(cue: Cue): void;
  /** The ghost's run ended. */
  onGhostOver?(score: number): void;
}

/** What the animal's level adds to a run. */
export interface RunPerks { mercySeconds: number; cooldownScale: number }
/** Everything about the main map that waits while the animal is in another area. */
interface Outside {
  map: MapConfig; tun: TunnelGen<Obstacle> | null; scroll: number; obstacles: (Obstacle & { piece?: string })[]; coins: Coin[];
  currents: Current[]; treasure: Treasure; speed: number; length: number; door: Door | null;
}
/** What a run collected besides its score and coins. */
export interface Haul { doubloons: number; bricks: number; portals: number; rides: number; diveCoins: number }

/** Three by five pixels each, one number per row. */
const DIGITS: Record<string, number[]> = {
  '+': [0, 2, 7, 2, 0], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1],
  5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7],
};
function drawDigits(c: Ctx, text: string, x: number, y: number, color: string): void {
  c.fillStyle = color;
  [...text].forEach((ch, i) => DIGITS[ch]?.forEach((bits, row) => { for (let b = 0; b < 3; b++) if (bits & (4 >> b)) c.fillRect(x + i * 4 + b, y + row, 1, 1); }));
}

/** An area takes on the zoom and height of the map it is entered from, so the screen never changes size. */
export function fitArea(area: MapConfig, view: number, worldHeight: number, playerX: number): MapConfig {
  return { ...area, tunnel: { ...area.tunnel!, view, worldHeight, playerX } };
}

/** Small seeded generator so a run's layout can be reproduced from its seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds the tunnel generator for a map, wired to the real obstacle art. */
/** Swim mode's version of a map: a little more room, and its own stretches that sink and rise. Bonus areas keep their moves. */
export function mapFor(map: MapConfig, style: Style, area = false): MapConfig {
  if (style === 'arcade') return map;
  const w = LEVELS.swim;
  return {
    ...map, gap: { ...map.gap, start: map.gap.start * w.gap, min: map.gap.min * w.gap },
    spacing: { afterGap: [map.spacing.afterGap[0] * w.spacing, map.spacing.afterGap[1] * w.spacing], afterFloat: [map.spacing.afterFloat[0] * w.spacing, map.spacing.afterFloat[1] * w.spacing] },
    tunnel: map.tunnel && { ...map.tunnel, laneSwing: [map.tunnel.laneSwing[0] * w.swing, map.tunnel.laneSwing[1] * w.swing], moves: area ? map.tunnel.moves : [...map.tunnel.moves, ...w.moves] },
  };
}

export function makeTunnel(map: MapConfig, diff: Difficulty, animal: AnimalId, seed: number): TunnelGen<Obstacle> {
  const t = map.tunnel!;
  const art = animalArt(animal);
  return new TunnelGen<Obstacle>({
    map, diff, rnd: mulberry32(seed), hitH: art.hit.h, climb: animalPhysics(animal).climb,
    layoutOf: (piece) => PIECES[piece].layout,
    make: (ask) => {
      // a private generator per piece, so building it twice (once to measure, once for real) gives the same piece
      const r = mulberry32(ask.seed ^ 0x5bd1e995);
      return PIECES[ask.piece].build({
        H: t.worldHeight, W: t.view, ceiling: 0, gapTop: ask.gapTop, gapBottom: ask.gapBottom, y: ask.y, seed: ask.seed,
        num: (name, low, high) => {
          const v = ask.entry[name];
          return Array.isArray(v) ? v[0] + (v[1] - v[0]) * r() : typeof v === 'number' ? v : low + (high - low) * r();
        },
      });
    },
  });
}

/** One spawn: the obstacle, how far to the next one, and what sits in the open water after it. */
export interface Spawn {
  piece: string;
  obstacle: Obstacle;
  spacing: number;
  /** The safe height the player is expected to pass at. */
  lane: number;
  gap: number;
  speed: number;
  currents: { dx: number; w: number; force: number }[];
  coins: { dx: number; y: number }[];
}

/**
 * Turns a map's settings into a sequence of spawns. It keeps a "lane", the height of the last safe
 * passage, and only places the next one where the animal can reach it in the distance available.
 */
export class Generator {
  n = 0;
  private lane: number;
  private lastSpacing = 40;

  constructor(
    private map: MapConfig, private diff: Difficulty, private rnd: () => number,
    private H: number, private hitH: number, private climb: number,
  ) {
    this.lane = this.top + (this.floor - this.top) * 0.45;
  }

  private get top(): number { return THEMES[this.map.theme].ceiling; }
  private get floor(): number { return this.H - FLOOR_H; }

  speedAt(n: number): number {
    const s = this.map.scroll;
    return Math.min(s.max, s.start + (n * s.perObstacle) / (this.diff.ramp ?? 1)) * this.diff.speed;
  }

  gapAt(n: number): number {
    const g = this.map.gap;
    return Math.max(g.min, g.start - (n * g.shrinkPerObstacle) / (this.diff.ramp ?? 1)) * this.diff.gap + Math.max(0, this.hitH - 6);
  }

  /** Each piece's share of spawns at obstacle number n, after `from` and the hazard multiplier. */
  shares(n: number): { entry: PieceEntry; share: number }[] {
    const m = this.map;
    if (n < m.openers.count) return [{ entry: { piece: m.openers.piece, weight: 1 }, share: 1 }];
    const pool = m.pieces.filter((p) => (p.from ?? 0) <= n && p.weight > 0)
      .map((p) => ({ entry: p, w: p.weight * (p.hazard ? this.diff.hazards : 1) }));
    const total = pool.reduce((sum, e) => sum + e.w, 0) || 1;
    return pool.map((e) => ({ entry: e.entry, share: e.w / total }));
  }

  private range(r: Range): number {
    return r[0] + (r[1] - r[0]) * this.rnd();
  }

  private pick(n: number): PieceEntry {
    const pool = this.shares(n);
    let roll = this.rnd();
    for (const e of pool) {
      roll -= e.share;
      if (roll <= 0) return e.entry;
    }
    return pool[pool.length - 1].entry;
  }

  next(): Spawn {
    const n = this.n++;
    const m = this.map;
    const entry = this.pick(n);
    const def = PIECES[entry.piece];
    const top = this.top;
    const floor = this.floor;
    const speed = this.speedAt(n);
    const gap = this.gapAt(n);

    // how far the lane may move: the steps available before arrival, at a cautious climbing rate
    const reach = LEVELS.fairness.reach * (this.lastSpacing / speed) * this.climb;
    const margin = gap / 2 + m.gap.edgeMargin;
    const lo = Math.max(top + margin, this.lane - reach);
    const hi = Math.min(floor - margin, this.lane + reach);
    const lane = lo < hi ? lo + this.rnd() * (hi - lo) : Math.max(top + margin, Math.min(floor - margin, this.lane));

    // a floating piece goes beside the lane, above or below, leaving the lane itself open
    const bob = Array.isArray(entry.bob) ? (entry.bob as Range)[1] : 0;
    const clear = gap / 2 + LEVELS.fairness.floatClearance + bob;
    const want = entry.y ?? [0.15, 0.8];
    const fits = (y: number): boolean => y >= top + 6 && y <= floor - 8;
    const liked = (y: number): boolean => { const f = (y - top) / (floor - top); return f >= want[0] && f <= want[1]; };
    const sides = [lane - clear, lane + clear].filter(fits);
    const preferred = sides.filter(liked);
    const choice = preferred.length ? preferred : sides;
    const beside = choice.length ? choice[Math.floor(this.rnd() * choice.length)] : (lane > (top + floor) / 2 ? top + 8 : floor - 10);
    const y = def.hangs ? Math.max(top + 1, lane - clear) : beside;

    const obstacle = def.build({
      H: this.H, W: VIEW_W, ceiling: top,
      gapTop: Math.round(lane - gap / 2), gapBottom: Math.round(lane + gap / 2),
      y,
      seed: (this.rnd() * 2 ** 32) >>> 0,
      num: (name, low, high) => {
        const v = entry[name];
        return Array.isArray(v) ? this.range(v as Range) : typeof v === 'number' ? v : this.range([low, high]);
      },
    });
    const spacing = this.range(def.layout === 'gap' ? m.spacing.afterGap : m.spacing.afterFloat) * this.diff.spacing + obstacle.w / 2;
    const room = spacing - obstacle.w - 10;
    const spawn: Spawn = { piece: entry.piece, obstacle, spacing, lane, gap, speed, currents: [], coins: [] };

    const cur = m.currents;
    if (n >= Math.max(m.openers.count, cur.from ?? 0) && room >= cur.width[0] && this.rnd() < cur.chance * this.diff.currents) {
      const w = Math.round(Math.min(room, this.range(cur.width)));
      const up = this.rnd() < cur.upChance;
      spawn.currents.push({ dx: obstacle.w + 5 + this.rnd() * (room - w), w, force: up ? -this.range(cur.up) : this.range(cur.down) });
    }

    // coins trace an arc that starts and ends on the lane; `risk` is how far the arc strays from it
    const coins = m.coins;
    if (n >= (coins.from ?? 0) && this.rnd() < coins.chance) {
      const count = Math.round(this.range(coins.count));
      if (count > 0 && room >= count * coins.step) {
        const stray = this.range(coins.risk) * 22 * (this.rnd() < 0.5 ? -1 : 1);
        const start = obstacle.w + 6 + this.rnd() * (room - count * coins.step);
        for (let i = 0; i < count; i++) {
          const arc = count > 1 ? Math.sin((i / (count - 1)) * Math.PI) : 1;
          spawn.coins.push({ dx: start + i * coins.step, y: Math.max(top + 6, Math.min(floor - 6, lane + stray * arc)) });
        }
      }
    }

    this.lane = lane;
    this.lastSpacing = spacing;
    return spawn;
  }
}

export class Game {
  W = VIEW_W;
  H: number;
  private maxH: number;
  private tun: TunnelGen<Obstacle> | null = null;
  private camY = 0;
  private passed = 0;
  private tick = 0;
  /** Background movement while waiting for the first tap. Never part of the run, so a wait changes nothing. */
  private drift = 0;
  /** The recorded run being played back; taps from the player are ignored. */
  private script: RunRecord | null = null;
  private nextTap = 0;
  private ghost: Game | null = null;
  private run = { seed: 0, animal: '', map: '', difficulty: '', dive: 0, style: 'arcade' as Style, stage: 0, taps: [] as [number, number][] };
  private ctx: Ctx;
  private events: GameEvents;
  private state: State = 'over';
  private paused = false;
  private raf = 0;
  private last = 0;
  private acc = 0;

  private map!: MapConfig;
  private mapId = '';
  private art!: AnimalArt;
  private phys = { gravity: 0, up: 0, down: 0, maxV: 0, drag: 1, climb: 0 };
  private dive!: Dive;
  private upWaiting = false;
  private perks: RunPerks = { mercySeconds: 0, cooldownScale: 1 };
  private animalId: AnimalId = 'seal';
  private seed = 0;
  /** Distance covered in this run, grottoes included. `scroll` is the position in the current tunnel. */
  private travelled = 0;
  private outside: Outside | null = null;
  private grottoes = 0;
  private haul: Haul = { doubloons: 0, bricks: 0, portals: 0, rides: 0, diveCoins: 0 };
  private style: Style = 'arcade';
  /** Swim mode: the swim side, or the dive side, is being held, and for how many steps. */
  private holding = false;
  private sinking = false;
  private held = 0;
  /** Swim mode: forward speed as a share of the map's. It never falls below `swim.cruise`. */
  private momentum = 1;
  /** The level being played, counted from 1, or 0 for an endless run; its length; and what earns the coin star. */
  private stage = 0;
  private goal = 0;
  private coinGoal = 0;
  private diff!: Difficulty;
  private fullLives = 1;
  private unhurt = true;
  private finished = false;
  /** Pixels the animal has swum past its usual place after the finish. */
  private exit = 0;
  /** Steps of diving inside a sinking current, and the currents already paid for. */
  private rideSteps = 0;
  private ridden = new WeakSet<object>();
  private bonus = 0;
  /** Obstacles passed on an open-water map. */
  private cleared = 0;
  /** Points from distance so far. */
  private swum = 0;
  private treasure!: Treasure;
  /** Doors on an open-water map; a tunnel keeps its own. */
  private doors: Door[] = [];
  /** The portal being entered; null when it is a hatch. */
  private entering: Door | null = null;
  /** Steps left of the circle that closes on the old place and opens on the new one. */
  private warp = 0;
  private bubbles: { x: number; y: number; life: number }[] = [];
  /** Draws every solid area over the picture. */
  showHitboxes = false;
  private gen!: Generator;
  private y = 0;
  private vy = 0;
  private t = 0;
  private scroll = 0;
  private sinceSpawn = 0;
  private spacing = 0;
  private speed = 0.5;
  private score = 0;
  private coinCount = 0;
  private lives = 1;
  private mercy = 0;
  private dying = 0;
  private inCurrent = 0;
  private lastHit = '';
  private obstacles: (Obstacle & { piece?: string })[] = [];
  private currents: Current[] = [];
  private coins: Coin[] = [];
  private sparkles: { x: number; y: number; life: number }[] = [];
  /** For show only, and never read by the simulation: points floating up, brick chips, and the jolt of losing a life. */
  private pops: { x: number; y: number; life: number; text: string }[] = [];
  private chips: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  private jolt = 0;
  /** Off for players who ask their device for less motion. */
  shakes = true;
  private mask: HTMLCanvasElement | null = null;

  constructor(private canvas: HTMLCanvasElement, height: number, events: GameEvents) {
    this.H = height;
    this.maxH = height;
    this.events = events;
    this.ctx = canvas.getContext('2d')!;
    this.resize(height);
  }

  /** Sets the tallest view the screen allows; a map's own width and world height are applied on top. */
  resize(height: number, mapId?: string): void {
    this.maxH = height;
    const t = mapId ? LEVELS.maps[mapId]?.tunnel : this.map?.tunnel;
    this.W = t ? t.view : VIEW_W;
    this.H = t ? Math.min(t.worldHeight, height) : height;
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx.imageSmoothingEnabled = false;
    this.mask = null;
  }

  /** Sets up a run. With `animate` false nothing is scheduled, for stepping by hand in simulations. */
  start(animal: AnimalId, mapId: string, difficultyId: string, seed = (Math.random() * 2 ** 32) >>> 0, animate = true,
    perks: RunPerks = { mercySeconds: 0, cooldownScale: 1 }, dive = 0, style: Style = 'arcade', stage = 0): void {
    const level = stageOf(stage);
    this.stage = level ? stage : 0;
    if (level) { mapId = level.map; seed = level.seed[style]; difficultyId = 'normal'; }
    this.animalId = animal;
    this.seed = seed;
    this.perks = perks;
    const spec = diveOf(animal, dive);
    this.dive = new Dive(style === 'swim' && spec.path ? { ...spec, path: spec.path.map(([at, v]) => [at, v * LEVELS.swim.pattern * (at > 0 && v < 0 ? LEVELS.swim.rebound : 1)]) } : spec, perks.cooldownScale);
    this.upWaiting = false;
    this.outside = null;
    this.travelled = 0;
    this.grottoes = 0;
    this.haul = { doubloons: 0, bricks: 0, portals: 0, rides: 0, diveCoins: 0 };
    this.style = style;
    this.holding = false;
    this.sinking = false;
    this.held = 0;
    this.momentum = 1;
    this.unhurt = true;
    this.finished = false;
    this.exit = 0;
    this.rideSteps = 0;
    this.bonus = 0;
    this.cleared = 0;
    this.swum = 0;
    this.doors = [];
    this.entering = null;
    this.warp = 0;
    this.bubbles = [];
    this.art = animalArt(animal);
    this.phys = animalPhysics(animal, style);
    this.mapId = LEVELS.maps[mapId] ? mapId : Object.keys(LEVELS.maps)[0];
    this.map = mapFor(level ? stageMap(level, style) : LEVELS.maps[this.mapId], style);
    const diff = this.diff = level ? stageDiff(level, style) : LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal;
    this.resize(this.maxH);
    this.tun = this.map.tunnel ? makeTunnel(this.map, diff, animal, seed) : null;
    this.gen = new Generator(this.map, diff, mulberry32(seed), this.H, this.art.hit.h, this.phys.climb);
    this.treasure = new Treasure(this.map, mulberry32(seed ^ 0x2f6e2b1), this.W);
    this.script = null;
    this.nextTap = 0;
    this.ghost = null;
    this.drift = 0;
    this.y = Math.round(this.H * 0.4);
    this.passed = 0;
    this.camY = 0;
    this.tick = 0;
    this.run = { seed, animal, map: this.mapId, difficulty: LEVELS.difficulties[difficultyId] ? difficultyId : 'normal', dive, style, stage: this.stage, taps: [] };
    this.goal = level ? level.length : 0;
    this.coinGoal = 0;
    if (this.tun) {
      this.tun.ensure(this.W + 200 + this.goal);
      if (level) this.coinGoal = Math.ceil(this.tun.coins.filter((c) => c.x < this.goal).length * LEVELS.journey.coinShare);
      this.y = this.tun.lane[this.px] - this.art.h / 2;
      this.camY = this.cameraTarget();
    }
    this.vy = 0;
    this.scroll = 0;
    this.sinceSpawn = 0;
    this.spacing = 40;
    this.speed = this.tun ? this.tun.speedAt(0) : this.gen.speedAt(0);
    this.score = 0;
    this.coinCount = 0;
    this.lives = this.fullLives = Math.max(1, Math.round((this.map.lives ?? 1) + (diff.lives ?? 0)));
    this.mercy = 0;
    this.dying = 0;
    this.inCurrent = 0;
    this.lastHit = '';
    this.obstacles = [];
    this.currents = [];
    this.coins = [];
    this.sparkles = [];
    this.pops = [];
    this.chips = [];
    this.jolt = 0;
    this.state = 'ready';
    this.paused = false;
    if (animate && !this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.last = performance.now();
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Hatches broken so far. */
  get hatches(): number { return this.grottoes; }

  tally(): Haul { return { ...this.haul }; }

  livesLeft(): number {
    return this.lives;
  }

  /** Lives this run began with. */
  get livesAtStart(): number { return this.fullLives; }

  /** How a level is going: 0 to 1 of the way, and its three stars. An endless run has no level. */
  levelState(): { stage: number; done: number; won: boolean; unhurt: boolean; coins: number; coinGoal: number } {
    const at = this.outside ? this.outside.scroll : this.scroll;
    return { stage: this.stage, done: this.goal ? Math.min(1, at / this.goal) : 0, won: this.finished, unhurt: this.unhurt, coins: this.coinCount, coinGoal: this.coinGoal };
  }

  /** Plays a recorded run from its start. */
  replay(run: RunRecord, perks: RunPerks, animate = true): void {
    if (!LEVELS.maps[run.map].tunnel) this.resize(run.height, run.map);      // a tunnel is the same at any height
    this.start(run.animal, run.map, run.difficulty, run.seed, animate, perks, run.dive, run.style, run.stage);
    this.script = run;
  }

  /** Swims a recorded run beside this one, from the first tap. Call after `start`, with the same seed, map and animal. */
  race(run: RunRecord, perks: RunPerks): void {
    const none = (): void => { /* the ghost reports only its end */ };
    const ghost = new Game(document.createElement('canvas'), run.height, {
      onStart: none, onScore: none, onCoins: none, onLives: none, onGameOver: (score) => this.events.onGhostOver?.(score),
    });
    ghost.replay(run, perks, false);
    this.ghost = ghost;
  }

  tap(dir: 'up' | 'down'): void {
    if (!this.script) this.press(dir);
  }

  /** The taps of a recording, on the steps they were made. */
  private playScript(run: RunRecord): void {
    while (this.nextTap < run.taps.length && run.taps[this.nextTap][0] <= this.tick) {
      const kind = run.taps[this.nextTap++][1];
      if (kind >= 2) this.letGo(kind === 2 ? 'up' : 'down'); else this.press(kind ? 'up' : 'down');
    }
    if (this.state === 'playing' && this.tick > run.steps + 1) this.die();        // the recording ended here, so the replay does too
  }

  private press(dir: 'up' | 'down'): void {
    if (this.paused) return;
    if (this.state === 'ready') {
      this.state = 'playing';
      // every run starts from the same instant and height, however long the player waited
      this.t = 0;
      this.y = this.tun ? this.tun.lane[this.px] - this.art.h / 2 : Math.round(this.H * 0.4);
      this.events.onStart();
    }
    if (this.state !== 'playing') return;
    const hold = this.style === 'swim';
    if (hold) { this.holding = dir === 'up'; this.sinking = dir === 'down'; this.held = 0; }      // the last side pressed wins
    if (this.warp > 0 && !hold) return;
    this.run.taps.push([this.tick, dir === 'up' ? 1 : 0]);      // a hold that starts between areas counts too, so it is recorded
    if (this.warp > 0) return;
    if (dir === 'up') {
      if (this.dive.locked) this.upWaiting = true; else this.swimUp();
      return;
    }
    if (this.dive.active && this.dive.spec.path) return;      // a pattern plays out; tapping again does nothing
    this.dive.start();                                        // recharging: the tap is still a plain push down
    this.upWaiting = false;
    this.vy = this.phys.down;
    this.events.onCue?.('dive');
  }

  /** A side was let go; without one, both. Only Swim mode cares. */
  release(dir?: 'up' | 'down'): void {
    if (this.script) return;
    if (dir !== 'down') this.letGo('up');
    if (dir !== 'up') this.letGo('down');
  }

  private letGo(dir: 'up' | 'down'): void {
    if (!(dir === 'up' ? this.holding : this.sinking)) return;
    if (dir === 'up') this.holding = false; else this.sinking = false;
    if (this.state !== 'playing') return;
    this.run.taps.push([this.tick, dir === 'up' ? 2 : 3]);
    // a quick tap plays the whole stroke or dive; one that was held ends where the player lets go
    if (this.held < LEVELS.swim.tapSteps || this.warp > 0) return;
    if (dir === 'down' && this.dive.active && !this.dive.locked) this.dive.stop();
    if (!this.dive.active && (dir === 'up' ? this.vy < 0 : this.vy > 0)) this.vy *= LEVELS.swim.settle;
  }

  /** Swim mode's forward speed: strokes, holds and dives build it up, and it eases back to a glide that never stops. */
  private glide(): number {
    if (this.style !== 'swim') return this.dive.surge;
    const w = LEVELS.swim;
    const push = this.dive.active ? w.rush : this.holding || this.sinking ? 1 : 0;
    this.momentum = Math.max(push, w.cruise + (this.momentum - w.cruise) * (1 - w.ease));
    return this.dive.active ? Math.max(this.momentum, this.dive.surge) : this.momentum;
  }

  private swimUp(): void {
    this.upWaiting = false;
    const pullOut = this.style === 'swim' && this.dive.active && this.vy > 0;
    this.dive.stop();
    this.vy = pullOut ? 0 : -this.phys.up;       // in Swim the first tap out of a dive levels off, so depth is chosen
    this.momentum = Math.max(this.momentum, 1);
    this.events.onCue?.('up');
    for (const dx of [2, 5]) this.bubbles.push({ x: this.px + dx, y: this.y + this.art.h, life: 10 });
  }

  /** Vertical movement for one step: the dive pattern while one plays, otherwise gravity, water drag and currents. */
  private swim(push: number): void {
    if (this.upWaiting && !this.dive.locked) this.swimUp();
    const p = this.phys;
    const swim = this.style === 'swim';
    const diving = this.dive.active;
    if (diving && push < 0) push *= LEVELS.ride.cut;                 // a dive cuts through rising water
    if (swim) push *= LEVELS.swim.current;
    const wanted = this.dive.tick();
    this.vy = wanted ?? Math.max(-p.maxV, Math.min(p.maxV, (this.vy + p.gravity + push) * p.drag));
    if (this.holding || this.sinking) this.held++;
    if (swim && wanted === null) {
      const h = ROSTER.handling[animalConfig(this.animalId).handling];
      const rise = -LEVELS.swim.hold * h.up;
      const sink = LEVELS.swim.sink * h.down;
      if (this.holding && !diving && this.vy > rise) this.vy += (rise - this.vy) * 0.18;
      if (this.sinking && this.vy < sink) this.vy += (sink - this.vy) * 0.18;
    }
    this.y += this.vy + (wanted === null ? 0 : push);
    if (swim && diving && !this.dive.active) this.vy = Math.max(this.vy, -0.2);      // a pattern that ends rising would undo itself
    if (this.dive.active && this.dive.step % 3 === 0) this.bubbles.push({ x: this.px + 1, y: this.y + this.art.h / 2, life: 16 });
    this.bubbles = this.bubbles.filter((b) => { b.x -= this.speed + 0.3; b.y -= 0.25; return --b.life > 0; });
  }

  /** Diving with a sinking current rides it. Returns the speed multiplier for this step. */
  private rideOn(currents: { force: number }[]): number {
    const c = this.dive.active ? currents.find((f) => f.force > 0) : undefined;
    if (!c) { this.rideSteps = 0; return 1; }
    if (++this.rideSteps >= LEVELS.ride.after && !this.ridden.has(c)) {
      this.ridden.add(c);
      this.haul.rides++;
      this.events.onCue?.('ride');
      this.pops.push({ x: this.px + this.art.w, y: this.y - 8, life: 40, text: `+${LEVELS.ride.points}` });
      this.reward('ride', LEVELS.ride.points);
    }
    return LEVELS.ride.surge;
  }

  /** How far the animal leans into a dive: full when dropping, none when level, reversed when a pattern climbs. */
  private get tilt(): number {
    if (!this.dive.active || this.state !== 'playing') return 0;
    return this.dive.spec.tilt * Math.max(-1, Math.min(1, this.vy / 1.5));
  }

  /** The animal's solid parts, in world space. */
  private solid(): Rect[] {
    return pose(this.art.boxes, this.px, this.y, this.art.w, this.tilt);
  }

  private hurt(): void {
    this.unhurt = false;
    this.events.onCue?.('hurt');
    this.jolt = 10;
    this.events.onLives(--this.lives);
    this.mercy = Math.round(((this.map.mercy ?? 1.2) + this.perks.mercySeconds) * 60);
    this.dive.stop();
    this.upWaiting = false;
  }

  /** The finish of a level. */
  private win(): void {
    this.count();
    this.finished = true;
    this.lastHit = 'finish';
    this.state = 'won';
    this.dying = LEVELS.feel.deathSteps + 20;
    this.dive.stop();
    this.events.onCue?.('record');
  }

  /** The finish line of a level: a chequered band from roof to floor. */
  private drawFinish(c: Ctx, tun: TunnelGen<Obstacle>): void {
    if (!this.goal || this.outside) return;
    const wx = this.goal + this.px + this.art.w;
    const x = Math.round(wx - this.scroll);
    if (x > this.W || x < -12) return;
    for (let i = 0; i < 3; i++) for (let y = tun.ceil[wx + i * 4]; y < tun.floor[wx + i * 4]; y += 4) {
      c.fillStyle = (Math.floor(y / 4) + i) % 2 ? 'rgba(255,255,255,.85)' : 'rgba(5,8,26,.8)';
      c.fillRect(x + i * 4, y, 4, Math.min(4, tun.floor[wx + i * 4] - y));
    }
  }

  private die(): void {
    this.unhurt = false;
    this.events.onCue?.('death');
    this.state = 'dying';
    this.dying = LEVELS.feel.deathSteps;
    this.vy = -1.2;
  }

  /** Swaps the main map for another area, or back. The main map waits exactly as it was left. */
  private crossOver(): void {
    if (this.outside) {
      const o = this.outside;
      this.outside = null;
      this.map = o.map; this.tun = o.tun; this.scroll = o.scroll; this.obstacles = o.obstacles; this.coins = o.coins;
      this.currents = o.currents; this.treasure = o.treasure; this.speed = o.speed;
      this.mercy = Math.round((LEVELS.feel.returnMercy + this.perks.mercySeconds) * 60);
      if (o.door && this.tun) this.comeOutAhead(this.map.portals!.forward);
      if (!this.tun) { this.y = o.door!.lane - this.art.h / 2; this.camY = 0; }
    } else {
      const door = this.entering;
      this.entering = null;
      const id = door ? door.area : this.map.grotto!.id;
      const main = this.map;
      this.outside = {
        map: main, tun: this.tun, scroll: this.scroll, obstacles: this.obstacles, coins: this.coins, currents: this.currents,
        treasure: this.treasure, speed: this.speed, length: door ? main.portals!.length : main.grotto!.length, door,
      };
      this.map = fitArea(mapFor(LEVELS.grottoes[id], this.style, true), this.W, main.tunnel?.worldHeight ?? this.H, this.px);
      if (door) { door.used = true; this.haul.portals++; } else this.grottoes++;
      const seed = (this.seed + (this.grottoes + this.haul.portals * 101) * 7919) >>> 0;
      this.tun = makeTunnel(this.map, this.diff, this.animalId, seed);
      this.tun.ensure(this.W + 260);
      this.treasure = new Treasure(this.map, mulberry32(seed ^ 0x2f6e2b1), this.W);
      this.treasure.fill(this.tun);
      this.scroll = 0; this.obstacles = []; this.coins = []; this.currents = [];
      this.events.onArea?.(this.map.name, door ? 'portal' : 'hatch');
    }
    this.sparkles = [];
    this.pops = [];
    this.chips = [];
    this.bubbles = [];
    this.dive.stop();
    this.upWaiting = false;
    this.vy = 0;
    if (!this.tun) return;
    this.y = this.tun.lane[Math.floor(this.scroll) + this.px] - this.art.h / 2;
    this.camY = this.cameraTarget();
  }

  /** Some portals may bring the animal out further on. The part in between is not scored. */
  private comeOutAhead(forward: Range): void {
    const skip = Math.round(forward[0] + (forward[1] - forward[0]) * mulberry32(this.seed + this.haul.portals)());
    if (skip <= 0) return;
    const tun = this.tun!;
    this.scroll += skip;
    tun.ensure(this.scroll + this.W + 260);
    this.obstacles = [];
    this.coins = [];
    while (tun.spawns.length && tun.spawns[0].x < this.scroll + this.px + 60) tun.spawns.shift();
    while (tun.coins.length && tun.coins[0].x < this.scroll) tun.coins.shift();
  }

  /** Portals of the place the animal is in now. */
  private get openDoors(): Door[] { return this.tun ? this.tun.doors : this.doors; }

  /** Doubloons, bricks and portals, for one step. Returns true when a portal was entered. */
  private stepBonuses(me: Rect[], grab: Rect): boolean {
    const tr = this.treasure;
    const s = this.scroll;
    tr.step(s);
    const laneAt = (b: { lane: number }) => (x: number): number => this.tun?.lane[Math.floor(x)] ?? b.lane;
    for (const b of tr.bricks) {
      if (b.hit) continue;
      const box = { ...brickBox(b), x: b.x - s };
      if (!me.some((m) => overlap(m, box))) continue;
      tr.bump(b, laneAt(b));
      this.haul.bricks++;
      this.events.onCue?.('brick');
      this.pops.push({ x: b.x - s, y: b.y - 8, life: 36, text: `+${tr.cfg.brick.points}` });
      for (const [vx, vy] of [[-0.6, -1], [0.5, -1.2], [-0.3, -0.5], [0.8, -0.6]]) this.chips.push({ x: b.x - s, y: b.y, vx, vy, life: 26 });
      this.reward('brick', tr.cfg.brick.points);
      const below = this.y + this.art.hit.y + this.art.hit.h / 2 > b.y + 4;
      if (!this.dive.active) this.vy = below ? Math.max(this.vy, this.phys.down * tr.cfg.brick.bounce) : Math.min(this.vy, -this.phys.up * tr.cfg.brick.bounce);
    }
    tr.doubloons = tr.doubloons.filter((d) => {
      if ((d.fly && d.fly.step < 10) || !overlap(grab, { x: d.x - s - 4, y: d.y - 4, w: 9, h: 9 })) return true;
      this.haul.doubloons++;
      this.events.onCue?.('doubloon');
      this.pops.push({ x: d.x - s, y: d.y - 8, life: 44, text: `+${tr.cfg.doubloon.points}` });
      this.reward('doubloon', tr.cfg.doubloon.points);
      for (const k of [-4, 0, 4]) this.sparkles.push({ x: d.x - s + k, y: d.y - Math.abs(k), life: 18 });
      return false;
    });
    const door = this.openDoors.find((d) => !d.used && me.some((m) => overlap(m, { ...mouthOf(d), x: d.x - s })));
    if (!door) return false;
    this.entering = door;
    this.events.onCue?.('portal');
    this.warp = LEVELS.feel.warpSteps;
    return true;
  }

  private reward(what: 'doubloon' | 'brick' | 'ride', points: number): void {
    this.bonus += points;
    this.events.onBonus?.(what, points);
  }

  /** Distance, obstacles and bonuses together. On an open-water map only its other areas count distance. */
  private count(): void {
    const s = this.map.tunnel?.score;
    const swum = s ? Math.floor(this.travelled / Math.max(1, s.pxPerPoint)) + this.passed * s.perObstacle : this.swum;
    this.swum = swum;
    const score = swum + this.cleared + this.bonus;
    if (score !== this.score) this.events.onScore(this.score = score);
  }

  private wish(): { y: number; dx: number; kind: 'portal' | 'doubloon' | 'brick' } | undefined {
    const at = this.scroll + this.px + this.art.w;
    const near = <T extends { x: number }>(list: T[], ahead: number): T | undefined => list.filter((o) => o.x > at - 6 && o.x < at + ahead).sort((a, b) => a.x - b.x)[0];
    const door = near(this.openDoors.filter((d) => !d.used), 60);
    if (door) return { y: door.y, dx: door.x - at, kind: 'portal' };
    const gold = near(this.treasure.doubloons, 34);
    if (gold) return { y: gold.y, dx: gold.x - at, kind: 'doubloon' };
    const brick = near(this.treasure.bricks.filter((b) => !b.hit), 22);
    return brick && { y: brick.y + 9, dx: brick.x - at, kind: 'brick' };
  }

  /** Everything needed to play the last run again exactly: the seed and each tap with the step it landed on. */
  lastRun(): Omit<RunRecord, 'level'> & { distance: number; endedBy: string } {
    return { ...this.run, height: this.H, steps: this.tick, score: this.score, distance: Math.round(this.scroll), endedBy: this.lastHit };
  }

  /** Snapshot for automated play-testing. */
  debugState(): {
    state: string; y: number; vy: number; h: number; hit: Rect; floor: number; ceiling: number; score: number;
    coins: number; lives: number; lastHit: string;
    obstacles: { x: number; w: number; rects: Rect[] }[]; currents: Current[];
    /** Tunnel maps only: the safe height a little ahead of the animal. */
    lane?: number; distance: number;
    /** Distance to the next hatch's left edge, its width, and what the dive could do about it now. */
    hatch?: { dx: number; w: number }; diveDepth: number; smashReach: number; diveReady: boolean; diving: boolean; grottoes: number; inGrotto: boolean; warping: boolean;
    boxes: Rect[]; haul: Haul; area: string; style: Style; holding: boolean; sinking: boolean; locked: boolean; maxDive: number; minDive: number; ahead?: number; push: number;
    /** Height of the nearest bonus worth steering for, and which kind it is. */
    wish?: { y: number; dx: number; kind: 'portal' | 'doubloon' | 'brick' };
  } {
    const trace = diveTrace(this.dive.spec, this.phys);
    const more = {
      smashReach: Math.max(...trace.slice(0, this.dive.spec.smash[1] + 1)),
      style: this.style, holding: this.holding, sinking: this.sinking, locked: this.dive.locked, maxDive: Math.max(...trace), minDive: trace[this.dive.spec.commit] ?? 0,
      diveDepth: this.dive.spec.path ? Math.max(...trace) : 0, diveReady: this.dive.ready >= 1, diving: this.dive.active, grottoes: this.grottoes,
      inGrotto: this.outside !== null, warping: this.warp > 0, boxes: this.solid(),
      haul: this.tally(), area: this.map.name, wish: this.wish(), push: this.inCurrent,
    };
    if (this.tun) {
      const wx = Math.floor(this.scroll) + this.px;
      const next = this.tun.hatches.find((h) => !h.used && h.x + h.w > wx);
      return {
        ...more, hatch: next && { dx: next.x - wx, w: next.w },
        state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit,
        floor: this.tun.floor[wx + 8] ?? this.H, ceiling: this.tun.ceil[wx + 8] ?? 0, score: this.score,
        coins: this.coinCount, lives: this.lives, lastHit: this.lastHit,
        obstacles: this.obstacles.map((o) => ({ x: o.x, w: o.w, rects: o.rects(this.t) })), currents: [],
        lane: this.tun.lane[wx + 14], ahead: this.tun.lane[wx + 30], distance: this.scroll,
      };
    }
    return {
      ...more, distance: this.scroll,
      state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit,
      floor: this.floor, ceiling: this.theme.ceiling, score: this.score,
      coins: this.coinCount, lives: this.lives, lastHit: this.lastHit,
      obstacles: this.obstacles.map((o) => ({ x: o.x, w: o.w, rects: o.rects(this.t) })),
      currents: this.currents.map((c) => ({ ...c })),
    };
  }

  /** Steps per frame while watching a replay. */
  pace = 1;

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    this.acc += Math.min(0.1, (now - this.last) / 1000) * (this.script ? this.pace : 1);
    this.last = now;
    while (this.acc >= STEP) {
      if (!this.paused) this.step();
      this.acc -= STEP;
    }
    this.render();
  };

  private get floor(): number {
    return this.H - FLOOR_H;
  }

  private get theme(): (typeof THEMES)[keyof typeof THEMES] {
    return THEMES[this.map.theme];
  }

  /** Where the animal sits across the screen. */
  private get px(): number {
    return this.map?.tunnel ? this.map.tunnel.playerX : PLAYER_X;
  }

  private cameraTarget(): number {
    const world = this.map.tunnel!.worldHeight;
    return Math.max(0, Math.min(world - this.H, this.y + this.art.h / 2 - this.H / 2));
  }

  /** One step of a tunnel run. The open-water maps use the rest of step(). */
  private stepTunnel(): void {
    const tun = this.tun!;
    const t = this.map.tunnel!;
    const PX = this.px;
    if (this.state === 'ready') {
      this.y = tun.lane[PX] - this.art.h / 2 + Math.sin(this.t * 3) * 2;
      return;
    }
    const col = (x: number): number => Math.max(0, Math.floor(this.scroll + x));
    if (this.state === 'dying') {
      this.vy = Math.min(3, this.vy + 0.2);
      this.y = Math.min((tun.floor[col(PX + this.art.w / 2)] ?? t.worldHeight) - this.art.h + 2, this.y + this.vy);
      if (--this.dying <= 0) { this.state = 'over'; this.events.onGameOver(this.score, this.coinCount, this.grottoes); }
      return;
    }
    if (this.state === 'won') {
      this.exit += 1.6;
      this.y += ((tun.lane[col(PX + this.exit)] ?? this.y) - this.art.h / 2 - this.y) * 0.1;
      if (--this.dying <= 0) { this.state = 'over'; this.events.onGameOver(this.score, this.coinCount, this.grottoes); }
      return;
    }
    if (this.state !== 'playing') return;

    this.tick++;
    if (this.warp > 0) {
      if (--this.warp === Math.floor(LEVELS.feel.warpSteps / 2)) this.crossOver();
      return;
    }
    if (this.outside && this.scroll >= this.outside.length) { this.events.onCue?.('portal'); this.warp = LEVELS.feel.warpSteps; return; }

    const centre = this.scroll + PX + this.art.w / 2;
    const here = tun.flows.filter((f) => centre >= f.x && centre < f.x + f.w);
    const push = here.reduce((n, f) => n + f.force, 0);
    const v = this.speed = tun.speedAt(this.scroll) * this.glide() * this.rideOn(here);
    this.inCurrent = push;
    this.swim(push);
    this.scroll += v;
    this.travelled += v;
    if (this.goal && !this.outside && this.scroll >= this.goal) { this.win(); return; }
    tun.ensure(this.scroll + this.W + 260);
    this.treasure.fill(tun);
    while (tun.spawns.length && tun.spawns[0].x <= this.scroll + this.W + 2) {
      const s = tun.spawns.shift()!;
      if (this.goal && !this.outside && s.x + s.obstacle.w > this.goal + PX - 12) continue;      // the finish is clear water
      const o: Obstacle & { piece?: string } = s.obstacle;
      o.piece = s.piece;
      o.x = s.x - this.scroll + (o.lead ?? 0);
      this.obstacles.push(o);
    }
    while (tun.coins.length && tun.coins[0].x <= this.scroll + this.W + 2) {
      const cn = tun.coins.shift()!;
      if (this.outside && cn.x > this.outside.length + PX + this.art.w - 8) continue;      // nothing past the way out
      this.coins.push({ x: cn.x - this.scroll, y: cn.y });
    }
    if (this.mercy > 0) this.mercy--;

    let me = this.solid();
    const rock = rockContact(me, (x) => tun.ceil[col(x)] ?? 0, (x) => tun.floor[col(x)] ?? t.worldHeight);
    let hit = '';
    if (rock.wall) {
      const left = this.scroll + Math.min(...me.map((b) => b.x));
      const right = this.scroll + Math.max(...me.map((b) => b.x + b.w));
      const hatch = rock.wall === 'floor' ? tun.hatches.find((h) => right > h.x && left < h.x + h.w) : undefined;
      if (hatch && !hatch.used && this.dive.smashing) {
        hatch.used = true;      // the way back leads to the same spot, so each hatch opens once
        this.events.onCue?.('hatch');
        this.warp = LEVELS.feel.warpSteps;
        return;
      }
      // never leave the animal inside rock, whatever the hit costs
      this.y += rock.shift;
      this.dive.stop();
      if (rock.wall === 'roof') this.holding = false; else this.sinking = false;      // a held side must not press into the rock again
      this.vy = rock.wall === 'roof' ? this.phys.down * LEVELS.feel.roofBounce : -this.phys.up * LEVELS.feel.floorBounce;
      if (t.walls === 'hurt' && !hatch) hit = rock.wall;      // a hatch only ever pushes back
      me = this.solid();
    }
    const safe = this.mercy > 0 || this.dive.guarded;
    for (const o of this.obstacles) {
      o.x -= v;
      o.update?.(o, PX + this.art.w);
      if (!o.passed && o.x + o.w < PX) { o.passed = true; this.passed++; }
      if (hit || safe || o.x > this.px + this.art.w || o.x + o.w < this.px) continue;
      if (touches(me, o.x, o.rects(this.t))) hit = o.piece ?? 'obstacle';
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -4);

    const reach = LEVELS.feel.coinReach;
    const whole = this.art.hit;
    const grab: Rect = { x: this.px + whole.x - reach, y: this.y + whole.y - reach, w: whole.w + reach * 2, h: whole.h + reach * 2 };
    for (const coin of this.coins) coin.x -= v;
    this.coins = this.coins.filter((coin) => {
      if (overlap(grab, { x: coin.x - 2, y: coin.y - 2, w: 5, h: 5 })) {
        if (this.dive.active) this.haul.diveCoins++;
        this.events.onCoins(++this.coinCount);
        this.events.onCue?.('coin');
        this.sparkles.push({ x: coin.x, y: coin.y, life: 14 });
        return false;
      }
      return coin.x > -4;
    });
    this.sparkles = this.sparkles.filter((s) => { s.x -= v; return --s.life > 0; });
    this.camY += (this.cameraTarget() - this.camY) * LEVELS.feel.cameraEase;
    const through = !hit && this.stepBonuses(me, grab);
    this.count();
    if (through) return;

    if (!hit || this.mercy > 0) return;
    this.lastHit = hit;
    if (this.lives > 1) {
      this.hurt();
      if (!rock.wall) this.vy = this.y + this.art.h / 2 > (tun.lane[col(PX)] ?? this.y) ? -this.phys.up * LEVELS.feel.floorBounce : this.phys.down * LEVELS.feel.roofBounce;
      return;
    }
    this.die();
  }

  private renderTunnel(): void {
    const c = this.ctx;
    const theme = this.theme;
    const tun = this.tun!;
    const skin = TUNNEL_SKINS[this.map.theme];
    const cam = Math.round(this.camY);
    const shake = this.shake();
    c.setTransform(1, 0, 0, 1, shake, 0);
    theme.background(c, this.W, this.H, this.scroll * 0.6, this.t);
    c.fillStyle = skin.dim;
    c.fillRect(0, 0, this.W, this.H);
    c.setTransform(1, 0, 0, 1, shake, -cam);
    for (const o of this.obstacles) o.draw(c, o.x, this.t);
    this.drawPipes(c, false);
    drawTunnel(c, this.W, cam, cam + this.H, this.scroll, tun.ceil, tun.floor, skin);
    if (!theme.dark) { this.drawSigns(c, tun); this.drawFinish(c, tun); this.drawPickups(c); }
    const fast = Math.abs(this.vy) > 0.8 || this.state === 'won';
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = this.px + Math.round(this.exit);
    const py = Math.round(this.y);
    this.drawGhost(c, frame);
    if (this.mercy <= 0 || Math.floor(this.t * 12) % 2 === 0) this.drawSwimmer(c, frame, px, py);
    if (theme.dark) {
      c.setTransform(1, 0, 0, 1, shake, 0);
      c.globalAlpha = 0.55;     // the wider view needs more light than the open-water deep map
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py - cam + this.art.h / 2 - this.H));
      c.globalAlpha = 1;
      c.setTransform(1, 0, 0, 1, shake, -cam);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
      this.drawPipes(c, true);
      this.drawSigns(c, tun);
      this.drawFinish(c, tun);
      this.drawPickups(c);
    }
    this.drawShow(c);
    this.drawChecks(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawWarp(c, px + this.art.w / 2, py - cam + this.art.h / 2);
    if (this.state === 'dying' && this.dying > LEVELS.feel.deathSteps - 6) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(0, 0, this.W, this.H); }
  }

  /** Advances exactly one 60 Hz step. */
  step(): void {
    if (this.script) this.playScript(this.script);
    if (this.ghost && this.state !== 'ready') this.ghost.step();
    this.t += STEP;
    this.moveShow();
    if (this.tun) { this.stepTunnel(); return; }
    if (this.state === 'playing') this.tick++;
    if (this.state === 'ready') {
      this.drift += 0.25;
      this.y = Math.round(this.H * 0.4) + Math.sin(this.t * 3) * 2;
      return;
    }
    if (this.state === 'dying') {
      this.vy = Math.min(3, this.vy + 0.2);
      this.y = Math.min(this.floor - this.art.h + 2, this.y + this.vy);
      if (--this.dying <= 0) {
        this.state = 'over';
        this.events.onGameOver(this.score, this.coinCount, this.grottoes);
      }
      return;
    }
    if (this.state !== 'playing') return;
    if (this.warp > 0) {
      if (--this.warp === Math.floor(LEVELS.feel.warpSteps / 2)) this.crossOver();
      return;
    }

    const centreX = PLAYER_X + this.art.w / 2;
    const v = this.speed * this.glide() * this.rideOn(this.currents.filter((c) => centreX >= c.x && centreX <= c.x + c.w));
    let push = 0;
    for (const c of this.currents) {
      c.x -= v;
      if (centreX >= c.x && centreX <= c.x + c.w) push += c.force;
    }
    this.currents = this.currents.filter((c) => c.x + c.w > -2);
    this.inCurrent = push;

    this.swim(push);
    const top = this.theme.ceiling - this.art.hit.y;
    if (this.y < top) { this.y = top; this.vy = Math.max(0, this.vy); }

    this.scroll += v;
    this.sinceSpawn += v;
    if (this.sinceSpawn >= this.spacing) this.spawn();
    if (this.mercy > 0) this.mercy--;

    const me = this.solid();
    const safe = this.mercy > 0 || this.dive.guarded;
    let hit = '';
    if (me.some((b) => b.y + b.h >= this.floor)) hit = 'seabed';
    for (const o of this.obstacles) {
      o.x -= v;
      o.update?.(o, PLAYER_X + this.art.w);
      if (!o.passed && o.x + o.w < PLAYER_X) {
        o.passed = true;
        this.cleared++;
      }
      if (hit || safe || o.x > this.px + this.art.w || o.x + o.w < this.px) continue;
      if (touches(me, o.x, o.rects(this.t))) hit = o.piece ?? 'obstacle';
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -4);

    const reach = LEVELS.feel.coinReach;
    const whole = this.art.hit;
    const grab: Rect = { x: this.px + whole.x - reach, y: this.y + whole.y - reach, w: whole.w + reach * 2, h: whole.h + reach * 2 };
    for (const coin of this.coins) coin.x -= v;
    this.coins = this.coins.filter((coin) => {
      if (overlap(grab, { x: coin.x - 2, y: coin.y - 2, w: 5, h: 5 })) {
        if (this.dive.active) this.haul.diveCoins++;
        this.events.onCoins(++this.coinCount);
        this.events.onCue?.('coin');
        this.sparkles.push({ x: coin.x, y: coin.y, life: 14 });
        return false;
      }
      return coin.x > -4;
    });
    this.sparkles = this.sparkles.filter((s) => { s.x -= v; return --s.life > 0; });
    const through = !hit && this.stepBonuses(me, grab);
    this.count();

    if (!hit || through) return;
    this.lastHit = hit;
    if (hit === 'seabed') { this.y = this.floor - this.art.hit.y - this.art.hit.h - 1; }
    if (this.mercy > 0) { this.dive.stop(); this.vy = -this.phys.up * LEVELS.feel.hurtBounce; return; }   // already hurt: just bounce off the seabed
    if (this.lives > 1) {
      this.hurt();
      this.vy = -this.phys.up * LEVELS.feel.hurtBounce;
      return;
    }
    this.die();
  }

  private spawn(): void {
    const s = this.gen.next();
    const o: Obstacle & { piece?: string } = s.obstacle;
    o.piece = s.piece;
    o.x = this.W + 2 + (o.lead ?? 0);
    const base = this.W + 2;
    this.obstacles.push(o);
    for (const c of s.currents) this.currents.push({ x: base + c.dx, w: c.w, force: c.force });
    for (const c of s.coins) this.coins.push({ x: base + c.dx, y: c.y });
    this.sinceSpawn = 0;
    this.spacing = s.spacing;
    const x = this.scroll + base;
    this.treasure.offer(x + o.w + 8, x + s.spacing - 10, s.lane, s.gap);
    const door = nextDoor(this.map.portals, this.seed, this.doors);
    if (door && x >= door.at) {
      // a portal gets its own stretch of open water before the next obstacle
      const y = Math.max(this.theme.ceiling + 14, Math.min(this.floor - 14, s.lane + door.side * (s.gap / 2 - 2)));
      this.doors.push({ x: x + s.spacing + 14, y, side: door.side, area: door.area, lane: s.lane, used: false });
      this.spacing += 64;
    }
  }

  private darkness(): HTMLCanvasElement {
    if (!this.mask) {
      this.mask = document.createElement('canvas');
      this.mask.width = this.W * 2;
      this.mask.height = this.H * 2;
      drawDarkness(this.mask.getContext('2d')!, this.W * 2, this.H * 2, this.W, this.H);
    }
    return this.mask;
  }

  render(): void {
    if (this.tun) { this.renderTunnel(); return; }
    const c = this.ctx;
    const theme = this.theme;
    const shake = this.shake();
    c.setTransform(1, 0, 0, 1, shake, 0);
    theme.background(c, this.W, this.H, this.scroll + this.drift, this.t);
    if (!theme.dark) for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, this.map.theme === 'ice');
    for (const o of this.obstacles) o.draw(c, o.x, this.t);
    this.drawPipes(c, false);
    if (!theme.dark) this.drawPickups(c);

    const fast = Math.abs(this.vy) > 0.8 || this.inCurrent !== 0;
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = PLAYER_X;
    const py = Math.round(this.y);
    this.drawGhost(c, frame);
    if (this.mercy <= 0 || Math.floor(this.t * 12) % 2 === 0) this.drawSwimmer(c, frame, px, py);

    if (theme.dark) {
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py + this.art.h / 2 - this.H));
      for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, false);
      theme.glow?.(c, this.W, this.H, this.scroll + this.drift, this.t);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
      this.drawPipes(c, true);
      this.drawPickups(c);
    }
    this.drawShow(c);
    this.drawChecks(c);
    if (this.state === 'dying' && this.dying > LEVELS.feel.deathSteps - 6) {
      c.fillStyle = 'rgba(255,255,255,.75)';
      c.fillRect(-2, 0, this.W + 4, this.H);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawWarp(c, px + this.art.w / 2, py + this.art.h / 2);
  }

  /** The recorded animal, see-through, while both are on the main map and it is on screen. */
  private drawGhost(c: Ctx, frame: number): void {
    const g = this.ghost;
    if (!g || this.outside || g.outside || g.state !== 'playing') return;
    const x = Math.round(this.px + g.scroll - this.scroll);
    if (x < -g.art.w || x > this.W) return;
    c.globalAlpha = 0.45;
    drawAnimal(c, g.art, frame, x, Math.round(g.y), g.tilt);
    c.globalAlpha = 1;
  }

  private drawSwimmer(c: Ctx, frame: number, x: number, y: number): void {
    const d = this.dive;
    for (const b of this.bubbles) { c.fillStyle = b.life > 8 ? 'rgba(255,255,255,.9)' : 'rgba(200,235,255,.5)'; const r = b.life > 11 ? 2 : 1; c.fillRect(Math.round(b.x), Math.round(b.y), r, r); }
    drawAnimal(c, this.art, frame, x, y, this.tilt, d.spec.spin === true && d.active && Math.floor(d.step / 4) % 2 === 1);
    if (!d.active && d.ready < 1) {                             // recharging: a thin bar that fills up
      c.fillStyle = '#05081a'; c.fillRect(x, y + this.art.h + 2, this.art.w, 2);
      c.fillStyle = '#7df9ff'; c.fillRect(x, y + this.art.h + 2, Math.round(this.art.w * d.ready), 1);
    }
    if (d.guarded) drawBoxes(c, [{ x: x - 2, y: y - 1, w: this.art.w + 4, h: this.art.h + 2 }], 'rgba(200,255,220,.8)');
  }

  /** Currents and hatches: they carry information, so on dark maps they are drawn over the darkness. */
  private drawSigns(c: Ctx, tun: TunnelGen<Obstacle>): void {
    const right = this.scroll + this.W;
    for (const f of tun.flows) if (f.x < right && f.x + f.w > this.scroll) drawFlow(c, Math.max(f.x, this.scroll), Math.min(f.x + f.w, right), this.scroll, tun.ceil, tun.floor, f.force, this.t);
    for (const h of tun.hatches) if (!h.used && h.x < right && h.x + h.w > this.scroll) drawHatch(c, h.x - Math.floor(this.scroll), h.w, tun.floor[h.x], this.t);
  }

  private drawChecks(c: Ctx): void {
    if (!this.showHitboxes) return;
    for (const o of this.obstacles) drawBoxes(c, o.rects(this.t).map((r) => ({ ...r, x: r.x + o.x })), '#ff4d4d');
    for (const b of this.treasure.bricks) if (!b.hit) drawBoxes(c, [{ ...brickBox(b), x: b.x - this.scroll }], '#7df9ff');
    for (const d of this.openDoors) if (!d.used) drawBoxes(c, [{ ...mouthOf(d), x: d.x - this.scroll }], '#7df9ff');
    drawBoxes(c, this.solid(), this.dive.smashing ? '#f7d51d' : '#7dff9a');
  }

  /** A circle that closes on the animal, then opens again in the new place. */
  private drawWarp(c: Ctx, cx: number, cy: number): void {
    if (this.warp <= 0) return;
    const half = LEVELS.feel.warpSteps / 2;
    const r = (Math.abs(this.warp - half) / half) * Math.hypot(this.W, this.H);
    c.fillStyle = '#05081a';
    for (let y = 0; y < this.H; y++) {
      const w = r > Math.abs(y - cy) ? Math.sqrt(r * r - (y - cy) ** 2) : 0;
      const l = Math.max(0, Math.round(cx - w));
      const e = Math.min(this.W, Math.round(cx + w));
      c.fillRect(0, y, l, 1);
      c.fillRect(e, y, this.W - e, 1);
    }
  }

  /** Portals, and the pipe that leads back out of an area. On dark maps the mouths are drawn again over the darkness. */
  private drawPipes(c: Ctx, mouthOnly: boolean): void {
    const s = this.scroll;
    const base = (x: number, side: 1 | -1): number => side < 0 ? (this.tun ? this.tun.ceil[Math.floor(x) + 17] ?? 0 : 0) : (this.tun ? this.tun.floor[Math.floor(x) + 17] ?? this.H : this.floor + 2);
    for (const d of this.openDoors) if (d.x - s < this.W + 4 && d.x - s > -40) drawPipe(c, d.x - s, d.y, base(d.x, d.side), d.side, TUNNEL_SKINS[LEVELS.grottoes[d.area].theme], this.t, d.used, mouthOnly);
    if (!this.outside) return;
    const x = this.outside.length + this.px + this.art.w - 2;
    const y = this.tun!.lane[x];
    if (y !== undefined && x - s < this.W + 4) drawPipe(c, x - s, y, base(x, 1), 1, TUNNEL_SKINS[this.outside.map.theme], this.t, false, mouthOnly);
  }

  private moveShow(): void {
    if (this.jolt > 0) this.jolt--;
    const v = this.state === 'playing' ? this.speed : 0;
    this.pops = this.pops.filter((p) => { p.x -= v * 0.5; p.y -= 0.35; return --p.life > 0; });
    this.chips = this.chips.filter((p) => { p.x += p.vx - v; p.y += p.vy; p.vy += 0.08; return --p.life > 0; });
  }

  private shake(): number {
    if (!this.shakes) return 0;
    const left = this.state === 'dying' ? this.dying - (LEVELS.feel.deathSteps - 12) : this.jolt;
    return left > 0 ? (left % 2 ? 1 : -1) : 0;
  }

  private drawShow(c: Ctx): void {
    for (const p of this.chips) { c.fillStyle = p.life % 2 ? '#c9a27a' : '#8a6a4c'; c.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
    for (const p of this.pops) {
      if (p.life < 10 && p.life % 2) continue;                              // blinks out
      drawDigits(c, p.text, Math.round(p.x) + 1, Math.round(p.y) + 1, '#05081a');
      drawDigits(c, p.text, Math.round(p.x), Math.round(p.y), '#f7d51d');
    }
  }

  private drawPickups(c: Ctx): void {
    for (const b of this.treasure.bricks) drawBrick(c, b.x - this.scroll, b.y - Math.round(3 * Math.sin((b.shake / 10) * Math.PI)), b.hit, this.t);
    for (const d of this.treasure.doubloons) drawDoubloon(c, d.x - this.scroll, d.y, this.t);
    for (const coin of this.coins) drawCoin(c, coin.x, coin.y, this.t);
    for (const s of this.sparkles) {
      const r = 6 - Math.floor(s.life / 3);
      c.fillStyle = '#fff3a0';
      c.fillRect(Math.round(s.x) - r, Math.round(s.y), 1, 1); c.fillRect(Math.round(s.x) + r, Math.round(s.y), 1, 1);
      c.fillRect(Math.round(s.x), Math.round(s.y) - r, 1, 1); c.fillRect(Math.round(s.x), Math.round(s.y) + r, 1, 1);
    }
  }
}

/** Swim mode: hold a side to rise or sink, let go on reaching the line, and glide in between. */
function swimBot(g: Game, s: ReturnType<Game['debugState']>, aim: number): void {
  const off = s.y + s.h / 2 - aim;                    // positive: too deep
  if (s.sinking) { if (off + s.vy * 3 > -1) g.release('down'); return; }
  if (s.diving) { if (off + s.vy * 3 > 4 && s.vy > 0 && !s.locked) { g.tap('up'); g.release('up'); } return; }
  if (s.holding) { if (off + s.vy * 3 < 1) g.release('up'); return; }
  if (off > 9 && s.vy > -0.3) g.tap('up');
  // wait until there is room for the shortest dive this animal can make
  else if (off < -Math.max(10, Math.min(13, s.minDive * 0.85)) && s.vy < 0.4) g.tap('down');
}

/** Steers toward the middle of the widest open band among the nearest obstacles. Used for balance testing. */
export function botStep(g: Game, skill?: { miss: number; err: number; rnd: () => number }): void {
  const s = g.debugState();
  if (s.state === 'ready') { g.tap('up'); return; }
  if (s.state !== 'playing') return;
  if (s.lane !== undefined) {
    // tunnel maps: follow the safe height, the way a player who reads the route would
    // `skill` makes it human: it misses some chances to act, and its aim drifts off the ideal line
    if (skill && skill.rnd() < skill.miss) return;
    if (skill) s.lane += skill.err * Math.sin(s.distance / 41) * Math.sin(s.distance / 17 + 1);
    if (s.wish) s.lane = s.wish.y;
    if (s.style === 'swim' && !(s.hatch && s.hatch.dx < 4 && s.hatch.dx + s.hatch.w > 4)) { swimBot(g, s, s.wish ? s.lane : (s.lane + s.ahead!) / 2); return; }
    if (s.holding) g.release();
    const centre = s.y + s.h / 2;
    // over a hatch: sink until the dive can reach the floor from here, then take it
    const over = s.hatch && s.hatch.dx < 4 && s.hatch.dx + s.hatch.w > 4;
    if (over && s.diving) return;
    if (over && s.diveReady && s.hatch!.dx < -2 && s.hatch!.dx > 14 - s.hatch!.w) {
      if (s.floor - (s.y + s.hit.y + s.hit.h) < s.smashReach - 2) g.tap('down');
      return;
    }
    if (centre > s.lane + 2 && s.vy > -0.2) g.tap('up');
    else if (centre < s.lane - Math.max(6, s.diveDepth * 0.6) && s.vy < 0.5) g.tap('down');
    return;
  }
  const near = s.obstacles.filter((o) => o.x + o.w > 10 && o.x < 62).slice(0, 2);
  let target = s.ceiling + (s.floor - s.ceiling) * 0.45;
  if (near.length) {
    const bands = near.flatMap((o) => o.rects.map((r) => [r.y - 2, r.y + r.h + 2])).sort((a, b) => a[0] - b[0]);
    let best = [s.ceiling, s.ceiling];
    let cur = s.ceiling;
    for (const [y0, y1] of bands) { if (y0 - cur > best[1] - best[0]) best = [cur, y0]; cur = Math.max(cur, y1); }
    if (s.floor - cur > best[1] - best[0]) best = [cur, s.floor];
    target = (best[0] + best[1]) / 2;
  }
  if (s.wish?.kind === 'portal' || (s.wish && s.wish.dx < 20)) target = s.wish.y;
  if (s.style === 'swim') { swimBot(g, s, target); return; }
  const mid = s.y + s.h / 2;
  if (mid > target + 2 && s.vy > -0.2) g.tap('up');
  else if (mid < target - Math.max(9, s.diveDepth * 0.6) && s.vy < 0.8) g.tap('down');
}

/** Draws the opening stretch of a run as one long strip, as the generator would lay it out. */
export function renderRunStrip(canvas: HTMLCanvasElement, mapId: string, difficultyId: string, animal: AnimalId, seed: number, count: number): Spawn[] {
  const m = LEVELS.maps[mapId];
  const theme = THEMES[m.theme];
  const H = 150;
  const art = animalArt(animal);
  const gen = new Generator(m, LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal, mulberry32(seed), H, art.hit.h, animalPhysics(animal).climb);
  const spawns: Spawn[] = [];
  const xs: number[] = [];
  let x = 46;
  for (let i = 0; i < count; i++) { const s = gen.next(); spawns.push(s); xs.push(x); x += s.spacing; }
  const W = Math.ceil(x + 10);
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  theme.background(c, W, H, 0, 1.2);
  spawns.forEach((s, i) => {
    for (const cur of s.currents) drawCurrent(c, xs[i] + cur.dx, cur.w, H, cur.force, 1.2, m.theme === 'ice');
  });
  spawns.forEach((s, i) => { s.obstacle.x = xs[i]; s.obstacle.draw(c, xs[i], 1.2); });
  if (theme.dark) {
    theme.glow?.(c, W, H, 0, 1.2);
    spawns.forEach((s, i) => s.obstacle.glow?.(c, xs[i], 1.2));
  }
  spawns.forEach((s, i) => { for (const coin of s.coins) drawCoin(c, xs[i] + coin.dx, coin.y, 1.2); });
  // the lane: where the generator expects the player to pass
  c.fillStyle = 'rgba(255,255,255,.85)';
  let prev = { x: 12, y: theme.ceiling + (H - FLOOR_H - theme.ceiling) * 0.45 };
  spawns.forEach((s, i) => {
    const to = { x: xs[i] + s.obstacle.w / 2, y: s.lane };
    const steps = Math.max(1, Math.round((to.x - prev.x) / 3));
    for (let k = 0; k <= steps; k += 1) c.fillRect(Math.round(prev.x + ((to.x - prev.x) * k) / steps), Math.round(prev.y + ((to.y - prev.y) * k) / steps), 1, 1);
    prev = to;
  });
  c.drawImage(art.frames[0], 12 - art.w / 2, Math.round(theme.ceiling + (H - FLOOR_H - theme.ceiling) * 0.45 - art.h / 2));
  return spawns;
}

/** A small picture of a map for the menu: its water, and for tunnel maps its rock. */
export function renderThumb(canvas: HTMLCanvasElement, mapId: string, W = 72, H = 44): void {
  const m = LEVELS.maps[mapId];
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  THEMES[m.theme].background(c, W, H, 30, 1.2);
  if (!m.tunnel) return;
  const edge = (x: number, k: number): number => Math.round(4 + 2.5 * Math.sin(x / 9 + k) + 1.5 * Math.sin(x / 4 + k * 3));
  const xs = Array.from({ length: W }, (_, x) => x);
  drawTunnel(c, W, 0, H, 0, xs.map((x) => edge(x, 0)), xs.map((x) => H - edge(x, 2)), TUNNEL_SKINS[m.theme]);
}

/** A still strip showing every piece a map can spawn, plus a current if it has them. */
export function renderGallery(canvas: HTMLCanvasElement, mapId: string): void {
  const m = LEVELS.maps[mapId];
  const theme = THEMES[m.theme];
  const H = 150;
  const names = [...new Set([m.openers.piece, ...m.pieces.map((p) => p.piece)])];
  const W = 20 + names.length * 46 + (m.currents.chance > 0 ? 70 : 0) + (m.coins.chance > 0 ? 40 : 0);
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  theme.background(c, W, H, 40, 1.2);
  let edge = W;
  if (m.currents.chance > 0) {
    drawCurrent(c, W - 64, 24, H, -0.1, 1.2, false);
    drawCurrent(c, W - 32, 24, H, 0.07, 1.2, false);
    edge -= 70;
  }
  if (m.coins.chance > 0) for (let i = 0; i < 4; i++) drawCoin(c, edge - 34 + i * 8, 70 - Math.round(Math.sin((i / 3) * Math.PI) * 8), 1.2 + i * 0.13);
  const obstacles = names.map((name, i) => {
    const entry = m.pieces.find((p) => p.piece === name);
    const o = PIECES[name].build({
      H, W, ceiling: theme.ceiling, gapTop: 44 + (i % 2) * 8, gapBottom: 92 + (i % 2) * 8, y: 60 + (i % 3) * 12, seed: 1000 + i * 7919,
      num: (key, low, high) => { const v = entry?.[key]; return Array.isArray(v) ? (v[0] + v[1]) / 2 : (low + high) / 2; },
    });
    o.x = 14 + i * 46;
    return o;
  });
  obstacles.forEach((o) => o.draw(c, o.x, 1.2));
  if (theme.dark) {
    theme.glow?.(c, W, H, 40, 1.2);
    obstacles.forEach((o) => o.glow?.(c, o.x, 1.2));
  }
}

/** Draws a stretch of a tunnel map exactly as the generator builds it, with the lane and where each move starts. */
export function renderTunnelStrip(canvas: HTMLCanvasElement, mapId: string, difficultyId: string, animal: AnimalId, seed: number, length: number, style: Style = 'arcade'): TunnelGen<Obstacle> {
  const m = mapFor(LEVELS.maps[mapId], style);
  const t = m.tunnel!;
  const theme = THEMES[m.theme];
  const skin = TUNNEL_SKINS[m.theme];
  const gen = makeTunnel(m, LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal, animal, seed);
  gen.ensure(length);
  const W = length;
  const H = t.worldHeight;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  for (let x = 0; x < W; x += 260) { c.save(); c.translate(x, 0); c.beginPath(); c.rect(0, 0, 260, H); c.clip(); theme.background(c, 260, H, x, 1.2); c.restore(); }
  c.fillStyle = skin.dim;
  c.fillRect(0, 0, W, H);
  const shown = gen.spawns.filter((s) => s.x < W);
  shown.forEach((s) => s.obstacle.draw(c, s.x, 1.2));
  drawTunnel(c, W, 0, H, 0, gen.ceil, gen.floor, skin);
  if (theme.dark) shown.forEach((s) => s.obstacle.glow?.(c, s.x, 1.2));
  for (const f of gen.flows) if (f.x < W) drawFlow(c, f.x, Math.min(W, f.x + f.w), 0, gen.ceil, gen.floor, f.force, 1.2);
  for (const h of gen.hatches) if (h.x < W) drawHatch(c, h.x, h.w, gen.floor[h.x], 1.2);
  for (const d of gen.doors) if (d.x < W) drawPipe(c, d.x, d.y, d.side < 0 ? gen.ceil[d.x + 17] : gen.floor[d.x + 17], d.side, TUNNEL_SKINS[LEVELS.grottoes[d.area].theme], 1.2, false, false);
  for (const coin of gen.coins) if (coin.x < W) drawCoin(c, coin.x, coin.y, 1.2);
  const gold = new Treasure(m, mulberry32(seed ^ 0x2f6e2b1), t.view);
  gold.fill(gen);
  for (const b of gold.bricks) if (b.x < W) drawBrick(c, b.x, b.y, false, 1.2);
  for (const d of gold.doubloons) if (d.x < W) drawDoubloon(c, d.x, d.y, 1.2);
  c.fillStyle = 'rgba(255,255,255,.9)';
  for (let x = 0; x < W; x += 3) c.fillRect(x, Math.round(gen.lane[x]), 1, 1);
  c.font = '7px monospace';
  for (const l of gen.log) {
    if (l.x >= W) break;
    c.fillStyle = 'rgba(247,213,29,.55)';
    c.fillRect(l.x, 0, 1, H);
    c.fillStyle = '#f7d51d';
    c.fillText(l.move, l.x + 3, 8);
  }
  const art = animalArt(animal);
  c.drawImage(art.frames[0], t.playerX, Math.round(gen.lane[t.playerX] - art.h / 2));
  return gen;
}
