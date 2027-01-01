// Measures how hard each level is, and how Easy, Normal and Hard compare in endless runs, in both modes.
//   npm run gradient             about a minute
//   npm run gradient -- 60       more runs per case, slower and steadier
//   npm run gradient -- levels   only the levels (or: endless)
//   npm run gradient -- fit arcade:17 arcade:22   only these, searching more caves
//   npm run gradient -- fit      sets every level's heat so its difficulty follows `journey.aim`, and saves levels.json
import { readFileSync, writeFileSync } from 'node:fs';
import { quantile, startWorkers, table } from './lib/workers.mjs';

const args = process.argv.slice(2);
const N = Number(args.find((a) => /^\d+$/.test(a)) ?? 30);
const only = args.find((a) => ['levels', 'endless', 'fit'].includes(a));
const FILE = 'src/pixel/levels.json';
const levels = JSON.parse(readFileSync(FILE, 'utf8'));
const { stages, aim } = levels.journey;
const people = ['beginner', 'regular', 'skilled'];
const styles = ['swim', 'arcade'];
const w = await startWorkers(process.cwd());
const sum = (list, key) => list.reduce((n, r) => n + Number(r[key]), 0);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const say = (title, text) => console.log(`\n## ${title}\n\n${text}`);
const job = (j) => w.run({ job: { animal: 'seal', diff: 'normal', dive: 0, seeds: N, cap: 120, ...j } });
// a level is one cave, so the same seed every time; each run is a different simulated person. `from` picks other people
const onStage = (i, j) => { const { heat, seed } = stages[i]; const cave = j.cave ?? seed[j.style]; return job({ cap: 180, map: stages[i].map, stage: i + 1, heat: heat[j.style], ...j, cave, seedList: Array(j.seeds ?? N).fill(cave) }); };
const hitsOn = (i, style, more = {}) => Promise.all(people.map(async (who) => { const r = await onStage(i, { who, style, endless: true, ...more }); return sum(r, 'hits') / r.length; }));
/** Times hit per run that level i should cost. Three levels make a world: it opens below the trend and ends above it. */
const target = (i, style) => { const a = aim[style]; return (a.first + (a.last - a.first) * (i / (stages.length - 1)) ** a.curve) * (1 + ((i % 3) - 1) * a.dip); };

if (only === 'fit') {
  const off = (i, style, { heat, hits }) => Math.abs(Math.log((mean(hits) + 0.25) / (target(i, style) + 0.25)))       // how far from the aim, as a ratio
    + 0.4 * Math.abs(heat - i / (stages.length - 1))                                                   // a level should also look as hard as its place
    + Math.max(0, hits[2] - hits[1] - 0.3) + Math.max(0, hits[1] - hits[0] - 0.3);                     // a cave that punishes better players has a trap in it
  const picked = args.filter((a) => /^(swim|arcade):\d+$/.test(a));
  // eight runs flatter a lucky cave, so picked levels take a longer list into the second round
  const caves = Array.from({ length: picked.length && picked.length < 7 ? 15 : 5 }, (_, k) => k);
  await Promise.all(stages.flatMap((s, i) => styles.filter((style) => !picked.length || picked.includes(`${style}:${i + 1}`)).map(async (style) => {
    const place = i / (stages.length - 1);
    const best = async (tries, seeds) => (await Promise.all(tries.map(async ([cave, heat]) => ({ cave, heat, hits: await hitsOn(i, style, { cave, heat, seeds }) }))))
      .sort((a, b) => off(i, style, a) - off(i, style, b));
    // several caves at a few heats near the level's place, then the closest few again with more people
    const heats = [...new Set([-0.14, -0.05, 0.05, 0.14].map((d) => Math.round(Math.max(0, Math.min(1, place + d)) * 100) / 100))];
    const rough = await best(caves.flatMap((k) => heats.map((h) => [101 + i * 37 + k * 1009, h])), 8);
    const top = (await best(rough.slice(0, picked.length ? 12 : 5).map((r) => [r.cave, r.heat]), 30))[0];
    s.heat[style] = top.heat;
    s.seed[style] = top.cave;
  })));
  writeFileSync(FILE, `${JSON.stringify(levels, null, 2)}\n`);
}

if (only !== 'endless') {
  const rows = await Promise.all(stages.map(async (s, i) => {
    const row = [i + 1, s.name];
    for (const style of styles) {
      const [hits, runs] = await Promise.all([hitsOn(i, style, { from: 500 }), Promise.all(people.map((who) => onStage(i, { who, style, from: 500, heat: s.heat[style] })))]);
      row.push(s.heat[style], target(i, style).toFixed(2), mean(hits).toFixed(2), ...runs.map((r) => `${Math.round((sum(r, 'won') / r.length) * 100)}%`), Math.round(quantile(runs[2].map((r) => r.sec), 0.5)));
    }
    return row;
  }));
  say('Levels: hits per run, and share of runs that reach the finish (harbor seal)', table(['Level', 'Name', ...styles.flatMap((s) => [`${s}: heat`, 'aim', 'hits', ...people, 'seconds'])], rows));
}

if (!only || only === 'endless') {
  const diffs = Object.keys(levels.difficulties);
  for (const style of styles) {
    const rows = await Promise.all(Object.keys(levels.maps).map(async (map) => {
      const cells = await Promise.all(diffs.map(async (diff) => {
        const ask = (who, more) => job({ map, diff, who, style, cap: 90, ...more });
        const [b, r, ends] = await Promise.all([ask('beginner', { endless: true }), ask('regular', { endless: true }), ask('regular')]);
        const sec = quantile(ends.map((x) => x.sec), 0.5);
        return [(mean([b, r].map((x) => sum(x, 'hits') / sum(x, 'sec'))) * 60).toFixed(1), sec > 89 ? '90+' : Math.round(sec)];
      }));
      return [levels.maps[map].name, ...cells.map((c) => c[0]), ...cells.map((c) => c[1])];
    }));
    say(`Endless, ${style}: hits a minute (beginner and regular), and median seconds a regular lasts, stopped at 90`, table(['Map', ...diffs.map((d) => `${d}, hits`), ...diffs.map((d) => `${d}, seconds`)], rows));
  }
  const taps = await Promise.all(styles.map(async (style) => [style, ...(await Promise.all([...people, 'perfect'].map(async (who) => {
    const runs = (await Promise.all(['cave', 'kelp', 'moon'].map((map) => job({ map, who, style, endless: true, cap: 60 })))).flat();
    return Math.round((sum(runs, 'presses') / sum(runs, 'sec')) * 60);
  })))]));
  say('Presses a minute', table(['Mode', ...people, 'never makes a mistake'], taps));
}
w.stop();
