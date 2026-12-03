/**
 * The pixel build's game loop: one low-resolution canvas, fixed 60 Hz steps.
 */

import { getCharacterConfig } from '../config/characters';
import { SEAL_CONFIG } from '../config/constants';
import {
  animalArt, drawDarkness, FLOOR_H, hash, makeObstacle, MAPS,
  type AnimalArt, type AnimalId, type Ctx, type MapId, type Obstacle, type ObstacleKind, type Rect,
} from './art';

export const VIEW_W = 78;
const PLAYER_X = 12;
const STEP = 1 / 60;

/** Seal baseline in game pixels per step; other animals scale from their character config. */
const BASE = { gravity: 0.11, impulse: 1.75, maxV: 2.3, drag: 0.985 };
const MINE_CHANCE = 1 / 8;
const EASY_OPENERS = 2;

type State = 'ready' | 'playing' | 'dying' | 'over';

export interface GameEvents {
  onStart(): void;
  onScore(score: number): void;
  onGameOver(score: number): void;
}

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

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

  private map: MapId = 'reef';
  private art!: AnimalArt;
  private phys = { gravity: 0, up: 0, down: 0, maxV: 0 };
  private y = 0;
  private vy = 0;
  private t = 0;
  private scroll = 0;
  private sinceSpawn = 0;
  private spacing = 0;
  private spawned = 0;
  private runSeed = 1;
  private score = 0;
  private dying = 0;
  private obstacles: Obstacle[] = [];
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

  start(animal: AnimalId, map: MapId): void {
    const cfg = getCharacterConfig(animal).physics;
    this.art = animalArt(animal);
    this.phys = {
      gravity: BASE.gravity * (cfg.gravity / SEAL_CONFIG.GRAVITY),
      up: BASE.impulse * (Math.abs(cfg.swimUpForce) / Math.abs(SEAL_CONFIG.SWIM_UP_FORCE)),
      down: BASE.impulse * (cfg.diveDownForce / SEAL_CONFIG.DIVE_DOWN_FORCE),
      maxV: BASE.maxV * (cfg.maxVelocityY / SEAL_CONFIG.MAX_VELOCITY),
    };
    this.map = map;
    this.y = Math.round(this.H * 0.4);
    this.vy = 0;
    this.scroll = 0;
    this.sinceSpawn = 0;
    this.spacing = 40;
    this.spawned = 0;
    this.score = 0;
    this.dying = 0;
    this.obstacles = [];
    this.runSeed = (Math.random() * 1e9) | 0;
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
  debugState(): { state: string; y: number; vy: number; h: number; hit: Rect; floor: number; score: number; obstacles: { x: number; w: number; rects: Rect[] }[] } {
    return {
      state: this.state, y: this.y, vy: this.vy, h: this.art.h, hit: this.art.hit, floor: this.floor, score: this.score,
      obstacles: this.obstacles.map((o) => ({ x: o.x, w: o.w, rects: o.rects(this.t) })),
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

  private get speed(): number {
    return Math.min(0.85, 0.5 + this.spawned * 0.008);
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

    this.vy = Math.max(-this.phys.maxV, Math.min(this.phys.maxV, (this.vy + this.phys.gravity) * BASE.drag));
    this.y += this.vy;
    if (this.y < -this.art.hit.y) { this.y = -this.art.hit.y; this.vy = 0; }

    const v = this.speed;
    this.scroll += v;
    this.sinceSpawn += v;
    if (this.sinceSpawn >= this.spacing) this.spawn();

    const me: Rect = { x: PLAYER_X + this.art.hit.x, y: this.y + this.art.hit.y, w: this.art.hit.w, h: this.art.hit.h };
    let hit = me.y + me.h >= this.floor;
    for (const o of this.obstacles) {
      o.x -= v;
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

  private spawn(): void {
    const n = this.spawned++;
    const seed = hash(this.runSeed + n * 977);
    const roll = (seed % 1000) / 1000;
    let kind: ObstacleKind = 'gap';
    if (n >= EASY_OPENERS) {
      const pick = ((seed >>> 10) % 1000) / 1000;
      if (roll < MINE_CHANCE) kind = 'mine';
      else if (pick < 0.5) kind = 'gap';
      else if (pick < 0.72) kind = 'feature';
      else kind = 'mover';
    }
    const gap = Math.max(34, 48 - n * 0.6) + Math.max(0, this.art.hit.h - 6);
    const margin = kind === 'gap' || kind === 'feature' ? gap / 2 + 10 : 24;
    const centre = margin + ((seed >>> 4) % Math.max(1, Math.round(this.floor - margin * 2)));
    const o = makeObstacle(this.map, kind, this.H, Math.round(centre - gap / 2), Math.round(centre + gap / 2), seed);
    o.x = this.W + 2;
    this.obstacles.push(o);
    this.sinceSpawn = 0;
    this.spacing = (kind === 'gap' || kind === 'feature' ? 62 : 50) + o.w / 2;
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
    const map = MAPS[this.map];
    const shake = this.state === 'dying' && this.dying > 38 ? (this.dying % 2 ? 1 : -1) : 0;
    c.setTransform(1, 0, 0, 1, shake, 0);
    map.background(c, this.W, this.H, this.scroll, this.t);
    for (const o of this.obstacles) o.draw(c, o.x, this.t);

    const fast = Math.abs(this.vy) > 0.8;
    const frame = this.state === 'dying' ? 1 : Math.floor(this.t * (fast ? 10 : 5)) % 2;
    const px = PLAYER_X;
    const py = Math.round(this.y);
    c.drawImage(this.art.frames[frame], px, py);

    if (map.dark) {
      c.drawImage(this.darkness(), Math.round(px + this.art.w / 2 - this.W), Math.round(py + this.art.h / 2 - this.H));
      map.glow?.(c, this.W, this.H, this.scroll, this.t);
      for (const o of this.obstacles) o.glow?.(c, o.x, this.t);
    }
    if (this.state === 'dying' && this.dying > 44) {
      c.fillStyle = 'rgba(255,255,255,.75)';
      c.fillRect(-2, 0, this.W + 4, this.H);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
}

/** A still strip showing every obstacle of a map, for reviewing the art. */
export function renderGallery(canvas: HTMLCanvasElement, map: MapId, lit: boolean): void {
  const H = 150;
  const kinds: ObstacleKind[] = ['gap', 'gap', 'feature', 'mover', 'mover', 'mine'];
  const W = 20 + kinds.length * 46;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const def = MAPS[map];
  def.background(c, W, H, 40, 1.2);
  const obstacles = kinds.map((kind, i) => {
    const o = makeObstacle(map, kind, H, 44 + (i % 2) * 8, 92 + (i % 2) * 8, hash(i * 31 + (map === 'deep' ? 7 : 3)) + i);
    o.x = 14 + i * 46;
    return o;
  });
  obstacles.forEach((o) => o.draw(c, o.x, 1.2));
  if (def.dark && !lit) drawDarkness(c, W, H, 60, 70);
  if (def.dark) {
    def.glow?.(c, W, H, 40, 1.2);
    obstacles.forEach((o) => o.glow?.(c, o.x, 1.2));
  }
}
