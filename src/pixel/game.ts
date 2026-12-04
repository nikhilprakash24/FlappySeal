/**
 * The pixel build's game loop: one low-resolution canvas, fixed 60 Hz steps.
 * Everything about what appears where comes from levels.json.
 */

import { getCharacterConfig } from '../config/characters';
import { SEAL_CONFIG } from '../config/constants';
import {
  animalArt, drawCurrent, drawDarkness, FLOOR_H, PIECES, THEMES,
  type AnimalArt, type AnimalId, type Ctx, type Obstacle, type Rect,
} from './art';
import { LEVELS, type Difficulty, type MapConfig, type PieceEntry, type Range } from './levels';

export const VIEW_W = 78;
const PLAYER_X = 12;
const STEP = 1 / 60;

/** Seal baseline in game pixels per step; other animals scale from their character config. */
const BASE = { gravity: 0.11, impulse: 1.75, maxV: 2.3, drag: 0.985 };

type State = 'ready' | 'playing' | 'dying' | 'over';
interface Current { x: number; w: number; force: number }

export interface GameEvents {
  onStart(): void;
  onScore(score: number): void;
  onGameOver(score: number): void;
}

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Small seeded generator so a run's layout can be reproduced from its seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game {
  readonly W = VIEW_W;
  H: number;
  private ctx: Ctx;
  private events: GameEvents;
  private state: State = 'over';
  private paused = false;
  private raf = 0;
  private last = 0;
  private acc = 0;

  private map!: MapConfig;
  private diff!: Difficulty;
  private art!: AnimalArt;
  private phys = { gravity: 0, up: 0, down: 0, maxV: 0 };
  private rnd: () => number = Math.random;
  private y = 0;
  private vy = 0;
  private t = 0;
  private scroll = 0;
  private sinceSpawn = 0;
  private spacing = 0;
  private spawned = 0;
  private score = 0;
  private dying = 0;
  private inCurrent = 0;
  private obstacles: Obstacle[] = [];
  private currents: Current[] = [];
  private mask: HTMLCanvasElement | null = null;

  constructor(private canvas: HTMLCanvasElement, height: number, events: GameEvents) {
    this.H = height;
    this.events = events;
    this.ctx = canvas.getContext('2d')!;
    this.resize(height);
  }

  resize(height: number): void {
    this.H = height;
    this.canvas.width = this.W;
    this.canvas.height = height;
    this.ctx.imageSmoothingEnabled = false;
    this.mask = null;
  }

  start(animal: AnimalId, mapId: string, difficultyId: string, seed = (Math.random() * 2 ** 32) >>> 0): void {
    const cfg = getCharacterConfig(animal).physics;
    this.art = animalArt(animal);
    this.phys = {
      gravity: BASE.gravity * (cfg.gravity / SEAL_CONFIG.GRAVITY),
      up: BASE.impulse * (Math.abs(cfg.swimUpForce) / Math.abs(SEAL_CONFIG.SWIM_UP_FORCE)),
      down: BASE.impulse * (cfg.diveDownForce / SEAL_CONFIG.DIVE_DOWN_FORCE),
      maxV: BASE.maxV * (cfg.maxVelocityY / SEAL_CONFIG.MAX_VELOCITY),
    };
    this.map = LEVELS.maps[mapId] ?? Object.values(LEVELS.maps)[0];
    this.diff = LEVELS.difficulties[difficultyId] ?? LEVELS.difficulties.normal;
    this.rnd = mulberry32(seed);
    this.y = Math.round(this.H * 0.4);
    this.vy = 0;
    this.scroll = 0;
    this.sinceSpawn = 0;
    this.spacing = 40;
    this.spawned = 0;
    this.score = 0;
    this.dying = 0;
    this.inCurrent = 0;
    this.obstacles = [];
    this.currents = [];
    this.state = 'ready';
    this.paused = false;
    if (!this.raf) {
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

  tap(dir: 'up' | 'down'): void {
    if (this.paused) return;
    if (this.state === 'ready') {
      this.state = 'playing';
      this.events.onStart();
    }
    if (this.state !== 'playing') return;
    this.vy = dir === 'up' ? -this.phys.up : this.phys.down;
  }

  /** Snapshot for automated play-testing. */
  debugState(): {
    state: string; y: number; vy: number; h: number; hit: Rect; floor: number; ceiling: number; score: number;
    obstacles: { x: number; w: number; rects: Rect[] }[]; currents: Current[];
  } {
    return {
      state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit,
      floor: this.floor, ceiling: this.theme.ceiling, score: this.score,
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

  private get speed(): number {
    const s = this.map.scroll;
    return Math.min(s.max, s.start + this.spawned * s.perObstacle) * this.diff.speed;
  }

  private range(r: Range): number {
    return r[0] + (r[1] - r[0]) * this.rnd();
  }

  private step(): void {
    this.t += STEP;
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
        this.events.onGameOver(this.score);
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

    const me: Rect = { x: PLAYER_X + this.art.hit.x, y: this.y + this.art.hit.y, w: this.art.hit.w, h: this.art.hit.h };
    let hit = me.y + me.h >= this.floor;
    for (const o of this.obstacles) {
      o.x -= v;
      o.update?.(o, PLAYER_X + this.art.w);
      if (!o.passed && o.x + o.w < PLAYER_X) {
        o.passed = true;
        this.events.onScore(++this.score);
      }
      if (hit || o.x > me.x + me.w || o.x + o.w < me.x) continue;
      for (const r of o.rects(this.t)) {
        if (overlap(me, { x: o.x + r.x, y: r.y, w: r.w, h: r.h })) { hit = true; break; }
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -4);
    if (hit) {
      this.state = 'dying';
      this.dying = 50;
      this.vy = -1.2;
    }
  }

  /** Weighted draw from the map's piece table; hazards scale with difficulty. */
  private pickPiece(n: number): PieceEntry {
    const m = this.map;
    if (n < m.openers.count) return { piece: m.openers.piece, weight: 1 };
    const pool = m.pieces
      .filter((p) => (p.from ?? 0) <= n && p.weight > 0)
      .map((p) => ({ p, w: p.weight * (p.hazard ? this.diff.hazards : 1) }));
    let roll = this.rnd() * pool.reduce((sum, e) => sum + e.w, 0);
    for (const e of pool) {
      roll -= e.w;
      if (roll <= 0) return e.p;
    }
    return pool[pool.length - 1].p;
  }

  private spawn(): void {
    const n = this.spawned++;
    const m = this.map;
    const entry = this.pickPiece(n);
    const def = PIECES[entry.piece];
    const top = this.theme.ceiling;
    const water = this.floor - top;

    const gap = Math.max(m.gap.min, m.gap.start - n * m.gap.shrinkPerObstacle) * this.diff.gap + Math.max(0, this.art.hit.h - 6);
    const margin = gap / 2 + m.gap.edgeMargin;
    const centre = top + margin + this.rnd() * Math.max(1, water - margin * 2);
    const y = top + water * this.range(entry.y ?? [0.2, 0.75]);

    const o = def.build({
      H: this.H,
      ceiling: top,
      gapTop: Math.round(centre - gap / 2),
      gapBottom: Math.round(centre + gap / 2),
      y,
      seed: (this.rnd() * 2 ** 32) >>> 0,
      num: (name, low, high) => {
        const v = entry[name];
        return Array.isArray(v) ? this.range(v as Range) : typeof v === 'number' ? v : this.range([low, high]);
      },
    });
    o.x = this.W + 2;
    this.obstacles.push(o);
    this.sinceSpawn = 0;
    this.spacing = this.range(def.layout === 'gap' ? m.spacing.afterGap : m.spacing.afterFloat) * this.diff.spacing + o.w / 2;

    // a current may fill part of the open stretch that follows
    const cur = m.currents;
    const room = this.spacing - o.w - 10;
    if (n >= Math.max(m.openers.count, cur.from ?? 0) && room >= cur.width[0] && this.rnd() < cur.chance * this.diff.currents) {
      const w = Math.round(Math.min(room, this.range(cur.width)));
      const up = this.rnd() < cur.upChance;
      this.currents.push({
        x: o.x + o.w + 5 + this.rnd() * (room - w),
        w,
        force: up ? -this.range(cur.up) : this.range(cur.down),
      });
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

  private render(): void {
    const c = this.ctx;
    const theme = this.theme;
    const shake = this.state === 'dying' && this.dying > 38 ? (this.dying % 2 ? 1 : -1) : 0;
    c.setTransform(1, 0, 0, 1, shake, 0);
    theme.background(c, this.W, this.H, this.scroll, this.t);
    if (!theme.dark) for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, this.map.theme === 'ice');
    for (const o of this.obstacles) o.draw(c, o.x, this.t);

    const fast = Math.abs(this.vy) > 0.8 || this.inCurrent !== 0;
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = PLAYER_X;
    const py = Math.round(this.y);
    c.drawImage(this.art.frames[frame], px, py);

    if (theme.dark) {
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py + this.art.h / 2 - this.H));
      for (const cur of this.currents) drawCurrent(c, cur.x, cur.w, this.H, cur.force, this.t, false);
      theme.glow?.(c, this.W, this.H, this.scroll, this.t);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
    }
    if (this.state === 'dying' && this.dying > 44) {
      c.fillStyle = 'rgba(255,255,255,.75)';
      c.fillRect(-2, 0, this.W + 4, this.H);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
}

/** A still strip showing every piece a map can spawn, plus a current if it has them. */
export function renderGallery(canvas: HTMLCanvasElement, mapId: string): void {
  const m = LEVELS.maps[mapId];
  const theme = THEMES[m.theme];
  const H = 150;
  const names = [...new Set([m.openers.piece, ...m.pieces.map((p) => p.piece)])];
  const W = 20 + names.length * 46 + (m.currents.chance > 0 ? 70 : 0);
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  theme.background(c, W, H, 40, 1.2);
  if (m.currents.chance > 0) {
    drawCurrent(c, W - 64, 24, H, -0.1, 1.2, false);
    drawCurrent(c, W - 32, 24, H, 0.07, 1.2, false);
  }
  const obstacles = names.map((name, i) => {
    const entry = m.pieces.find((p) => p.piece === name);
    const o = PIECES[name].build({
      H, ceiling: theme.ceiling, gapTop: 44 + (i % 2) * 8, gapBottom: 92 + (i % 2) * 8, y: 60 + (i % 3) * 12, seed: 1000 + i * 7919,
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
