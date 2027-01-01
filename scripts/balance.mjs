// Plays thousands of runs with simulated players and prints how hard every map, difficulty, animal and dive is.
//   npm run balance            a minute or two
//   npm run balance -- 100     more runs per case, slower and steadier
import { readFileSync } from 'node:fs';
import { quantile, startWorkers, table } from './lib/workers.mjs';

const N = Number(process.argv[2] ?? 20);
const CAP = 120;
const levels = JSON.parse(readFileSync('src/pixel/levels.json', 'utf8'));
const { animals } = JSON.parse(readFileSync('src/pixel/animals.json', 'utf8'));
const maps = Object.keys(levels.maps);
const ids = Object.keys(animals).filter((id) => animals[id].status === 'playable');
const people = ['beginner', 'regular', 'skilled'];
const w = await startWorkers(process.cwd());
const cache = new Map();
const play = (job) => { const j = { diff: 'normal', animal: 'seal', dive: 0, seeds: N, cap: CAP, ...job }; const key = JSON.stringify(j); if (!cache.has(key)) cache.set(key, w.run({ job: j })); return cache.get(key); };
const med = (runs, key = 'score') => quantile(runs.map((r) => r[key]), 0.5);
// a plus sign: at least half the runs were still going when they were stopped
const shown = (runs) => `${med(runs)}${runs.filter((r) => !r.hit).length * 2 >= runs.length ? '+' : ''}`;
const share = (runs, test) => `${Math.round((runs.filter(test).length / runs.length) * 100)}%`;
const say = (title, text) => console.log(`\n## ${title}\n\n${text}`);

console.log(`Median scores of ${N} simulated runs per case, stopped at ${CAP} s. Same caves for everyone. A plus sign means at least half were still going.`);

const byDiff = await Promise.all(maps.map(async (map) => [levels.maps[map].name, levels.maps[map].lives,
  ...(await Promise.all(['easy', 'normal', 'hard'].flatMap((diff) => people.map(async (who) => shown(await play({ map, diff, who }))))))]));
say('Maps and difficulties (harbor seal)', table(['Map', 'Lives', ...['Easy', 'Normal', 'Hard'].flatMap((d) => people.map((p) => `${d}, ${p}`))], byDiff));

const start = await Promise.all(maps.map(async (map) => { const [b, r] = await Promise.all([play({ map, who: 'beginner' }), play({ map, who: 'regular' })]);
  const ends = {}; for (const x of r) if (x.hit) ends[x.hit] = (ends[x.hit] ?? 0) + 1;
  const all = [...b, ...r].filter((x) => x.hit);
  return [levels.maps[map].name, share(b, (x) => x.hit && x.sec < 5), share(r, (x) => x.hit && x.sec < 5), all.length ? share(all, (x) => x.sinceArea < 2) : '-', Object.entries(ends).sort((a, z) => z[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(', ')]; }));
say('How runs end (normal)', table(['Map', 'Beginner out within 5 s', 'Regular out within 5 s', 'Ends within 2 s of changing area', 'Regular: most common ends'], start));

const byAnimal = await Promise.all(ids.map(async (id) => [animals[id].name, animals[id].level, ...(await Promise.all(people.flatMap((who) => [['cave', 'crystal', 'kelp'], ['reef', 'sea', 'ruins']].map(async (set) => {
  const all = (await Promise.all(set.map((map) => play({ animal: id, map, who })))).map((r) => med(r)); return Math.round(all.reduce((a, b) => a + b, 0) / all.length); }))))]));
say('Animals (normal; average of the medians on three tunnels and three open-water maps)', table(['Animal', 'Label', ...people.flatMap((p) => [`${p}, tunnels`, `${p}, open water`])], byAnimal));

const byDive = await Promise.all(ids.map(async (id) => [animals[id].name, ...(await Promise.all([0, 1].flatMap((dive) => ['cave', 'kelp'].map(async (map) => shown(await play({ animal: id, map, who: 'regular', dive }))))))]));
say('First and second dive (normal, regular player)', table(['Animal', 'First, Sea Cave', 'First, Kelp Forest', 'Second, Sea Cave', 'Second, Kelp Forest'], byDive));

const open = maps.filter((map) => !levels.maps[map].tunnel);
const ways = await Promise.all(open.flatMap((map) => ['seal', 'sealion'].map(async (animal) => {
  const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 7919);
  const found = await Promise.all(seeds.map((seed) => w.run({ search: [map, animal, 'normal', seed, 900] })));
  const stuck = found.flatMap((f, i) => (typeof f === 'object' ? [`cave ${seeds[i]} at ${f.stuck} s (${f.at})`] : []));
  return [levels.maps[map].name, animals[animal].name, found.length, found.filter((f) => f === 'played').length, found.filter((f) => f === 'found').length, stuck.join(', ') || 'none']; })));
say('Is there always a way through? (open water, normal, first 15 s)', table(['Map', 'Animal', 'Caves searched', 'Way out played in the real game', 'Way found, not replayed', 'No way through'], ways));
w.stop();
