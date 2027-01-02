/**
 * Tunnel generator: the cave the animal swims through, and everything placed inside it.
 *
 * No drawing and no DOM in here, so it runs the same in the game, the sandbox and plain tests.
 * docs/TUNNEL_ALGORITHMS.md explains each step and every number it reads.
 *
 * The order of work for each stretch of tunnel ("segment"):
 *   1. propose a shape  - a "move" from the level file sets where the middle goes and how tall the opening is
 *   2. plan the lane    - the safe height; it may only climb or sink as fast as the animal can
 *   3. carve            - rock is cut back wherever it would enter the clear corridor around the lane
 *   4. place things     - obstacles go beside the lane, coins on or near it
 */

import { LEVELS, type Difficulty, type MapConfig, type MoveEntry, type PieceEntry, type Range, type TunnelConfig } from './levels';

import { nextDoor, type Door } from './treasure';

export interface Box { x: number; y: number; w: number; h: number }
/** The least the generator needs to know about an obstacle: its width and where it is solid over time. */
export interface Solid { w: number; rects(t: number): Box[]; lead?: number }
export interface PieceAsk { piece: string; entry: PieceEntry; gapTop: number; gapBottom: number; y: number; seed: number }
export interface TunnelSpawn<T> { x: number; piece: string; obstacle: T; lane: number }

export interface TunnelOptions<T extends Solid> {
  map: MapConfig;
  diff: Difficulty;
  rnd: () => number;
  /** Height of the animal's solid area. */
  hitH: number;
  /** Vertical speed the animal can hold, in pixels per step. */
  climb: number;
  layoutOf(piece: string): 'gap' | 'float';
  make(ask: PieceAsk): T;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const smooth = (u: number): number => u * u * (3 - 2 * u);
/** Triangle wave: 0 at 0, 1 at a quarter, -1 at three quarters. */
const tri = (u: number): number => 1 - 4 * Math.abs(((((u + 0.25) % 1) + 1) % 1) - 0.5);

/** A small seeded random stream. */
const stream = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hash = (n: number): number => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};
/** Smooth 0..1 noise along x, used to roughen the rock outward (never inward). */
const noise = (seed: number, x: number, cell: number): number => {
  const i = Math.floor(x / cell);
  const a = (hash(seed + i * 7919) % 1000) / 1000;
  const b = (hash(seed + (i + 1) * 7919) % 1000) / 1000;
  return lerp(a, b, smooth((x - i * cell) / cell));
};

export class TunnelGen<T extends Solid> {
  /** Per world column: bottom edge of the roof, top edge of the floor, and the safe height. */
  readonly ceil: number[] = [];
  readonly floor: number[] = [];
  readonly lane: number[] = [];
  /** Things waiting to scroll into view, in order of x. */
  readonly spawns: TunnelSpawn<T>[] = [];
  readonly coins: { x: number; y: number }[] = [];
  /** Cracked hatches in the floor, and stretches with a current. World x. */
  readonly hatches: { x: number; w: number }[] = [];
  /** Pipes to other areas. */
  readonly doors: Door[] = [];
  readonly flows: { x: number; w: number; force: number }[] = [];
  /** Where each move began, for previews and reports. */
  readonly log: { x: number; move: string }[] = [];
  /** Obstacles placed so far, and obstacles the generator had to drop because nothing fitted. */
  n = 0;
  skipped = 0;

  private readonly t: TunnelConfig;
  private x = 0;
  private mid: number;
  private open: number;
  private offset = 0;
  private laneNow: number;
  private nextObstacle: number;
  private readonly seed: number;
  private readonly rShape: () => number;
  private readonly rObs: () => number;
  private readonly rCoin: () => number;
  private lastRest = 0;
  private prevMove = '';
  private prevDemand = 0;

  constructor(private o: TunnelOptions<T>) {
    if (!o.map.tunnel) throw new Error('map has no tunnel settings');
    this.t = o.map.tunnel;
    this.mid = this.t.worldHeight / 2;
    this.open = this.openAt(0);
    this.laneNow = this.mid;
    this.nextObstacle = this.t.view + 50;
    this.seed = (o.rnd() * 2 ** 32) >>> 0;
    // Three separate streams, so changing coins never moves rock, and changing obstacles never moves either.
    this.rShape = stream(this.seed ^ 0x51ed270b);
    this.rObs = stream(this.seed ^ 0x2545f491);
    this.rCoin = stream(this.seed ^ 0x9e3779b1);
  }

  /** How much a move asks of the player: 0 a rest, 1 ordinary, 2 a peak. Set `demand` on a move to override. */
  demandOf(m: MoveEntry): number {
    if (m.demand !== undefined) return m.demand;
    if (m.squeeze || m.teeth || m.zigzag) return 2;
    return (m.obstacles ?? 1) === 0 && !m.flow && !m.wave && !m.ledges ? 0 : 1;
  }

  /** 0 at the start of a run, 1 once the run has covered `rampDistance`. */
  progress(dist: number): number { return clamp(dist / Math.max(1, this.t.rampDistance), 0, 1); }
  speedAt(dist: number): number {
    const s = this.o.map.scroll;
    const v = lerp(s.start, s.max, this.progress(dist)) * this.o.diff.speed;
    // 16 is the widest animal: what counts is the water visible ahead of its nose
    const cap = this.t.minLookAhead ? (this.t.view - this.t.playerX - 16) / (60 * this.t.minLookAhead) : Infinity;
    return Math.min(v, cap);
  }
  /** Height of the corridor that is always kept clear around the lane. */
  corridorAt(dist: number): number {
    const g = this.o.map.gap;
    return lerp(g.start, g.min, this.progress(dist)) * this.o.diff.gap + Math.max(0, this.o.hitH - 6);
  }
  /** Usual roof-to-floor height before a move changes it. */
  openAt(dist: number): number { return lerp(this.t.open[0], this.t.open[1], this.progress(dist)) * this.o.diff.gap; }
  /** Steepest the lane may run, in pixels of height per pixel of travel. */
  slopeAt(dist: number): number { return (LEVELS.fairness.reach * this.o.climb) / this.speedAt(dist); }

  private range(r: Range, rnd: () => number = this.rShape): number { return r[0] + (r[1] - r[0]) * rnd(); }

  /** Each move's share at a given distance, after `fromDistance`. */
  moveShares(dist: number): { entry: MoveEntry; share: number }[] {
    const pool = this.t.moves.filter((m) => m.weight > 0 && (m.fromDistance ?? 0) <= dist);
    const total = pool.reduce((s, m) => s + m.weight, 0) || 1;
    return pool.map((m) => ({ entry: m, share: m.weight / total }));
  }

  /** Each piece's share at obstacle number n, after `from` and the difficulty's hazard multiplier. */
  pieceShares(n: number): { entry: PieceEntry; share: number }[] {
    const m = this.o.map;
    if (n < m.openers.count) return [{ entry: { piece: m.openers.piece, weight: 1 }, share: 1 }];
    const pool = m.pieces.filter((p) => (p.from ?? 0) <= n && p.weight > 0)
      .map((p) => ({ entry: p, w: p.weight * (p.hazard ? this.o.diff.hazards : 1) }));
    const total = pool.reduce((s, e) => s + e.w, 0) || 1;
    return pool.map((e) => ({ entry: e.entry, share: e.w / total }));
  }

  private pick<E>(pool: { entry: E; share: number }[], rnd: () => number = this.rShape): E {
    let roll = rnd();
    for (const e of pool) { roll -= e.share; if (roll <= 0) return e.entry; }
    return pool[pool.length - 1].entry;
  }

  /** The next portal, if this stretch has reached it. */
  private doorDue(x: number): { area: string; side: 1 | -1 } | null {
    const d = nextDoor(this.o.map.portals, this.seed, this.doors);
    return d && x >= d.at ? d : null;
  }

  /**
   * Chooses the next move with pacing in mind: a rest stretch every `pacing.restEvery` pixels,
   * never two peaks in a row, and never the same move twice running when there is another to pick.
   */
  private nextMove(x0: number): MoveEntry {
    const pc = this.t.pacing;
    if (pc && pc.restEvery > 0 && x0 - this.lastRest >= pc.restEvery) {
      this.lastRest = x0;
      return { move: 'rest', weight: 1, length: pc.restLength, drift: [0, 10], open: [1.1, 1.2], obstacles: 0, demand: 0 };
    }
    const all = this.moveShares(x0);
    if (!pc) return this.pick(all);
    let pool = all.filter((e) => e.entry.move !== this.prevMove);
    if (this.prevDemand >= 2) { const calm = pool.filter((e) => this.demandOf(e.entry) < 2); if (calm.length) pool = calm; }
    if (!pool.length) pool = all;
    const total = pool.reduce((sum, e) => sum + e.share, 0) || 1;
    return this.pick(pool.map((e) => ({ entry: e.entry, share: e.share / total })));
  }

  /** Makes sure the tunnel exists up to world column `until`. */
  ensure(until: number): void {
    while (this.x < until) this.segment();
  }

  private segment(): void {
    const t = this.t;
    const x0 = this.x;
    const first = x0 === 0;
    const door = first ? null : this.doorDue(x0);
    const mv: MoveEntry = first
      ? { move: 'start', weight: 1, length: [t.view + 30, t.view + 30], obstacles: 0 }
      : door ? { move: 'portal', weight: 1, length: [240, 240], open: [1.1, 1.1], obstacles: 0 }
      : this.nextMove(x0);
    // after a peak the next stretch is a breather: the same move, with fewer obstacles
    const breather = !first && !door && this.prevDemand >= 2 ? (t.pacing?.breather ?? 1) : 1;
    if (!first && !door) { this.prevDemand = mv.move === 'rest' ? 0 : this.demandOf(mv); if (mv.move !== 'rest') this.prevMove = mv.move; }
    const len = Math.max(40, Math.round(this.range(mv.length ?? [140, 220])));
    this.log.push({ x: x0, move: mv.move });

    const H = t.worldHeight;
    const rock = t.rockMin;
    const C = this.corridorAt(x0);                 // the corridor only shrinks, so the start value is the safe one
    const S = this.slopeAt(x0 + len);              // speed only rises, so the end value is the safe one
    const half = C / 2 + 1;
    const minOpen = Math.min(H - 2 * rock, C * t.tightest);
    const open1 = clamp(this.openAt(x0 + len) * this.range(mv.open ?? [1, 1]), minOpen, H - 2 * rock);

    // where the middle of the tunnel ends up; a drift that would leave the world turns the other way
    const drift = this.range(mv.drift ?? [0, 0]);
    const room = (d: number): number => Math.abs(clamp(this.mid + d, rock + open1 / 2, H - rock - open1 / 2) - this.mid);
    const dir = mv.dir === 'up' ? -1 : mv.dir === 'down' ? 1 : this.rShape() < 0.5 ? -1 : 1;
    const signed = room(drift * dir) >= room(-drift * dir) ? drift * dir : -drift * dir;
    const mid1 = clamp(this.mid + signed, rock + open1 / 2, H - rock - open1 / 2);

    const amp = this.range(mv.wave ?? [0, 0]);
    const wavelength = Math.max(40, this.range(mv.wavelength ?? [100, 150]));
    // moves without these fields must not draw from the generator, or every older map would change shape
    const zig = mv.zigzag ? this.range(mv.zigzag) : 0;
    const ledges = mv.ledges ? Math.max(1, Math.round(this.range(mv.ledges))) : 0;
    const squeeze = clamp(this.range(mv.squeeze ?? [0, 0]), 0, 1);

    // 1. proposed shape, before anything is checked for fairness
    const pc: number[] = [];
    const pf: number[] = [];
    const spine: number[] = [];
    const opens: number[] = [];
    for (let i = 0; i < len; i++) {
      const u = (i + 1) / len;
      const e = smooth(u);
      let O = lerp(this.open, open1, e);
      if (squeeze > 0) O -= (O - minOpen) * squeeze * Math.sin(Math.PI * u) ** 2;
      // a ledge is flat for its first half and slopes over its second
      const along = ledges ? (Math.floor(u * ledges - 1e-9) + smooth(clamp((u * ledges - Math.floor(u * ledges - 1e-9)) * 2 - 1, 0, 1))) / ledges : e;
      let E = lerp(this.mid, mid1, along) + zig * tri(i / wavelength) * Math.min(1, u * 6, (1 - u) * 6) + amp * Math.sin((2 * Math.PI * i) / wavelength) * Math.sin(Math.PI * u);
      E = clamp(E, rock + O / 2, H - rock - O / 2);
      spine.push(E); opens.push(O); pc.push(E - O / 2); pf.push(E + O / 2);
    }

    // 2a. things that pull the lane off the middle: obstacles to place, and teeth growing from the rock
    interface Stop { i: number; entry?: PieceEntry; off: number }
    const stops: Stop[] = [];
    const knots: { i: number; off: number }[] = [{ i: 0, off: this.offset }];
    const density = (mv.obstacles ?? 1) * breather;
    if (density > 0) {
      while (this.nextObstacle < x0 + len - 60) {
        const i = Math.max(0, Math.round(this.nextObstacle - x0));
        const entry = this.pick(this.pieceShares(this.n + stops.length), this.rObs);
        const side = this.rObs() < 0.5 ? -1 : 1;
        const off = side * this.range(t.laneSwing, this.rObs) * Math.max(0, (opens[i] - C) / 2);
        stops.push({ i, entry, off });
        knots.push({ i: i - 12, off }, { i: i + 46, off });
        const spacing = this.o.map.spacing;
        this.nextObstacle += (this.range(this.o.layoutOf(entry.piece) === 'gap' ? spacing.afterGap : spacing.afterFloat, this.rObs) * this.o.diff.spacing) / density;
      }
    } else {
      this.nextObstacle = Math.max(this.nextObstacle, x0 + len + 24);
    }
    if (mv.teeth) {
      let i = 30;
      let fromRoof = this.rShape() < 0.5;
      while (i < len - 30) {
        const hw = Math.round(this.range(mv.toothWidth ?? [10, 16]));
        const free = Math.max(0, opens[i] - C * 1.1);
        const depth = free * clamp(this.range(mv.teeth), 0, 1);
        for (let j = -hw; j <= hw; j++) {
          const k = i + j;
          if (k < 0 || k >= len) continue;
          const d = depth * (1 - Math.abs(j) / (hw + 1));
          if (fromRoof) pc[k] = Math.max(pc[k], spine[k] - opens[k] / 2 + d);
          else pf[k] = Math.min(pf[k], spine[k] + opens[k] / 2 - d);
        }
        const off = (fromRoof ? 1 : -1) * (free / 2) * 0.9;
        knots.push({ i: i - hw - 10, off }, { i: i + hw + 10, off });
        i += Math.round(this.range(mv.toothGap ?? [50, 70]));
        fromRoof = !fromRoof;
      }
    }
    let hatch: { i: number; w: number } | null = null;
    if (mv.hatch) {
      const w = Math.round(this.range(mv.hatch));
      const i = Math.round(len * 0.55);
      hatch = { i, w };
      const off = Math.max(0, (opens[Math.min(len - 1, i)] - C) / 2);   // the path skims the floor on its way over
      knots.push({ i: i - 30, off }, { i: i + w + 6, off });
    }
    knots.sort((a, b) => a.i - b.i);
    const offAt = (i: number): number => {
      let a = knots[0];
      for (const k of knots) {
        if (k.i > i) return a === k ? k.off : lerp(a.off, k.off, smooth(clamp((i - a.i) / Math.max(1, k.i - a.i), 0, 1)));
        a = k;
      }
      return a.off;
    };

    // 2b + 3. the lane follows its target no faster than the animal can, and the rock is carved around it
    let L = this.laneNow;
    for (let i = 0; i < len; i++) {
      const lo = Math.max(rock + half, pc[i] + half);
      const hi = Math.min(H - rock - half, pf[i] - half);
      const want = lo <= hi ? clamp(spine[i] + offAt(i), lo, hi) : clamp(spine[i], rock + half, H - rock - half);
      L += clamp(want - L, -S, S);
      const wx = x0 + i;
      const roughUp = t.roughness * noise(this.seed, wx, 9);
      const roughDown = t.roughness * noise(this.seed + 51, wx, 11);
      this.ceil.push(Math.max(1, Math.round(Math.min(pc[i], L - half) - roughUp)));
      this.floor.push(Math.min(H - 1, Math.round(Math.max(pf[i], L + half) + roughDown)));
      this.lane.push(L);
    }
    this.laneNow = L;
    this.offset = offAt(len);
    this.mid = spine[len - 1];
    this.open = opens[len - 1];
    this.x = x0 + len;

    if (hatch) {
      // a level slab, so it reads as something made and is met squarely; only ever cut downward
      let y = 0;
      for (let i = hatch.i; i < hatch.i + hatch.w; i++) y = Math.max(y, this.floor[x0 + i]);
      for (let i = hatch.i; i < hatch.i + hatch.w; i++) this.floor[x0 + i] = y;
      this.hatches.push({ x: x0 + hatch.i, w: hatch.w });
    }
    if (door) {
      // beside the corridor's middle, so it is entered on purpose, but still where the animal can follow
      const x = x0 + Math.round(len * 0.6);
      const lane = this.lane[x];
      const off = Math.max(17, C / 2 - 2);
      const fits = (s: number): boolean => lane + s * off - 14 >= 4 && lane + s * off + 14 <= H - 4;
      const side = fits(door.side) ? door.side : door.side > 0 ? -1 : 1;
      const y = lane + side * off;
      // cut the rock back round the mouth, easing in and out; only ever outward
      for (let i = -40; i <= 40; i++) {
        const give = 14 - 14 * smooth(clamp((Math.abs(i) - 12) / 28, 0, 1));
        const wx = x + i;
        if (give <= 0) continue;
        if (side > 0) this.floor[wx] = Math.max(this.floor[wx], Math.min(H - 1, Math.round(y + give)));
        else this.ceil[wx] = Math.min(this.ceil[wx], Math.max(1, Math.round(y - give)));
      }
      this.doors.push({ x, y, side, area: door.area, lane, used: false });
    }
    // a stretch that had to turn the other way for want of room takes its current with it
    if (mv.flow) this.flows.push({ x: x0, w: len, force: this.range(mv.flow) * (mv.dir && signed * dir < 0 ? -1 : 1) });
    if (mv.coinLine) {
      const weave = this.range(mv.coinWeave ?? [0, 0]);
      for (let i = first ? t.view : 10; i < len - 10; i += mv.coinLine) {
        const cx = x0 + Math.round(i);
        this.coins.push({ x: cx, y: clamp(this.lane[cx] + weave * Math.sin(i / 23), this.ceil[cx] + 5, this.floor[cx] - 5) });
      }
    }

    // 4. obstacles and coins, now that the real lane is known
    for (const s of stops) this.place(x0 + s.i, s.entry!, C);
  }

  /** Lowest and highest value of a column array over a span. */
  private span(a: number[], from: number, to: number): [number, number] {
    let lo = Infinity;
    let hi = -Infinity;
    for (let x = Math.max(0, Math.floor(from)); x <= Math.min(a.length - 1, Math.ceil(to)); x++) { lo = Math.min(lo, a[x]); hi = Math.max(hi, a[x]); }
    return [lo, hi];
  }

  private place(x: number, entry: PieceEntry, C: number): void {
    const t = this.t;
    const H = t.worldHeight;
    const seed = (this.rObs() * 2 ** 32) >>> 0;
    const layout = this.o.layoutOf(entry.piece);
    const probe = this.o.make({ piece: entry.piece, entry, gapTop: H / 2 - 20, gapBottom: H / 2 + 20, y: H / 2, seed });

    // A piece that swims toward the player is met earlier than where it appears, so a longer stretch must be safe.
    const charge = Array.isArray(entry.charge) ? (entry.charge as Range)[1] : typeof entry.charge === 'number' ? entry.charge : 0;
    const v = this.speedAt(x);
    const lead = probe.lead ?? 0;
    const back = charge > 0 ? ((t.view - t.playerX + lead) * charge) / (v + charge) - lead + 12 : 0;
    const from = x - Math.max(0, back) - 4;
    const to = x + probe.w + Math.max(0, -back) + 4;
    const [laneLo, laneHi] = this.span(this.lane, from, to);
    const [, roof] = this.span(this.ceil, from, to);
    const [ground] = this.span(this.floor, from, to);
    if (!Number.isFinite(laneLo)) { this.skipped++; return; }

    let obstacle: T | null = null;
    if (layout === 'gap') {
      const gapTop = Math.floor(laneLo - C / 2);
      const gapBottom = Math.ceil(laneHi + C / 2);
      if (ground - roof >= gapBottom - gapTop + 12) obstacle = this.o.make({ piece: entry.piece, entry, gapTop, gapBottom, y: (gapTop + gapBottom) / 2, seed });
    } else {
      let up = 0;
      let down = 0;
      for (let time = 0; time < 8; time += 0.2) {
        for (const r of probe.rects(time)) { up = Math.max(up, H / 2 - r.y); down = Math.max(down, r.y + r.h - H / 2); }
      }
      const clear = LEVELS.fairness.floatClearance;
      const above = laneLo - C / 2 - clear - down;
      const below = laneHi + C / 2 + clear + up;
      // a still piece may sit partly in the rock; one that swims must stay in open water the whole way
      const slack = charge > 0 ? 0 : 0.6;
      // No trap slots: if the water left on the far side of the piece is too small to be safe but big enough to
      // tempt, a still piece is pushed into the rock to shut it, and a swimming piece is not placed there.
      const tempting = (gap: number): boolean => gap > this.o.hitH && gap < C;
      const options: number[] = [];
      if (above - up * (1 - slack) >= roof + 1) {
        if (!tempting(above - up - roof)) options.push(above);
        else if (charge === 0) options.push(Math.min(above, roof + up * 0.5));
      }
      if (below + down * (1 - slack) <= ground - 1) {
        if (!tempting(ground - below - down)) options.push(below);
        else if (charge === 0) options.push(Math.max(below, ground - down * 0.5));
      }
      if (options.length) {
        const roll = this.rObs();
        let y = options[Math.floor(roll * options.length)];
        if (t.block !== undefined && options.length > 1) {
          // Swim: mostly the side that bars the middle of the tunnel, where a player who does nothing would drift
          const mid = (roof + ground) / 2;
          const [near, far] = [...options].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
          y = roll < t.block ? near : far;
        }
        obstacle = this.o.make({ piece: entry.piece, entry, gapTop: 0, gapBottom: 0, y, seed });
      }
    }
    if (!obstacle) { this.skipped++; return; }
    this.n++;
    this.spawns.push({ x, piece: entry.piece, obstacle, lane: (laneLo + laneHi) / 2 });

    const coins = this.o.map.coins;
    if (this.n > (coins.from ?? 0) && this.rCoin() < coins.chance) {
      const count = Math.round(this.range(coins.count, this.rCoin));
      const stray = this.range(coins.risk, this.rCoin) * 22 * (this.rCoin() < 0.5 ? -1 : 1);
      const start = x + obstacle.w + 10;
      for (let i = 0; i < count; i++) {
        const cx = Math.round(start + i * coins.step);
        if (cx >= this.lane.length) break;
        const arc = count > 1 ? Math.sin((i / (count - 1)) * Math.PI) : 1;
        this.coins.push({ x: cx, y: clamp(this.lane[cx] + stray * arc, this.ceil[cx] + 5, this.floor[cx] - 5) });
      }
    }
  }
}

/**
 * Independent fairness check, used by the tests: is there a path through these columns that never
 * climbs or sinks faster than `slope` and always has `clear` pixels of open water?
 * Returns the first column where no such path exists, or -1 when the stretch is passable.
 */
export function firstBlockedColumn(ceil: number[], floor: number[], slope: (x: number) => number, clear: (x: number) => number, startY: number): number {
  let lo = startY;
  let hi = startY;
  for (let x = 0; x < ceil.length; x++) {
    const half = clear(x) / 2;
    const s = slope(x);
    lo = Math.max(lo - s, ceil[x] + half);
    hi = Math.min(hi + s, floor[x] - half);
    if (lo > hi + 1e-6) return x;
  }
  return -1;
}
