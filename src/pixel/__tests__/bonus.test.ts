import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { botStep, Game, makeTunnel, mulberry32 } from '../game';
import { LEVELS, difficultyIds, levelProblems, mapIds } from '../levels';
import { PIECES, THEMES } from '../art';
import { Treasure } from '../treasure';

const make = (map: string, animal = 'seal', seed = 1, diff = 'easy'): Game => {
  const g = new Game(document.createElement('canvas'), LEVELS.maps[map].tunnel ? 240 : 150, quiet);
  g.start(animal, map, diff, seed, false);
  return g;
};
const tunnels = mapIds().filter((id) => LEVELS.maps[id].tunnel);

describe('portals, bricks and doubloons', () => {
  it('portals keep coming for the whole run, vary, and never repeat an area back to back', () => {
    expect(levelProblems(Object.keys(PIECES), Object.keys(THEMES))).toEqual([]);
    for (const id of mapIds()) {
      const m = LEVELS.maps[id];
      expect(m.portals!.areas.length).toBeGreaterThanOrEqual(3);
      for (const a of m.portals!.areas) expect(LEVELS.grottoes[a].theme).not.toBe(m.theme);
    }
    const orders = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      const gen = makeTunnel(LEVELS.maps.cave, LEVELS.difficulties.normal, 'seal', seed);
      gen.ensure(20000);
      const areas = gen.doors.map((d) => d.area);
      expect(areas.length).toBeGreaterThan(10);
      expect(new Set(areas).size).toBeGreaterThan(3);
      areas.forEach((a, i) => { if (i) expect(a).not.toBe(areas[i - 1]); });
      orders.add(areas.slice(0, 4).join());
    }
    expect(orders.size).toBeGreaterThan(6);
  });

  it('tunnel portals stand clear of rock, off the safe path, and appear when they should', () => {
    for (const id of tunnels) for (const animal of ['otter', 'seal', 'walrus']) for (const d of difficultyIds()) for (let seed = 1; seed <= 6; seed++) {
      const gen = makeTunnel(LEVELS.maps[id], LEVELS.difficulties[d], animal, seed);
      gen.ensure(6000);
      expect(gen.doors.length).toBeGreaterThan(2);
      const { first, every } = LEVELS.maps[id].portals!;
      gen.doors.forEach((door, i) => {
        const since = door.x - (i ? gen.doors[i - 1].x : 0);
        expect(since).toBeGreaterThan(i ? every[0] : first[0]);
        expect(since).toBeLessThan((i ? every[1] : first[1]) + 700);
        for (let x = door.x; x < door.x + 6; x++) { expect(gen.ceil[x]).toBeLessThanOrEqual(door.y - 12); expect(gen.floor[x]).toBeGreaterThanOrEqual(door.y + 12); }
        expect(Math.abs(door.y - gen.lane[door.x])).toBeGreaterThan(9 + 3);      // the mouth never sits across the safe path
      });
    }
  }, 60000);

  it('doubloons and bricks stay in open water, clear of rock and obstacles', () => {
    for (const id of tunnels) for (let seed = 1; seed <= 8; seed++) {
      const gen = makeTunnel(LEVELS.maps[id], LEVELS.difficulties.hard, 'otter', seed);
      gen.ensure(9000);
      const tr = new Treasure(LEVELS.maps[id], mulberry32(seed), 130);
      tr.fill(gen);
      expect(tr.doubloons.length).toBeGreaterThan(3);
      expect(tr.bricks.length).toBeGreaterThan(8);
      const spots = [...tr.doubloons.map((p) => ({ x: p.x, y0: p.y - 3, y1: p.y + 3 })), ...tr.bricks.map((b) => ({ x: b.x + 5, y0: b.y, y1: b.y + 9 }))];
      for (const p of spots) {
        const x = Math.floor(p.x);
        expect(p.y0).toBeGreaterThanOrEqual(gen.ceil[x]);
        expect(p.y1).toBeLessThanOrEqual(gen.floor[x]);
        for (const s of gen.spawns) if (!s.obstacle.lead && Math.abs(s.x - p.x) < 60 && !['narwhal', 'barracuda', 'sardineSchool', 'angelfish'].includes(s.piece)) {
          for (const r of s.obstacle.rects(1)) expect(p.x > s.x + r.x && p.x < s.x + r.x + r.w && p.y1 > r.y && p.y0 < r.y + r.h, `${id} ${s.piece}`).toBe(false);
        }
      }
    }
  }, 60000);

  it('an animal goes through a portal on every map, loses nothing inside, and comes back where it left', () => {
    const failed: string[] = [];
    for (const map of mapIds()) for (const animal of playableIds()) {
      let back = false;
      for (let seed = 1; seed <= 40 && !back; seed++) {
        const g = make(map, animal, seed);
        let left = -1;
        let lives = 0;
        let last = 0;
        for (let i = 0; i < 60 * 60 && !back; i++) {
          const before = g.debugState();
          botStep(g); g.step(); if (i % 60 === 0) g.render();
          const s = g.debugState();
          if (s.state === 'over') break;
          expect(s.score).toBeGreaterThanOrEqual(last); last = s.score;
          if (!before.inGrotto && s.inGrotto && s.haul.portals === 1 && left < 0) { left = before.distance; lives = s.lives; }
          if (left >= 0 && s.inGrotto && s.haul.portals === 1) expect(s.lives).toBe(lives);
          if (left >= 0 && before.inGrotto && !s.inGrotto) { expect(s.distance).toBeCloseTo(left, 3); expect(s.lives).toBe(lives); back = true; }
        }
      }
      if (!back) failed.push(`${animal} on ${map}`);
    }
    expect(failed).toEqual([]);
  }, 120000);

  it('a brick pays once, and a popped doubloon lands in front where it can be caught', () => {
    const cfg = LEVELS.treasure.brick;
    const chance = cfg.popChance;
    for (const pop of [0, 1]) {
      cfg.popChance = pop;
      const tr = new Treasure(LEVELS.maps.cave, mulberry32(3), 0);
      const b = { x: 100, y: 50, hit: false, shake: 0, lane: 70, limit: Infinity };
      tr.bricks.push(b);
      expect(tr.bump(b, () => 70)).toBe(pop === 1);
      expect(b.hit).toBe(true);
      for (let i = 0; i < 60; i++) tr.step(0);
      expect(tr.doubloons.map((d) => [d.x, d.y])).toEqual(pop ? [[100 + cfg.ahead, 70]] : []);
    }
    cfg.popChance = chance;
  });

  it('bonuses add to the score, and turning them off leaves the obstacles alone', () => {
    const g = make('kelp', 'seal', 2);
    for (let i = 0; i < 9000; i++) { botStep(g); g.step(); }
    const s = g.debugState();
    expect(s.haul.bricks).toBeGreaterThan(0);
    expect(s.haul.doubloons).toBeGreaterThan(0);
    const run = (): string => { const t = makeTunnel(LEVELS.maps.cave, LEVELS.difficulties.normal, 'seal', 9); t.ensure(5000); return JSON.stringify([t.ceil, t.spawns.map((p) => [p.x, p.piece])]); };
    const saved = LEVELS.treasure;
    const a = run();
    LEVELS.treasure = { doubloon: { ...saved.doubloon, every: [0, 0] }, brick: { ...saved.brick, every: [0, 0] } };
    expect(run()).toBe(a);
    const off = new Treasure(LEVELS.maps.cave, mulberry32(1), 0);
    const t = makeTunnel(LEVELS.maps.cave, LEVELS.difficulties.normal, 'seal', 9); t.ensure(5000); off.fill(t);
    LEVELS.treasure = saved;
    expect(off.doubloons.length + off.bricks.length).toBe(0);
  });

  it('a portal can bring the animal out further on when `forward` is set', () => {
    const p = LEVELS.maps.cave.portals!;
    const saved = p.forward;
    p.forward = [300, 300];
    let checked = false;
    for (let seed = 1; seed < 20 && !checked; seed++) {
      const g = make('cave', 'seal', seed);
      let left = 0;
      for (let i = 0; i < 5000 && !checked; i++) {
        const b = g.debugState(); botStep(g); g.step(); const s = g.debugState();
        if (!b.inGrotto && s.inGrotto && s.haul.portals) left = b.distance;
        if (left && b.inGrotto && !s.inGrotto) { expect(s.distance).toBeCloseTo(left + 300, 3); for (let k = 0; k < 90; k++) { botStep(g); g.step(); } expect(g.debugState().state).toBe('playing'); checked = true; }
      }
    }
    p.forward = saved;
    expect(checked).toBe(true);
  });
});
