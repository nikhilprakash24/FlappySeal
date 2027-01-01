import { beforeEach, describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { simulate } from '../audit/cli';
import { botStep, Game } from '../game';
import { addStars, loadTrail, nextStage, openStage, stageCount, stageDiff, stageMap, stageOf, starBits, starCount, writeTrail } from '../journey';
import { LEVELS, mapIds, type Style } from '../levels';
import { isUnlocked, perksAt } from '../progress';
import { decodeRun, encodeRun, type RunRecord } from '../replay';

const styles: Style[] = ['swim', 'arcade'];
const stages = LEVELS.journey.stages;
/** Plays a level without mistakes, to its end. */
function swimLevel(n: number, animal: string, style: Style): { g: Game; score: number } {
  let score = -1;
  const g = new Game(document.createElement('canvas'), 200, { ...quiet, onGameOver: (s) => { score = s; } });
  g.start(animal, '', 'normal', 1, false, undefined, 0, style, n);
  for (let i = 0; i < 60 * 180 && score < 0; i++) { botStep(g); g.step(); }
  return { g, score };
}

describe('levels', () => {
  it('each has its own name, and every world is a tunnel map with three', () => {
    expect(new Set(stages.map((s) => s.name)).size).toBe(stages.length);
    for (let i = 0; i < stages.length; i += 3) expect(new Set(stages.slice(i, i + 3).map((s) => s.map)).size).toBe(1);
    expect(new Set(stages.map((s) => s.map)).size).toBe(mapIds().filter((m) => LEVELS.maps[m].tunnel).length);
  });

  it('can all be finished, by every animal, in both modes', () => {
    const failed: string[] = [];
    for (const style of styles) for (const animal of playableIds()) for (let n = 1; n <= stageCount(); n++) {
      if (!swimLevel(n, animal, style).g.levelState().won) failed.push(`${style} ${n} ${animal}`);
    }
    expect(failed).toEqual([]);
  }, 120000);

  it('get harder all the way, in both modes, for simulated people', () => {
    for (const style of styles) {
      const hits = stages.map((s, i) => (['beginner', 'regular'] as const).reduce((sum, who) => sum
        + simulate({ who, animal: 'seal', map: s.map, diff: 'normal', style, stage: i + 1, seeds: 0, seedList: Array(6).fill(i), cap: 150, endless: true }).reduce((n, r) => n + r.hits, 0), 0) / 12);
      // single levels wobble, so groups of six are compared
      const six = [0, 6, 12, 18].map((at) => hits.slice(at, at + 6).reduce((a, b) => a + b, 0) / 6);
      for (let i = 1; i < 4; i++) expect(six[i], `${style} ${six.map((n) => n.toFixed(2)).join(' ')}`).toBeGreaterThan(six[i - 1]);
    }
  }, 120000);

  it('ask for more in every number as heat rises', () => {
    for (const style of styles) {
      const at = (heat: number): number[] => { const s = { ...stages[0], heat: { swim: heat, arcade: heat } }; const m = stageMap(s, style); const d = stageDiff(s, style); return [m.scroll.max, -m.gap.min, -m.tunnel!.open[1], -d.spacing, d.hazards]; };
      at(0.3).forEach((v, i) => expect(at(0.6)[i]).toBeGreaterThan(v));
    }
  });

  it('end at the finish, and play back from a link', () => {
    for (const style of styles) {
      const { g, score } = swimLevel(7, 'otter', style);
      const run: RunRecord = { ...g.lastRun(), level: 1 };
      expect(run).toMatchObject({ stage: 7, style, score });
      expect(g.lastRun().endedBy).toBe('finish');
      const back = decodeRun(encodeRun(run)) as RunRecord;
      let again = -1;
      const r = new Game(document.createElement('canvas'), 200, { ...quiet, onGameOver: (s) => { again = s; } });
      r.replay(back, perksAt(1), false);
      for (let i = 0; i < run.steps + 400 && again < 0; i++) { r.step(); if (i % 50 === 0) r.render(); }
      expect([again, r.levelState().won]).toEqual([score, true]);
      expect(decodeRun(encodeRun({ ...run, map: 'kelp' }))).toBe('damaged');
    }
  });
});

describe('stars and opening levels', () => {
  beforeEach(() => localStorage.clear());
  it('one for finishing, one for keeping every life, one for coins, and none without the finish', () => {
    const r = { won: true, unhurt: true, coins: 5, coinGoal: 5 };
    expect(starCount(starBits(r))).toBe(3);
    expect(starBits({ ...r, unhurt: false, coins: 4 })).toBe(1);
    expect(starBits({ ...r, won: false })).toBe(0);
  });
  it('finishing in one mode opens the next level in both, and stars add up over tries', () => {
    const t = loadTrail();
    expect([openStage(t), nextStage(t, 'swim')]).toEqual([1, 1]);
    expect(addStars(t, 'swim', 1, 3)).toBe(3);
    expect(addStars(t, 'swim', 1, 5)).toBe(4);
    writeTrail(t);
    const again = loadTrail();
    expect(again.stars).toEqual({ swim: [7], arcade: [] });
    expect([openStage(again), nextStage(again, 'swim'), nextStage(again, 'arcade')]).toEqual([2, 2, 1]);
    for (let n = 1; n <= stageCount(); n++) addStars(again, 'arcade', n, 1);
    expect(openStage(again)).toBe(stageCount());
    expect(stageOf(nextStage(again, 'arcade'))).toBeTruthy();
  });
  it('finishing levels opens the first animals, as an endless score does', () => {
    const save = { v: 1 as const, xp: {} };
    for (const [id, best, done] of [['otter', 10, 4], ['sealion', 25, 10], ['penguin', 40, 16]] as [string, number, number][]) {
      expect([isUnlocked(id, best - 1, save, done - 1), isUnlocked(id, best, save), isUnlocked(id, 0, save, done)], id).toEqual([false, true, true]);
    }
    expect(isUnlocked('turtle', 99, save, 24)).toBe(false);
  });
  it('every level has enough coins for its star to mean something', () => {
    for (const style of styles) for (let n = 1; n <= stageCount(); n++) {
      const g = new Game(document.createElement('canvas'), 200, quiet);
      g.start('seal', '', 'normal', 1, false, undefined, 0, style, n);
      expect(g.levelState().coinGoal, `${style} ${n}`).toBeGreaterThanOrEqual(5);
    }
  });
  it('a damaged save starts fresh', () => {
    for (const bad of ['{', 'null', '{"v":1}', '{"v":1,"stars":{"swim":["x",99,-1],"arcade":4}}']) {
      localStorage.setItem('flappyseal_px_journey', bad);
      expect(openStage(loadTrail())).toBe(1);
    }
  });
});

describe('endless difficulties', () => {
  it('hard hurts more than normal, and normal more than easy, in both modes', () => {
    for (const style of styles) {
      const hits = ['easy', 'normal', 'hard'].map((diff) => ['cave', 'crystal', 'reef', 'sea'].reduce((sum, map) => {
        const runs = simulate({ who: 'beginner', animal: 'seal', map, diff, style, seeds: 8, cap: 60, endless: true });
        return sum + runs.reduce((n, r) => n + r.hits, 0);
      }, 0));
      expect(hits[1], `${style} ${hits}`).toBeGreaterThan(hits[0]);
      expect(hits[2], `${style} ${hits}`).toBeGreaterThan(hits[1]);
    }
  }, 120000);
});
