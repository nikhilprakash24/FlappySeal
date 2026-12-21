/**
 * Pixel art for the pixel build: animal sprites, obstacles and the two map backgrounds.
 * Everything is drawn in whole game pixels onto a low-resolution canvas.
 */

export type Ctx = CanvasRenderingContext2D;
export type Rect = { x: number; y: number; w: number; h: number };
export type ThemeId = 'reef' | 'deep' | 'ice' | 'sea' | 'ruins';
export type AnimalId = 'seal' | 'otter' | 'sealion';

export const INK = '#05081a';
export const FLOOR_H = 8;

interface Pal { base: string; light: string; dark: string }

export const hash = (n: number): number => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

const R = (c: Ctx, color: string, x: number, y: number, w = 1, h = 1): void => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

const mod = (n: number, m: number): number => ((n % m) + m) % m;

const makeCanvas = (w: number, h: number): [HTMLCanvasElement, Ctx] => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')!];
};

/** Smooth-ish wobble along y, used to roughen silhouettes. */
const wob = (seed: number, y: number, amp = 1): number => {
  const a = hash(seed + (y >>> 2)) % (amp + 1);
  const b = hash(seed + (y >>> 2) + 1) % (amp + 1);
  return a + (b - a) * ((y & 3) / 4);
};

/** Draws a character map, with an ink outline when asked. */
function drawMap(c: Ctx, rows: string[], colors: Record<string, string>, x: number, y: number, outline = false): void {
  if (outline) {
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch !== '.') R(c, INK, x + rx - 1, y + ry - 1, 3, 3);
    }));
  }
  rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch !== '.') R(c, colors[ch], x + rx, y + ry);
  }));
}

// ---------------------------------------------------------------------------
// Animals
// ---------------------------------------------------------------------------

const ANIMAL_MAPS: Record<AnimalId, { colors: Record<string, string>; rows: string[] }> = {
  seal: {
    colors: { b: '#8a94a6', w: '#d9dee8', d: '#5d6677', k: '#111', e: '#fff' },
    rows: [
      '................',
      '.........bbbb...',
      '........bbbbbb..',
      'b......bbbekbbb.',
      'bb...bbbbbbbbbbk',
      'bbbbbbbbbbbbbbb.',
      '.bbbbbbbbbbbbb..',
      '..bbwwwwwwwbb...',
      '...bwwwwwwbb....',
      '....bb..bb......',
    ],
  },
  otter: {
    colors: { b: '#a8744a', w: '#ecd6ad', d: '#6e4a2c', k: '#111', e: '#fff' },
    rows: [
      '..........b...',
      '.........bbbb.',
      '........bbekww',
      'd....bbbbbwwwk',
      'ddbbbbbbbbbww.',
      '.dbbbbbbbbbb..',
      '....bwwwwwb...',
      '....dd...dd...',
    ],
  },
  sealion: {
    colors: { b: '#7d5638', w: '#c39a68', d: '#4a301f', k: '#111', e: '#fff' },
    rows: [
      '..............bbbb..',
      '.............bbbbbb.',
      '.............dbekbbb',
      '.............bbbbwwk',
      '............bbbbbww.',
      '...........bbbbbb...',
      'd.......bbbbbbbbb...',
      'dd...bbbbbbbbbbbb...',
      'ddbbbbbbbbbbbbbbb...',
      '.dbbbbbbbbbbbbbb....',
      '..bbbwwwwwwwbbb.....',
      '...bbbwwwwwdddd.....',
      '....bb.....ddddd....',
      '............dd......',
    ],
  },
};

export interface AnimalArt { frames: HTMLCanvasElement[]; w: number; h: number; hit: Rect }
const animalCache = new Map<AnimalId, AnimalArt>();

/** Two-frame swim cycle: the second frame drops the tail by one pixel. */
export function animalArt(id: AnimalId): AnimalArt {
  const cached = animalCache.get(id);
  if (cached) return cached;
  const m = ANIMAL_MAPS[id];
  const w = m.rows[0].length;
  const h = m.rows.length;
  const frames = [0, 1].map((f) => {
    const [cv, c] = makeCanvas(w, h + 1);
    m.rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch !== '.') R(c, m.colors[ch], rx, ry + (f === 1 && rx < 3 ? 1 : 0));
    }));
    return cv;
  });
  const art: AnimalArt = { frames, w, h, hit: { x: 2, y: 2, w: w - 4, h: h - 4 } };
  animalCache.set(id, art);
  return art;
}

/** An animal as inline SVG, for the menus. */
export function animalSvg(id: AnimalId, scale: number): string {
  const m = ANIMAL_MAPS[id];
  const w = m.rows[0].length;
  const h = m.rows.length;
  const rects = m.rows.flatMap((row, y) => [...row].map((ch, x) =>
    ch === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${m.colors[ch]}"/>`)).join('');
  return `<svg class="px" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" role="img" aria-label="${id}">${rects}</svg>`;
}

// ---------------------------------------------------------------------------
// Obstacles
// ---------------------------------------------------------------------------

export interface Obstacle {
  x: number;
  w: number;
  passed: boolean;
  /** Solid areas, x relative to the obstacle. */
  rects(t: number): Rect[];
  draw(c: Ctx, sx: number, t: number): void;
  /** Light that still shows in the dark of the deep map. */
  glow?(c: Ctx, sx: number, t: number): void;
  /** Per-step behaviour for pieces that act on their own (falling, charging). */
  update?(self: Obstacle, playerX: number): void;
  /** Extra distance beyond the screen edge to start from, for fast pieces that need a warning. */
  lead?: number;
}

/** A column with a shaped silhouette: outline, lit left edge, shaded right edge, and matching hit areas. */
function column(c: Ctx, cx: number, y0: number, y1: number, hw: (y: number) => number, p: Pal, rects: Rect[]): void {
  const width = (y: number): number => Math.max(1, Math.round(hw(y)));
  for (let y = y0; y <= y1; y++) {
    const w = width(y);
    R(c, INK, cx - w - 1, y, w * 2 + 2, 1);
    R(c, p.base, cx - w, y, w * 2, 1);
    R(c, p.light, cx - w, y, Math.max(1, Math.round(w * 0.45)), 1);
    const sh = Math.max(1, Math.round(w * 0.4));
    R(c, p.dark, cx + w - sh, y, sh, 1);
  }
  R(c, INK, cx - width(y0), y0 - 1, width(y0) * 2, 1);
  R(c, INK, cx - width(y1), y1 + 1, width(y1) * 2, 1);
  for (let y = y0; y <= y1; y += 3) {
    let w = 99;
    for (let i = y; i <= Math.min(y1, y + 2); i++) w = Math.min(w, width(i));
    rects.push({ x: cx - w, y, w: w * 2, h: Math.min(3, y1 - y + 1) });
  }
}

function staticObstacle(w: number, H: number, paint: (c: Ctx, rects: Rect[]) => void): Obstacle {
  const [cv, c] = makeCanvas(w, H);
  const rects: Rect[] = [];
  paint(c, rects);
  return { x: 0, w, passed: false, rects: () => rects, draw: (ctx, sx) => ctx.drawImage(cv, Math.round(sx), 0) };
}

const CORALS: Pal[] = [
  { base: '#e76e55', light: '#f7a593', dark: '#b84a36' },
  { base: '#f0a23a', light: '#f8d27e', dark: '#b56f1c' },
  { base: '#a565d8', light: '#d2aaf2', dark: '#6f3aa3' },
  { base: '#2fb7a3', light: '#93ead9', dark: '#1b7f73' },
];
const ROCK: Pal = { base: '#42578a', light: '#6c83bb', dark: '#283a66' };
const WOOD: Pal = { base: '#8a5a2b', light: '#b9824a', dark: '#5c3a1a' };
const BASALT: Pal = { base: '#1f2640', light: '#343f68', dark: '#0c0f1e' };
const DEEP_ROCK: Pal = { base: '#232a4a', light: '#3a4674', dark: '#11152a' };
const BONE: Pal = { base: '#d9d2b4', light: '#fffbe6', dark: '#9c9478' };

/** Branching coral: a tapering trunk, a crown of fingers, side branches with bulb tips, polyps. */
function paintCoral(c: Ctx, cx: number, top: number, floor: number, seed: number, rects: Rect[]): void {
  const p = CORALS[seed % CORALS.length];
  const trunkTop = top + 4;
  const hw = (y: number): number => Math.min(6, 1.5 + (y - trunkTop) * 0.5) + wob(seed + 9, y);
  // side branches go on first so the trunk overlaps their roots
  for (let by = floor - 10, i = seed % 2; by > trunkTop + 9; by -= 11, i++) {
    const dir = i % 2 ? 1 : -1;
    const bx = cx + dir * Math.round(hw(by));
    for (let j = 0; j < 6; j++) R(c, INK, bx + dir * j - 1, by - j - 1, 3, 4);
    for (let j = 0; j < 6; j++) R(c, j < 2 ? p.dark : p.base, bx + dir * j, by - j, 1, 2);
    R(c, INK, bx + dir * 6 - 2, by - 9, 4, 4);
    R(c, p.light, bx + dir * 6 - 1, by - 8, 2, 2);
    rects.push({ x: Math.min(bx, bx + dir * 6) - 1, y: by - 7, w: 7, h: 7 });
  }
  column(c, cx, trunkTop, floor - 1, hw, p, rects);
  // crown
  [[-3, 2 + (seed % 3)], [0, 0], [3, 1 + ((seed >>> 2) % 3)]].forEach(([dx, drop]) => {
    const y = top + drop;
    R(c, INK, cx + dx - 2, y - 1, 4, trunkTop - y + 2);
    R(c, p.base, cx + dx - 1, y, 2, trunkTop - y + 1);
    R(c, p.light, cx + dx - 1, y, 1, 2);
  });
  rects.push({ x: cx - 4, y: top + 1, w: 8, h: 3 });
  // polyps and pores
  for (let y = trunkTop + 3; y < floor - 2; y += 3) {
    const w = Math.round(hw(y));
    R(c, p.light, cx - w + 2 + (hash(seed + y) % Math.max(1, w * 2 - 4)), y);
    if (hash(seed + y * 3) % 3 === 0) R(c, p.dark, cx - 1 + (hash(seed + y * 5) % 3), y + 1);
  }
  // pebbles at the base
  R(c, INK, cx - 10, floor - 3, 5, 3); R(c, '#7f8fb5', cx - 9, floor - 2, 3, 2);
  R(c, INK, cx + 7, floor - 2, 4, 2); R(c, '#5f6f95', cx + 8, floor - 1, 2, 1);
}

/** Layered rock hanging from above, with barnacles and trailing weed. */
function paintRock(c: Ctx, cx: number, bottom: number, seed: number, rects: Rect[], p: Pal, weed: [string, string] | null): void {
  const hw = (y: number): number => 9 - 7 * (y / bottom) ** 2 + wob(seed, y);
  column(c, cx, 0, bottom - 1, hw, p, rects);
  for (let y = 4; y < bottom - 3; y += 6) {
    const w = Math.round(hw(y));
    R(c, p.dark, cx - w + 1, y, Math.max(1, w * 2 - 3), 1);
    if (hash(seed + y) % 2) R(c, p.light, cx - w + 2 + (hash(seed + y * 7) % Math.max(1, w)), y + 2, 2, 1);
  }
  R(c, INK, cx - 1, bottom, 2, 1);
  if (!weed) return;
  for (let i = 0; i < 4; i++) {
    const y = 3 + (hash(seed + i * 17) % Math.max(4, bottom - 14));
    const side = i % 2 ? 1 : -1;
    const x = cx + side * (Math.round(hw(y)) - 1);
    const len = 4 + (hash(seed + i) % 5);
    for (let j = 0; j < len; j++) R(c, j % 2 ? weed[1] : weed[0], x + (j % 4 === 3 ? side : 0), y + j + 1);
  }
}

function reefGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  return staticObstacle(34, H, (c, rects) => {
    paintRock(c, 17, gapTop, seed, rects, ROCK, ['#1c7448', '#35b06e']);
    paintCoral(c, 17, gapBottom, H - FLOOR_H, seed, rects);
  });
}

const ANCHOR = [
  '....ooo....',
  '....o.o....',
  '....ooo....',
  '.....s.....',
  '..sssssss..',
  '.....s.....',
  '.....s.....',
  's....s....s',
  'ss...s...ss',
  '.sssssssss.',
  '..sss.sss..',
];

/** A shipwreck: an anchor hanging on its chain above, a broken mast with a torn sail below. */
function wreckGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    const cx = 17;
    const ay = gapTop - ANCHOR.length;
    for (let y = 0; y < ay; y++) {
      const link = y % 4 < 2;
      R(c, INK, cx - (link ? 2 : 1), y, link ? 4 : 2, 1);
      R(c, link ? '#9aa6c2' : '#566080', cx - (link ? 1 : 0), y, link ? 2 : 1, 1);
    }
    drawMap(c, ANCHOR, { o: '#c3cde6', s: '#8f9bb8' }, cx - 5, ay, true);
    R(c, '#c3cde6', cx - 5, ay + 7, 1, 2); R(c, '#566080', cx + 4, ay + 9, 2, 1);
    rects.push({ x: cx - 1, y: 0, w: 2, h: ay }, { x: cx - 1, y: ay, w: 3, h: 10 },
      { x: cx - 3, y: ay + 4, w: 7, h: 1 }, { x: cx - 5, y: ay + 7, w: 11, h: 3 });

    const top = gapBottom;
    // mast
    R(c, INK, cx - 2, top, 5, floor - top); R(c, WOOD.base, cx - 1, top + 1, 3, floor - top - 1);
    R(c, WOOD.light, cx - 1, top + 1, 1, floor - top - 1); R(c, WOOD.dark, cx + 1, top + 1, 1, floor - top - 1);
    for (let y = top + 5; y < floor; y += 7) R(c, WOOD.dark, cx - 1, y, 3, 1);
    rects.push({ x: cx - 1, y: top + 1, w: 3, h: floor - top - 1 });
    // yardarm and torn sail
    const yy = top + 5;
    R(c, INK, cx - 9, yy - 1, 19, 4); R(c, WOOD.base, cx - 8, yy, 17, 2); R(c, WOOD.light, cx - 8, yy, 17, 1);
    rects.push({ x: cx - 8, y: yy, w: 17, h: 2 });
    for (let x = -7; x <= 7; x++) {
      const len = 4 + (hash(seed + x * 13) % 5);
      R(c, INK, cx + x, yy + 2, 1, len + 1);
      R(c, x % 4 === 0 ? '#c9bd98' : '#efe6c8', cx + x, yy + 2, 1, len);
    }
    R(c, '#0d3760', cx - 4 + (seed % 5), yy + 4, 2, 2);
    rects.push({ x: cx - 7, y: yy + 2, w: 15, h: 5 });
    // crow's nest
    const ny = Math.min(floor - 8, top + 18);
    R(c, INK, cx - 6, ny - 1, 13, 6); R(c, WOOD.dark, cx - 5, ny, 11, 4); R(c, WOOD.base, cx - 5, ny, 11, 1);
    for (let x = -4; x <= 4; x += 2) R(c, WOOD.light, cx + x, ny + 1, 1, 3);
    rects.push({ x: cx - 5, y: ny, w: 11, h: 4 });
    // hull planks at the base
    R(c, INK, cx - 12, floor - 5, 25, 5); R(c, WOOD.dark, cx - 11, floor - 4, 23, 4);
    R(c, WOOD.base, cx - 11, floor - 4, 23, 1);
    for (let x = -9; x <= 9; x += 6) R(c, '#c3cde6', cx + x, floor - 2);
    rects.push({ x: cx - 11, y: floor - 4, w: 23, h: 4 });
  });
}

/** A mover that bobs up and down; `paint` draws it with its top-left at (sx, y). */
function bobber(w: number, h: number, hit: Rect, baseY: number, amp: number, speed: number, seed: number,
  paint: (c: Ctx, sx: number, y: number, t: number) => void,
  glow?: (c: Ctx, sx: number, y: number, t: number) => void): Obstacle {
  const phase = (seed % 628) / 100;
  const yAt = (t: number): number => Math.round(baseY - h / 2 + amp * Math.sin(t * speed + phase));
  return {
    x: 0, w, passed: false,
    rects: (t) => [{ x: hit.x, y: yAt(t) + hit.y, w: hit.w, h: hit.h }],
    draw: (c, sx, t) => paint(c, Math.round(sx), yAt(t), t),
    glow: glow ? (c, sx, t) => glow(c, Math.round(sx), yAt(t), t) : undefined,
  };
}

function jellyfish(baseY: number, seed: number, glowing: boolean, amp: number, speed: number): Obstacle {
  const p: Pal = seed % 2
    ? { base: '#f29bd8', light: '#ffd9f3', dark: '#b85aa8' }
    : { base: '#7fd6f2', light: '#d9f6ff', dark: '#3f8fb5' };
  const dome = [3, 4, 5, 5, 5, 5];
  const paint = (c: Ctx, sx: number, y: number, t: number): void => {
    const cx = sx + 6;
    dome.forEach((w, i) => {
      R(c, INK, cx - w - 1, y + i, w * 2 + 3, 1);
      R(c, p.base, cx - w, y + i, w * 2 + 1, 1);
    });
    R(c, INK, cx - 3, y - 1, 7, 1); R(c, INK, cx - 5, y + 6, 11, 1);
    R(c, p.light, cx - 2, y + 1, 3, 1); R(c, p.light, cx - 3, y + 2, 2, 2);
    R(c, p.dark, cx - 4, y + 5, 9, 1);
    [-4, -1, 2, 4].forEach((dx, i) => {
      for (let j = 0; j < 6 + (i % 2); j++) {
        const sway = Math.round(Math.sin(t * 3 + i + j * 0.7));
        R(c, j % 3 === 2 ? p.light : p.dark, cx + dx + sway, y + 7 + j);
      }
    });
  };
  const glow = glowing ? (c: Ctx, sx: number, y: number, t: number): void => {
    paint(c, sx, y, t);
  } : undefined;
  return bobber(13, 14, { x: 2, y: 0, w: 9, h: 9 }, baseY, amp, speed, seed, paint, glow);
}

const ANGLER = [
  '..L...........',
  '.L.s..........',
  '....s.........',
  '....sbbbbb....',
  '..hhbbbbbbb...',
  '.hebbbbbbbbb.b',
  'wbbbbbbbbbbbbb',
  'bwbwbbbbbbbd.b',
  '.bbbbbbbbbd...',
  '...dddddd.....',
];

/** Anglerfish facing the player, with a lure that stays lit in the dark. */
function anglerfish(baseY: number, seed: number, amp: number, speed: number): Obstacle {
  const colors = { b: '#5a48a6', h: '#8672d6', d: '#33286a', s: '#a99be0', w: '#f4f1ff', e: '#ffe04a', L: '#fff7a8' };
  const paint = (c: Ctx, sx: number, y: number): void => drawMap(c, ANGLER, colors, sx, y, true);
  const glow = (c: Ctx, sx: number, y: number, t: number): void => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4 + seed);
    c.globalAlpha = 0.12 + pulse * 0.1; R(c, '#fff7a8', sx - 3, y - 4, 9, 9);
    c.globalAlpha = 0.25 + pulse * 0.15; R(c, '#fff7a8', sx - 1, y - 2, 5, 5);
    c.globalAlpha = 1;
    R(c, '#fff7a8', sx + 1, y, 2, 2); R(c, '#ffffff', sx + 1, y);
    R(c, '#ffe04a', sx + 2, y + 5); R(c, '#f4f1ff', sx, y + 6); R(c, '#f4f1ff', sx + 1, y + 7); R(c, '#f4f1ff', sx + 3, y + 7);
  };
  return bobber(15, 10, { x: 1, y: 3, w: 12, h: 6 }, baseY, amp, speed, seed, paint, glow);
}

/** A spiked mine tethered to the seabed. Only the mine is solid, so it can be passed above or below. */
function mine(H: number, cy: number, body: string[]): Obstacle {
  const floor = H - FLOOR_H;
  const cx = 8;
  const spikes = [[0, -8], [0, 7], [-8, 0], [7, 0], [-6, -6], [5, -6], [-6, 5], [5, 5]];
  const [cv, c] = makeCanvas(17, H);
  for (let y = cy + 6; y < floor; y++) R(c, y % 3 === 0 ? '#3b4560' : '#9aa6c2', cx - (y % 3 === 0 ? 1 : 0), y, y % 3 === 0 ? 2 : 1, 1);
  R(c, INK, cx - 4, floor - 3, 8, 3); R(c, '#5b6680', cx - 3, floor - 2, 6, 2);
  spikes.forEach(([dx, dy]) => R(c, INK, cx + dx - 1, cy + dy - 1, 3, 3));
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 42) R(c, INK, cx + x, cy + y);
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
    if (x * x + y * y <= 28) R(c, x + y < -3 ? body[0] : x + y > 4 ? body[2] : body[1], cx + x, cy + y);
  }
  spikes.forEach(([dx, dy]) => R(c, body[3], cx + dx, cy + dy));
  R(c, body[3], cx - 3, cy - 3, 2, 1); R(c, body[3], cx - 3, cy - 2);
  const light = (ctx: Ctx, sx: number, t: number): void => {
    const on = Math.floor(t * 3) % 2 === 0;
    R(ctx, on ? '#ff4d4d' : '#7a1f1f', sx + cx - 1, cy - 1, 2, 2);
    if (on) R(ctx, '#ffd0d0', sx + cx - 1, cy - 1);
  };
  return {
    x: 0, w: 17, passed: false,
    rects: () => [{ x: cx - 5, y: cy - 5, w: 11, h: 11 }],
    draw: (ctx, sx, t) => { ctx.drawImage(cv, Math.round(sx), 0); light(ctx, Math.round(sx), t); },
    glow: (ctx, sx, t) => {
      if (Math.floor(t * 3) % 2 !== 0) return;
      ctx.globalAlpha = 0.2; R(ctx, '#ff4d4d', Math.round(sx) + cx - 4, cy - 4, 8, 8); ctx.globalAlpha = 1;
      light(ctx, Math.round(sx), t);
    },
  };
}

/** Deep map: a volcanic vent chimney below, rock studded with glowing life above. */
function ventGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  const cx = 18;
  const rects: Rect[] = [];
  const [cv, c] = makeCanvas(36, H);
  paintRock(c, cx, gapTop, seed, rects, DEEP_ROCK, null);
  const hw = (y: number): number => Math.min(8, 3 + Math.floor((y - gapBottom) / 9)) + wob(seed + 5, y);
  column(c, cx, gapBottom + 1, floor - 1, hw, BASALT, rects);
  // molten cracks
  const cracks: [number, number, string][] = [];
  for (let k = 0; k < 2; k++) {
    let x = cx - 1 + k * 2;
    for (let y = gapBottom + 3 + k * 5; y < floor - 1; y++) {
      if (hash(seed + y * 7 + k) % 3 === 0) x += (hash(seed + y + k * 9) % 3) - 1;
      const lim = Math.round(hw(y)) - 2;
      x = Math.max(cx - lim, Math.min(cx + lim, x));
      if (hash(seed + y * 11 + k) % 5 !== 0) cracks.push([x, y, y % 3 === 0 ? '#ffd24a' : '#ff7a2a']);
    }
  }
  cracks.forEach(([x, y, col]) => R(c, col, x, y));
  R(c, '#ffb347', cx - 2, gapBottom + 1, 4, 1); R(c, '#ff7a2a', cx - 2, gapBottom + 2, 4, 1);
  // glowing life on the rock
  const dots: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const y = 2 + (hash(seed + i * 31) % Math.max(3, gapTop - 5));
    const w = Math.max(1, Math.round(9 - 7 * (y / gapTop) ** 2) - 1);
    dots.push([cx - w + (hash(seed + i * 57) % (w * 2)), y, i]);
  }
  return {
    x: 0, w: 36, passed: false,
    rects: () => rects,
    draw: (ctx, sx, t) => {
      const X = Math.round(sx);
      ctx.drawImage(cv, X, 0);
      for (let i = 0; i < 4; i++) {
        const rise = (t * 7 + i * 3.1) % 9;
        ctx.globalAlpha = 0.45 * (1 - rise / 9);
        R(ctx, '#56608c', X + cx - 1 + Math.round(Math.sin(t * 2 + i) * 1.5), gapBottom - rise, 2, 2);
      }
      ctx.globalAlpha = 1;
    },
    glow: (ctx, sx, t) => {
      const X = Math.round(sx);
      cracks.forEach(([x, y, col]) => R(ctx, col, X + x, y));
      R(ctx, '#ffb347', X + cx - 2, gapBottom + 1, 4, 1);
      dots.forEach(([x, y, i]) => {
        ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + i));
        R(ctx, i % 3 ? '#7df9ff' : '#ff8ae2', X + x, y);
      });
      ctx.globalAlpha = 1;
    },
  };
}

/** Deep map: the ribcage of a whale fall, ribs curving in from the seabed and from above. */
function ribsGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    const cx = 17;
    const rib = (from: number, to: number, side: number): void => {
      const len = Math.abs(to - from);
      const step = to > from ? 1 : -1;
      for (let i = 0; i <= len; i++) {
        const y = from + i * step;
        const k = i / len;
        const x = cx + side * (3 + Math.round(7 * Math.sin(k * Math.PI * 0.8)));
        const thick = k > 0.85 ? 1 : 2;
        R(c, INK, x - 1, y, thick + 2, 1);
        R(c, BONE.base, x, y, thick, 1);
        R(c, side < 0 ? BONE.light : BONE.dark, x + (side < 0 ? 0 : thick - 1), y);
        if (i % 3 === 0) rects.push({ x, y: Math.min(y, y + step * 2), w: thick, h: 3 });
      }
      R(c, INK, cx + side * (3 + Math.round(7 * Math.sin(0.8 * Math.PI))) - 1, to + step, 3, 1);
    };
    // spine on the seabed and its counterpart above
    R(c, INK, cx - 8, floor - 4, 17, 4);
    for (let x = -7; x <= 5; x += 4) { R(c, BONE.base, cx + x, floor - 3, 3, 3); R(c, BONE.light, cx + x, floor - 3, 3, 1); }
    rects.push({ x: cx - 7, y: floor - 3, w: 15, h: 3 });
    R(c, INK, cx - 8, 0, 17, 4);
    for (let x = -7; x <= 5; x += 4) { R(c, BONE.base, cx + x, 0, 3, 3); R(c, BONE.dark, cx + x, 2, 3, 1); }
    rects.push({ x: cx - 7, y: 0, w: 15, h: 3 });
    [-1, 1].forEach((side) => { rib(floor - 4, gapBottom, side); rib(3, gapTop - 1, side); });
    if (seed % 2) { R(c, '#7df9ff', cx - 9, floor - 1); R(c, '#ff8ae2', cx + 8, floor - 2); }
  });
}

/** Reef variant: a cluster of open-mouthed tube corals under the rock. */
function tubeGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    paintRock(c, 17, gapTop, seed, rects, ROCK, ['#1c7448', '#35b06e']);
    const p = CORALS[(seed >>> 3) % CORALS.length];
    R(c, INK, 4, floor - 4, 26, 4); R(c, p.dark, 5, floor - 3, 24, 3);
    const tubes = [[-8, 9 + (seed % 6)], [-3, 0], [3, 5 + ((seed >>> 4) % 6)], [8, 13 + ((seed >>> 6) % 6)]];
    tubes.forEach(([dx, drop], i) => {
      const top = Math.min(floor - 6, gapBottom + drop);
      const cx = 17 + dx;
      R(c, INK, cx - 3, top - 1, 6, floor - top + 1);
      R(c, p.base, cx - 2, top, 4, floor - top);
      R(c, p.light, cx - 2, top, 1, floor - top);
      R(c, p.dark, cx + 1, top, 1, floor - top);
      R(c, INK, cx - 1, top, 2, 2);
      for (let y = top + 5 + i; y < floor - 1; y += 6) R(c, p.dark, cx - 2, y, 4, 1);
      rects.push({ x: cx - 2, y: top, w: 4, h: floor - top });
    });
  });
}

const ICE: Pal = { base: '#a8dcf0', light: '#eefcff', dark: '#5fa8cf' };
const ICE_DEEP: Pal = { base: '#7fbfe2', light: '#d8f4ff', dark: '#3f85b3' };

/** Ice map: an ice stalactite above and a frozen spire below. */
function iceGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    paintRock(c, 17, gapTop, seed, rects, ICE, null);
    for (let y = 3; y < gapTop - 4; y += 5) {
      const w = Math.max(1, Math.round(9 - 7 * (y / gapTop) ** 2) - 2);
      R(c, '#ffffff', 17 - w + (hash(seed + y) % Math.max(1, w)), y, 1, 2);
    }
    const hw = (y: number): number => Math.min(7, 1 + (y - gapBottom) * 0.42) + wob(seed + 3, y);
    column(c, 17, gapBottom + 1, floor - 1, hw, ICE_DEEP, rects);
    R(c, INK, 16, gapBottom, 2, 1);
    for (let y = gapBottom + 4; y < floor - 2; y += 5) {
      const w = Math.round(hw(y));
      if (w > 2) R(c, '#ffffff', 17 - w + 1 + (hash(seed + y * 3) % Math.max(1, w)), y, 1, 2);
    }
  });
}

/** Ice map: a keel of ice hanging from the shelf that pumps up and down. */
function iceKeel(baseY: number, seed: number, amp: number, speed: number): Obstacle {
  const phase = (seed % 628) / 100;
  const cx = 7;
  const bottom = (t: number): number => Math.round(baseY + amp * Math.sin(t * speed + phase));
  return {
    x: 0, w: 15, passed: false,
    rects: (t) => {
      const b = bottom(t);
      return [{ x: cx - 5, y: 0, w: 11, h: Math.max(1, b - 4) }, { x: cx - 2, y: b - 4, w: 5, h: 4 }];
    },
    draw: (c, sx, t) => {
      const X = Math.round(sx);
      const b = bottom(t);
      for (let y = 0; y <= b; y++) {
        const hw = Math.min(6, 1 + (b - y));
        R(c, INK, X + cx - hw - 1, y, hw * 2 + 3, 1);
        R(c, ICE.base, X + cx - hw, y, hw * 2 + 1, 1);
        R(c, ICE.light, X + cx - hw, y, Math.max(1, Math.round(hw * 0.5)), 1);
        const sh = Math.max(1, Math.round(hw * 0.4));
        R(c, ICE.dark, X + cx + hw - sh + 1, y, sh, 1);
        if ((y + (seed % 5)) % 7 === 0 && hw > 3) R(c, ICE.dark, X + cx - hw + 1, y, hw * 2 - 1, 1);
      }
      R(c, INK, X + cx, b + 1);
    },
  };
}

/** Ice map: an icicle that trembles, then drops once the player comes within `trigger` pixels. */
function fallingIcicle(H: number, seed: number, trigger: number, accel: number, ceiling: number): Obstacle {
  const floor = H - FLOOR_H;
  const len = 11 + (seed % 4);
  let y = ceiling - 1;
  let vy = 0;
  let state: 'hanging' | 'falling' | 'broken' = 'hanging';
  let shaking = false;
  let shards = 0;
  const halfWidth = (i: number): number => (i < len - 6 ? 2 : i < len - 3 ? 1 : 0);
  return {
    x: 0, w: 7, passed: false,
    rects: () => (state === 'broken' ? [] : [{ x: 2, y, w: 3, h: len - 2 }]),
    update: (self, playerX) => {
      const d = self.x - playerX;
      if (state === 'hanging') {
        shaking = d < trigger + 14;
        if (d < trigger) state = 'falling';
      } else if (state === 'falling') {
        vy = Math.min(3, vy + accel);
        y += vy;
        if (y + len >= floor) { state = 'broken'; shards = 18; }
      } else if (shards > 0) shards--;
    },
    draw: (c, sx, t) => {
      const X = Math.round(sx) + 3 + (state === 'hanging' && shaking ? Math.round(Math.sin(t * 40)) : 0);
      if (state === 'broken') {
        for (let i = 0; shards > 0 && i < 5; i++) R(c, ICE.light, X - 4 + i * 2, floor - 2 - (i % 2 ? Math.floor((18 - shards) / 4) : 0), 1, 2);
        R(c, ICE.base, X - 2, floor - 1, 5, 1);
        return;
      }
      const Y = Math.round(y);
      for (let i = 0; i < len; i++) {
        const hw = halfWidth(i);
        R(c, INK, X - hw - 1, Y + i, hw * 2 + 3, 1);
        R(c, ICE.base, X - hw, Y + i, hw * 2 + 1, 1);
        R(c, ICE.light, X - hw, Y + i);
        if (hw > 0) R(c, ICE.dark, X + hw, Y + i);
      }
      R(c, INK, X, Y + len);
    },
  };
}

const NARWHAL = [
  '..............bbbb....',
  '.........bbbbbbbbbb...',
  'ttttttttbbebbbbbbbbb.b',
  '.......wbbbbbdbbbbbbbb',
  '........wwwwbbbbbbb..b',
  '..........wwwwww......',
];

/** Ice map: a narwhal that charges, closing faster than the scenery scrolls. */
function narwhal(y: number, charge: number): Obstacle {
  const colors = { t: '#f4efe0', b: '#8fa3b8', w: '#e6eef5', e: '#111111', d: '#6f8298' };
  const top = Math.round(y) - 3;
  return {
    x: 0, w: 22, passed: false,
    rects: () => [{ x: 0, y: top + 2, w: 8, h: 1 }, { x: 8, y: top + 1, w: 12, h: 4 }],
    update: (self) => { self.x -= charge; },
    draw: (c, sx) => drawMap(c, NARWHAL, colors, Math.round(sx), top, true),
  };
}

// ---- fish (they face the player and close faster than the scenery scrolls) -----------------

const SARDINE = [
  '.bbbb..t',
  'ebbbbbt.',
  '.wwww..t',
];
const SARDINE_COLORS = { b: '#9fc3d9', w: '#eef6fb', t: '#6f9bb5', e: '#111111' };

/**
 * A school of sardines filling the water except for one open lane, which is the opening the level
 * generator chose. `density` thins the school; the lane itself is always clear.
 */
function sardineSchool(H: number, ceiling: number, gapTop: number, gapBottom: number, seed: number, cols: number, density: number, charge: number): Obstacle {
  const floor = H - FLOOR_H;
  const fish: [number, number, number][] = [];
  const n = Math.max(1, Math.round(cols));
  for (let col = 0; col < n; col++) {
    for (let y = ceiling + 4 + (col % 2) * 4; y < floor - 6; y += 8) {
      if (y + 4 > gapTop && y - 1 < gapBottom) continue;
      if ((hash(seed + col * 131 + y * 17) % 1000) / 1000 > density) continue;
      fish.push([col * 11 + (hash(seed + y + col) % 3), y, col * 3 + y]);
    }
  }
  const wobble = (t: number, k: number): number => Math.round(Math.sin(t * 5 + k));
  return {
    x: 0, w: n * 11, passed: false,
    rects: (t) => fish.map(([fx, fy, k]) => ({ x: fx, y: fy + wobble(t, k), w: 7, h: 3 })),
    update: (self) => { self.x -= charge; },
    draw: (c, sx, t) => fish.forEach(([fx, fy, k]) => drawMap(c, SARDINE, SARDINE_COLORS, Math.round(sx) + fx, fy + wobble(t, k), true)),
  };
}

const BARRACUDA = [
  '......bbbbbbbbb.....',
  '..bbbbbbbbbbbbbbb..t',
  'webbbdbbdbbdbbdbbbtt',
  '..wwwwwwwwwwwww....t',
  '......www...........',
];
const BARRACUDA_COLORS = { b: '#7fa8a0', w: '#e8f3ef', d: '#3f6f66', e: '#ffdf4a', t: '#4f7f76' };

/** A fast, straight attacker. A blinking marker at the screen edge shows its height before it arrives. */
function barracuda(y: number, viewW: number, charge: number, lead: number): Obstacle {
  const top = Math.round(y) - 2;
  return {
    x: 0, w: 20, passed: false, lead,
    rects: () => [{ x: 0, y: top + 1, w: 19, h: 3 }],
    update: (self) => { self.x -= charge; },
    draw: (c, sx, t) => {
      if (sx > viewW - 2) {
        if (Math.floor(t * 8) % 2 === 0) {
          R(c, INK, viewW - 6, top - 3, 5, 11);
          R(c, '#ff4d4d', viewW - 5, top - 2, 3, 9);
          R(c, '#ffffff', viewW - 4, top - 1, 1, 4); R(c, '#ffffff', viewW - 4, top + 4, 1, 1);
        }
        return;
      }
      drawMap(c, BARRACUDA, BARRACUDA_COLORS, Math.round(sx), top, true);
    },
  };
}

/** A slow drifter that puffs up and shrinks on a cycle; its solid area grows with it. */
function pufferfish(baseY: number, seed: number, amp: number, speed: number, puff: number): Obstacle {
  const phase = (seed % 628) / 100;
  const yAt = (t: number): number => Math.round(baseY + amp * Math.sin(t * speed + phase));
  const rAt = (t: number): number => 4 + Math.round(puff * Math.max(0, Math.sin(t * 1.6 + phase * 2)));
  const cx = 9;
  return {
    x: 0, w: 19, passed: false,
    rects: (t) => { const r = rAt(t); return [{ x: cx - r + 1, y: yAt(t) - r + 1, w: r * 2 - 1, h: r * 2 - 1 }]; },
    draw: (c, sx, t) => {
      const X = Math.round(sx) + cx;
      const Y = yAt(t);
      const r = rAt(t);
      if (r > 5) for (let a = 0; a < 8; a++) { const dx = Math.round(Math.cos(a * Math.PI / 4) * (r + 1)), dy = Math.round(Math.sin(a * Math.PI / 4) * (r + 1)); R(c, INK, X + dx - 1, Y + dy - 1, 3, 3); R(c, '#fff7d6', X + dx, Y + dy); }
      R(c, INK, X + r, Y - 2, 4, 5); R(c, '#d9a441', X + r, Y - 1, 3, 3);
      for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) if (x * x + y * y <= (r + 1) * (r + 1)) R(c, INK, X + x, Y + y);
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) R(c, y > r * 0.25 ? '#fff3c4' : (x + y * 2) % 4 === 0 && y < 0 ? '#a8842f' : '#e8c66a', X + x, Y + y);
      }
      R(c, '#ffffff', X - r + 2, Y - 2, 2, 2); R(c, '#111111', X - r + 2, Y - 1);
    },
  };
}

const ANGELFISH = [
  '....y....',
  '...yyy...',
  '..ykyky..',
  '.yykykyy.',
  'eyykykyyt',
  '.yykykyyt',
  '.yykykyy.',
  '..ykyky..',
  '...yyy...',
  '....y....',
];
const ANGELFISH_COLORS = { y: '#ffd23f', k: '#2b2b3a', e: '#111111', t: '#f5a623' };

/** A short line of angelfish weaving up and down together as they come. */
function angelfish(baseY: number, seed: number, count: number, amp: number, speed: number, charge: number): Obstacle {
  const n = Math.max(1, Math.round(count));
  const phase = (seed % 628) / 100;
  const yAt = (t: number, i: number): number => Math.round(baseY - 5 + amp * Math.sin(t * speed + phase + i * 0.9));
  return {
    x: 0, w: n * 13, passed: false,
    rects: (t) => Array.from({ length: n }, (_, i) => ({ x: i * 13 + 1, y: yAt(t, i) + 1, w: 7, h: 8 })),
    update: (self) => { self.x -= charge; },
    draw: (c, sx, t) => { for (let i = 0; i < n; i++) drawMap(c, ANGELFISH, ANGELFISH_COLORS, Math.round(sx) + i * 13, yAt(t, i), true); },
  };
}

const STONE: Pal = { base: '#9aa79b', light: '#c9d3c4', dark: '#667468' };

/** Sunken city: a fluted column below and a block of fallen masonry above. */
function ruinsGap(H: number, gapTop: number, gapBottom: number, seed: number): Obstacle {
  const floor = H - FLOOR_H;
  return staticObstacle(34, H, (c, rects) => {
    const cx = 17;
    const blockHw = (y: number): number => (y > gapTop - 4 ? 5 + (hash(seed + y) % 3) : 8);
    column(c, cx, 0, gapTop - 1, blockHw, STONE, rects);
    for (let y = 5; y < gapTop - 4; y += 6) {
      R(c, STONE.dark, cx - 7, y, 14, 1);
      R(c, STONE.dark, cx - 3 + (Math.floor(y / 6) % 2 ? 4 : 0), y - 5, 1, 5);
    }
    for (let i = 0; i < 3; i++) {
      const vx = cx - 6 + i * 6 + (hash(seed + i) % 2);
      const len = 3 + (hash(seed + i * 7) % 6);
      for (let j = 0; j < len; j++) R(c, j % 3 === 1 ? '#7cc47f' : '#4f9a57', vx + (j % 4 === 2 ? 1 : 0), gapTop + j);
    }
    const colHw = (y: number): number => (y < gapBottom + 4 || y > floor - 4 ? 7 : 5);
    column(c, cx, gapBottom + 1, floor - 1, colHw, STONE, rects);
    for (let y = gapBottom + 5; y < floor - 4; y++) { R(c, STONE.dark, cx - 2, y); R(c, STONE.light, cx + 1, y); }
    R(c, STONE.dark, cx - 6, gapBottom + 3, 12, 1);
    for (let i = 0; i < 4; i++) R(c, i % 2 ? '#7cc47f' : '#4f9a57', cx - 6 + (hash(seed + i * 3) % 12), gapBottom + 1);
    if (seed % 3 === 0) { const y = gapBottom + 9 + (seed % 9); R(c, INK, cx - 5, y, 3, 1); R(c, INK, cx - 3, y + 1, 2, 1); }
  });
}

/** A rock that hangs in open water, attached to nothing. */
function boulder(y: number, seed: number, size: number, p: Pal): Obstacle {
  const hw = Math.max(4, Math.round(size));
  const hh = Math.max(4, Math.round(size * 0.72));
  const [cv, c] = makeCanvas(hw * 2 + 4, hh * 2 + 4);
  const top = Math.round(y) - hh - 2;
  const half = (r: number): number => Math.max(1, Math.round(hw * Math.sqrt(Math.max(0, 1 - (r * r) / ((hh + 0.5) * (hh + 0.5)))) - wob(seed, r + hh + 8)));
  for (let r = -hh; r <= hh; r++) R(c, INK, hw + 1 - half(r), r + hh + 1, half(r) * 2 + 2, 3);
  const rects: Rect[] = [];
  for (let r = -hh; r <= hh; r++) {
    const w = half(r);
    R(c, p.base, hw + 2 - w, r + hh + 2, w * 2, 1);
    if (r < -hh * 0.3) R(c, p.light, hw + 2 - w, r + hh + 2, Math.max(1, Math.round(w * 0.9)), 1);
    if (r > hh * 0.35) R(c, p.dark, hw + 2 - Math.round(w * 0.4), r + hh + 2, w + Math.round(w * 0.4), 1);
    if (hash(seed + r * 5) % 4 === 0) R(c, r < 0 ? p.base : p.light, hw + 2 - w + 1 + (hash(seed + r) % Math.max(1, w * 2 - 2)), r + hh + 2);
    if ((r + hh) % 3 === 0) {
      let m = w;
      for (let k = r; k <= Math.min(hh, r + 2); k++) m = Math.min(m, half(k));
      rects.push({ x: hw + 2 - m, y: top + r + hh + 2, w: m * 2, h: Math.min(3, hh - r + 1) });
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = hw + 2 - 4 + i * 4 + (hash(seed + i) % 2);
    for (let j = 0; j < 2 + (hash(seed + i * 9) % 3); j++) R(c, j % 2 ? '#35b06e' : '#1c7448', x, hh * 2 + 3 - j - (i === 1 ? 0 : 1));
  }
  return { x: 0, w: hw * 2 + 4, passed: false, rects: () => rects, draw: (ctx, sx) => ctx.drawImage(cv, Math.round(sx), top) };
}

/** A spinning coin, centred on (x, y). */
export function drawCoin(c: Ctx, x: number, y: number, t: number): void {
  const X = Math.round(x);
  const Y = Math.round(y);
  const hw = [2, 1, 0, 1][Math.floor(t * 8 + X * 0.3) & 3];
  R(c, INK, X - hw - 1, Y - 3, hw * 2 + 3, 7);
  R(c, '#f7d51d', X - hw, Y - 2, hw * 2 + 1, 5);
  R(c, '#fff3a0', X - hw, Y - 2, 1, 5);
  if (hw > 0) R(c, '#c98f00', X + hw, Y - 2, 1, 5);
  if (hw === 2) R(c, '#c98f00', X, Y - 1, 1, 3);
}

const MINE_STEEL = ['#59647f', '#2b3349', '#161b2b', '#8c97b3'];
const MINE_RUST = ['#6b4a3a', '#3a2a24', '#1c1412', '#a37a5c'];
const MINE_FROST = ['#b9dcec', '#6f9fc0', '#3d6a8c', '#f2fdff'];

/** What the level file hands a piece when it is spawned. */
export interface PieceCtx {
  H: number;
  /** Screen width in game pixels. */
  W: number;
  ceiling: number;
  gapTop: number;
  gapBottom: number;
  /** Centre height for floating pieces. */
  y: number;
  seed: number;
  /** Samples a `[low, high]` range from the piece's entry in the level file. */
  num(name: string, low: number, high: number): number;
}

/**
 * Every piece a level file can name. `gap` pieces fill the screen top and bottom around an opening;
 * `float` pieces sit at a height and can be passed above or below.
 */
export const PIECES: Record<string, { layout: 'gap' | 'float'; build(k: PieceCtx): Obstacle }> = {
  coralRock: { layout: 'gap', build: (k) => reefGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  tubeCoral: { layout: 'gap', build: (k) => tubeGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  wreck: { layout: 'gap', build: (k) => wreckGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  vent: { layout: 'gap', build: (k) => ventGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  ribs: { layout: 'gap', build: (k) => ribsGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  iceGap: { layout: 'gap', build: (k) => iceGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  jellyfish: { layout: 'float', build: (k) => jellyfish(k.y, k.seed, false, k.num('bob', 10, 16), k.num('bobSpeed', 1.2, 1.8)) },
  glowJelly: { layout: 'float', build: (k) => jellyfish(k.y, k.seed, true, k.num('bob', 10, 16), k.num('bobSpeed', 1.2, 1.8)) },
  anglerfish: { layout: 'float', build: (k) => anglerfish(k.y, k.seed, k.num('bob', 9, 15), k.num('bobSpeed', 1.2, 1.7)) },
  iceKeel: { layout: 'float', build: (k) => iceKeel(k.y, k.seed, k.num('bob', 8, 14), k.num('bobSpeed', 1, 1.5)) },
  fallingIcicle: { layout: 'float', build: (k) => fallingIcicle(k.H, k.seed, k.num('trigger', 26, 36), k.num('fallAccel', 0.045, 0.06), k.ceiling) },
  narwhal: { layout: 'float', build: (k) => narwhal(k.y, k.num('charge', 0.3, 0.5)) },
  mine: { layout: 'float', build: (k) => mine(k.H, Math.round(k.y), MINE_STEEL) },
  rustMine: { layout: 'float', build: (k) => mine(k.H, Math.round(k.y), MINE_RUST) },
  frostMine: { layout: 'float', build: (k) => mine(k.H, Math.round(k.y), MINE_FROST) },
  boulder: { layout: 'float', build: (k) => boulder(k.y, k.seed, k.num('size', 8, 14), ROCK) },
  basaltBoulder: { layout: 'float', build: (k) => boulder(k.y, k.seed, k.num('size', 8, 14), BASALT) },
  iceChunk: { layout: 'float', build: (k) => boulder(k.y, k.seed, k.num('size', 8, 14), { base: '#a8dcf0', light: '#eefcff', dark: '#5fa8cf' }) },
  ruins: { layout: 'gap', build: (k) => ruinsGap(k.H, k.gapTop, k.gapBottom, k.seed) },
  sardineSchool: { layout: 'gap', build: (k) => sardineSchool(k.H, k.ceiling, k.gapTop, k.gapBottom, k.seed, k.num('cols', 3, 4), k.num('density', 0.7, 0.9), k.num('charge', 0.15, 0.3)) },
  barracuda: { layout: 'float', build: (k) => barracuda(k.y, k.W, k.num('charge', 0.6, 0.9), k.num('lead', 24, 36)) },
  pufferfish: { layout: 'float', build: (k) => pufferfish(k.y, k.seed, k.num('bob', 6, 12), k.num('bobSpeed', 0.8, 1.3), k.num('puff', 3, 4)) },
  angelfish: { layout: 'float', build: (k) => angelfish(k.y, k.seed, k.num('count', 2, 3), k.num('bob', 10, 16), k.num('bobSpeed', 1.4, 2), k.num('charge', 0.1, 0.25)) },
};

/** A column of moving water: a faint tint, streaks running with the flow, and chevrons pointing its way. */
export function drawCurrent(c: Ctx, sx: number, w: number, H: number, force: number, t: number, onLightWater: boolean): void {
  const floor = H - FLOOR_H;
  const X = Math.round(sx);
  const up = force < 0;
  const color = onLightWater ? (up ? '#ffffff' : '#3b2f8f') : (up ? '#7df9ff' : '#c9a2ff');
  const dir = up ? -1 : 1;
  c.globalAlpha = onLightWater ? 0.14 : 0.1;
  R(c, color, X, 0, w, floor);
  c.globalAlpha = onLightWater ? 0.75 : 0.6;
  for (let i = 0; i * 3 < w - 1; i++) {
    const speed = 26 + (hash(i * 5 + w) % 14);
    const y = mod((hash(i * 7 + w) % floor) + dir * t * speed, floor + 6) - 6;
    R(c, color, X + 1 + i * 3, y, 1, 5);
  }
  c.globalAlpha = 0.9;
  const cx = X + Math.floor(w / 2);
  for (let k = 0; k < 3; k++) {
    const y = Math.round(mod(k * (floor / 3) + dir * t * 18, floor));
    for (let j = 0; j < 3; j++) { R(c, color, cx - j, y + (up ? j : -j)); R(c, color, cx + j, y + (up ? j : -j)); }
  }
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Backgrounds
// ---------------------------------------------------------------------------

const ridge = (c: Ctx, W: number, floor: number, color: string, base: number, amp: number, seed: number, step: number, offset: number): void => {
  const start = Math.floor(offset);
  for (let x = 0; x < W; x++) {
    const h = base + (hash(seed + Math.floor((x + start) / step)) % amp);
    R(c, color, x, floor - h, 1, h);
  }
};

function reefBackground(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const water = ['#2a86b8', '#2277ab', '#1b689c', '#15598c', '#104a7a', '#0c3c68', '#092f56', '#072445'];
  water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / water.length), W, Math.ceil(floor / water.length) + 1));
  const sway = Math.sin(t * 0.4) * 2;
  for (let i = 0; i < Math.ceil(W / 22) + 1; i++) {
    for (let y = 0; y < floor * 0.62; y++) {
      c.fillStyle = `rgba(190,235,255,${0.1 * (1 - y / (floor * 0.62))})`;
      c.fillRect(Math.round(i * 22 - 8 + y / 3 + sway), y, 5 + (i % 2) * 3, 1);
    }
  }
  ridge(c, W, floor, '#0d3760', 14, 16, 11, 7, scroll * 0.15);
  ridge(c, W, floor, '#0a2a4d', 6, 12, 47, 5, scroll * 0.35);
  for (let i = 0; i < 5; i++) {
    const fx = Math.round(mod(hash(i * 7 + 3) % (W + 20) - t * (3 + i) - scroll * 0.2, W + 20)) - 10;
    const fy = 18 + (hash(i * 13 + 5) % Math.max(10, floor - 70));
    R(c, '#0f4674', fx, fy, 3, 2); R(c, '#0f4674', fx + 3, fy); R(c, '#0f4674', fx + 3, fy + 1);
  }
  const kx0 = scroll * 0.7;
  for (let cell = Math.floor(kx0 / 17) - 1; cell <= Math.floor((kx0 + W) / 17) + 1; cell++) {
    const x = Math.round(cell * 17 + (hash(cell + 90) % 9) - kx0);
    const kh = 12 + (hash(cell + 200) % 22);
    for (let y = 0; y < kh; y++) {
      const w = Math.round(Math.sin(t * 1.2 + y * 0.35 + cell) * (y / kh) * 1.6);
      R(c, '#1c7448', x + w, floor - y, 2, 1);
      if (y % 4 === 1) R(c, '#35b06e', x + w + (y % 8 === 1 ? 2 : -1), floor - y);
    }
  }
  R(c, '#c9a86a', 0, floor, W, FLOOR_H); R(c, '#ead7a0', 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    const h = hash(wx * 3 + 500);
    if (h % 3 === 0) R(c, h % 2 ? '#a8874f' : '#ead7a0', x, floor + 2 + (h >>> 4) % 6);
    if (hash(wx + 700) % 37 === 0) { R(c, '#f3b8c4', x, floor + 2, 2, 1); R(c, '#f3b8c4', x - 1, floor + 3, 4, 1); }
  }
  for (let i = 0; i < 7; i++) {
    const bx = hash(i + 31) % W;
    const by = Math.round(mod(hash(i + 77) % floor - t * (5 + (i % 3) * 2), floor));
    R(c, 'rgba(220,244,255,.8)', bx + Math.round(Math.sin(t + i)), by, 1 + (i % 3 === 0 ? 1 : 0), 1 + (i % 3 === 0 ? 1 : 0));
  }
}

function deepBackground(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const water = ['#0a1230', '#090f2a', '#070c24', '#060a1e', '#050818', '#040613'];
  water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / water.length), W, Math.ceil(floor / water.length) + 1));
  // something very large passing in the distance
  const wx = W + 50 - mod(t * 2.4, W + 170);
  const wy = Math.round(floor * 0.32 + Math.sin(t * 0.3) * 4);
  for (let i = 0; i < 44; i++) {
    const hh = Math.round(7 * Math.sin((i / 44) * Math.PI) ** 0.7);
    R(c, '#0d1740', wx + i, wy - hh, 1, hh * 2);
  }
  R(c, '#0d1740', wx + 43, wy - 6, 3, 4); R(c, '#0d1740', wx + 45, wy - 8, 3, 4); R(c, '#0d1740', wx + 43, wy + 2, 3, 4); R(c, '#0d1740', wx + 45, wy + 4, 3, 4);
  ridge(c, W, floor, '#0b1235', 20, 34, 311, 9, scroll * 0.12);
  ridge(c, W, floor, '#080d27', 8, 20, 173, 6, scroll * 0.3);
  // marine snow
  for (let i = 0; i < 34; i++) {
    const x = Math.round(mod(hash(i + 5) % W - t * (2 + (i % 3)) - scroll * 0.25, W));
    const y = Math.round(mod(hash(i + 99) % floor + t * (3 + (i % 4)), floor));
    R(c, i % 5 === 0 ? 'rgba(200,225,255,.7)' : 'rgba(160,190,235,.35)', x, y);
  }
  R(c, '#0b0e1c', 0, floor, W, FLOOR_H); R(c, '#1b2140', 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const h = hash((x + s0) * 5 + 900);
    if (h % 4 === 0) R(c, '#151a33', x, floor + 2 + (h >>> 4) % 6);
  }
}

/** Lights on the deep seabed, drawn after the darkness so they stay visible. */
function deepFloorGlow(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    if (hash(wx * 5 + 41) % 13 === 0) R(c, hash(wx) % 2 ? '#ff7a2a' : '#ffd24a', x, floor + 3 + (hash(wx + 8) % 4));
    if (hash(wx + 1234) % 29 === 0) {
      const col = hash(wx + 2) % 2 ? '#7df9ff' : '#ff8ae2';
      c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 2 + wx);
      R(c, col, x, floor - 3, 1, 3); R(c, col, x - 1, floor - 4, 3, 1);
      c.globalAlpha = 1;
    }
  }
}

function iceBackground(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const water = ['#a9e2f2', '#8fd6ec', '#74c6e3', '#5bb3d6', '#479fc8', '#3789b6', '#2b74a1', '#215f8a'];
  water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / water.length), W, Math.ceil(floor / water.length) + 1));
  // light falling through thin patches in the ice
  for (let i = 0; i < Math.ceil(W / 30) + 1; i++) {
    for (let y = 0; y < floor * 0.7; y++) {
      c.fillStyle = `rgba(255,255,255,${0.13 * (1 - y / (floor * 0.7))})`;
      c.fillRect(Math.round(i * 30 - 6 + y / 4 + Math.sin(t * 0.3 + i) * 2), y, 4 + (i % 2) * 4, 1);
    }
  }
  // distant keels hanging from the shelf
  const hang = (color: string, base: number, amp: number, seed: number, step: number, offset: number): void => {
    const start = Math.floor(offset);
    for (let x = 0; x < W; x++) R(c, color, x, 0, 1, base + (hash(seed + Math.floor((x + start) / step)) % amp));
  };
  hang('#86cbe6', 10, 24, 71, 9, scroll * 0.12);
  hang('#6dbbe0', 6, 13, 19, 6, scroll * 0.3);
  // an orca on patrol
  const ox = Math.round(W + 40 - mod(t * 5, W + 150));
  const oy = Math.round(floor * 0.66 + Math.sin(t * 0.5) * 5);
  for (let i = 0; i < 34; i++) {
    const hh = Math.round(5 * Math.sin((i / 34) * Math.PI) ** 0.6);
    R(c, '#1d4e75', ox + i, oy - hh, 1, hh * 2);
  }
  R(c, '#1d4e75', ox + 15, oy - 9, 2, 5); R(c, '#1d4e75', ox + 17, oy - 7, 2, 3);
  R(c, '#1d4e75', ox + 33, oy - 4, 3, 3); R(c, '#1d4e75', ox + 33, oy + 1, 3, 3);
  R(c, '#d7eef8', ox + 5, oy - 2, 3, 1); R(c, '#d7eef8', ox + 8, oy + 2, 8, 2);
  // krill
  for (let i = 0; i < 22; i++) {
    const x = Math.round(mod((hash(i + 15) % W) - t * (2 + (i % 3)) - scroll * 0.4, W));
    const y = Math.round(mod((hash(i + 60) % floor) + Math.sin(t * 2 + i) * 3, floor));
    R(c, i % 4 === 0 ? '#ffd0dc' : '#ff9fb5', x, y);
  }
  // seabed
  R(c, '#27496b', 0, floor, W, FLOOR_H); R(c, '#cfeaf5', 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    const h = hash(wx * 3 + 321);
    if (h % 3 === 0) R(c, h % 2 ? '#3a6088' : '#cfeaf5', x, floor + 2 + ((h >>> 4) % 6));
    // the underside of the ice shelf
    const th = 3 + (hash(Math.floor(wx / 4) + 800) % 3);
    R(c, '#f2fdff', x, 0, 1, th); R(c, '#bfe9f7', x, th);
    if (hash(wx + 444) % 19 === 0) R(c, '#9fd5ea', x, 1, 1, th - 1);
  }
}

function seaBackground(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const water = ['#49bfe0', '#3db1d6', '#32a2cb', '#2893bf', '#2084b1', '#1975a2', '#136692', '#0e5782'];
  water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / water.length), W, Math.ceil(floor / water.length) + 1));
  // sunlight pooling at the surface
  for (let y = 0; y < 14; y++) { c.fillStyle = `rgba(255,255,230,${0.22 * (1 - y / 14)})`; c.fillRect(0, y, W, 1); }
  for (let i = 0; i < Math.ceil(W / 18) + 1; i++) {
    for (let y = 0; y < floor * 0.8; y++) {
      c.fillStyle = `rgba(230,250,255,${0.11 * (1 - y / (floor * 0.8))})`;
      c.fillRect(Math.round(i * 18 - 10 + y / 2.5 + Math.sin(t * 0.5 + i) * 2), y, 3 + (i % 3) * 2, 1);
    }
  }
  // far shoals drifting the other way
  for (let s = 0; s < 3; s++) {
    const sx = Math.round(mod((hash(s * 9 + 2) % (W + 60)) + t * (2 + s) - scroll * 0.1, W + 60)) - 30;
    const sy = 24 + (hash(s * 5 + 1) % Math.max(10, floor - 70));
    for (let i = 0; i < 9; i++) R(c, '#2a8fbd', sx + (hash(s * 31 + i) % 22), sy + (hash(s * 17 + i * 3) % 10), 2, 1);
  }
  // a turtle crossing in the distance
  const tx = Math.round(W + 30 - mod(t * 3.2, W + 160));
  const ty = Math.round(floor * 0.55 + Math.sin(t * 0.6) * 6);
  R(c, '#1f7fae', tx + 2, ty - 2, 9, 5); R(c, '#1f7fae', tx + 3, ty - 3, 7, 7); R(c, '#1f7fae', tx - 2, ty - 1, 4, 3);
  R(c, '#1f7fae', tx + 3, ty + 3 + Math.round(Math.sin(t * 3)), 3, 2); R(c, '#1f7fae', tx + 8, ty - 5 - Math.round(Math.sin(t * 3)), 3, 2);
  ridge(c, W, floor, '#1a6f9c', 3, 7, 23, 11, scroll * 0.3);
  R(c, '#e6d3a0', 0, floor, W, FLOOR_H); R(c, '#fff0c4', 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    if (Math.floor(wx / 3) % 3 === 0) R(c, '#cdb882', x, floor + 3 + (Math.floor(wx / 9) % 2) * 2);
    if (hash(wx + 55) % 41 === 0) { R(c, '#ff9f7a', x, floor + 2, 3, 1); R(c, '#ff9f7a', x + 1, floor + 1); }
  }
  for (let i = 0; i < 6; i++) {
    const bx = hash(i + 131) % W;
    const by = Math.round(mod(hash(i + 177) % floor - t * (6 + (i % 3) * 2), floor));
    R(c, 'rgba(235,250,255,.8)', bx + Math.round(Math.sin(t + i)), by);
  }
}

function ruinsBackground(c: Ctx, W: number, H: number, scroll: number, t: number): void {
  const floor = H - FLOOR_H;
  const water = ['#36a89f', '#2e958f', '#27827f', '#20706f', '#1a5f60', '#144e51', '#0f3f43', '#0b3136'];
  water.forEach((col, i) => R(c, col, 0, Math.round((i * floor) / water.length), W, Math.ceil(floor / water.length) + 1));
  for (let i = 0; i < Math.ceil(W / 26) + 1; i++) {
    for (let y = 0; y < floor * 0.6; y++) {
      c.fillStyle = `rgba(210,255,235,${0.09 * (1 - y / (floor * 0.6))})`;
      c.fillRect(Math.round(i * 26 - 8 + y / 3 + Math.sin(t * 0.35 + i) * 2), y, 5 + (i % 2) * 3, 1);
    }
  }
  // colonnades in the distance: pillars, some joined by lintels
  const colonnade = (color: string, pitch: number, base: number, amp: number, seed: number, offset: number): void => {
    const start = Math.floor(offset);
    for (let cell = Math.floor(start / pitch) - 1; cell <= Math.floor((start + W) / pitch) + 1; cell++) {
      const x = cell * pitch - start;
      const h = base + (hash(seed + cell) % amp);
      R(c, color, x, floor - h, 4, h); R(c, color, x - 1, floor - h, 6, 2);
      if (hash(seed + cell * 3) % 3 !== 0) R(c, color, x, floor - h - 3, pitch + 4, 3);
    }
  };
  colonnade('#1b6a69', 19, 26, 26, 91, scroll * 0.14);
  colonnade('#155654', 13, 12, 18, 37, scroll * 0.32);
  R(c, '#6f7f78', 0, floor, W, FLOOR_H); R(c, '#a9b8ad', 0, floor, W, 1);
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    if (wx % 9 === 0) R(c, '#55645d', x, floor + 1, 1, FLOOR_H - 1);
    if (hash(wx + 300) % 7 === 0) R(c, '#4f9a57', x, floor + 1 + (hash(wx) % 2));
  }
  R(c, '#55645d', 0, floor + 4, W, 1);
  for (let i = 0; i < 7; i++) {
    const bx = hash(i + 231) % W;
    const by = Math.round(mod(hash(i + 277) % floor - t * (4 + (i % 3) * 2), floor));
    R(c, 'rgba(220,255,240,.7)', bx + Math.round(Math.sin(t + i)), by, 1 + (i % 4 === 0 ? 1 : 0), 1 + (i % 4 === 0 ? 1 : 0));
  }
}

export const THEMES: Record<ThemeId, {
  dark: boolean;
  /** Thickness of a solid ceiling the player cannot rise through. */
  ceiling: number;
  background(c: Ctx, W: number, H: number, scroll: number, t: number): void;
  glow?(c: Ctx, W: number, H: number, scroll: number, t: number): void;
}> = {
  reef: { dark: false, ceiling: 0, background: reefBackground },
  deep: { dark: true, ceiling: 0, background: deepBackground, glow: deepFloorGlow },
  ice: { dark: false, ceiling: 5, background: iceBackground },
  sea: { dark: false, ceiling: 0, background: seaBackground },
  ruins: { dark: false, ceiling: 0, background: ruinsBackground },
};

export interface TunnelSkin { base: string; light: string; dark: string; deep: string; dim: string }
export const TUNNEL_SKINS: Record<ThemeId, TunnelSkin> = {
  reef: { base: '#42578a', light: '#6c83bb', dark: '#283a66', deep: '#1b2748', dim: 'rgba(5,8,26,.38)' },
  deep: { base: '#232a4a', light: '#3a4674', dark: '#11152a', deep: '#0a0d1c', dim: 'rgba(1,2,10,.3)' },
  ice: { base: '#a8dcf0', light: '#eefcff', dark: '#5fa8cf', deep: '#7fbfe2', dim: 'rgba(20,60,100,.25)' },
  sea: { base: '#2f6f8f', light: '#58a3c0', dark: '#1d4a66', deep: '#153a52', dim: 'rgba(5,20,40,.3)' },
  ruins: { base: '#7c8a80', light: '#b4c2b4', dark: '#55645d', deep: '#3f4d47', dim: 'rgba(5,20,20,.32)' },
};

/** The rock above and below the tunnel, for the columns on screen. `scroll` is the world x of the left edge. */
export function drawTunnel(c: Ctx, W: number, y0: number, y1: number, scroll: number, ceil: number[], floor: number[], skin: TunnelSkin): void {
  const s0 = Math.floor(scroll);
  for (let x = 0; x < W; x++) {
    const wx = x + s0;
    const cy = ceil[wx];
    const fy = floor[wx];
    if (cy === undefined || fy === undefined) continue;
    const pcy = ceil[wx - 1] ?? cy;
    const pfy = floor[wx - 1] ?? fy;
    const h = hash(wx * 7 + 13);
    if (cy > y0) {
      R(c, skin.base, x, y0, 1, cy - y0);
      if (cy - 9 - (h % 4) > y0) R(c, skin.deep, x, y0, 1, cy - 9 - (h % 4) - y0);
      R(c, skin.dark, x, cy - 3, 1, 2);
      if (h % 6 === 0) R(c, skin.light, x, cy - 5 - ((h >>> 4) % 3));
      R(c, INK, x, Math.min(cy, pcy) - 1, 1, Math.abs(cy - pcy) + 1);
      if (h % 23 === 0) for (let j = 0; j < 2 + ((h >>> 6) % 4); j++) R(c, j % 2 ? '#35b06e' : '#1c7448', x, cy + j);
    }
    if (fy < y1) {
      R(c, skin.base, x, fy, 1, y1 - fy);
      if (fy + 9 + (h % 5) < y1) R(c, skin.deep, x, fy + 9 + (h % 5), 1, y1 - fy - 9 - (h % 5));
      R(c, skin.light, x, fy + 1, 1, 1 + ((h >>> 3) % 2));
      if (h % 5 === 0) R(c, skin.dark, x, fy + 4 + ((h >>> 5) % 3));
      R(c, INK, x, Math.min(fy, pfy), 1, Math.abs(fy - pfy) + 1);
      if (h % 19 === 0) for (let j = 0; j < 2 + ((h >>> 7) % 4); j++) R(c, j % 2 ? '#35b06e' : '#1c7448', x, fy - 1 - j);
    }
  }
}

/** A banded pool of light around a point; everything outside it is dimmed. */
export function drawDarkness(c: Ctx, W: number, H: number, cx: number, cy: number): void {
  const bands: [number, number][] = [[60, 0.16], [46, 0.16], [34, 0.14]];
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const d = Math.hypot(x + 1 - cx, (y + 1 - cy) * 0.9);
      let a = 0;
      for (const [r, add] of bands) if (d > r) a += add;
      if (d > 24 && d <= 34 && (x + y) % 4 === 0) a += 0.08;
      if (a > 0) { c.fillStyle = `rgba(1,2,10,${a})`; c.fillRect(x, y, 2, 2); }
    }
  }
}
