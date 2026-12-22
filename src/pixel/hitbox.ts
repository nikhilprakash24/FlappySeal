/**
 * Hitboxes: the solid parts of an animal, and what touching something means.
 *
 * An animal is a few small boxes laid over its body, not one box round the sprite, so empty corners
 * of the picture never count. No drawing and no DOM in here.
 */

export interface HitRect { x: number; y: number; w: number; h: number }

export const overlap = (a: HitRect, b: HitRect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Smallest box around a set of boxes. */
export function bounds(boxes: HitRect[]): HitRect {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** How far a column of the sprite drops when the animal leans nose-down by `tilt`. */
export const lean = (x: number, spriteW: number, tilt: number): number => Math.round((x - spriteW / 2) * tilt) || 0;

/** The boxes in world space for an animal whose sprite has its top-left at (px, py). */
export function pose(boxes: HitRect[], px: number, py: number, spriteW = 0, tilt = 0): HitRect[] {
  return boxes.map((b) => ({ x: px + b.x, y: py + b.y + (tilt ? lean(b.x + b.w / 2, spriteW, tilt) : 0), w: b.w, h: b.h }));
}

/** True when any box of the animal touches any solid part of an obstacle standing at `ox`. */
export function touches(animal: HitRect[], ox: number, solids: HitRect[]): boolean {
  return solids.some((r) => { const s = { x: ox + r.x, y: r.y, w: r.w, h: r.h }; return animal.some((b) => overlap(b, s)); });
}

/**
 * Tests the animal against rock given per world column. `shift` is how far it must move to be clear
 * (positive is down). In a pinch smaller than the animal it ends up centred.
 */
export function rockContact(animal: HitRect[], roofAt: (x: number) => number, floorAt: (x: number) => number): { wall: '' | 'roof' | 'floor'; shift: number } {
  let down = -Infinity;
  let up = Infinity;
  for (const b of animal) {
    for (let x = Math.floor(b.x); x <= Math.floor(b.x + b.w); x++) {
      down = Math.max(down, roofAt(x) - b.y);
      up = Math.min(up, floorAt(x) - (b.y + b.h));
    }
  }
  const wall = down > 0 ? 'roof' : up < 0 ? 'floor' : '';
  if (!wall) return { wall, shift: 0 };
  if (down + 1 > up - 1) return { wall, shift: (down + up) / 2 };
  return { wall, shift: wall === 'roof' ? down + 1 : up - 1 };
}
