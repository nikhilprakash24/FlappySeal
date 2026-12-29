/**
 * Is there a way through an open-water cave at all?
 *
 * Obstacles there move the same way whatever the player does, so they are recorded once and every height and
 * speed the animal can reach is followed step by step, tapping or not. A way out is then played in the
 * untouched game. Heights are grouped to about a pixel, so "none" means none worth the name, not a proof.
 */

import { Game } from '../game';
import { touches, type HitRect } from '../hitbox';
import { LEVELS } from '../levels';

/** The parts of the game the search moves by hand. */
interface Inside {
  y: number; vy: number; px: number; floor: number; state: string; warp: number; mercy: number; lives: number; t: number; inCurrent: number; upWaiting: boolean;
  doors: unknown[]; treasure: { bricks: unknown[] }; run: { taps: unknown[] }; dive: { at: number; wait: number };
  theme: { ceiling: number }; art: { w: number; hit: HitRect }; obstacles: { x: number; w: number; piece?: string; rects(t: number): HitRect[] }[];
  start: Game['start']; tap: Game['tap']; step(): void; press(dir: 'up' | 'down'): void; swim(push: number): void; solid(): HitRect[];
}
interface Point { y: number; vy: number; at: number; wait: number; up: boolean; from: Point | null; tap: number }

const none = (): void => { /* nothing to show */ };
const WIDEST = 1500;

export function wayThrough(map: string, animal: string, difficulty: string, seed: number, steps: number): 'played' | 'found' | { stuck: number; at: string } {
  if (LEVELS.maps[map].tunnel) throw new Error('open-water maps only');
  const make = (): Inside => {
    const g = new Game(document.createElement('canvas'), 170, { onStart: none, onScore: none, onCoins: none, onLives: none, onGameOver: none }) as unknown as Inside;
    g.start(animal, map, difficulty, seed, false);
    g.tap('up');
    return g;
  };
  const w = make();
  const first: Point = { y: w.y, vy: w.vy, at: -1, wait: 0, up: false, from: null, tap: -1 };
  const world = Array.from({ length: steps }, () => {
    Object.assign(w, { mercy: 9999, lives: 99, doors: [], y: 60, vy: 0 });
    w.treasure.bricks = [];
    w.step();
    return { push: w.inCurrent, obstacles: w.obstacles.map((o) => ({ x: o.x, w: o.w, name: o.piece ?? '', rects: o.rects(w.t).map((r) => ({ ...r })) })) };
  });
  const g = make();
  const top = g.theme.ceiling - g.art.hit.y;
  let front = [first];
  for (let i = 0; i < steps; i++) {
    const next = new Map<string, Point>();
    const near = world[i].obstacles.filter((o) => o.x <= g.px + g.art.w && o.x + o.w >= g.px);
    for (const from of front) for (const tap of i ? [-1, 1, 0] : [-1]) {
      Object.assign(g, { y: from.y, vy: from.vy, upWaiting: from.up, state: 'playing', warp: 0 });
      g.dive.at = from.at;
      g.dive.wait = from.wait;
      g.run.taps = [];
      if (tap >= 0) g.press(tap ? 'up' : 'down');
      g.swim(world[i].push);
      if (g.y < top) { g.y = top; g.vy = Math.max(0, g.vy); }
      const me = g.solid();
      if (me.some((b) => b.y + b.h >= g.floor) || near.some((o) => touches(me, o.x, o.rects))) continue;
      const key = `${Math.round(g.y)},${Math.round(g.vy * 3)},${g.dive.at},${g.dive.wait > 0}`;
      if (!next.has(key)) next.set(key, { y: g.y, vy: g.vy, at: g.dive.at, wait: g.dive.wait, up: g.upWaiting, from, tap });
    }
    if (!next.size) return { stuck: +(i / 60).toFixed(1), at: near[0]?.name ?? 'seabed' };
    front = [...next.values()];
    if (front.length > WIDEST) { const every = front.length / WIDEST; front = Array.from({ length: WIDEST }, (_, n) => front[Math.floor(n * every)]); }
  }
  for (let n = 0; n < front.length; n += Math.max(1, Math.floor(front.length / 40))) {
    const taps: number[] = [];
    for (let p: Point | null = front[n]; p; p = p.from) taps.unshift(p.tap);
    const real = make();
    let i = 0;
    for (; i < steps && real.state === 'playing'; i++) { if (taps[i + 1] >= 0) real.tap(taps[i + 1] ? 'up' : 'down'); real.step(); }
    if (real.state === 'playing') return 'played';
  }
  return 'found';
}
