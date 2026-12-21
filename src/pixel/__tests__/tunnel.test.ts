import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../game';
import { difficultyIds, LEVELS, mapIds } from '../levels';
import { firstBlockedColumn, TunnelGen, type Solid } from '../tunnel';

/** Stand-in obstacles, so the generator can be tested without drawing anything. */
const stub = (mapId: string, diffId: string, seed: number, climb = 0.875, hitH = 7): TunnelGen<Solid & { y: number; gap?: [number, number] }> => {
  const map = LEVELS.maps[mapId];
  return new TunnelGen({
    map, diff: LEVELS.difficulties[diffId], rnd: mulberry32(seed), hitH, climb,
    layoutOf: (p) => (['coralRock', 'tubeCoral', 'wreck', 'vent', 'ribs', 'iceGap', 'ruins', 'sardineSchool'].includes(p) ? 'gap' : 'float'),
    make: (ask) => ask.gapBottom > ask.gapTop && ask.gapTop > 0 && ask.piece !== 'x'
      && ['coralRock', 'vent'].includes(ask.piece)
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

  it('is repeatable from its seed', () => {
    const a = stub(tunnelMaps[0], 'normal', 42); a.ensure(4000);
    const b = stub(tunnelMaps[0], 'normal', 42); b.ensure(4000);
    expect(a.ceil).toEqual(b.ceil);
    expect(a.spawns.map((s) => [s.x, s.piece])).toEqual(b.spawns.map((s) => [s.x, s.piece]));
  });
});
