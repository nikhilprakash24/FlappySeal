import { beforeEach, describe, expect, it } from 'vitest';
import { animal, animalPhysics, animalProblems, playableIds, ROSTER } from '../animals';
import { Dive, diveLength, diveTrace, type DiveSpec } from '../dive';
import { bounds, pose, rockContact, touches } from '../hitbox';
import { awardRun, isUnlocked, levelFor, loadSave, totalLevels, writeSave, xpForRun, xpToNext } from '../progress';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('animals.json', () => {
  it('has no problems', () => expect(animalProblems(ROSTER)).toEqual([]));

  it('reports a copied dive, a loose hitbox and a broken sprite', () => {
    const f = copy(ROSTER);
    f.animals.penguin.dive = copy(f.animals.otter.dive);
    f.animals.sealion.hitboxes = [{ x: 2, y: 2, w: 16, h: 10 }];      // the one big box the sea lion used to have
    f.animals.manta.sprite!.rows[0] = '..';
    const p = animalProblems(f).join('\n');
    expect(p).toMatch(/copy of another dive/);
    expect(p).toMatch(/sealion: only \d+% of the hitboxes/);
    expect(p).toMatch(/manta: sprite rows differ/);
  });

  it('keeps the first three animals swimming as before', () => {
    const p = (id: string): number[] => { const a = animalPhysics(id); return [a.gravity, a.up, a.maxV, a.climb].map((n) => +n.toFixed(5)); };
    expect(p('seal')).toEqual([0.11, 1.75, 2.3, 0.875]);
    expect(p('otter')).toEqual([0.0715, 1.1375, 1.84, 0.56875]);
    expect(p('sealion')).toEqual([0.1485, 2.3625, 2.76, 1.18125]);
  });
});

describe('dives', () => {
  const all = Object.entries(ROSTER.animals).flatMap(([id, a]) => (a.second ? [a.dive, a.second] : [a.dive]).map((d): [string, DiveSpec] => [id, d]));
  it('trace a different path every time', () => {
    const paths = all.map(([id, d]) => diveTrace(d, animalPhysics(id)).map((y) => Math.round(y)).join());
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('never carry an animal further than half a tunnel, and never jump more than 4 px in a step', () => {
    for (const [id, d] of all) {
      const t = diveTrace(d, animalPhysics(id));
      expect(Math.max(...t), id).toBeLessThan(75);
      expect(Math.min(...t), id).toBeGreaterThan(-60);
      t.slice(1).forEach((y, i) => expect(Math.abs(y - t[i]), id).toBeLessThanOrEqual(4));
    }
  });

  const spec: DiveSpec = { name: 'T', blurb: '', path: [[0, 2], [10, 2]], commit: 4, smash: [2, 6], cooldown: 5, tilt: 0 };
  it('locks, smashes, ends and recharges when it says it does', () => {
    const d = new Dive(spec);
    expect(d.start()).toBe(true);
    expect(d.start()).toBe(false);
    expect([d.locked, d.smashing]).toEqual([true, false]);
    d.tick(); d.tick();
    expect(d.smashing).toBe(true);
    d.tick(); d.tick();
    expect(d.locked).toBe(false);
    for (let i = 0; i < 7; i++) expect(d.tick()).toBe(2);
    expect([d.active, d.start(), d.tick()]).toEqual([false, false, null]);
    for (let i = 0; i < 4; i++) d.tick();
    expect(d.start()).toBe(true);
  });

  it('lets a push dive be repeated at once', () => {
    const d = new Dive(animal('seal').dive);
    expect([d.start(), d.start()]).toEqual([true, true]);
    for (let i = 0; i <= diveLength(d.spec); i++) expect(d.tick()).toBe(null);
    expect(d.active).toBe(false);
  });
});

describe('hitboxes', () => {
  const lion = ROSTER.animals.sealion.hitboxes!;
  it('ignore the empty corner above the sea lion\'s back', () => {
    const corner = [{ x: 3, y: 2, w: 4, h: 4 }];
    expect(touches(pose(lion, 0, 0), 0, corner)).toBe(false);
    expect(touches([bounds(lion)], 0, corner)).toBe(true);
  });
  it('lean with the animal', () => {
    const [a, b] = pose([{ x: 0, y: 5, w: 2, h: 2 }, { x: 14, y: 5, w: 2, h: 2 }], 0, 0, 16, 0.5);
    expect([a.y, b.y]).toEqual([2, 9]);
  });
  it('are pushed back out of rock from either side, and centred in a pinch', () => {
    const box = [{ x: 0, y: 10, w: 4, h: 6 }];
    expect(rockContact(box, () => 0, () => 30)).toEqual({ wall: '', shift: 0 });
    expect(rockContact(box, () => 12, () => 30)).toEqual({ wall: 'roof', shift: 3 });
    expect(rockContact(box, () => 0, () => 14)).toEqual({ wall: 'floor', shift: -3 });
    expect(rockContact(box, () => 12, () => 16).shift).toBe(1);
  });
});

describe('levelling', () => {
  beforeEach(() => localStorage.clear());
  const run = { score: 40, coins: 10, grottoes: 1, difficulty: 'normal' };

  it('turns a run into XP and XP into levels', () => {
    expect(xpForRun(run)).toBe(75);
    expect(xpForRun({ ...run, difficulty: 'hard' })).toBe(98);
    expect(levelFor(0)).toEqual({ level: 1, into: 0, need: xpToNext(1) });
    expect(levelFor(xpToNext(1)).level).toBe(2);
    expect(levelFor(1e9)).toEqual({ level: 30, into: 0, need: 0 });
    for (let l = 1; l < 29; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
  });

  it('keeps each animal\'s XP apart and survives a reload', () => {
    const s = loadSave();
    expect(awardRun(s, 'seal', run)).toEqual({ gained: 75, from: 1, to: 2 });
    writeSave(s);
    expect(loadSave()).toEqual({ v: 1, xp: { seal: 75 } });
    expect(totalLevels(loadSave())).toBe(2);
  });

  it('starts fresh from a damaged save', () => {
    for (const bad of ['{', '3', '{"v":1}', '{"v":1,"xp":{"seal":"x"}}']) { localStorage.setItem('flappyseal_px_progress', bad); expect(loadSave()).toEqual({ v: 1, xp: {} }); }
  });

  it('always has something unlocked, and everything unlockable', () => {
    const most = { v: 1 as const, xp: Object.fromEntries(playableIds().map((id) => [id, 1e9])) };
    expect(playableIds().filter((id) => isUnlocked(id, 0, { v: 1, xp: {} }))).toEqual(['seal']);
    expect(playableIds().every((id) => isUnlocked(id, 999, most))).toBe(true);
  });

  it('keeps the two halves apart, and starts Swim from what version 1 had earned', () => {
    localStorage.setItem('flappyseal_px_progress', '{"v":1,"xp":{"seal":500}}');
    const swim = loadSave('swim');
    expect(swim.xp.seal).toBe(500);
    writeSave(swim, 'swim');
    awardRun(swim, 'seal', run);
    writeSave(swim, 'swim');
    expect(loadSave('swim').xp.seal).toBe(575);
    expect(loadSave('arcade').xp.seal).toBe(500);
    expect(localStorage.getItem('flappyseal_px_progress')).toBe('{"v":1,"xp":{"seal":500}}');      // older versions still read this one
  });
});
