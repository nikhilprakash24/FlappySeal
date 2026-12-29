// Reads run links sent by testers, plays them back and compares the people with the simulated players.
//   npm run runs -- links.txt       a file with links in it, one or more per line; other text is ignored
// A run only replays on the version that made it, so each version is checked out from its tag into a temporary folder.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { quantile, startWorkers, table } from './lib/workers.mjs';

const file = process.argv[2];
if (!file || !existsSync(file)) { console.error('Usage: npm run runs -- links.txt'); process.exit(1); }
const here = process.cwd();
const own = JSON.parse(readFileSync('package.json', 'utf8')).version;
const links = [...new Map([...readFileSync(file, 'utf8').matchAll(/(?:\/v(\d[\w.-]*)\/)?#run=([\w-]+)/g)].map((m) => [m[2], { version: m[1] ?? own, code: m[2] }])).values()];
if (!links.length) { console.error('No run links found in that file.'); process.exit(1); }

const runs = [];
const skipped = [];
for (const version of new Set(links.map((l) => l.version))) {
  const mine = links.filter((l) => l.version === version);
  let root = here;
  let temp = '';
  try {
    if (version !== own) {
      temp = mkdtempSync(join(tmpdir(), 'flappyseal-version-'));
      root = join(temp, 'game');
      execFileSync('git', ['worktree', 'add', '--detach', root, `v${version}`], { stdio: 'pipe' });
      cpSync(join(here, 'src/pixel/audit'), join(root, 'src/pixel/audit'), { recursive: true });
      symlinkSync(join(here, 'node_modules'), join(root, 'node_modules'));
    }
    const w = await startWorkers(root);
    const read = await Promise.all(mine.map((l) => w.run({ code: l.code })));
    w.stop();
    read.forEach((r) => (typeof r === 'string' ? skipped.push(`${version}: ${r === 'version' ? 'made with other tuning numbers' : 'damaged link'}`) : runs.push({ version, ...r })));
  } catch (e) {
    skipped.push(`${mine.length} from ${version}: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`);
  } finally {
    if (temp) { try { execFileSync('git', ['worktree', 'remove', '--force', root], { stdio: 'pipe' }); } catch { /* never added */ } rmSync(temp, { recursive: true, force: true }); }
  }
}

console.log(`${runs.length} runs read${skipped.length ? `, ${skipped.length} problems:\n- ${skipped.join('\n- ')}` : '.'}\n`);
if (!runs.length) process.exit(0);
const closest = (r) => Object.entries(r.like).sort((a, b) => Math.abs(Math.log((a[1] + 2) / (r.score + 2))) - Math.abs(Math.log((b[1] + 2) / (r.score + 2))))[0][0];
console.log(table(['Version', 'Map', 'Animal', 'Difficulty', 'Score', 'Seconds', 'Ended by', 'Same cave: beginner / regular / skilled', 'Closest'],
  runs.map((r) => [r.version, r.map, r.animal, r.difficulty, r.replayed === r.score ? r.score : `${r.score} (replays as ${r.replayed})`, r.sec, r.hit || '-', Object.values(r.like).join(' / '), closest(r)])));
const mid = (key, q = 0.5) => quantile(runs.map((r) => r[key]), q);
const share = Object.fromEntries(['beginner', 'regular', 'skilled'].map((p) => [p, runs.filter((r) => closest(r) === p).length]));
console.log(`\nMedian score ${mid('score')}, median length ${mid('sec')} s. Closest to: ${Object.entries(share).map(([k, n]) => `${k} ${n}`).join(', ')}.`);
console.log(`Tapping: usual gap ${mid('usualGap')} steps, quickest ${mid('quickGap')}; ${Math.round(mid('downShare') * 100)}% of taps are dives. Tunnels: swims ${Math.abs(mid('offset'))} px ${mid('offset') > 0 ? 'below' : 'above'} the safe line, wandering ${mid('wander')} px.`);
if (runs.length < 30) console.log(`\nToo few to change the game on: about 30 runs from several people are needed, and these are ${runs.length}.`);
