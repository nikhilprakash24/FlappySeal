import { describe, expect, it } from 'vitest';
import './headless';
import { animalPhysics, playableIds } from '../animals';
import { animalArt } from '../art';
import { Generator, mulberry32 } from '../game';
import { difficultyIds, LEVELS, mapIds } from '../levels';

describe('open-water maps', () => {
  it('every obstacle leaves the lane open for every animal, wherever it bobs to', () => {
    const blocked: Record<string, number> = {};
    const seen: Record<string, number> = {};
    for (const map of mapIds().filter((id) => !LEVELS.maps[id].tunnel)) for (const animal of playableIds()) for (const diff of difficultyIds()) for (const H of [124, 150, 184]) {
      const hit = animalArt(animal).hit.h;
      const gen = new Generator(LEVELS.maps[map], LEVELS.difficulties[diff], mulberry32(H * 7 + hit), H, hit, animalPhysics(animal).climb);
      for (let n = 0; n < 60; n++) {
        const s = gen.next();
        const key = `${map} ${s.piece}`;
        seen[key] = (seen[key] ?? 0) + 1;
        const lo = s.lane - hit / 2 - 1;
        const hi = s.lane + hit / 2 + 1;
        let bad = false;
        for (let t = 0; t < 8 && !bad; t += 0.13) bad = s.obstacle.rects(t).some((r) => r.y < hi && r.y + r.h > lo);
        if (bad) blocked[`${key}`] = (blocked[key] ?? 0) + 1;
      }
    }
    expect(Object.entries(blocked).map(([k, n]) => `${k}: ${n} of ${seen[k]}`)).toEqual([]);
  }, 60000);
});
