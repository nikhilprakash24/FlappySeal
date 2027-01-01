/**
 * Looks for the later maps. A backdrop is mostly data (water, light, ridges, drifting specks) plus one
 * painted feature that makes the place recognisable, so a new look is a new entry in LOOKS.
 */

import {
  bobber, column, FLOOR_H, hash, INK, mod, paintRock, R, ridge, staticObstacle,
  type Ctx, type Obstacle, type Pal, type Rect,
} from './draw';

type Paint = (c: Ctx, W: number, H: number, scroll: number, t: number) => void;

export interface TunnelSkin { base: string; light: string; dark: string; deep: string; dim: string; weed?: [string, string] }

export interface Look {
  /** Bands from the surface down. */
  water: string[];
  /** Slanting light: colour as "r,g,b", strength, spacing, width, and how deep it reaches (0-1). */
  rays?: { rgb: string; alpha: number; pitch: number; width: number; reach: number };
  /** Far ridges: colour, base height, variation, seed, step, share of the scroll speed. */
  ridges: [string, number, number, number, number, number][];
  /** Small drifting things: how many, colours, upward speed (negative sinks), sideways sway. */
  specks: { n: number; colors: string[]; rise: number; sway: number };
  ground: { base: string; top: string; fleck: string };
  skin: TunnelSkin;
  dark?: boolean;
  /** The one thing that makes this place itself; drawn behind the ridges. */
  feature: Paint;
}

const paintLook = (k: Look): Paint => (c, W, H, scroll, t) => {
  const floor = H - FLOOR_H;
  const n = k.water.length;
  k.water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / n), W, Math.ceil(floor / n) + 1));
  if (k.rays) {
    const { rgb, alpha, pitch, width, reach } = k.rays;
    const deep = floor * reach;
    for (let i = 0; i <= Math.ceil(W / pitch); i++) for (let y = 0; y < deep; y += 2) {
      c.fillStyle = `rgba(${rgb},${(alpha * (1 - y / deep)).toFixed(3)})`;
      c.fillRect(Math.round(i * pitch - 8 + y / 3 + Math.sin(t * 0.4 + i) * 2), y, width + (i % 2) * 2, 2);
    }
  }
  k.feature(c, W, H, scroll, t);
  for (const [color, base, amp, seed, step, share] of k.ridges) ridge(c, W, floor, color, base, amp, seed, step, scroll * share);
  for (let i = 0; i < k.specks.n; i++) {
    const x = mod(hash(i + 15) % W - scroll * 0.3 + Math.sin(t + i) * k.specks.sway, W);
    const y = mod(hash(i + 60) % floor - t * k.specks.rise * (1 + (i % 3) * 0.4), floor);
    R(c, k.specks.colors[i % k.specks.colors.length], x, y, i % 6 === 0 ? 2 : 1, 1);
  }
  R(c, k.ground.base, 0, floor, W, FLOOR_H);
  R(c, k.ground.top, 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) { const h = hash((x + s0) * 3 + 321); if (h % 4 === 0) R(c, k.ground.fleck, x, floor + 2 + ((h >>> 4) % 5)); }
};

/** Repeats something along a parallax layer: `each` gets the screen x and a stable number per copy. */
const along = (W: number, pitch: number, offset: number, each: (x: number, id: number) => void): void => {
  for (let i = Math.floor(offset / pitch) - 1; i <= Math.floor((offset + W) / pitch) + 1; i++) each(Math.round(i * pitch - offset), hash(i + 4000));
};

export const LOOKS = {
  // tall kelp from seabed to surface
  kelp: {
    water: ['#7fc48a', '#5fae7c', '#469770', '#338063', '#256a56', '#1a5548', '#12423b', '#0c312f'],
    rays: { rgb: '240,255,190', alpha: 0.2, pitch: 24, width: 6, reach: 0.85 },
    ridges: [['#17503f', 8, 12, 21, 8, 0.2]],
    specks: { n: 16, colors: ['#e6ffd0', '#b7e8a6'], rise: 5, sway: 3 },
    ground: { base: '#5d5a35', top: '#8d8a52', fleck: '#46431f' },
    skin: { base: '#4b5b3c', light: '#7f9358', dark: '#313f2b', deep: '#1f2a1f', dim: 'rgba(6,24,18,.24)', weed: ['#3f8f3f', '#a4cc4e'] },
    feature: (c, W, H, scroll, t) => {
      for (const [share, pitch, col, leaf] of [[0.12, 19, '#3a8a60', '#469770'], [0.28, 31, '#1f6a48', '#3a8a50']] as [number, number, string, string][]) {
        along(W, pitch, scroll * share, (x, id) => {
          for (let y = 0; y < H; y++) {
            const px = x + (id % 11) + Math.round(Math.sin(t * 0.7 + y * 0.05 + id) * 3);
            R(c, col, px, y, 2, 1);
            if ((y + id) % 11 < 3) R(c, leaf, px + ((y + id) % 22 < 11 ? 2 : -4), y, 4, 1);
          }
        });
      }
    },
  },
  // northern lights through the ice
  glacier: {
    water: ['#12294f', '#163660', '#1b4672', '#205784', '#246793', '#22608a', '#1c4f77', '#163f63'],
    ridges: [['#2f7fa8', 12, 26, 71, 9, 0.14], ['#23658c', 5, 14, 19, 6, 0.3]],
    specks: { n: 30, colors: ['#ffffff', '#cfeefb'], rise: -4, sway: 4 },
    ground: { base: '#3c6f93', top: '#dff5ff', fleck: '#8fc6de' },
    skin: { base: '#8fc9e4', light: '#f0fcff', dark: '#4f93bb', deep: '#336f98', dim: 'rgba(6,18,44,.2)', weed: ['#cfeefb', '#ffffff'] },
    feature: (c, W, H, scroll, t) => {
      for (const [y0, rgb, sp] of [[14, '110,255,190', 0.5], [30, '140,170,255', 0.35], [22, '230,130,255', 0.27]] as [number, string, number][]) {
        for (let x = 0; x < W; x++) {
          const y = y0 + Math.sin((x + scroll * 0.1) * 0.05 + t * sp) * 9 + Math.sin(x * 0.13 - t * sp) * 3;
          for (let j = 0; j < 4; j++) { c.fillStyle = `rgba(${rgb},${0.34 - j * 0.08})`; c.fillRect(x, Math.round(y + j * 6), 1, 6); }
        }
      }
      along(W, 13, scroll * 0.2, (x, id) => { const n = 8 + (id % 26); for (let y = 0; y < n; y++) { const w = Math.max(1, Math.round(5 * (1 - y / n))); R(c, '#4f93bb', x - w, y, w * 2, 1); } });
      void H;
    },
  },
  // lava light from below, smoke columns, embers going up
  volcano: {
    water: ['#1a0f22', '#241226', '#321529', '#45192a', '#5c2029', '#782b26', '#983c23', '#b9521f'],
    ridges: [['#2b1220', 16, 30, 311, 10, 0.14], ['#1b0c17', 7, 16, 173, 6, 0.32]],
    specks: { n: 26, colors: ['#ffd24a', '#ff7a2a', '#ffb347'], rise: 13, sway: 5 },
    ground: { base: '#2a0f12', top: '#ff7a2a', fleck: '#ffd24a' },
    skin: { base: '#3b2430', light: '#6d3f46', dark: '#24141f', deep: '#150b14', dim: 'rgba(10,2,8,.2)', weed: ['#ff7a2a', '#ffd24a'] },
    feature: (c, W, H, scroll, t) => {
      along(W, 58, scroll * 0.1, (x, id) => {
        const top = H * 0.42 + (id % 22);
        for (let y = Math.round(top); y < H; y++) { const w = Math.round(5 + (y - top) * 0.42); R(c, '#3a1626', x - w, y, w * 2, 1); }
        // kept dull and thin: a bright flat cap reads as something to dodge
        R(c, '#7d3426', x - 4, top, 8, 1); R(c, '#66282a', x - 1, top + 1, 2, 10 + (id % 9)); R(c, '#66282a', x + 2, top + 5, 1, 12);
        for (let i = 0; i < 9; i++) { const up = mod(t * 6 + i * 9, 81); c.globalAlpha = 0.4 * (1 - up / 81); R(c, '#8a5a6a', x - 3 + Math.sin(up * 0.12 + id) * 4, top - up, 4 + up / 12, 4); }
        c.globalAlpha = 1;
      });
    },
  },
  // giant crystals growing out of the dark
  crystal: {
    water: ['#2a1a5c', '#321f6c', '#3b257b', '#432b87', '#4a318f', '#432c84', '#372370', '#2a1a58'],
    ridges: [['#24154e', 8, 14, 33, 5, 0.3]],
    specks: { n: 22, colors: ['#ffffff', '#ffb8f4', '#9ff3ff'], rise: 2, sway: 2 },
    ground: { base: '#2b1a55', top: '#8d6be0', fleck: '#c9a2ff' },
    skin: { base: '#4a3a86', light: '#8f78d8', dark: '#30245f', deep: '#1e163f', dim: 'rgba(12,4,34,.22)', weed: ['#ff8ae2', '#7df9ff'] },
    feature: (c, W, H, scroll, t) => {
      along(W, 27, scroll * 0.16, (x, id) => {
        const [body, edge] = id % 3 === 0 ? ['#a14fc4', '#ffa6f2'] : id % 3 === 1 ? ['#4d63cf', '#9fd0ff'] : ['#3a93b8', '#aef8ff'];
        const n = 34 + (id % 46);
        const up = id % 4 !== 0;
        const slant = ((id >>> 5) % 7 - 3) / 14;
        for (let j = 0; j < n; j++) {
          const w = Math.min(6, 1 + (j >> 1));
          const y = up ? H - n + j : n - j;
          const px = x + (n - j) * slant;
          R(c, body, px - w, y, w * 2, 1); R(c, edge, px - w, y, 1 + (w >> 2), 1);
        }
        const tw = Math.sin(t * 2 + id);
        if (tw > 0.7) { const y = up ? H - n + 8 : n - 8; R(c, '#ffffff', x + n * slant - 2, y, 5, 1); R(c, '#ffffff', x + n * slant, y - 2, 1, 5); }
      });
    },
  },
  // hulls on their sides, masts against the light
  wrecks: {
    water: ['#c2b878', '#a9a870', '#8c9668', '#708361', '#576f59', '#435c50', '#334a45', '#263a39'],
    rays: { rgb: '255,240,180', alpha: 0.22, pitch: 34, width: 9, reach: 0.7 },
    ridges: [['#34483f', 5, 9, 61, 9, 0.28]],
    specks: { n: 14, colors: ['#f1e6b0', '#d6cf98'], rise: 3, sway: 4 },
    ground: { base: '#6a6242', top: '#b5a970', fleck: '#4c4630' },
    skin: { base: '#5f5a45', light: '#958c66', dark: '#3f3c30', deep: '#29281f', dim: 'rgba(14,16,8,.24)', weed: ['#5f7a3a', '#9cab55'] },
    feature: (c, W, H, scroll) => {
      along(W, 104, scroll * 0.14, (x, id) => {
        const y0 = H - 40 - (id % 16);
        const col = '#51664f';
        for (let j = 0; j < 30; j++) { const half = 36 - Math.round((j * j) / 28); R(c, col, x - half + Math.round(j * 0.4), y0 + j, half * 2, 1); }
        R(c, col, x + 27, y0 - 9, 12, 10); R(c, col, x - 44, y0 - 2, 14, 2);
        for (const [dx, h] of [[-16, 52], [8, 62 + (id % 14)]]) {
          for (let j = 0; j < h; j++) R(c, col, x + dx + j * 0.16, y0 - j, 2, 1);
          R(c, col, x + dx - 6 + h * 0.11, y0 - h * 0.7, 18, 1); R(c, col, x + dx - 3 + h * 0.14, y0 - h * 0.9, 12, 1);
          for (let j = 0; j < 14; j++) if ((id >>> (j % 9)) % 3) R(c, '#637a5c', x + dx - 4 + j + h * 0.11, y0 - h * 0.7 + 1, 1, 4 + (hash(id + j) % 9));
        }
        for (let i = 0; i < 5; i++) R(c, '#8c9668', x - 24 + i * 11, y0 + 7, 3, 3);
      });
    },
  },
  // night: a moon on the surface and its road of light
  moon: {
    dark: true,
    water: ['#1c2f6e', '#192a63', '#152457', '#121e4b', '#0f193f', '#0c1434', '#0a1029', '#070b1f'],
    ridges: [['#0d1640', 14, 22, 511, 9, 0.14], ['#090f2c', 6, 13, 273, 6, 0.3]],
    specks: { n: 26, colors: ['#8fb4ff', '#dfe9ff', '#7df9ff'], rise: 2, sway: 3 },
    ground: { base: '#0c1230', top: '#3b4f9a', fleck: '#7df9ff' },
    skin: { base: '#2a3566', light: '#5b6cb8', dark: '#182046', deep: '#0d122b', dim: 'rgba(2,4,20,.18)', weed: ['#3fd0c0', '#7df9ff'] },
    feature: (c, W, H, scroll, t) => {
      const mx = Math.round(W * 0.62 - mod(scroll * 0.01, 20));
      for (let y = -13; y <= 13; y++) { const w = Math.round(Math.sqrt(170 - y * y)); R(c, '#f6f2d4', mx - w, 24 + y, w * 2, 1); }
      R(c, '#d9d4b0', mx - 6, 18, 5, 4); R(c, '#d9d4b0', mx + 2, 27, 6, 4); R(c, '#d9d4b0', mx - 3, 31, 3, 2);
      for (let y = 40; y < H - 30; y += 3) { const w = 3 + (hash(y) % 9); c.globalAlpha = 0.5 * (1 - y / H); R(c, '#cfdcff', mx - w + Math.sin(t * 1.4 + y) * 4, y, w * 2, 1); }
      c.globalAlpha = 1;
    },
  },
  // the bonus passage: warm, safe, full of gold
  pearl: {
    water: ['#7a4a86', '#8c5490', '#a06296', '#b57399', '#c9869a', '#dc9b9c', '#ecb2a0', '#f8caa6'],
    rays: { rgb: '255,245,210', alpha: 0.25, pitch: 28, width: 7, reach: 0.9 },
    ridges: [['#b3708f', 10, 14, 13, 8, 0.25]],
    specks: { n: 30, colors: ['#fff7d6', '#ffe08a', '#ffffff'], rise: 6, sway: 4 },
    ground: { base: '#f3d6a8', top: '#fff3d6', fleck: '#e0b47a' },
    skin: { base: '#c98fa6', light: '#ffe0dc', dark: '#99617f', deep: '#6f4365', dim: 'rgba(60,20,60,.12)', weed: ['#ffe08a', '#fff7d6'] },
    feature: (c, W, H, scroll, t) => along(W, 46, scroll * 0.18, (x, id) => {
      const y0 = H - 26 - (id % 40);
      for (let j = 0; j < 9; j++) { const w = Math.round(13 * Math.sin(((j + 1) / 10) * Math.PI * 0.5)); R(c, '#d98fa8', x - w, y0 - 14 + j, w * 2, 1); R(c, '#d98fa8', x - 13 + j, y0 + j, 26 - j * 2, 1); }
      for (let i = -2; i <= 2; i++) R(c, '#f0b3bd', x + i * 5, y0 - 10 + Math.abs(i) * 2, 1, 7);
      R(c, '#fffaf0', x - 2, y0 - 3, 5, 5); R(c, '#ffffff', x - 1, y0 - 2 + (Math.sin(t * 2 + id) > 0 ? 0 : 1), 2, 1);
    }),
  },
} satisfies Record<string, Look>;

export type LookId = keyof typeof LOOKS;
export const LOOK_THEMES = Object.fromEntries(Object.entries(LOOKS).map(([id, k]) => [id, { dark: 'dark' in k && k.dark === true, ceiling: 0, background: paintLook(k) }])) as
  Record<LookId, { dark: boolean; ceiling: number; background: Paint }>;
export const LOOK_SKINS = Object.fromEntries(Object.entries(LOOKS).map(([id, k]) => [id, k.skin])) as Record<LookId, TunnelSkin>;

// ---------------------------------------------------------------------------
// Obstacles for these maps
// ---------------------------------------------------------------------------

export const MOSS: Pal = { base: '#56683f', light: '#8fa85a', dark: '#36452b' };
export const EMBER: Pal = { base: '#4a2a2e', light: '#7a4440', dark: '#24121a' };
export const AMETHYST: Pal = { base: '#8a5fd0', light: '#e0c4ff', dark: '#573896' };
const KELP: Pal = { base: '#6f8f2f', light: '#b4cc4e', dark: '#46611f' };

/** Kelp Forest: a mossy rock trailing weed above, a thick bundle of kelp below. */
export function kelpGate(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    paintRock(c, 17, gapTop, seed, rects, MOSS, ['#6f8f2f', '#b4cc4e']);
    [[-6, 7 + (seed % 5)], [6, 5 + ((seed >>> 3) % 5)], [0, 0]].forEach(([dx, drop], s) => {
      const top = gapBottom + drop;
      column(c, 17 + dx, top + 1, floor - 1, () => 2, KELP, rects);
      for (let y = top + 5 + s * 2; y < floor - 4; y += 8) {
        const dir = (y >> 3) % 2 ? 1 : -1;
        const lx = 17 + dx + (dir > 0 ? 2 : -8);
        R(c, INK, lx - 1, y - 1, 8, 4); R(c, KELP.base, lx, y, 6, 2); R(c, KELP.light, lx, y, 6, 1);
      }
      R(c, KELP.light, 16 + dx, top + 2, 2, 2);
    });
  });
}

/** Crystal Hollow: shards pointing at each other from roof and floor. */
export function crystalGate(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  const pals: Pal[] = [AMETHYST, { base: '#4fb3d8', light: '#d6fbff', dark: '#2b6f9c' }, { base: '#d85fb8', light: '#ffd0f2', dark: '#8f3379' }];
  return staticObstacle(34, H, (c, rects) => {
    const shard = (dx: number, len0: number, hw: number, up: boolean, p: Pal): void => {
      const tip = up ? gapBottom + len0 : gapTop - len0 - 1;
      const width = (y: number): number => Math.min(hw, 1 + Math.abs(y - tip) * 0.4);
      if (up) column(c, 17 + dx, tip, floor - 1, width, p, rects); else if (tip > 1) column(c, 17 + dx, 0, tip, width, p, rects);
      for (let i = 6; i < 40; i += 9) { const y = up ? tip + i : tip - i; if (y > 1 && y < floor - 2) R(c, '#ffffff', 16 + dx, y, 1, 3); }
    };
    for (const up of [true, false]) {
      const s = up ? seed : seed >>> 7;
      shard(-7, 9 + (s % 7), 4, up, pals[(s + 1) % 3]);
      shard(8, 6 + ((s >>> 2) % 8), 4, up, pals[(s + 2) % 3]);
      shard(0, 0, 6, up, pals[s % 3]);
    }
  });
}

/** Ember Vents: glowing cracks painted over a floating rock, pulsing in the dark. */
export function emberRock(rock: Obstacle, y: number, size: number, seed: number): Obstacle {
  const veins = Array.from({ length: 9 }, (_, i) => [
    Math.round((hash(seed + i * 5) % 100) / 100 * size * 1.1 - size * 0.55), Math.round((hash(seed + i * 11) % 100) / 100 * size * 0.8 - size * 0.4), i] as const);
  const draw = rock.draw;
  rock.draw = (c, sx, t) => {
    draw(c, sx, t);
    for (const [dx, dy, i] of veins) R(c, Math.sin(t * 3 + i) > 0 ? '#ffd24a' : '#ff7a2a', sx + rock.w / 2 + dx, y + dy, i % 2 ? 2 : 1, i % 2 ? 1 : 2);
  };
  return rock;
}

/** Ship Graveyard: a barrel turning over as it bobs. */
export function barrel(y: number, seed: number, amp: number, speed: number): Obstacle {
  return bobber(17, 13, { x: 2, y: 1, w: 13, h: 11 }, y, amp, speed, seed, (c, sx, top, t) => {
    R(c, INK, sx + 1, top + 1, 15, 11); R(c, INK, sx + 3, top, 11, 13);
    R(c, '#8a5a2b', sx + 2, top + 2, 13, 9); R(c, '#8a5a2b', sx + 4, top + 1, 9, 11);
    const roll = Math.floor(t * 4 + seed) % 4;
    for (let i = 0; i < 3; i++) R(c, '#5c3a1a', sx + 2, top + 2 + ((i * 4 + roll) % 9), 13, 1);
    R(c, '#c08a4e', sx + 4, top + 2, 9, 1);
    R(c, '#9aa6c2', sx + 4, top + 1, 2, 11); R(c, '#9aa6c2', sx + 11, top + 1, 2, 11);
  });
}

/** Moon Lagoon: a sea urchin whose spines are lit from inside. */
export function urchin(y: number, seed: number, amp: number, speed: number): Obstacle {
  const [body, tip] = seed % 2 ? ['#7a3fae', '#ff8ae2'] : ['#2f6fb0', '#7df9ff'];
  const paint = (lit: boolean) => (c: Ctx, sx: number, top: number, t: number): void => {
    const cx = sx + 9;
    const cy = top + 9;
    for (let a = 0; a < 12; a++) {
      const r = 8 + (Math.sin(t * 2 + a * 2) > 0.3 ? 1 : 0);
      const ex = Math.cos((a * Math.PI) / 6);
      const ey = Math.sin((a * Math.PI) / 6);
      if (!lit) for (let j = 4; j <= r; j++) R(c, INK, cx + ex * j - 1, cy + ey * j - 1, 3, 3);
      for (let j = 4; j <= r; j++) R(c, j > r - 2 ? tip : body, cx + ex * j, cy + ey * j);
    }
    for (let r = -5; r <= 5; r++) { const w = Math.round(Math.sqrt(30 - r * r)); if (!lit) R(c, INK, cx - w - 1, cy + r, w * 2 + 3, 1); R(c, body, cx - w, cy + r, w * 2 + 1, 1); }
    R(c, tip, cx - 2, cy - 3, 2, 1); R(c, tip, cx + 1, cy + 1); R(c, tip, cx - 3, cy + 2);
  };
  return bobber(19, 19, { x: 3, y: 3, w: 13, h: 13 }, y, amp, speed, seed, paint(false), paint(true));
}

// ---------------------------------------------------------------------------
// Hatches, flows, hitboxes
// ---------------------------------------------------------------------------

/** A cracked slab set in the tunnel floor, with chevrons above it saying "down here". */
export function drawHatch(c: Ctx, sx: number, w: number, y: number, t: number): void {
  const X = Math.round(sx);
  R(c, INK, X - 1, y - 2, w + 2, 10); R(c, '#e8c66a', X, y - 1, w, 8); R(c, '#fff3c4', X, y - 1, w, 1); R(c, '#a8842f', X, y + 5, w, 2);
  const glow = 0.55 + 0.45 * Math.sin(t * 5);
  for (let i = 0; i < w; i++) {
    const cy = y + 2 + [0, 1, 2, 1, 0, -1, -1, 0][(i + (w >> 1)) % 8];
    R(c, '#5c3a1a', X + i, cy);
    if (i % 7 === 3) { R(c, '#5c3a1a', X + i, cy - 2, 1, 5); c.globalAlpha = glow; R(c, '#ffffff', X + i, cy); c.globalAlpha = 1; }
  }
  const cx = X + (w >> 1);
  for (let k = 0; k < 2; k++) {
    const cy = y - 13 + k * 5 + Math.floor(mod(t * 6, 3));
    for (let j = 0; j < 4; j++) for (const s of [-1, 1]) { R(c, INK, cx + s * j - 1, cy - j - 1, 3, 4); }
    for (let j = 0; j < 4; j++) for (const s of [-1, 1]) R(c, '#f7d51d', cx + s * j, cy - j, 1, 2);
  }
}

/** Arrowheads that tell the two kinds of current apart: gold pointing down can be ridden, pale blue pointing up lifts. */
export function drawPush(c: Ctx, sx: number, y: number, force: number): void {
  const d = force > 0 ? 1 : -1;
  const X = Math.round(sx), Y = Math.round(y);
  for (const [colour, dy] of [[INK, d], [force > 0 ? '#f7d51d' : '#a8f0ff', 0]] as [string, number][]) {
    c.fillStyle = colour;
    for (let j = 0; j < 4; j++) { c.fillRect(X - j, Y - d * j + dy, 1, 2); c.fillRect(X + j, Y - d * j + dy, 1, 2); }
  }
}

/** A current that runs with the tunnel: streaks leaning the way it pushes, kept inside the rock. */
export function drawFlow(c: Ctx, from: number, to: number, scroll: number, ceil: number[], floor: number[], force: number, t: number): void {
  const s0 = Math.floor(scroll);
  c.fillStyle = force < 0 ? 'rgba(200,255,255,.5)' : 'rgba(225,190,255,.5)';
  for (let wx = Math.floor(from / 9) * 9; wx < to; wx += 9) {
    if (wx < from) continue;
    const roof = ceil[wx] ?? 0;
    const open = (floor[wx] ?? 0) - roof;
    if (open <= 14) continue;
    for (let k = 0; k < 2; k++) {
      const y = roof + 4 + mod((hash(wx + k * 77) % open) + Math.sign(force) * t * 30, open - 14);
      for (let j = 0; j < 6; j++) c.fillRect(wx - s0 + (j >> 1), Math.round(force < 0 ? y + 6 - j : y + j), 1, 1);
    }
    if (wx % 36 === 0 && wx > from + 4 && wx < to - 4) {
      const y = roof + 7 + mod((hash(wx) % open) + Math.sign(force) * t * 22, open - 14);
      drawPush(c, wx - s0, y, force);
      c.fillStyle = force < 0 ? 'rgba(200,255,255,.5)' : 'rgba(225,190,255,.5)';
    }
  }
}

/** Outlines solid areas, for checking them by eye. */
export function drawBoxes(c: Ctx, boxes: Rect[], color: string): void {
  c.fillStyle = color;
  for (const b of boxes) {
    const x = Math.round(b.x), y = Math.round(b.y), w = Math.max(1, Math.round(b.w)), h = Math.max(1, Math.round(b.h));
    c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
  }
}

// ---------------------------------------------------------------------------
// Doubloons, bricks, pipes
// ---------------------------------------------------------------------------

/** A big old gold piece with a crown stamp and a passing glint: clearly not a coin. */
export function drawDoubloon(c: Ctx, sx: number, sy: number, t: number): void {
  const X = Math.round(sx), Y = Math.round(sy + Math.sin(t * 3 + sx * 0.05));
  [2, 3, 4, 5, 5, 5, 5, 5, 4, 3, 2].forEach((w, i) => R(c, INK, X - w, Y - 5 + i, w * 2 + 1, 1));
  [2, 3, 4, 4, 4, 4, 4, 3, 2].forEach((w, i) => { R(c, i < 4 ? '#ffd84a' : '#f0b41e', X - w, Y - 4 + i, w * 2 + 1, 1); R(c, '#b9790c', X + w, Y - 4 + i); });
  R(c, '#8a5605', X - 2, Y + 1, 5, 1); for (const k of [-2, 0, 2]) R(c, '#8a5605', X + k, Y - 1, 1, 2);
  const g = Math.floor(mod(t * 9, 26)) - 4;
  if (g < 5) { R(c, '#ffffff', X + g, Y - 3 + Math.abs(g) % 2, 1, 3); R(c, '#ffffff', X + 4, Y - 6, 1, 1); R(c, '#fff3a0', X + 3, Y - 5, 3, 1); }
}

/** A carved stone block. Bright with a shell mark until it is bumped, dull and cracked afterwards. */
export function drawBrick(c: Ctx, sx: number, sy: number, hit: boolean, t: number): void {
  const X = Math.round(sx), Y = Math.round(sy);
  const [base, top, low, mark] = hit ? ['#6f7480', '#8d929e', '#4c505b', '#4c505b'] : ['#e08a3c', '#ffc27a', '#9a4f1c', Math.floor(t * 3) % 4 === 0 ? '#ffffff' : '#fff0c2'];
  R(c, INK, X - 1, Y - 1, 12, 11); R(c, base, X, Y, 10, 9); R(c, top, X, Y, 10, 1); R(c, top, X, Y, 1, 9); R(c, low, X, Y + 8, 10, 1); R(c, low, X + 9, Y, 1, 9);
  if (hit) { R(c, mark, X + 3, Y + 1, 1, 3); R(c, mark, X + 4, Y + 4, 1, 2); R(c, mark, X + 6, Y + 5, 1, 3); return; }
  for (let i = 0; i < 5; i++) { const w = 2 - Math.abs(i - 2); R(c, mark, X + 4 - w, Y + 2 + i, w * 2 + 2, 1); }      // a diamond
  R(c, low, X + 4, Y + 4, 2, 1);
}

/** A pipe with its mouth facing the swimmer, bending into the floor or the roof. Coloured by where it leads. */
export function drawPipe(c: Ctx, sx: number, y: number, base: number, side: 1 | -1, skin: TunnelSkin, t: number, used: boolean, mouthOnly: boolean): void {
  const X = Math.round(sx), Y = Math.round(y);
  const [col, light, dark] = used ? ['#5a6070', '#7d8494', '#3a3f4c'] : [skin.base, skin.light, skin.dark];
  if (!mouthOnly) {
    const end = Math.round(base) + side * 6;
    const from = side > 0 ? Y - 10 : end;
    const n = Math.abs(end - Y) + 10;
    R(c, INK, X + 7, from - (side > 0 ? 1 : 0), 20, n + 1); R(c, col, X + 8, from, 18, n); R(c, light, X + 10, from, 3, n); R(c, dark, X + 21, from, 5, n);
    R(c, INK, X + 4, Y - 11, 16, 22); R(c, col, X + 4, Y - 10, 16, 20); R(c, light, X + 4, Y - 8, 14, 3); R(c, dark, X + 4, Y + 5, 12, 5);
  }
  R(c, INK, X - 1, Y - 13, 8, 26); R(c, col, X, Y - 12, 6, 24); R(c, light, X, Y - 10, 6, 3); R(c, dark, X, Y + 6, 6, 5);
  R(c, INK, X, Y - 9, 4, 18);
  if (used) return;
  for (let i = 0; i < 4; i++) { const k = mod(t * 14 + i * 5, 18); R(c, i % 2 ? '#ffffff' : light, X + (i % 3), Y - 9 + k, 1, 2); }
  // bubbles drawn toward the mouth say "in here"
  for (let i = 0; i < 4; i++) { const u = mod(t * 0.9 + i / 4, 1); R(c, '#ffffff', X - 3 - (1 - u) * 13, Y + ((i * 7) % 13 - 6) * (1 - u * 0.6), u > 0.5 ? 1 : 2, u > 0.5 ? 1 : 2); }
}
