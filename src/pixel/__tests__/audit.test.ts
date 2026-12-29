import { describe, expect, it } from 'vitest';
import './headless';
import { simulate } from '../audit/cli';
import { wayThrough } from '../audit/reach';

describe('the balance audit', () => {
  it('repeats exactly, and better players last longer', () => {
    const runs = (who: 'beginner' | 'skilled') => simulate({ who, animal: 'seal', map: 'cave', diff: 'normal', seeds: 12, cap: 40 });
    expect(runs('beginner')).toEqual(runs('beginner'));
    const total = (who: 'beginner' | 'skilled'): number => runs(who).reduce((sum, r) => sum + r.sec, 0);
    expect(total('skilled')).toBeGreaterThan(total('beginner') * 1.5);
  }, 60000);

  it('finds the way through Ice Shelf caves that used to have none for the sea lion', () => {
    for (const seed of [48514, 56433, 88109]) expect(wayThrough('ice', 'sealion', 'normal', seed, 840), String(seed)).toBe('played');
  }, 60000);
});
