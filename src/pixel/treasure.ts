/**
 * Bonuses laid over a level: doubloons, bricks to bump, and portals (pipes) to other areas.
 *
 * They have their own random numbers, so adding or removing them never moves an obstacle. They sit
 * inside the clear corridor, never hurt, and can always be ignored. No drawing in here.
 * Positions are world x: pixels from the start of the current area. docs/BONUSES.md explains the numbers.
 */

import { LEVELS, type MapConfig, type PortalConfig, type Range, type TreasureConfig } from './levels';
import type { Rect } from './draw';

export interface Doubloon { x: number; y: number; /** Set while it flies out of a brick. */ fly?: { x0: number; y0: number; x1: number; y1: number; step: number } }
export interface Brick { x: number; y: number; hit: boolean; shake: number; lane: number; /** A popped doubloon may not land beyond this. */ limit: number }
export interface Door { x: number; y: number; /** 1 stands on the floor, -1 hangs from the roof. */ side: 1 | -1; area: string; lane: number; used: boolean }

/**
 * Where the next portal goes, given the ones before it. It uses its own fixed scramble of the seed,
 * so portals never disturb the draws that shape the tunnel.
 */
export function nextDoor(p: PortalConfig | undefined, seed: number, before: Door[]): { at: number; area: string; side: 1 | -1 } | null {
  if (!p?.areas.length) return null;
  const roll = (n: number): number => {
    let x = Math.imul((seed ^ (before.length * 977 + n * 131 + 1)) >>> 0, 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
  };
  const last = before[before.length - 1];
  const [lo, hi] = last ? p.every : p.first;
  const choice = p.areas.length > 1 ? p.areas.filter((a) => a !== last?.area) : p.areas;
  return { at: (last?.x ?? 0) + lo + (hi - lo) * roll(1), area: choice[Math.floor(roll(2) * choice.length)], side: roll(3) < 0.5 ? 1 : -1 };
}

export const BRICK_W = 10;
export const BRICK_H = 9;
const FLY_STEPS = 32;

/** What the treasure layer needs to know about a finished stretch of tunnel. */
export interface Stretch { lane: number[]; corridorAt(x: number): number; doors: Door[]; hatches: { x: number; w: number }[] }

export const mouthOf = (d: Door): Rect => ({ x: d.x, y: d.y - 9, w: 5, h: 18 });
export const brickBox = (b: Brick): Rect => ({ x: b.x, y: b.y, w: BRICK_W, h: BRICK_H });

/** The shared numbers with a map's or area's own on top. */
export function treasureOf(map: MapConfig): TreasureConfig {
  const base = LEVELS.treasure;
  return { doubloon: { ...base.doubloon, ...map.treasure?.doubloon }, brick: { ...base.brick, ...map.treasure?.brick } };
}

export class Treasure {
  doubloons: Doubloon[] = [];
  bricks: Brick[] = [];
  readonly cfg: TreasureConfig;
  private nextDoubloon: number;
  private nextBrick: number;

  constructor(map: MapConfig, private rnd: () => number, start: number) {
    this.cfg = treasureOf(map);
    this.nextDoubloon = start + this.gap(this.cfg.doubloon.every) * (0.4 + 0.6 * rnd());
    this.nextBrick = start + this.gap(this.cfg.brick.every) * (0.4 + 0.6 * rnd());
  }

  private range(r: Range): number { return r[0] + (r[1] - r[0]) * this.rnd(); }
  /** Pixels to the next one; `every` of 0 turns the thing off. */
  private gap(every: Range): number { return every[1] > 0 ? Math.max(30, this.range(every)) : Infinity; }

  private putDoubloon(x: number, lane: number, room: number): void {
    const off = this.range(this.cfg.doubloon.risk) * Math.max(0, room / 2 - 6) * (this.rnd() < 0.5 ? -1 : 1);
    const byBricks = this.bricks.some((b) => x > b.x - 12 && x < b.x + BRICK_W + 12);
    this.doubloons.push({ x, y: lane + (byBricks ? Math.abs(off) : off) });      // bricks hang above the path, so go below
  }

  private putBricks(x: number, laneAt: (x: number) => number, room: number, limit: number, most = 9): number {
    const n = Math.max(1, Math.min(most, Math.round(this.range(this.cfg.brick.row))));
    // one level row along the top of the corridor, low enough to bump with a single stroke
    let top = -Infinity;
    for (let i = 0; i <= n * BRICK_W; i += 5) top = Math.max(top, laneAt(x + i) - room / 2 + 1);
    for (let i = 0; i < n; i++) this.bricks.push({ x: x + i * BRICK_W, y: Math.round(top), hit: false, shake: 0, lane: laneAt(x + i * BRICK_W), limit });
    for (const d of this.doubloons) if (!d.fly && d.x > x - 12 && d.x < x + n * BRICK_W + 12) d.y = laneAt(d.x) + Math.abs(d.y - laneAt(d.x));
    return n * BRICK_W;
  }

  /** Tunnel maps: fills everything built so far. */
  fill(t: Stretch): void {
    const until = t.lane.length - 70;
    const busy = (x: number): boolean => t.doors.some((d) => x > d.x - 60 && x < d.x + 50) || t.hatches.some((h) => x > h.x - 45 && x < h.x + h.w + 20);
    while (this.nextDoubloon < until) {
      const x = Math.floor(this.nextDoubloon);
      if (busy(x)) { this.nextDoubloon += 40; continue; }
      this.putDoubloon(x, t.lane[x], t.corridorAt(x));
      this.nextDoubloon += this.gap(this.cfg.doubloon.every);
    }
    while (this.nextBrick < until) {
      const x = Math.floor(this.nextBrick);
      if (busy(x) || busy(x + 30)) { this.nextBrick += 40; continue; }
      const w = this.putBricks(x, (at) => t.lane[Math.floor(at)], t.corridorAt(x), Infinity);
      this.nextBrick += w + this.gap(this.cfg.brick.every);
    }
  }

  /** Open-water maps: offers the clear water between one obstacle and the next. */
  offer(from: number, to: number, lane: number, room: number): void {
    if (to - from < BRICK_W + 4) return;
    if (this.nextDoubloon < to) {
      this.putDoubloon(Math.max(from + 4, Math.min(to - 4, this.nextDoubloon)), lane, room);
      this.nextDoubloon = to + this.gap(this.cfg.doubloon.every);
    } else if (this.nextBrick < to) {
      this.putBricks(from, () => lane, room, to, Math.floor((to - from) / BRICK_W));
      this.nextBrick = to + this.gap(this.cfg.brick.every);
    }
  }

  /** Moves what moves and drops what has scrolled away. */
  step(left: number): void {
    for (const d of this.doubloons) {
      const f = d.fly;
      if (!f) continue;
      const u = Math.min(1, ++f.step / FLY_STEPS);
      d.x = f.x0 + (f.x1 - f.x0) * u;
      d.y = f.y0 + (f.y1 - f.y0) * u - 14 * Math.sin(Math.PI * u);
      if (u >= 1) delete d.fly;
    }
    for (const b of this.bricks) if (b.shake > 0) b.shake--;
    this.doubloons = this.doubloons.filter((d) => d.x > left - 8);
    this.bricks = this.bricks.filter((b) => b.x > left - BRICK_W - 4);
  }

  /** Marks a brick as bumped. Returns true when a doubloon popped out of it. */
  bump(b: Brick, laneAt: (x: number) => number): boolean {
    b.hit = true;
    b.shake = 10;
    if (this.rnd() >= this.cfg.brick.popChance) return false;
    const x1 = Math.min(b.x + this.cfg.brick.ahead, Math.max(b.x + 20, b.limit));
    this.doubloons.push({ x: b.x + 5, y: b.y, fly: { x0: b.x + 5, y0: b.y - 2, x1, y1: laneAt(x1), step: 0 } });
    return true;
  }
}
