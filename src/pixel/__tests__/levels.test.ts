import { describe, expect, it } from 'vitest';
import { PIECES, THEMES } from '../art';
import { DIFFICULTY_IDS, levelProblems, LEVELS, MAP_IDS } from '../levels';

describe('levels.json', () => {
  it('only names pieces and themes that exist', () => {
    expect(levelProblems(Object.keys(PIECES), Object.keys(THEMES))).toEqual([]);
  });

  it('defines at least one map and a normal difficulty', () => {
    expect(MAP_IDS.length).toBeGreaterThan(0);
    expect(DIFFICULTY_IDS).toContain('normal');
  });

  it('keeps every opening wider than the largest animal can need', () => {
    for (const id of MAP_IDS) {
      const m = LEVELS.maps[id];
      for (const d of DIFFICULTY_IDS) {
        expect(m.gap.min * LEVELS.difficulties[d].gap, `${id} on ${d}`).toBeGreaterThanOrEqual(26);
      }
    }
  });
});
