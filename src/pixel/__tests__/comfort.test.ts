import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { botStep, Game, livesFor } from '../game';
import { LEVELS, mapIds } from '../levels';

const tunnels = mapIds().filter((id) => LEVELS.maps[id].tunnel);
const make = (map: string, animal = 'seal', seed = 5): Game => {
  const g = new Game(document.createElement('canvas'), 170, quiet);
  g.start(animal, map, 'normal', seed, false, undefined, 0, 'swim');
  return g;
};

describe('swim is easy on the hands', () => {
  it('needs under 75 presses a minute on average for every animal, in tunnels', () => {
    for (const animal of playableIds()) {
      let presses = 0;
      let steps = 0;
      for (const map of tunnels) {
        const g = make(map, animal);
        for (let i = 0; i < 3000 && g.debugState().state !== 'over'; i++) { botStep(g); g.step(); steps++; }
        presses += g.lastRun().taps.filter((t) => t[1] !== 2).length;
      }
      expect((presses / steps) * 3600, animal).toBeLessThan(75);
    }
  }, 60000);

  it('does not play itself: doing nothing ends the run on every map', () => {
    for (const map of mapIds()) {
      const g = make(map);
      g.tap('up'); g.release();
      let i = 0;
      while (i < 60 * 300 && g.debugState().state !== 'over') { g.step(); i++; }
      expect(g.debugState().state, map).toBe('over');
    }
  }, 60000);

  it('holding the dive side goes deeper than a tap, and letting go levels off', () => {
    for (const animal of playableIds()) {
      const depth = (hold: number): number => {
        const g = make('cave', animal, 3);
        g.tap('up'); g.release();
        const from = g.debugState().y;
        g.tap('down');
        for (let i = 0; i < 30; i++) { if (i === hold) g.release('down'); g.step(); }
        return g.debugState().y - from;
      };
      expect(depth(18), animal).toBeGreaterThan(depth(1));
      const g = make('cave', animal, 3);
      g.tap('up'); g.release(); g.tap('down');
      for (let i = 0; i < 40; i++) { if (i === 12) g.release(); g.step(); }
      expect(Math.abs(g.debugState().vy), animal).toBeLessThan(0.5);
    }
  });

  it('the side pressed last counts, and only its own release ends it', () => {
    const g = make('cave');
    g.tap('up'); g.tap('down');
    expect(g.debugState()).toMatchObject({ holding: false, sinking: true });
    g.release('up');
    expect(g.debugState().sinking).toBe(true);
    g.release('down');
    expect(g.debugState().sinking).toBe(false);
  });

  it('gives three hearts on every map and wins one back with points, never more than it began with', () => {
    for (const map of mapIds()) expect(livesFor(map, 'swim'), map).toBeGreaterThanOrEqual(3);
    expect(livesFor('cave', 'arcade')).toBe(LEVELS.maps.cave.lives);
    let back = 0;
    let most = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = make('cave', 'seal', seed);
      let lives = 3;
      for (let i = 0; i < 6000 && g.debugState().state !== 'over'; i++) {
        if (g.debugState().score > 25 && lives === 3) { /* drift into something */ } else botStep(g);
        g.step();
        const now = g.livesLeft();
        if (now > lives) back++;
        lives = now;
        most = Math.max(most, now);
      }
    }
    expect(back).toBeGreaterThan(0);
    expect(most).toBe(3);
  }, 60000);
});
