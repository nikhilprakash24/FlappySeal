/**
 * Dive patterns: what the right-hand tap does, per animal.
 *
 * A dive is data (see animals.json), so a new pattern needs no code. No drawing and no DOM in here.
 * docs/ANIMALS_AND_DIVES.md explains every field.
 */

export interface DiveSpec {
  name: string;
  blurb: string;
  /**
   * Vertical speed over time as [step, pixels per step] keys, joined by straight lines; positive is down.
   * Gravity is off while it plays. Left out, the dive is a single downward push and gravity does the rest.
   */
  path?: [number, number][];
  /** Steps before a swim-up tap can interrupt. A tap during them is remembered and used straight after. */
  commit: number;
  /** First and last step during which the dive can break a cracked hatch. */
  smash: [number, number];
  /** Steps after the dive before the pattern can be used again. Until then the button gives a plain push. */
  cooldown: number;
  /** Nose-down lean, in pixels of drop per pixel of length. Sprite and hitboxes lean together. */
  tilt: number;
  /** Scroll speed multiplier while the dive plays. */
  surge?: number;
  /** True: obstacles cannot hurt the animal while the smash window is open. Rock still does. */
  guard?: boolean;
  /** True: the sprite rolls over as it goes. Looks only. */
  spin?: boolean;
}

/** Steps a dive lasts. A push dive "lasts" as long as its smash window. */
export const diveLength = (d: DiveSpec): number => (d.path ? d.path[d.path.length - 1][0] : d.smash[1]);

/** Vertical speed the pattern asks for at a step, or null when the dive leaves speed to gravity. */
export function diveSpeed(d: DiveSpec, step: number): number | null {
  if (!d.path) return null;
  let a = d.path[0];
  for (const b of d.path) {
    if (b[0] >= step) return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (step - a[0])) / (b[0] - a[0]);
    a = b;
  }
  return a[1];
}

/** Height relative to the start after each step: for drawings, tests and the simulated player. */
export function diveTrace(d: DiveSpec, push: { down: number; gravity: number; maxV: number; drag: number }): number[] {
  const out = [0];
  let vy = push.down;
  let y = 0;
  for (let i = 0; i < diveLength(d); i++) {
    const v = diveSpeed(d, i);
    vy = v ?? Math.min(push.maxV, (vy + push.gravity) * push.drag);
    out.push(y += vy);
  }
  return out;
}

/** The path as an inline picture: blue line, yellow while it can break a hatch. */
export function diveSvg(d: DiveSpec, push: { down: number; gravity: number; maxV: number; drag: number }): string {
  const trace = diveTrace(d, push);
  const pts = trace.map((y, i) => `${(6 + i * 1.6).toFixed(1)},${(18 + y).toFixed(1)}`).join(' ');
  const [from, to] = d.smash;
  const hot = trace.slice(from, to + 1).map((y, i) => `${(6 + (from + i) * 1.6).toFixed(1)},${(18 + y).toFixed(1)}`).join(' ');
  return `<svg class="dive" viewBox="0 0 96 78" role="img" aria-label="Path of the dive"><path d="M0 18H96" stroke="#2b3a78" stroke-dasharray="3 3"/><polyline points="${pts}" fill="none" stroke="#7df9ff" stroke-width="2"/><polyline points="${hot}" fill="none" stroke="#f7d51d" stroke-width="3"/><rect x="3" y="15" width="6" height="6" fill="#fff"/></svg>`;
}

/** Runs one animal's dive. The game asks it for a speed each step. */
export class Dive {
  private at = -1;
  private wait = 0;

  constructor(readonly spec: DiveSpec, private cooldownScale = 1) {}

  get active(): boolean { return this.at >= 0; }
  /** True while a swim-up tap has to wait. */
  get locked(): boolean { return this.active && this.at < this.spec.commit; }
  get smashing(): boolean { return this.active && this.at >= this.spec.smash[0] && this.at <= this.spec.smash[1]; }
  get guarded(): boolean { return this.spec.guard === true && this.smashing; }
  get surge(): number { return this.active ? this.spec.surge ?? 1 : 1; }
  get step(): number { return this.at; }
  /** 0 just used, 1 ready. */
  get ready(): number { const full = this.spec.cooldown * this.cooldownScale; return this.active ? 0 : full > 0 ? 1 - this.wait / full : 1; }

  /** Starts the pattern. False when it is still playing or recharging. */
  start(): boolean {
    const again = this.active && !this.spec.path;        // a push can be repeated at any time
    if ((this.active && !again) || this.wait > 0) return false;
    this.at = 0;
    return true;
  }

  stop(): void {
    if (!this.active) return;
    this.at = -1;
    this.wait = Math.round(this.spec.cooldown * this.cooldownScale);
  }

  /** Advances one step and returns the vertical speed to use, or null for ordinary physics. */
  tick(): number | null {
    if (!this.active) { if (this.wait > 0) this.wait--; return null; }
    const v = diveSpeed(this.spec, this.at);
    if (++this.at > diveLength(this.spec)) this.stop();
    return v;
  }
}
