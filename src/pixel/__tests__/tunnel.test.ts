import { describe, expect, it } from 'vitest';
import './headless';
import { PIECES } from '../art';
import { playableIds } from '../animals';
import { makeTunnel, mulberry32 } from '../game';
import { difficultyIds, LEVELS, mapIds } from '../levels';
import { firstBlockedColumn, TunnelGen, type Solid } from '../tunnel';

/** Stand-in obstacles, so the generator can be tested without drawing anything. */
const stub = (mapId: string, diffId: string, seed: number, climb = 0.875, hitH = 7): TunnelGen<Solid & { y: number; gap?: [number, number] }> => {
  const map = LEVELS.maps[mapId];
  return new TunnelGen({
    map, diff: LEVELS.difficulties[diffId], rnd: mulberry32(seed), hitH, climb,
    layoutOf: (p) => PIECES[p].layout,
    make: (ask) => PIECES[ask.piece].layout === 'gap'
      ? { w: 34, y: ask.y, gap: [ask.gapTop, ask.gapBottom], rects: () => [{ x: 8, y: 0, w: 18, h: ask.gapTop }, { x: 8, y: ask.gapBottom, w: 18, h: 400 }] }
      : { w: 20, y: ask.y, rects: (t) => [{ x: 2, y: ask.y - 8 + Math.sin(t * 1.5) * 10, w: 16, h: 16 }] },
  });
};

const tunnelMaps = mapIds().filter((id) => LEVELS.maps[id].tunnel);

describe('tunnel generator', () => {
  it('has at least one tunnel map', () => expect(tunnelMaps.length).toBeGreaterThan(0));

  it('always leaves a path the animal can follow (walls only), on every map and difficulty', () => {
    for (const id of tunnelMaps) for (const d of difficultyIds()) for (let seed = 1; seed <= 60; seed++) {
      const g = stub(id, d, seed);
      g.ensure(9000);
      const blocked = firstBlockedColumn(g.ceil, g.floor, (x) => g.slopeAt(x) + 1e-9, (x) => g.corridorAt(x), g.lane[0]);
      expect(blocked, `${id} ${d} seed ${seed}`).toBe(-1);
    }
  }, 60000);

  it('keeps the lane inside the rock with the full corridor, and never steeper than allowed', () => {
    const bad: string[] = [];
    for (const id of tunnelMaps) for (let seed = 1; seed <= 60; seed++) {
      const g = stub(id, 'hard', seed);
      g.ensure(9000);
      for (let x = 1; x < g.lane.length; x++) {
        const half = g.corridorAt(x) / 2;
        if (g.lane[x] - half < g.ceil[x] || g.lane[x] + half > g.floor[x] || Math.abs(g.lane[x] - g.lane[x - 1]) > g.slopeAt(x - 1) + 1e-9) bad.push(`${id} seed ${seed} column ${x}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 60000);

  it('never puts an obstacle in the corridor around the lane', () => {
    const bad: string[] = [];
    let placed = 0;
    let skipped = 0;
    for (const id of tunnelMaps) for (let seed = 1; seed <= 60; seed++) {
      const g = stub(id, 'normal', seed);
      g.ensure(9000);
      placed += g.n; skipped += g.skipped;
      for (const s of g.spawns) {
        for (let t = 0; t < 8; t += 0.25) for (const r of s.obstacle.rects(t)) {
          for (let x = Math.floor(s.x + r.x); x < s.x + r.x + r.w; x++) {
            const half = g.corridorAt(x) / 2;
            if (!(r.y + r.h <= g.lane[x] - half + 1e-6 || r.y >= g.lane[x] + half - 1e-6)) bad.push(`${id} seed ${seed} ${s.piece} at ${s.x}`);
          }
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(placed).toBeGreaterThan(1000);
    expect(skipped / (placed + skipped)).toBeLessThan(0.25);
  }, 60000);

  it('keeps the real obstacles out of the corridor too, for every playable animal', () => {
    const bad = new Set<string>();
    let checked = 0;
    for (const id of tunnelMaps) for (const animal of playableIds()) for (let seed = 1; seed <= 6; seed++) {
      const g = makeTunnel(LEVELS.maps[id], LEVELS.difficulties.normal, animal, seed);
      g.ensure(7000);
      for (const s of g.spawns) {
        if (s.piece === 'fallingIcicle' || s.obstacle.update) continue;      // these leave where they were placed; play covers them
        checked++;
        for (let t = 0; t < 8; t += 0.4) for (const r of s.obstacle.rects(t)) {
          for (let x = Math.floor(s.x + r.x); x < s.x + r.x + r.w; x++) {
            const half = g.corridorAt(x) / 2;
            if (!(r.y + r.h <= g.lane[x] - half + 1 || r.y >= g.lane[x] + half - 1)) bad.add(`${id} ${animal} ${s.piece}`);
          }
        }
      }
    }
    expect([...bad]).toEqual([]);
    expect(checked).toBeGreaterThan(5000);
  }, 60000);

  it('sets every hatch in level floor, wide enough to hit, with the safe path close above it', () => {
    let hatches = 0;
    for (const id of tunnelMaps.filter((m) => LEVELS.maps[m].grotto)) for (let seed = 1; seed <= 30; seed++) {
      const g = stub(id, 'normal', seed);
      g.ensure(9000);
      for (const h of g.hatches) {
        hatches++;
        for (let x = h.x; x < h.x + h.w; x++) {
          expect(g.floor[x]).toBe(g.floor[h.x]);
          expect(g.floor[x] - g.lane[x], `${id} seed ${seed} at ${x}`).toBeLessThan(g.corridorAt(x) / 2 + 26);
        }
        expect(g.spawns.some((s) => s.x + 40 > h.x && s.x < h.x + h.w)).toBe(false);
      }
    }
    expect(hatches).toBeGreaterThan(200);
  });

  it('is repeatable from its seed', () => {
    const a = stub(tunnelMaps[0], 'normal', 42); a.ensure(4000);
    const b = stub(tunnelMaps[0], 'normal', 42); b.ensure(4000);
    expect(a.ceil).toEqual(b.ceil);
    expect(a.spawns.map((s) => [s.x, s.piece])).toEqual(b.spawns.map((s) => [s.x, s.piece]));
  });
});

describe('tunnel pacing and random streams', () => {
  it('rests regularly, never repeats a move back to back, and never puts two peaks together', () => {
    const bad: string[] = [];
    for (const id of tunnelMaps) for (let seed = 1; seed <= 30; seed++) {
      const g = stub(id, 'normal', seed);
      g.ensure(12000);
      const pc = LEVELS.maps[id].tunnel!.pacing;
      if (!pc) continue;
      const moves = LEVELS.maps[id].tunnel!.moves;
      const demand = (name: string): number => { const m = moves.find((e) => e.move === name); return m ? g.demandOf(m) : 0; };
      let lastRest = 0;
      for (let i = 1; i < g.log.length; i++) {
        const a = g.log[i - 1];
        const b = g.log[i];
        if (b.move === 'rest') { if (b.x - lastRest > pc.restEvery + 700) bad.push(`${id} ${seed}: no rest for ${b.x - lastRest} px`); lastRest = b.x; }
        if (['rest', 'portal', 'start'].includes(a.move) || ['rest', 'portal'].includes(b.move)) continue;
        if (a.move === b.move && moves.filter((m) => m.weight > 0 && (m.fromDistance ?? 0) <= b.x).length > 1) bad.push(`${id} ${seed}: ${a.move} twice at ${b.x}`);
        if (demand(a.move) >= 2 && demand(b.move) >= 2) bad.push(`${id} ${seed}: peaks ${a.move} then ${b.move} at ${b.x}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 60000);

  it('changing coins leaves the rock and the obstacles exactly where they were', () => {
    const id = tunnelMaps[0];
    const before = stub(id, 'normal', 7); before.ensure(6000);
    const coins = LEVELS.maps[id].coins;
    const kept = { ...coins };
    coins.chance = Math.min(1, coins.chance + 0.4); coins.count = [6, 9];
    const after = stub(id, 'normal', 7); after.ensure(6000);
    Object.assign(coins, kept);
    expect(after.ceil).toEqual(before.ceil);
    expect(after.floor).toEqual(before.floor);
    expect(after.spawns.map((s) => [s.x, s.piece])).toEqual(before.spawns.map((s) => [s.x, s.piece]));
    expect(after.coins.length).not.toBe(before.coins.length);
  });
});
