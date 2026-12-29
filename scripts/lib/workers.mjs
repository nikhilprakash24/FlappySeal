// Bundles src/pixel/audit/cli.ts from any copy of the game and runs work on it in parallel, without a browser.
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';

// a canvas that accepts every call and draws nothing
const stub = `const __c = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => __c, width: 0, height: 0, style: {} }) };`;

export async function startWorkers(root) {
  const dir = mkdtempSync(join(tmpdir(), 'flappyseal-audit-'));
  await build({
    configFile: false, root, logLevel: 'error', publicDir: false,
    build: { ssr: join(root, 'src/pixel/audit/cli.ts'), outDir: dir, emptyOutDir: false, target: 'node22', minify: false, rollupOptions: { output: { entryFileNames: 'cli.mjs', banner: stub, inlineDynamicImports: true } } },
  });
  const kids = Array.from({ length: Math.max(1, Math.min(8, availableParallelism())) }, () => fork(join(dir, 'cli.mjs'), ['work']));
  const queue = [];
  const waiting = new Map();
  let id = 0;
  const feed = (kid) => { const next = queue.shift(); kid.busy = Boolean(next); if (next) kid.send(next); };
  for (const kid of kids) {
    kid.on('message', ({ id: n, out }) => { waiting.get(n).resolve(out); waiting.delete(n); feed(kid); });
    kid.on('exit', (code) => { if (code) for (const w of waiting.values()) w.reject(new Error(`a worker stopped with code ${code}`)); });
  }
  return {
    run: (work) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); queue.push({ id, ...work }); const idle = kids.find((k) => !k.busy); if (idle) feed(idle); }),
    stop: () => { kids.forEach((k) => k.kill()); rmSync(dir, { recursive: true, force: true }); },
  };
}

export const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];
export const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
