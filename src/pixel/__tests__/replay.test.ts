import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { playableIds } from '../animals';
import { dailyFor } from '../daily';
import { botStep, Game, mulberry32 } from '../game';
import { LEVELS, mapIds, type Style } from '../levels';
import { buy, noBuild, pointsAt, upgradesOf, type Build } from '../upgrades';
import { decodeRun, encodeRun, type RunRecord } from '../replay';

const make = (over: (score: number) => void, ghost?: (score: number) => void): Game =>
  new Game(document.createElement('canvas'), 170, { ...quiet, onGameOver: over, onGhostOver: ghost });

/** Spends every point a level has, one upgrade after another. */
function buildFor(style: Style, level: number): Build {
  let b = noBuild(style);
  for (let i = 0; i < pointsAt(level) * 2; i++) b = buy(style, b, level, i % upgradesOf(style).length);
  return b;
}

/** A sloppy player's run, up to its end, after waiting `wait` steps before the first tap. */
function record(map: string, animal: string, seed: number, level = 1, wait = 0, dive = 0, style: Style = 'arcade'): RunRecord {
  let over = false;
  const g = make(() => { over = true; });
  g.start(animal, map, 'normal', seed, false, buildFor(style, level), dive, style);
  for (let i = 0; i < wait; i++) g.step();
  const skill = { miss: 0.7, err: 16, rnd: mulberry32(seed + 9) };
  for (let i = 0; i < 60 * 90 && !over; i++) { if (i < 60 * 25) botStep(g, skill); g.step(); }      // then it stops swimming
  expect(over, `${animal} on ${map}`).toBe(true);
  return { ...g.lastRun(), level };
}
function playBack(run: RunRecord): { score: number; steps: number } {
  let score = -1;
  const g = make((n) => { score = n; });
  g.replay(run, false);
  for (let i = 0; i < run.steps + 400 && score < 0; i++) g.step();
  return { score, steps: g.lastRun().steps };
}

describe('replays', () => {
  it('play back to the same end on every map, through the code in a link', () => {
    mapIds().forEach((map, i) => {
      for (const seed of [i + 1, i + 50]) {
        const run = record(map, playableIds()[(i + seed) % playableIds().length], seed, 1 + (i % 6), 0, seed > 49 ? 1 : 0);
        const back = decodeRun(encodeRun(run));
        expect(back, map).toMatchObject({ seed: run.seed, dive: seed > 49 ? 1 : 0, taps: run.taps, score: run.score, build: run.build });
        expect(playBack(back as RunRecord), map).toEqual({ score: run.score, steps: run.steps });
      }
    });
  }, 60000);

  it('swim runs play back exactly too, holds and releases included, through other areas as well', () => {
    let holds = 0;
    let travelled = 0;
    for (const map of mapIds()) {
      // this player presses and lets go at any moment, also while the screen closes on the way through a pipe
      let over = false;
      const g = make(() => { over = true; });
      const rnd = mulberry32(map.length * 31);
      g.start('dolphin', map, 'easy', 7, false, buildFor('swim', 3), 1, 'swim');
      for (let i = 0; i < 60 * 60 && !over; i++) {
        if (g.debugState().warping) { if (rnd() < 0.2) g.tap('up'); if (rnd() < 0.2) g.release(); } else if (i < 60 * 40) botStep(g);
        g.step();
      }
      travelled += g.tally().portals;
      while (!over) { if (!g.debugState().diving) g.tap('down'); g.step(); }
      const run = { ...g.lastRun(), level: 3 };
      holds += run.taps.filter((t) => t[1] === 2).length;
      const back = decodeRun(encodeRun(run)) as RunRecord;
      expect(back, map).toMatchObject({ style: 'swim', taps: run.taps });
      // the player's own taps and releases never reach a replay
      let score = -1;
      const again = make((n) => { score = n; });
      again.replay(back, false);
      for (let i = 0; i < run.steps + 400 && score < 0; i++) { if (i % 7 === 0) again.release(); again.step(); }
      expect([score, again.lastRun().steps], map).toEqual([run.score, run.steps]);
    }
    expect(holds).toBeGreaterThan(100);
    expect(travelled).toBeGreaterThan(3);
  }, 60000);

  it('waiting before the first tap changes nothing', () => {
    for (const map of ['cave', 'reef', 'deep', 'sea']) {
      const { taps, steps, score } = record(map, 'seal', 4);
      expect(record(map, 'seal', 4, 1, 731), map).toMatchObject({ taps, steps, score });
    }
  }, 60000);

  it('a ghost ends where its run ended and does not disturb the player', () => {
    const run = record('cave', 'seal', 3);
    const mine = record('cave', 'seal', 3, 1, 5);
    let ghost = -1;
    let score = -1;
    const g = make((n) => { score = n; }, (n) => { ghost = n; });
    g.replay(mine, false);
    g.race(run);
    for (let i = 0; i < run.steps + 400; i++) { g.step(); if (i % 30 === 0) g.render(); }
    expect(ghost).toBe(run.score);
    expect(score).toBe(mine.score);
  });

  it('ignores the player during a replay', () => {
    const run = record('cave', 'seal', 3);
    let score = -1;
    const g = make((n) => { score = n; });
    g.replay(run, false);
    for (let i = 0; i < run.steps + 400; i++) { g.tap('up'); g.step(); }
    expect(score).toBe(run.score);
  });

  it('refuses damaged codes and codes made with other numbers', () => {
    const code = encodeRun(record('cave', 'seal', 3));
    for (const bad of ['', 'x', '<b>', code.slice(0, -4), code + 'AAAA', 'A'.repeat(30000)]) expect(decodeRun(bad), bad.slice(0, 20)).toBe('damaged');
    const rnd = mulberry32(1);
    for (let i = 0; i < 500; i++) {                                     // random damage never throws
      const at = Math.floor(rnd() * code.length);
      decodeRun(code.slice(0, at) + 'AZaz09_-'[Math.floor(rnd() * 8)] + code.slice(at + 1));
    }
    const feel = LEVELS.feel as unknown as Record<string, number>;
    const old = feel.coinReach;
    feel.coinReach = old + 1;
    expect(decodeRun(code)).toBe('version');
    feel.coinReach = old;
    expect(typeof decodeRun(code)).toBe('object');
  });
});

describe('the daily cave', () => {
  const day = (n: number, hour = 12): ReturnType<typeof dailyFor> => dailyFor(new Date(2027, 0, n, hour));
  it('is the same all day and changes at midnight', () => {
    expect(day(1).number).toBe(1);
    expect(day(9, 0)).toEqual(day(9, 23));
    expect(day(10).seed).not.toBe(day(9).seed);
    expect(dailyFor(new Date(2026, 11, 30)).map).toBeTruthy();
  });
  it('visits every tunnel map and animal, with changing pairs', () => {
    const days = Array.from({ length: 64 }, (_, i) => day(i + 1));
    expect(new Set(days.map((d) => d.map)).size).toBe(mapIds().filter((m) => LEVELS.maps[m].tunnel).length);
    expect(new Set(days.map((d) => d.animal)).size).toBe(playableIds().length);
    expect(new Set(days.map((d) => d.map + d.animal)).size).toBeGreaterThan(40);
    for (let i = 1; i < days.length; i++) expect(days[i].map).not.toBe(days[i - 1].map);
  });
});
