/**
 * The pixel build's game loop: one low-resolution canvas, fixed 60 Hz steps.
 * Everything about what appears where comes from levels.json, through the Generator.
 */

import { getCharacterConfig } from '../config/characters';
import { SEAL_CONFIG } from '../config/constants';
import {
  animalArt, drawCoin, drawCurrent, drawDarkness, drawTunnel, FLOOR_H, PIECES, THEMES, TUNNEL_SKINS,
  type AnimalArt, type AnimalId, type Ctx, type Obstacle, type Rect,
} from './art';
import { LEVELS, type Difficulty, type MapConfig, type PieceEntry, type Range } from './levels';
import { TunnelGen } from './tunnel';

export const VIEW_W = 78;
const PLAYER_X = 12;
const STEP = 1 / 60;

/** Seal baseline in game pixels per step; other animals scale from their character config. */
const BASE = { gravity: 0.11, impulse: 1.75, maxV: 2.3, drag: 0.985 };

type State = 'ready' | 'playing' | 'dying' | 'over';
interface Current { x: number; w: number; force: number }
interface Coin { x: number; y: number }

export interface GameEvents {
  onStart(): void;
  onScore(score: number): void;
  onCoins(coins: number): void;
  onLives(lives: number): void;
  onGameOver(score: number, coins: number): void;
}

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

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
export function makeTunnel(map: MapConfig, diff: Difficulty, animal: AnimalId, seed: number): TunnelGen<Obstacle> {
  const t = map.tunnel!;
  const art = animalArt(animal);
  return new TunnelGen<Obstacle>({
    map, diff, rnd: mulberry32(seed), hitH: art.hit.h, climb: animalPhysics(animal).up * 0.5,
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

export function animalPhysics(animal: AnimalId): { gravity: number; up: number; down: number; maxV: number } {
  const cfg = getCharacterConfig(animal).physics;
  return {
    gravity: BASE.gravity * (cfg.gravity / SEAL_CONFIG.GRAVITY),
    up: BASE.impulse * (Math.abs(cfg.swimUpForce) / Math.abs(SEAL_CONFIG.SWIM_UP_FORCE)),
    down: BASE.impulse * (cfg.diveDownForce / SEAL_CONFIG.DIVE_DOWN_FORCE),
    maxV: BASE.maxV * (cfg.maxVelocityY / SEAL_CONFIG.MAX_VELOCITY),
  };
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
    return Math.min(s.max, s.start + n * s.perObstacle) * this.diff.speed;
  }

  gapAt(n: number): number {
    const g = this.map.gap;
    return Math.max(g.min, g.start - n * g.shrinkPerObstacle) * this.diff.gap + Math.max(0, this.hitH - 6);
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
    const y = choice.length ? choice[Math.floor(this.rnd() * choice.length)] : (lane > (top + floor) / 2 ? top + 8 : floor - 10);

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
  private run = { seed: 0, animal: '', map: '', difficulty: '', taps: [] as [number, number][] };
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
  private phys = { gravity: 0, up: 0, down: 0, maxV: 0 };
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
  start(animal: AnimalId, mapId: string, difficultyId: string, seed = (Math.random() * 2 ** 32) >>> 0, animate = true): void {
    this.art = animalArt(animal);
    this.phys = animalPhysics(animal);
    this.mapId = LEVELS.maps[mapId] ? mapId : Object.keys(LEVELS.maps)[0];
    this.map = LEVELS.maps[this.mapId];
    const diff = LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal;
    this.resize(this.maxH);
    this.tun = this.map.tunnel ? makeTunnel(this.map, diff, animal, seed) : null;
    this.gen = new Generator(this.map, diff, mulberry32(seed), this.H, this.art.hit.h, this.phys.up * 0.5);
    this.y = Math.round(this.H * 0.4);
    this.passed = 0;
    this.camY = 0;
    this.tick = 0;
    this.run = { seed, animal, map: this.mapId, difficulty: LEVELS.difficulties[difficultyId] ? difficultyId : 'normal', taps: [] };
    if (this.tun) {
      this.tun.ensure(this.W + 200);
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
    this.lives = Math.max(1, Math.round(this.map.lives ?? 1));
    this.mercy = 0;
    this.dying = 0;
    this.inCurrent = 0;
    this.lastHit = '';
    this.obstacles = [];
    this.currents = [];
    this.coins = [];
    this.sparkles = [];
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

  livesLeft(): number {
    return this.lives;
  }

  tap(dir: 'up' | 'down'): void {
    if (this.paused) return;
    if (this.state === 'ready') {
      this.state = 'playing';
      this.events.onStart();
    }
    if (this.state !== 'playing') return;
    this.run.taps.push([this.tick, dir === 'up' ? 1 : 0]);
    this.vy = dir === 'up' ? -this.phys.up : this.phys.down;
  }

  /** Everything needed to play the last run again exactly: the seed and each tap with the step it landed on. */
  lastRun(): { seed: number; animal: string; map: string; difficulty: string; taps: [number, number][]; steps: number; score: number; distance: number; endedBy: string } {
    return { ...this.run, steps: this.tick, score: this.score, distance: Math.round(this.scroll), endedBy: this.lastHit };
  }

  /** Snapshot for automated play-testing. */
  debugState(): {
    state: string; y: number; vy: number; h: number; hit: Rect; floor: number; ceiling: number; score: number;
    coins: number; lives: number; lastHit: string;
    obstacles: { x: number; w: number; rects: Rect[] }[]; currents: Current[];
    /** Tunnel maps only: the safe height a little ahead of the animal. */
    lane?: number; distance: number;
  } {
    if (this.tun) {
      const wx = Math.floor(this.scroll) + this.px;
      return {
        state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit,
        floor: this.tun.floor[wx + 8] ?? this.H, ceiling: this.tun.ceil[wx + 8] ?? 0, score: this.score,
        coins: this.coinCount, lives: this.lives, lastHit: this.lastHit,
        obstacles: this.obstacles.map((o) => ({ x: o.x, w: o.w, rects: o.rects(this.t) })), currents: [],
        lane: this.tun.lane[wx + 14], distance: this.scroll,
      };
    }
    return {
      distance: this.scroll,
      state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit,
      floor: this.floor, ceiling: this.theme.ceiling, score: this.score,
      coins: this.coinCount, lives: this.lives, lastHit: this.lastHit,
      obstacles: this.obstacles.map((o) => ({ x: o.x, w: o.w, rects: o.rects(this.t) })),
      currents: this.currents.map((c) => ({ ...c })),
    };
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    this.acc += Math.min(0.1, (now - this.last) / 1000);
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
      if (--this.dying <= 0) { this.state = 'over'; this.events.onGameOver(this.score, this.coinCount); }
      return;
    }
    if (this.state !== 'playing') return;

    this.tick++;
    const v = this.speed = tun.speedAt(this.scroll);
    this.vy = Math.max(-this.phys.maxV, Math.min(this.phys.maxV, (this.vy + this.phys.gravity) * BASE.drag));
    this.y += this.vy;
    this.scroll += v;
    tun.ensure(this.scroll + this.W + 260);
    while (tun.spawns.length && tun.spawns[0].x <= this.scroll + this.W + 2) {
      const s = tun.spawns.shift()!;
      const o: Obstacle & { piece?: string } = s.obstacle;
      o.piece = s.piece;
      o.x = s.x - this.scroll + (o.lead ?? 0);
      this.obstacles.push(o);
    }
    while (tun.coins.length && tun.coins[0].x <= this.scroll + this.W + 2) {
      const cn = tun.coins.shift()!;
      this.coins.push({ x: cn.x - this.scroll, y: cn.y });
    }
    if (this.mercy > 0) this.mercy--;

    const inset = Math.max(0, Math.min(2, LEVELS.fairness.hitInset ?? 0));
    const me: Rect = { x: PX + this.art.hit.x + inset, y: this.y + this.art.hit.y + inset, w: this.art.hit.w - inset * 2, h: this.art.hit.h - inset * 2 };
    let roof = 0;
    let ground = t.worldHeight;
    for (let wx = col(me.x); wx <= col(me.x + me.w); wx++) { roof = Math.max(roof, tun.ceil[wx] ?? 0); ground = Math.min(ground, tun.floor[wx] ?? t.worldHeight); }
    let wall = '';
    let depth = 0;
    if (me.y < roof) { wall = 'roof'; depth = roof - me.y; }
    else if (me.y + me.h > ground) { wall = 'floor'; depth = me.y + me.h - ground; }
    const grazed = wall !== '' && depth <= (t.graze ?? 0);
    if (wall) {
      // never leave the animal inside rock, whatever the hit costs
      this.y = Math.max(roof - this.art.hit.y - inset + 1, Math.min(ground - this.art.hit.y - this.art.hit.h + inset - 1, this.y));
      // a graze slides along the rock; a real hit bounces off it
      if (grazed) this.vy = wall === 'roof' ? Math.max(0, this.vy) : Math.min(0, this.vy);
      else this.vy = wall === 'roof' ? this.phys.down * 0.45 : -this.phys.up * 0.6;
      me.y = this.y + this.art.hit.y + inset;
    }
    let hit = wall && !grazed && t.walls === 'hurt' ? wall : '';
    for (const o of this.obstacles) {
      o.x -= v;
      o.update?.(o, PX + this.art.w);
      if (!o.passed && o.x + o.w < PX) { o.passed = true; this.passed++; }
      if (hit || this.mercy > 0 || o.x > me.x + me.w || o.x + o.w < me.x) continue;
      for (const r of o.rects(this.t)) {
        if (overlap(me, { x: o.x + r.x, y: r.y, w: r.w, h: r.h })) { hit = o.piece ?? 'obstacle'; break; }
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -4);
    const score = Math.floor(this.scroll / Math.max(1, t.score.pxPerPoint)) + this.passed * t.score.perObstacle;
    if (score !== this.score) this.events.onScore(this.score = score);

    const grab: Rect = { x: me.x - 2, y: me.y - 2, w: me.w + 4, h: me.h + 4 };
    for (const coin of this.coins) coin.x -= v;
    this.coins = this.coins.filter((coin) => {
      if (overlap(grab, { x: coin.x - 2, y: coin.y - 2, w: 5, h: 5 })) {
        this.events.onCoins(++this.coinCount);
        this.sparkles.push({ x: coin.x, y: coin.y, life: 14 });
        return false;
      }
      return coin.x > -4;
    });
    this.sparkles = this.sparkles.filter((s) => { s.x -= v; return --s.life > 0; });
    this.camY += (this.cameraTarget() - this.camY) * 0.12;

    if (!hit || this.mercy > 0) return;
    this.lastHit = hit;
    if (this.lives > 1) {
      this.events.onLives(--this.lives);
      this.mercy = Math.round((this.map.mercy ?? 1.2) * 60);
      if (!wall) this.vy = this.y + this.art.h / 2 > (tun.lane[col(PX)] ?? this.y) ? -this.phys.up * 0.6 : this.phys.down * 0.45;
      return;
    }
    this.state = 'dying';
    this.dying = 50;
    this.vy = -1.2;
  }

  private renderTunnel(): void {
    const c = this.ctx;
    const theme = this.theme;
    const tun = this.tun!;
    const skin = TUNNEL_SKINS[this.map.theme];
    const cam = Math.round(this.camY);
    const shake = this.state === 'dying' && this.dying > 38 ? (this.dying % 2 ? 1 : -1) : 0;
    c.setTransform(1, 0, 0, 1, shake, 0);
    theme.background(c, this.W, this.H, this.scroll * 0.6, this.t);
    c.fillStyle = skin.dim;
    c.fillRect(0, 0, this.W, this.H);
    c.setTransform(1, 0, 0, 1, shake, -cam);
    for (const o of this.obstacles) o.draw(c, o.x, this.t);
    drawTunnel(c, this.W, cam, cam + this.H, this.scroll, tun.ceil, tun.floor, skin);
    if (!theme.dark) this.drawPickups(c);
    const fast = Math.abs(this.vy) > 0.8;
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = this.px;
    const py = Math.round(this.y);
    if (this.mercy <= 0 || Math.floor(this.t * 12) % 2 === 0) c.drawImage(this.art.frames[frame], px, py);
    if (theme.dark) {
      c.setTransform(1, 0, 0, 1, shake, 0);
      c.globalAlpha = 0.55;     // the wider view needs more light than the open-water deep map
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py - cam + this.art.h / 2 - this.H));
      c.globalAlpha = 1;
      c.setTransform(1, 0, 0, 1, shake, -cam);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
      this.drawPickups(c);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.state === 'dying' && this.dying > 44) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(0, 0, this.W, this.H); }
  }

  /** Advances exactly one 60 Hz step. */
  step(): void {
    this.t += STEP;
    if (this.tun) { this.stepTunnel(); return; }
    if (this.state === 'playing') this.tick++;
    if (this.state === 'ready') {
      this.scroll += 0.25;
      this.y = Math.round(this.H * 0.4) + Math.sin(this.t * 3) * 2;
      return;
    }
    if (this.state === 'dying') {
      this.vy = Math.min(3, this.vy + 0.2);
      this.y = Math.min(this.floor - this.art.h + 2, this.y + this.vy);
      if (--this.dying <= 0) {
        this.state = 'over';
        this.events.onGameOver(this.score, this.coinCount);
      }
      return;
    }
    if (this.state !== 'playing') return;

    const v = this.speed;
    const centreX = PLAYER_X + this.art.w / 2;
    let push = 0;
    for (const c of this.currents) {
      c.x -= v;
      if (centreX >= c.x && centreX <= c.x + c.w) push += c.force;
    }
    this.currents = this.currents.filter((c) => c.x + c.w > -2);
    this.inCurrent = push;

    this.vy = Math.max(-this.phys.maxV, Math.min(this.phys.maxV, (this.vy + this.phys.gravity + push) * BASE.drag));
    this.y += this.vy;
    const top = this.theme.ceiling - this.art.hit.y;
    if (this.y < top) { this.y = top; this.vy = Math.max(0, this.vy); }

    this.scroll += v;
    this.sinceSpawn += v;
    if (this.sinceSpawn >= this.spacing) this.spawn();
    if (this.mercy > 0) this.mercy--;

    const me: Rect = { x: PLAYER_X + this.art.hit.x, y: this.y + this.art.hit.y, w: this.art.hit.w, h: this.art.hit.h };
    let hit = '';
    if (me.y + me.h >= this.floor) hit = 'seabed';
    for (const o of this.obstacles) {
      o.x -= v;
      o.update?.(o, PLAYER_X + this.art.w);
      if (!o.passed && o.x + o.w < PLAYER_X) {
        o.passed = true;
        this.events.onScore(++this.score);
      }
      if (hit || this.mercy > 0 || o.x > me.x + me.w || o.x + o.w < me.x) continue;
      for (const r of o.rects(this.t)) {
        if (overlap(me, { x: o.x + r.x, y: r.y, w: r.w, h: r.h })) { hit = o.piece ?? 'obstacle'; break; }
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -4);

    const grab: Rect = { x: me.x - 2, y: me.y - 2, w: me.w + 4, h: me.h + 4 };
    for (const coin of this.coins) coin.x -= v;
    this.coins = this.coins.filter((coin) => {
      if (overlap(grab, { x: coin.x - 2, y: coin.y - 2, w: 5, h: 5 })) {
        this.events.onCoins(++this.coinCount);
        this.sparkles.push({ x: coin.x, y: coin.y, life: 14 });
        return false;
      }
      return coin.x > -4;
    });
    this.sparkles = this.sparkles.filter((s) => { s.x -= v; return --s.life > 0; });

    if (!hit) return;
    this.lastHit = hit;
    if (hit === 'seabed') { this.y = this.floor - this.art.hit.y - this.art.hit.h - 1; }
    if (this.mercy > 0) { this.vy = -this.phys.up * 0.8; return; }   // already hurt: just bounce off the seabed
    if (this.lives > 1) {
      this.events.onLives(--this.lives);
      this.mercy = Math.round((this.map.mercy ?? 1.2) * 60);
      this.vy = -this.phys.up * 0.8;
      return;
    }
    this.state = 'dying';
    this.dying = 50;
    this.vy = -1.2;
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
    this.speed = this.gen.speedAt(this.gen.n);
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
    const shake = this.state === 'dying' && this.dying > 38 ? (this.dying % 2 ? 1 : -1) : 0;
    c.setTransform(1, 0, 0, 1, shake, 0);
    theme.background(c, this.W, this.H, this.scroll, this.t);
    if (!theme.dark) for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, this.map.theme === 'ice');
    for (const o of this.obstacles) o.draw(c, o.x, this.t);
    if (!theme.dark) this.drawPickups(c);

    const fast = Math.abs(this.vy) > 0.8 || this.inCurrent !== 0;
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = PLAYER_X;
    const py = Math.round(this.y);
    if (this.mercy <= 0 || Math.floor(this.t * 12) % 2 === 0) c.drawImage(this.art.frames[frame], px, py);

    if (theme.dark) {
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py + this.art.h / 2 - this.H));
      for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, false);
      theme.glow?.(c, this.W, this.H, this.scroll, this.t);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
      this.drawPickups(c);
    }
    if (this.state === 'dying' && this.dying > 44) {
      c.fillStyle = 'rgba(255,255,255,.75)';
      c.fillRect(-2, 0, this.W + 4, this.H);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawPickups(c: Ctx): void {
    for (const coin of this.coins) drawCoin(c, coin.x, coin.y, this.t);
    for (const s of this.sparkles) {
      const r = 6 - Math.floor(s.life / 3);
      c.fillStyle = '#fff3a0';
      c.fillRect(Math.round(s.x) - r, Math.round(s.y), 1, 1); c.fillRect(Math.round(s.x) + r, Math.round(s.y), 1, 1);
      c.fillRect(Math.round(s.x), Math.round(s.y) - r, 1, 1); c.fillRect(Math.round(s.x), Math.round(s.y) + r, 1, 1);
    }
  }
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
    const centre = s.y + s.h / 2;
    if (centre > s.lane + 2 && s.vy > -0.2) g.tap('up');
    else if (centre < s.lane - 6 && s.vy < 0.5) g.tap('down');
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
  const mid = s.y + s.h / 2;
  if (mid > target + 2 && s.vy > -0.2) g.tap('up');
  else if (mid < target - 9 && s.vy < 0.8) g.tap('down');
}

/** Draws the opening stretch of a run as one long strip, as the generator would lay it out. */
export function renderRunStrip(canvas: HTMLCanvasElement, mapId: string, difficultyId: string, animal: AnimalId, seed: number, count: number): Spawn[] {
  const m = LEVELS.maps[mapId];
  const theme = THEMES[m.theme];
  const H = 150;
  const art = animalArt(animal);
  const gen = new Generator(m, LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal, mulberry32(seed), H, art.hit.h, animalPhysics(animal).up * 0.5);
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
export function renderTunnelStrip(canvas: HTMLCanvasElement, mapId: string, difficultyId: string, animal: AnimalId, seed: number, length: number): TunnelGen<Obstacle> {
  const m = LEVELS.maps[mapId];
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
  for (const coin of gen.coins) if (coin.x < W) drawCoin(c, coin.x, coin.y, 1.2);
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
