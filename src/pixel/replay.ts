/**
 * A run as data: enough to play it again exactly, and a short code that carries it in a link.
 *
 * The code holds a fingerprint of the version and every tuning number, because a run only repeats
 * against the numbers it was made with. Codes come from other people, so decoding trusts nothing.
 */

import { version } from '../../package.json';
import { playableIds, ROSTER } from './animals';
import { stageCount, stageOf } from './journey';
import { difficultyIds, LEVELS, mapIds, type Style } from './levels';

export interface RunRecord {
  seed: number; animal: string; map: string; difficulty: string;
  /** Animal level, which sets the perks. */
  level: number;
  /** Which of the animal's dives: 0, or 1 for the second. */
  dive: number;
  /** Arcade or Swim. */
  style: Style;
  /** The level, counted from 1, or 0 for an endless run. */
  stage: number;
  /** Height of the view. Open-water maps are laid out to fit it; tunnel maps are not affected. */
  height: number;
  /** Each tap: the step it landed on, and 1 for up, 0 for down, and in Swim 2 or 3 for letting go of up or down. */
  taps: [number, number][];
  steps: number; score: number;
}

const FORMAT = 4;
const MAX_STEPS = 60 * 60 * 30;
const MAX_CODE = 24000;

export function fingerprint(): number {
  let h = 0x811c9dc5;
  for (const ch of version + JSON.stringify(LEVELS) + JSON.stringify(ROSTER)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

export function encodeRun(run: RunRecord): string {
  const out: number[] = [FORMAT];
  const u32 = (n: number): void => { for (let i = 0; i < 4; i++) out.push((n >>> (i * 8)) & 255); };
  const int = (n: number): void => { while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); };
  u32(fingerprint());
  u32(run.seed);
  for (const n of [mapIds().indexOf(run.map), playableIds().indexOf(run.animal), difficultyIds().indexOf(run.difficulty), run.level, run.dive, run.style === 'swim' ? 1 : 0, run.stage, run.height, run.steps, run.score, run.taps.length]) int(n);
  let last = 0;
  for (const [step, kind] of run.taps) { int((step - last) * 4 + kind); last = step; }
  return btoa(out.map((b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The run in a code, or why it cannot be used: `damaged`, or `version` when it was made with other numbers. */
export function decodeRun(code: string): RunRecord | 'damaged' | 'version' {
  if (code.length > MAX_CODE || !/^[\w-]+$/.test(code)) return 'damaged';
  let bytes: string;
  try { bytes = atob(code.replace(/-/g, '+').replace(/_/g, '/')); } catch { return 'damaged'; }
  let at = 0;
  let bad = false;
  const byte = (): number => { if (at >= bytes.length) { bad = true; return 0; } return bytes.charCodeAt(at++); };
  const u32 = (): number => (byte() | (byte() << 8) | (byte() << 16) | (byte() << 24)) >>> 0;
  const int = (): number => {
    let n = 0;
    for (let i = 0; i < 5; i++) { const b = byte(); n += (b & 127) * 128 ** i; if (b < 128) return n; }
    bad = true;
    return 0;
  };
  if (byte() !== FORMAT) return 'damaged';
  if (u32() !== fingerprint()) return bad ? 'damaged' : 'version';
  const seed = u32();
  const map = mapIds()[int()];
  const animal = playableIds()[int()];
  const difficulty = difficultyIds()[int()];
  const level = int();
  const dive = int();
  const swim = int();
  const stage = int();
  const height = int();
  const steps = int();
  const score = int();
  const count = int();
  if (bad || !map || !animal || !difficulty || level < 1 || level > ROSTER.progression.curve.maxLevel || dive > 1 || swim > 1 || stage > stageCount() || (stage > 0 && stageOf(stage)!.map !== map) || height < 100 || height > 400
    || steps > MAX_STEPS || count < 1 || count > bytes.length) return 'damaged';
  const taps: [number, number][] = [];
  let step = 0;
  for (let i = 0; i < count; i++) { const n = int(); step += Math.floor(n / 4); taps.push([step, n % 4]); }
  if (bad || at !== bytes.length || taps[0][0] !== 0 || step > steps) return 'damaged';
  return { seed, animal, map, difficulty, level, dive, style: swim ? 'swim' : 'arcade', stage, height, taps, steps, score };
}
