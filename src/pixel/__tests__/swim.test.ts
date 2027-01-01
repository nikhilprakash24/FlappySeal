import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { botStep, Game, makeTunnel, mapFor } from '../game';
import { LEVELS, mapIds, mergeLevels, SHIPPED_LEVELS, type Style } from '../levels';
import { firstBlockedColumn } from '../tunnel';

const make = (map: string, animal: string, seed: number, style: Style, dive = 0): Game => {
  const g = new Game(document.createElement('canvas'), LEVELS.maps[map].tunnel ? 240 : 150, quiet);
  g.start(animal, map, 'easy', seed, false, undefined, dive, style);
  return g;
};
const tunnels = mapIds().filter((id) => LEVELS.maps[id].tunnel);
const inputs = (map: string, animal: string, style: Style): { up: number; down: number; steps: number; rides: number } => {
  const g = make(map, animal, 11, style);
  const n = { up: 0, down: 0, steps: 0, rides: 0 };
  const tap = g.tap.bind(g);
  g.tap = (d) => { if (d === 'up') n.up++; else n.down++; tap(d); };
  while (n.steps < 3000 && g.debugState().state !== 'over') { botStep(g); g.step(); n.steps++; }
  n.rides = g.tally().rides;
  return n;
};

describe('swim mode', () => {
  it('with nothing pressed the animal drifts up slowly; in arcade it falls', () => {
    const drift = (style: Style): number => {
      const g = make('cave', 'seal', 3, style);
      g.tap('up'); g.release();
      for (let i = 0; i < 45; i++) g.step();
      const y = g.debugState().y;
      for (let i = 0; i < 15; i++) g.step();
      return g.debugState().y - y;
    };
    expect(drift('swim')).toBeLessThan(0);
    expect(drift('swim')).toBeGreaterThan(-6);
    expect(drift('arcade')).toBeGreaterThan(6);
  });

  it('every dive takes the animal down, and a tap levels it off', () => {
    for (const animal of playableIds()) for (const dive of [0, 1]) {
      const g = make('cave', animal, 3, 'swim', dive);
      g.tap('up'); g.release();
      for (let i = 0; i < 6; i++) g.step();
      g.tap('down');
      let s = g.debugState();
      const top = s.y;
      while (s.locked || s.y < top + 5) { g.step(); s = g.debugState(); if (!s.diving) break; }
      expect(s.y, `${animal} ${dive}`).toBeGreaterThan(top + 4);
      g.tap('up'); g.release();
      const at = g.debugState().y;
      for (let i = 0; i < 6; i++) g.step();
      expect(Math.abs(g.debugState().y - at), animal).toBeLessThan(6);
    }
  });

  it('needs fewer taps and more dives than arcade, for every animal', () => {
    for (const animal of playableIds()) {
      const sum = (style: Style): { taps: number; dives: number } => ['cave', 'kelp', 'moon'].map((m) => inputs(m, animal, style))
        .reduce((a, n) => ({ taps: a.taps + ((n.up + n.down) / n.steps) * 1000, dives: a.dives + n.down / (n.up + n.down) }), { taps: 0, dives: 0 });
      const swim = sum('swim');
      const arcade = sum('arcade');
      expect(swim.taps, animal).toBeLessThan(arcade.taps);
      expect(swim.dives, animal).toBeGreaterThan(arcade.dives);
    }
  }, 60000);

  it('takes less than a third of the presses arcade does', () => {
    const rate = (style: Style): number => ['cave', 'kelp', 'moon'].reduce((sum, m) => { const n = inputs(m, 'seal', style); return sum + (n.up + n.down) / n.steps; }, 0);
    expect(rate('swim')).toBeLessThan(rate('arcade') / 3);
  }, 60000);

  it('always moves forward: a steady glide with nothing pressed, faster after a stroke and in a dive', () => {
    const run = (press: ((g: Game) => void) | null): number[] => {
      const g = make('cave', 'seal', 3, 'swim');
      g.tap('up'); g.release();
      for (let i = 0; i < 90; i++) g.step();                             // any push from the start has worn off
      press?.(g);
      const moved: number[] = [];
      for (let i = 0; i < 20; i++) { const x = g.debugState().distance; g.step(); moved.push(g.debugState().distance - x); }
      return moved;
    };
    const sum = (n: number[]): number => n.reduce((a, b) => a + b, 0);
    const idle = run(null);
    expect(Math.min(...idle)).toBeGreaterThan(0.3);
    expect(sum(run((g) => g.tap('up')))).toBeGreaterThan(sum(idle) * 1.1);
    expect(sum(run((g) => g.tap('down')))).toBeGreaterThan(sum(idle) * 1.2);
  });

  it('holding either side keeps going, and letting go soon stops it', () => {
    for (const dir of ['up', 'down'] as const) {
      const g = make('moon', 'seal', 3, 'swim');
      g.tap('up'); g.release();
      for (let i = 0; i < 30; i++) g.step();
      const y0 = g.debugState().y;
      g.tap(dir);
      for (let i = 0; i < 28; i++) g.step();
      const y1 = g.debugState().y;
      expect(Math.abs(y1 - y0), dir).toBeGreaterThan(18);
      expect(Math.sign(y1 - y0)).toBe(dir === 'up' ? -1 : 1);
      g.release(dir);
      for (let i = 0; i < 20; i++) g.step();
      expect(Math.abs(g.debugState().y - y1), dir).toBeLessThan(8);
    }
  });

  it('its extra tunnel stretches keep a safe path open', () => {
    for (const map of tunnels) for (const diff of Object.values(LEVELS.difficulties)) for (let seed = 1; seed <= 6; seed++) {
      const gen = makeTunnel(mapFor(LEVELS.maps[map], 'swim'), diff, 'sealion', seed);
      gen.ensure(8000);
      expect(firstBlockedColumn(gen.ceil, gen.floor, (x) => gen.slopeAt(x) + 1e-9, (x) => gen.corridorAt(x), gen.lane[0]), `${map} ${seed}`).toBe(-1);
    }
  }, 60000);
});

describe('currents', () => {
  it('every map has rising and sinking currents, and they can all be ridden', () => {
    for (const id of mapIds()) {
      const m = LEVELS.maps[id];
      const flows = m.tunnel?.moves.flatMap((mv) => (mv.flow ? [mv.flow] : []));
      if (flows) { expect(flows.some((f) => f[0] < 0), id).toBe(true); expect(flows.some((f) => f[1] > 0), id).toBe(true); }
      else { expect(m.currents.chance, id).toBeGreaterThan(0); expect(m.currents.upChance, id).toBeLessThan(1); }
    }
    for (const style of ['arcade', 'swim'] as Style[]) {
      // a player who dives on entering a sinking current gets the ride, its points, and extra speed
      const g = make('moon', 'seal', 1, style);
      let ridden = false;
      for (let i = 0; i < 6000 && !ridden; i++) {
        const s = g.debugState();
        if (s.push > 0 && !s.diving && s.floor - s.y > 30) g.tap('down'); else if (!(s.diving && s.push > 0)) botStep(g);
        const before = g.debugState();
        g.step();
        const after = g.debugState();
        if (after.haul.rides) { ridden = true; expect(after.score - before.score).toBeGreaterThanOrEqual(LEVELS.ride.points); }
      }
      expect(ridden, style).toBe(true);
    }
  }, 60000);

  it('a current with a direction always runs the way its tunnel goes', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const gen = makeTunnel(mapFor(LEVELS.maps.cave, 'swim'), LEVELS.difficulties.normal, 'seal', seed);
      gen.ensure(9000);
      expect(gen.flows.length).toBeGreaterThan(3);
      for (const f of gen.flows) {
        const mid = (x: number): number => (gen.ceil[x] + gen.floor[x]) / 2;
        const went = mid(f.x + f.w - 1) - mid(f.x);
        if (Math.abs(went) > 15) expect(Math.sign(went)).toBe(Math.sign(f.force));
      }
    }
  });

  it('a saved tuning file from before swim mode still loads', () => {
    const old = JSON.parse(JSON.stringify(SHIPPED_LEVELS)) as Record<string, unknown>;
    delete old.swim; delete old.ride;
    const merged = mergeLevels(SHIPPED_LEVELS, old as never);
    expect(merged.swim).toEqual(SHIPPED_LEVELS.swim);
    expect(merged.ride).toEqual(SHIPPED_LEVELS.ride);
  });
});
