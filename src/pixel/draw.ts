/**
 * Shared drawing helpers: whole-pixel rectangles, silhouettes with matching hit areas, movers.
 * Used by art.ts (the original maps and animals) and themes.ts (the later maps).
 */

export type Ctx = CanvasRenderingContext2D;
export type Rect = { x: number; y: number; w: number; h: number };
export const INK = '#05081a';
export const FLOOR_H = 8;

export interface Pal { base: string; light: string; dark: string }

export const hash = (n: number): number => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

export const R = (c: Ctx, color: string, x: number, y: number, w = 1, h = 1): void => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

export const mod = (n: number, m: number): number => ((n % m) + m) % m;

export const makeCanvas = (w: number, h: number): [HTMLCanvasElement, Ctx] => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')!];
};

/** Smooth-ish wobble along y, used to roughen silhouettes. */
export const wob = (seed: number, y: number, amp = 1): number => {
  const a = hash(seed + (y >>> 2)) % (amp + 1);
  const b = hash(seed + (y >>> 2) + 1) % (amp + 1);
  return a + (b - a) * ((y & 3) / 4);
};

/** Draws a character map, with an ink outline when asked. */
export function drawMap(c: Ctx, rows: string[], colors: Record<string, string>, x: number, y: number, outline = false): void {
  if (outline) {
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch !== '.') R(c, INK, x + rx - 1, y + ry - 1, 3, 3);
    }));
  }
  rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch !== '.') R(c, colors[ch], x + rx, y + ry);
  }));
}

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
export function column(c: Ctx, cx: number, y0: number, y1: number, hw: (y: number) => number, p: Pal, rects: Rect[]): void {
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

export function staticObstacle(w: number, H: number, paint: (c: Ctx, rects: Rect[]) => void): Obstacle {
  const [cv, c] = makeCanvas(w, H);
  const rects: Rect[] = [];
  paint(c, rects);
  return { x: 0, w, passed: false, rects: () => rects, draw: (ctx, sx) => ctx.drawImage(cv, Math.round(sx), 0) };
}

/** Layered rock hanging from above, with barnacles and trailing weed. */
export function paintRock(c: Ctx, cx: number, bottom: number, seed: number, rects: Rect[], p: Pal, weed: [string, string] | null): void {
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

/** A mover that bobs up and down; `paint` draws it with its top-left at (sx, y). */
export function bobber(w: number, h: number, hit: Rect, baseY: number, amp: number, speed: number, seed: number,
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

export const ridge = (c: Ctx, W: number, floor: number, color: string, base: number, amp: number, seed: number, step: number, offset: number): void => {
  const start = Math.floor(offset);
  for (let x = 0; x < W; x++) {
    const h = base + (hash(seed + Math.floor((x + start) / step)) % amp);
    R(c, color, x, floor - h, 1, h);
  }
};
