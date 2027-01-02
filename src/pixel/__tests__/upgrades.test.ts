import { beforeEach, describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { ROSTER } from '../animals';
import { botStep, Game, mulberry32 } from '../game';
import { mapIds, type Style } from '../levels';
import { NO_PERKS, buildOf, buy, costOf, keepBuild, loadUpgrades, noBuild, perksOf, pointsAt, pointsLeft, rankAt, upgradesOf, validBuild, type Build } from '../upgrades';

const halves: Style[] = ['swim', 'arcade'];
const top = ROSTER.progression.curve.maxLevel;
const everything = (style: Style): Build => upgradesOf(style).map((u) => u.cost.length);
const only = (style: Style, effect: string): Build => upgradesOf(style).map((u) => (u.effect === effect ? u.cost.length : 0));

describe('upgrades', () => {
  beforeEach(() => localStorage.clear());

  it('cost points, one per level, and never more than there are', () => {
    for (const half of halves) {
      let b = noBuild(half);
      expect(buy(half, b, 1, 0)).toBe(b);
      b = buy(half, b, 2, 0);
      expect(pointsLeft(half, b, 2)).toBe(0);
      expect(buy(half, b, 2, 1)).toBe(b);
      for (let i = 0; i < 200; i++) b = buy(half, b, top, i % b.length);
      expect(validBuild(half, b, top)).toBe(true);
      expect(costOf(half, everything(half)), 'a top animal still has to choose').toBeGreaterThan(pointsAt(top));
      for (const bad of [null, [], [9, 0, 0, 0, 0, 0], [-1, 0, 0, 0, 0, 0], [0.5, 0, 0, 0, 0, 0], everything(half)]) expect(validBuild(half, bad, top)).toBe(false);
    }
  });

  it('every one does something, and has its own name', () => {
    for (const half of halves) {
      expect(perksOf(half, noBuild(half))).toEqual(NO_PERKS);
      upgradesOf(half).forEach((u, i) => {
        const p = perksOf(half, noBuild(half).map((_, j) => (i === j ? 1 : 0)));
        expect(p[u.effect], u.name).not.toBe(NO_PERKS[u.effect]);
      });
      expect(new Set(upgradesOf(half).map((u) => u.id)).size).toBe(upgradesOf(half).length);
    }
  });

  it('are kept per half and animal, and handed back when they no longer fit the level', () => {
    const s = loadUpgrades();
    const b = buy('swim', noBuild('swim'), 5, 2);
    keepBuild(s, 'swim', 'seal', b);
    const back = loadUpgrades();
    expect(buildOf(back, 'swim', 'seal', 5)).toEqual(b);
    expect(buildOf(back, 'arcade', 'seal', 5)).toEqual(noBuild('arcade'));
    expect(buildOf(back, 'swim', 'otter', 5)).toEqual(noBuild('swim'));
    expect(buildOf(back, 'swim', 'seal', 1)).toEqual(noBuild('swim'));
    for (const bad of ['{', '3', '{"v":1}', '{"v":2}', '{"v":1,"swim":{"seal":{"glide":"x"}},"arcade":{"seal":7}}']) {
      localStorage.setItem('flappyseal_px_upgrades', bad);
      expect(buildOf(loadUpgrades(), 'swim', 'seal', 9)).toEqual(noBuild('swim'));
      expect(buildOf(loadUpgrades(), 'arcade', 'seal', 9)).toEqual(noBuild('arcade'));
    }
  });

  it('titles go up with the level', () => {
    const ranks = ROSTER.progression.ranks;
    expect(rankAt(1)).toBe(ranks[0]);
    expect(rankAt(top)).toBe(ranks[ranks.length - 1]);
    expect(ranks.every((r, i) => i === 0 || r.level > ranks[i - 1].level)).toBe(true);
  });

  it('never change the cave', () => {
    for (const style of halves) for (const map of mapIds()) {
      const look = (build: Build): unknown => {
        const g = new Game(document.createElement('canvas'), 170, quiet);
        g.start('seal', map, 'normal', 5, false, build, 0, style);
        const { obstacles, currents, lane } = g.debugState();
        return { obstacles, currents, lane };
      };
      expect(look(everything(style)), `${style} ${map}`).toEqual(look(noBuild(style)));
    }
  });

  it('work in the water: hearts, hearts back sooner, a slower fall', () => {
    const start = (style: Style, build: Build): Game => { const g = new Game(document.createElement('canvas'), 170, quiet); g.start('seal', 'trench', 'normal', 5, false, build, 0, style); return g; };
    for (const style of halves) expect(start(style, only(style, 'hearts')).livesLeft()).toBe(start(style, noBuild(style)).livesLeft() + 2);
    const speed = (style: Style, build: Build, steps: number): number => { const g = start(style, build); g.tap('up'); for (let i = 0; i < steps; i++) g.step(); return g.debugState().vy; };
    const due = (build: Build): number => (start('swim', build) as unknown as { nextHeart: number }).nextHeart;
    expect(due(only('swim', 'wind'))).toBeLessThan(due(noBuild('swim')));
    expect(speed('arcade', only('arcade', 'feather'), 12)).toBeLessThan(speed('arcade', noBuild('arcade'), 12));
  });

  /** Hits a minute for a sloppy player over five minutes of the same caves. Hearts are topped up, so a run never ends early. */
  const hits = (style: Style, build: Build, seeds: number, maps = ['trench', 'crystal', 'reef', 'kelp'], animal = 'seal'): number => {
    let n = 0;
    let steps = 0;
    for (const map of maps) for (let seed = 1; seed <= seeds; seed++) {
      const g = new Game(document.createElement('canvas'), 170, quiet);
      g.start(animal, map, 'normal', seed, false, build, 0, style);
      const skill = { miss: 0.78, err: 22, rnd: mulberry32(seed + 9) };
      const inside = g as unknown as { lives: number };
      for (let i = 0; i < 60 * 300; i++) { inside.lives = 50; botStep(g, skill); g.step(); steps++; if (inside.lives < 50) n++; }
    }
    return n / (steps / 3600);
  };
  it.each(halves)('help in %s: an animal with every upgrade is hit less often', (style) => {
    const none = hits(style, noBuild(style), 12);
    const all = hits(style, everything(style), 12);
    if (process.env.SHOW === style) for (const u of upgradesOf(style)) console.log(style, u.id, hits(style, only(style, u.effect), 12).toFixed(2), 'none', none.toFixed(2), 'all', all.toFixed(2));
    expect(all).toBeLessThan(none);
  }, 120000);
});
