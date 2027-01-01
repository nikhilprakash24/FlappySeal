import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { botStep, Game } from '../game';
import { LEVELS, mapIds } from '../levels';

const game = (over: () => void = () => { /**/ }): Game => {
  const g = new Game(document.createElement('canvas'), 240, { ...quiet, onGameOver: over });
  g.resize(240);
  return g;
};
const withGrotto = mapIds().filter((id) => LEVELS.maps[id].grotto);

describe('whole runs with the real game', () => {
  it.each([['first', 0], ['second', 1]])('every playable animal can break a hatch with its %s dive, cross the grotto unharmed and carry on, on every map that has them', (_, dive) => {
    const failed: string[] = [];
    for (const map of withGrotto) for (const animal of playableIds()) {
      let done = false;
      for (let seed = 1; seed <= 12 && !done; seed++) {
        let over = false;
        const g = game(() => { over = true; });
        g.start(animal, map, 'easy', seed, false, undefined, dive);
        let entered = -1;
        for (let i = 0; i < 60 * 90 && !over && !done; i++) {
          botStep(g); g.step(); if (i % 40 === 0) g.render();
          const s = g.debugState();
          if (s.inGrotto && entered < 0) entered = s.lives;
          if (s.inGrotto) expect(s.lives).toBe(entered);
          if (entered >= 0 && !s.inGrotto && !s.warping && s.state === 'playing') done = true;
        }
      }
      if (!done) failed.push(`${animal} on ${map}`);
    }
    expect(failed).toEqual([]);
  }, 120000);

  it('touching a hatch without diving never costs a life', () => {
    let touched = 0;
    const portals = LEVELS.maps.kelp.portals;
    delete LEVELS.maps.kelp.portals;                                       // only hatches here, so more of them are met
    for (let seed = 1; seed <= 40; seed++) {
      const g = game();
      g.start('seal', 'kelp', 'easy', seed, false);
      for (let i = 0; i < 60 * 60; i++) {
        const s = g.debugState();
        if (s.state === 'dying' || s.state === 'over') break;
        const over = s.hatch && s.hatch.dx < -14 && s.hatch.dx + s.hatch.w > 18;
        if (over) {                                                       // let it sink onto the slab
          const { lives, vy } = s;
          g.step();
          const after = g.debugState();
          if (vy > 0 && after.vy < 0) { touched++; expect(after.lives).toBe(lives); expect(after.lastHit).not.toBe('floor'); }
        } else { if (!(s.hatch && s.hatch.dx < 30 && s.hatch.dx > -60)) botStep(g); else if (s.y + s.h / 2 > s.lane! + 2 && s.vy > -0.2) g.tap('up'); g.step(); }
      }
    }
    LEVELS.maps.kelp.portals = portals;
    expect(touched).toBeGreaterThan(3);
  }, 60000);

  it('opens each hatch only once, so a grotto cannot be entered again and again', () => {
    let trips = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const g = game();
      g.start('seal', 'crystal', 'easy', seed, false);
      let last = -1;
      let inside = false;
      for (let i = 0; i < 60 * 60; i++) {
        botStep(g); g.step();
        const s = g.debugState();
        if (s.inGrotto && !inside && s.grottoes) { inside = true; trips++; }
        if (!s.inGrotto && inside) { inside = false; expect(s.distance).toBeGreaterThan(last + 40); last = s.distance; }
      }
    }
    expect(trips).toBeGreaterThan(5);
  }, 60000);

  it('repeats exactly from its seed, grottoes included', () => {
    const play = (): string => {
      const g = game();
      g.start('otter', 'moon', 'normal', 5, false);
      const out: unknown[] = [];
      for (let i = 0; i < 4000; i++) { botStep(g); g.step(); if (i % 50 === 0) { const s = g.debugState(); out.push([s.y, s.score, s.coins, s.grottoes, s.lives]); } }
      return JSON.stringify(out);
    };
    expect(play()).toBe(play());
  });

  it('score counts distance swum in a grotto and never goes backwards', () => {
    const g = game();
    let last = 0;
    g.start('seal', 'wrecks', 'easy', 3, false);
    for (let i = 0; i < 6000; i++) { botStep(g); g.step(); const s = g.debugState().score; expect(s).toBeGreaterThanOrEqual(last); last = s; }
    expect(last).toBeGreaterThan(20);
  });
});
