import { beforeEach, describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { animalPhysics, playableIds, ROSTER } from '../animals';
import { diveTrace } from '../dive';
import { botStep, Game, mulberry32 } from '../game';
import { applyRun, chosenDive, diveOf, fillGoals, fits, GOALS, goalNeed, goalText, loadExtras, newGoal, possible, progress, secondOpen, skillNeed, writeExtras, type Extras, type Goal, type GoalKind, type RunCounts } from '../goals';
import { LEVELS, mapIds } from '../levels';
import { loadSave, writeSave } from '../progress';

const run = (over: Partial<RunCounts> = {}): RunCounts => ({ score: 0, coins: 0, diveCoins: 0, bricks: 0, doubloons: 0, portals: 0, hatches: 0, animal: 'seal', map: 'cave', ...over });
const fresh = (): Extras => { localStorage.clear(); return loadExtras(); };

describe('goals', () => {
  beforeEach(() => localStorage.clear());

  it('are always three different, possible ones: any run, an animal that is open, a map', () => {
    const rnd = mulberry32(4);
    for (let i = 0; i < 400; i++) {
      const e = fresh();
      e.done = i % 30;
      const open = playableIds().slice(0, 1 + (i % playableIds().length));
      fillGoals(e, open, { seal: 50 }, rnd);
      const swap = i % 3;
      const old = e.goals[swap];
      e.goals[swap] = newGoal(e, swap, open, { seal: 50 }, rnd, 'cave', old);
      expect(e.goals[swap].kind).not.toBe(old.kind);
      expect(new Set(e.goals.map((g) => g.kind)).size).toBe(3);
      expect(open).toContain(e.goals[1].animal);
      if (open.length > 1) expect(e.goals[1].animal).not.toBe('seal');       // points away from the favourite
      expect(possible(e.goals[2].kind, e.goals[2].map!)).toBe(true);
      expect(e.goals[0]).not.toHaveProperty('map');
      writeExtras(e);
      expect(loadExtras()).toEqual(e);
    }
  });

  it('add up over runs, take the best for one-run goals, and only count the right animal and map', () => {
    const coins: Goal = { kind: 'coins', tier: 0, have: 3, animal: 'otter' };
    expect(progress(coins, run({ coins: 4 }))).toBe(3);
    expect(progress(coins, run({ coins: 4, animal: 'otter' }))).toBe(7);
    expect(progress(coins, run({ coins: 400, animal: 'otter' }))).toBe(goalNeed(coins));
    const score: Goal = { kind: 'score', tier: 0, have: 3, map: 'kelp' };
    expect(progress(score, run({ score: 2, map: 'kelp' }))).toBe(3);
    expect(progress(score, run({ score: 4, map: 'kelp' }))).toBe(4);
    expect(progress(score, run({ score: 9 }))).toBe(3);
    expect(goalText(score)).toBe('SCORE 5 IN ONE RUN');
  });

  it('are replaced when finished, and grow after a few', () => {
    const e = fresh();
    e.goals = [{ kind: 'bricks', tier: 0, have: 0 }, { kind: 'coins', tier: 0, have: 0, animal: 'seal' }, { kind: 'portals', tier: 0, have: 0, map: 'kelp' }];
    e.done = GOALS.perTier - 1;
    const moved = applyRun(e, run({ bricks: 9, coins: 1 }), ['seal'], {}, mulberry32(1));
    expect(moved.map((m) => [m.goal.kind, m.done])).toEqual([['bricks', true], ['coins', false]]);
    expect([e.done, e.goals[0].tier, e.goals[0].have, e.goals[1].have]).toEqual([GOALS.perTier, 1, 0, 1]);
  });

  it('survive a damaged save, and leave the save older versions read alone', () => {
    writeSave({ v: 1, xp: { seal: 75 } });
    const e = fresh();
    writeSave({ v: 1, xp: { seal: 75 } });
    fillGoals(e, ['seal'], {}, mulberry32(2));
    writeExtras(e);
    expect(loadSave()).toEqual({ v: 1, xp: { seal: 75 } });
    for (const bad of ['{', '3', '{"v":1,"goals":[1,2,3],"skill":3,"second":"x","done":-1}', '{"v":1,"goals":[{"kind":"toString","tier":0,"have":0},null,null]}', '{"v":9}']) {
      localStorage.setItem('flappyseal_px_extras', bad);
      expect(loadExtras(), bad).toEqual({ v: 1, goals: [], done: 0, skill: {}, second: [] });
    }
  });

  it('can each be moved on every map they are offered on', () => {
    const stuck: string[] = [];
    for (const map of mapIds()) {
      const seen = new Set<GoalKind>();
      const wanted = (Object.keys(GOALS.kinds) as GoalKind[]).filter((k) => possible(k, map));
      for (let seed = 1; seed <= 25 && seen.size < wanted.length; seed++) {
        let over = false;
        const g = new Game(document.createElement('canvas'), 184, { ...quiet, onGameOver: () => { over = true; } });
        g.start('seal', map, 'easy', seed, false);
        for (let i = 0; i < 60 * 60 && !over; i++) { botStep(g); g.step(); }
        const s = g.debugState();
        const did = { score: s.score, coins: s.coins, ...s.haul, hatches: g.hatches };
        for (const k of wanted) if (did[k] > 0) seen.add(k);
      }
      for (const k of wanted) if (!seen.has(k)) stuck.push(`${k} on ${map}`);
    }
    expect(stuck).toEqual([]);
    expect(LEVELS.maps.reef.grotto).toBeFalsy();
    expect(fits({ kind: 'hatches', tier: 0, have: 0 }, 'seal', 'reef')).toBe(false);
  }, 60000);
});

describe('second dives', () => {
  it('open with enough dive skill, and only then can be chosen', () => {
    const e = fresh();
    e.second = ['seal'];
    e.skill.seal = skillNeed() - 1;
    expect([secondOpen(e, 'seal'), chosenDive(e, 'seal')]).toEqual([false, 0]);
    e.skill.seal++;
    expect([secondOpen(e, 'seal'), chosenDive(e, 'seal'), chosenDive(e, 'otter')]).toEqual([true, 1, 0]);
  });

  it('are different, never simply better: each gives something up', () => {
    for (const id of playableIds()) {
      const [a, b] = [0, 1].map((n) => {
        const d = diveOf(id, n);
        const t = diveTrace(d, animalPhysics(id));
        // depth, readiness, freedom to stop, time that breaks hatches, forward surge, protection
        return [Math.max(...t), -d.cooldown, -d.commit, d.smash[1] - d.smash[0], d.surge ?? 1, d.guard ? d.smash[1] - d.smash[0] : 0];
      });
      expect(b.some((v, i) => v > a[i]), `${id}: second gains nothing`).toBe(true);
      expect(b.some((v, i) => v < a[i]), `${id}: second costs nothing`).toBe(true);
    }
    expect(ROSTER.animals.seal.second!.name).toBe('BARREL ROLL');
  });
});
