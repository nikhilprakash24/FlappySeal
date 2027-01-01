import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import { ROSTER } from '../animals';
import { GOALS } from '../goals';
import { SHIPPED_LEVELS as L } from '../levels';

const guides = ['README.md', 'CHANGELOG.md', ...['PIXEL_LEVEL_TUNING', 'ANIMALS_AND_DIVES', 'BONUSES', 'PROGRESSION', 'TUNNEL_ALGORITHMS', 'IMPROVEMENTS', 'RELEASING', 'BALANCE', 'V2_PLAN', 'SOUND', 'SWIM_AND_CURRENTS', 'LEVELS', 'PLAYTESTING'].map((n) => `docs/${n}.md`)];
const text = (f: string): string => readFileSync(f, 'utf8');
const missing = (f: string, words: string[]): string[] => { const t = text(f).toLowerCase(); return [...new Set(words)].filter((w) => !t.includes(w.toLowerCase())); };

describe('the guides keep up with the game', () => {
  it('every link between guides works', () => {
    for (const f of guides) for (const [, to] of text(f).matchAll(/\]\((?!https?:)([^)#]+)[^)]*\)/g)) expect(existsSync(resolve(dirname(f), to)), `${f} -> ${to}`).toBe(true);
  });
  it('maps, pieces and map fields are in the tuning guide', () => {
    const maps = Object.values(L.maps);
    expect(missing('docs/PIXEL_LEVEL_TUNING.md', [
      ...Object.keys(L.maps), ...maps.flatMap((m) => m.pieces.map((p) => p.piece)), ...Object.keys(L.feel), ...Object.keys(L.fairness), ...Object.keys(L.difficulties.normal),
    ].map((w) => `\`${w}\``).filter((w) => w !== '`name`'))).toEqual([]);
  });
  it('tunnel fields and move fields are in the tunnel guide', () => {
    const tunnels = [...Object.values(L.maps), ...Object.values(L.grottoes)].flatMap((m) => (m.tunnel ? [m.tunnel] : []));
    expect(missing('docs/TUNNEL_ALGORITHMS.md', tunnels.flatMap((t) => [...Object.keys(t), ...t.moves.flatMap((m) => Object.keys(m))]))).toEqual([]);
  });
  it('areas and bonus fields are in the bonus guide', () => {
    expect(missing('docs/BONUSES.md', [...Object.values(L.grottoes).map((g) => g.name), ...Object.keys(L.treasure.doubloon), ...Object.keys(L.treasure.brick), ...Object.keys(L.maps.cave.portals!)])).toEqual([]);
  });
  it('swim and ride fields are in the swim guide', () => {
    expect(missing('docs/SWIM_AND_CURRENTS.md', [...Object.keys(L.swim), ...Object.keys(L.ride), ...L.swim.moves.map((m) => m.move)].map((w) => `\`${w}\``))).toEqual([]);
  });
  it('level names and fields are in the level guide', () => {
    expect(missing('docs/LEVELS.md', [...L.journey.stages.map((s) => s.name), ...[...Object.keys(L.journey), ...Object.keys(L.journey.scale.swim.hot), ...Object.keys(L.journey.aim.swim), ...Object.keys(L.journey.stages[0])].map((w) => `\`${w}\``)])).toEqual([]);
  });
  it('dives, handling types and dive fields are in the animal guide', () => {
    expect(missing('docs/ANIMALS_AND_DIVES.md', [...Object.keys(ROSTER.handling), ...Object.values(ROSTER.animals).flatMap((a) => (a.second ? [a.dive, a.second] : [a.dive])).flatMap((d) => [d.name, ...Object.keys(d).filter((k) => !['name', 'blurb'].includes(k))])])).toEqual([]);
  });
  it('every goal is in the levelling guide', () => {
    expect(missing('docs/PROGRESSION.md', Object.values(GOALS.kinds).map((k) => `| ${k.text} | ${k.need.join(' | ')} |`))).toEqual([]);
  });
  it('the readme and changelog name the current version', () => {
    expect(text('README.md')).toContain(pkg.version);
    expect(text('CHANGELOG.md')).toContain(`## ${pkg.version} `);
  });
});
