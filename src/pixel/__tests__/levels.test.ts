import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PIECES, THEMES } from '../art';
import { difficultyIds, levelProblems, LEVELS, mapIds } from '../levels';

describe('levels.json', () => {
  it('only names pieces and themes that exist', () => {
    expect(levelProblems(Object.keys(PIECES), Object.keys(THEMES))).toEqual([]);
  });

  it('matches the copy inside the Unity project (run npm run sync:levels)', () => {
    const web = JSON.parse(readFileSync('src/pixel/levels.json', 'utf8'));
    const unity = JSON.parse(readFileSync('unity/FlappySealUnity/Assets/FlappySeal/Resources/levels.json', 'utf8'));
    expect(unity).toEqual(web);
  });

  it('defines at least one map and a normal difficulty', () => {
    expect(mapIds().length).toBeGreaterThan(0);
    expect(difficultyIds()).toContain('normal');
  });

  it('keeps every opening wider than the largest animal can need', () => {
    for (const id of mapIds()) {
      const m = LEVELS.maps[id];
      for (const d of difficultyIds()) {
        expect(m.gap.min * LEVELS.difficulties[d].gap, `${id} on ${d}`).toBeGreaterThanOrEqual(26);
      }
    }
  });
});
