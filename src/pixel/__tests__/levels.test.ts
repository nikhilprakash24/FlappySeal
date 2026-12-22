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

  it('gives every map its own name, and every tunnel map its own look or its own mix', () => {
    const maps = Object.values(LEVELS.maps);
    expect(new Set(maps.map((m) => m.name)).size).toBe(maps.length);
    expect(new Set(maps.filter((m) => m.tunnel).map((m) => JSON.stringify([m.pieces, m.tunnel!.moves]))).size).toBe(maps.filter((m) => m.tunnel).length);
  });

  it('leaves a player at least 1.6 seconds of view ahead in every tunnel on normal', () => {
    for (const id of mapIds()) {
      const { tunnel: t, scroll } = LEVELS.maps[id];
      if (t) expect((t.view - t.playerX) / scroll.max / 60, id).toBeGreaterThanOrEqual(1.6);
    }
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
