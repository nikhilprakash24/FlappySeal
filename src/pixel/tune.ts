/**
 * Tuning board: every number in levels.json as a control, next to what it does.
 * Edits change the live LEVELS object; nothing reaches the game until "Use in game" saves it.
 */

import './tune.css';
import { PIECES, THEMES, type AnimalId } from './art';
import { Game, Generator, animalPhysics, botStep, makeTunnel, mapFor, mulberry32, renderRunStrip, renderTunnelStrip } from './game';
import { animalArt } from './art';
import { ROSTER, animal, animalProblems, clearAnimalOverride, playableIds, replaceRoster, saveAnimalOverride, usingAnimalOverride } from './animals';
import { diveSvg } from './dive';
import { diveOf } from './goals';
import {
  LEVELS, SHIPPED_LEVELS, clearOverride, mergeLevels, difficultyIds, levelProblems, mapIds, saveOverride, usingOverride,
  type Range, type Style } from './levels';

type Bag = Record<string, unknown>;
const nameOf = (id: AnimalId): string => { const n = animal(id).name; return n[0] + n.slice(1).toLowerCase(); };
const PREVIEW_H = 150;
/** Simulated players: how often they miss a chance to act, and how far their aim wanders (pixels). */
const SKILLS = { novice: { miss: 0.78, err: 22 }, average: { miss: 0.62, err: 15 }, expert: { miss: 0.35, err: 8 }, perfect: { miss: 0, err: 0 } };

const view = {
  map: mapIds()[0],
  diff: difficultyIds().includes('normal') ? 'normal' : difficultyIds()[0],
  animal: 'seal' as AnimalId,
  seed: 7,
  skill: 'average' as keyof typeof SKILLS,
  boxes: false,
  dive: 0,
  style: 'swim' as Style,
};
const tunnelOf = (): import('./levels').TunnelConfig | undefined => LEVELS.maps[view.map]?.tunnel;

/* ---------- small DOM helpers ---------- */

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function numInput(value: number, min: number, max: number, step: number, label: string, set: (v: number) => void): HTMLInputElement {
  const i = el('input');
  i.type = 'number';
  i.min = String(min); i.max = String(max); i.step = String(step);
  i.value = String(value);
  i.setAttribute('aria-label', label);
  i.addEventListener('input', () => {
    const v = parseFloat(i.value);
    if (Number.isFinite(v)) { set(v); changed(); }
  });
  return i;
}

/** One number: label, plain-language hint, slider and exact value. */
function knob(label: string, hint: string, obj: Bag, key: string, min: number, max: number, step: number): HTMLElement {
  const box = el('div', 'knob');
  const value = typeof obj[key] === 'number' ? (obj[key] as number) : min;
  const lab = el('label', '', label);
  const slide = el('input');
  slide.type = 'range';
  slide.min = String(min); slide.max = String(max); slide.step = String(step);
  slide.value = String(value);
  slide.className = 'slide';
  slide.setAttribute('aria-label', label);
  const num = numInput(value, min, max, step, label, (v) => { obj[key] = v; slide.value = String(v); });
  slide.addEventListener('input', () => { obj[key] = parseFloat(slide.value); num.value = slide.value; changed(); });
  const nums = el('div', 'nums');
  nums.append(num);
  box.append(lab, nums, el('div', 'hint', hint), slide);
  return box;
}

/** A low-high pair: the generator rolls a value between the two. */
function rangeKnob(label: string, hint: string, obj: Bag, key: string, min: number, max: number, step: number): HTMLElement {
  const box = el('div', 'knob');
  const r = obj[key] as Range;
  const nums = el('div', 'nums');
  nums.append(
    numInput(r[0], min, max, step, `${label}, lowest`, (v) => { r[0] = v; }),
    el('span', 'muted', 'to'),
    numInput(r[1], min, max, step, `${label}, highest`, (v) => { r[1] = v; }),
  );
  box.append(el('label', '', label), nums, el('div', 'hint', hint));
  return box;
}

function card(title: string, sub = ''): HTMLElement {
  const c = el('section', 'card');
  const h = el('header');
  h.append(el('h2', '', title));
  if (sub) h.append(el('span', 'note', sub));
  c.append(h);
  return c;
}

function seg<T extends string>(title: string, options: T[], names: (o: T) => string, current: () => T, pick: (o: T) => void): HTMLElement {
  const f = el('div', 'field');
  f.append(el('h3', '', title));
  const row = el('div', 'seg');
  for (const o of options) {
    const b = el('button', '', names(o));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(o === current()));
    b.addEventListener('click', () => { pick(o); buildControls(); changed(); restartPlay(); });
    row.append(b);
  }
  f.append(row);
  return f;
}

/* ---------- what each piece parameter means ---------- */

const PIECE_NAMES: Record<string, string> = {
  coralRock: 'Coral and rock gap', tubeCoral: 'Tube coral gap', wreck: 'Shipwreck gap', vent: 'Vent chimney gap', ribs: 'Whale ribs gap',
  iceGap: 'Ice gap', rustMine: 'Rusty sea mine', frostMine: 'Frosted sea mine', ruins: 'Ruined column gap',
  boulder: 'Floating boulder', basaltBoulder: 'Floating basalt boulder', iceChunk: 'Floating ice chunk',
  cruise: 'Cruise: gentle wander', drift: 'Drift: long climb or descent', wave: 'Wave: rolling up and down', squeeze: 'Squeeze: pinch to the tightest', chamber: 'Chamber: wide room full of things', teeth: 'Teeth: spikes from roof and floor',
  mossRock: 'Mossy rock', kelpGate: 'Kelp gate gap', crystalShard: 'Floating crystal', crystalGate: 'Crystal gap', emberRock: 'Ember rock', barrel: 'Drifting barrel', urchin: 'Sea urchin',
  zigzag: 'Zigzag: straight up, straight down', ledges: 'Ledges: the tunnel steps up or down', surge: 'Surge: a current along the stretch', updraft: 'Updraft: a rising current', undertow: 'Undertow: a sinking current', hatch: 'Hatch: a cracked floor a dive breaks open',
  mine: 'Sea mine', jellyfish: 'Jellyfish', glowJelly: 'Glowing jellyfish',
  anglerfish: 'Anglerfish', iceKeel: 'Drifting ice keel', fallingIcicle: 'Falling icicle', narwhal: 'Narwhal',
  sardineSchool: 'Sardine school', barracuda: 'Barracuda', pufferfish: 'Pufferfish', angelfish: 'Angelfish group',
};
const PARAM_NAMES: Record<string, string> = {
  bob: 'Up-down travel (px)', bobSpeed: 'Up-down speed', charge: 'Swim speed toward you', lead: 'Warning time (steps)',
  puff: 'Puffed size (px)', count: 'Fish in group', cols: 'School width (columns)', density: 'School density (0-1)',
  trigger: 'Drop distance (px)', fallAccel: 'Fall acceleration', y: 'Height band (0 top, 1 seabed)', size: 'Half-width (px)',
  length: 'Length (px)', drift: 'Middle moves up/down by (px)', wave: 'Wave height (px)', wavelength: 'Wave length (px)',
  open: 'Opening multiplier', squeeze: 'Pinch (0 none, 1 tightest)', teeth: 'Spike reach (0-1 of free space)', toothGap: 'Distance between spikes (px)',
  toothWidth: 'Spike half-width (px)', obstacles: 'Obstacle density multiplier', fromDistance: 'First appears after (px travelled)',
  zigzag: 'Zigzag height (px)', ledges: 'Number of ledges', flow: 'Current (minus lifts, plus sinks)', coinLine: 'Pixels between coins on the path', coinWeave: 'Coin line weaves by (px)', hatch: 'Hatch width (px)',
};

function pieceCard(entry: Bag): HTMLElement {
  const isMove = entry.move !== undefined;
  const id = String(entry.piece ?? entry.move);
  const box = el('div', 'piece');
  const head = el('header');
  const layout = isMove ? 'tunnel move' : PIECES[id]?.layout === 'gap' ? 'wall with an opening' : 'floats beside the safe path';
  const title = el('div');
  title.append(el('div', 'name', PIECE_NAMES[id] ?? id), el('div', 'note', `${id} · ${layout}`));
  const hazard = el('label', 'check');
  const tick = el('input');
  tick.type = 'checkbox';
  tick.checked = entry.hazard === true;
  tick.addEventListener('change', () => { if (tick.checked) entry.hazard = true; else delete entry.hazard; changed(); });
  hazard.append(tick, 'Scales with difficulty');
  head.append(title);
  if (!isMove) head.append(hazard);
  box.append(head);

  const mini = el('div', 'mini');
  const field = (label: string, ...inputs: (HTMLElement | string)[]): void => {
    const f = el('div', 'field');
    const nums = el('div', 'nums');
    nums.style.cssText = 'display:flex;gap:6px;align-items:center';
    nums.append(...inputs);
    f.append(label, nums);
    mini.append(f);
  };
  field('Weight (share of spawns)', numInput(entry.weight as number, 0, 1, 0.005, `${id} weight`, (v) => { entry.weight = v; }));
  if (!isMove) field('First appears at obstacle', numInput((entry.from as number) ?? 0, 0, 60, 1, `${id} first obstacle`, (v) => { entry.from = v; }));
  for (const key of Object.keys(entry)) {
    if (['piece', 'move', 'dir', 'weight', 'hazard', 'from'].includes(key)) continue;
    const v = entry[key];
    const label = PARAM_NAMES[key] ?? key;
    const low = key === 'flow' ? -1 : 0;
    if (Array.isArray(v) && v.length === 2) {
      const r = v as Range;
      field(label,
        numInput(r[0], low, 2000, 0.01, `${id} ${label}, lowest`, (x) => { r[0] = x; }), 'to',
        numInput(r[1], low, 2000, 0.01, `${id} ${label}, highest`, (x) => { r[1] = x; }));
    } else if (typeof v === 'number') {
      field(label, numInput(v, 0, 20000, 0.01, `${id} ${label}`, (x) => { entry[key] = x; }));
    }
  }
  box.append(mini);
  return box;
}

/* ---------- left column: the controls ---------- */

const root = document.getElementById('tune')!;
const wrap = el('div', 'wrap');
const bar = el('div', 'bar');
const cols = el('div', 'cols');
const left = el('div', 'col');
const right = el('div', 'col right');
cols.append(left, right);

const head = el('div', 'head');
const headText = el('div');
headText.append(el('h1', '', 'FlappySeal tuning board'),
  el('p', 'muted', 'Every number that decides what appears in a level, how hard it is and how forgiving. Change one and the preview, spawn mix and balance numbers on the right update.'));
const status = el('p', 'note');
head.append(headText, status);
wrap.append(head, bar, cols);
root.append(wrap);

function buildControls(): void {
  bar.replaceChildren(
    seg('Level', mapIds(), (m) => LEVELS.maps[m].name, () => view.map, (m) => { view.map = m; }),
    seg('Mode', ['swim', 'arcade'] as Style[], (s) => (s === 'swim' ? 'Swim' : 'Arcade'), () => view.style, (s) => { view.style = s; }),
    seg('Difficulty', difficultyIds(), (d) => LEVELS.difficulties[d].name, () => view.diff, (d) => { view.diff = d; }),
    seg('Animal', playableIds(), nameOf, () => view.animal, (a) => { view.animal = a; }),
  );
  const seedField = el('div', 'field');
  seedField.append(el('h3', '', 'Run seed'));
  const seedRow = el('div', 'seg');
  const seedIn = numInput(view.seed, 0, 999999, 1, 'Run seed', (v) => { view.seed = Math.round(v); });
  const reroll = el('button', '', 'New run');
  reroll.type = 'button';
  reroll.addEventListener('click', () => { view.seed = Math.floor(Math.random() * 99999); seedIn.value = String(view.seed); changed(); });
  seedRow.append(seedIn, reroll);
  seedField.append(seedRow);
  bar.append(seedField);

  const m = LEVELS.maps[view.map] as unknown as Record<string, Bag>;
  const mapBag = LEVELS.maps[view.map] as unknown as Bag;
  const d = LEVELS.difficulties[view.diff] as unknown as Bag;
  const f = LEVELS.fairness as unknown as Bag;
  const mapName = LEVELS.maps[view.map].name;
  const diffName = LEVELS.difficulties[view.diff].name;

  const fair = card('Fairness', 'applies to every level');
  fair.append(
    knob('Reach', 'How far the safe path may move between two obstacles, as a share of what the animal can actually climb in that time. Lower is kinder; above 1 can demand the impossible.', f, 'reach', 0.2, 1.2, 0.05),
    knob('Clearance around floating things (px)', 'Extra room kept between the safe path and a mine, jellyfish or fish placed beside it.', f, 'floatClearance', 0, 20, 1),
  );

  const forgive = card('Forgiveness', mapName);
  forgive.append(
    knob('Lives', 'Hits a run can take. 1 means the first hit ends it. The coin level uses 3 so chasing a coin into trouble is survivable.', mapBag, 'lives', 1, 5, 1),
    knob('Safe time after a hit (seconds)', 'After losing a life the animal cannot be hit again for this long.', mapBag, 'mercy', 0, 4, 0.1),
  );

  const pace = card('Pace and openings', mapName);
  pace.append(
    knob('Starting speed', 'Pixels the level scrolls per step at the start.', m.scroll, 'start', 0.3, 1.2, 0.01),
    knob('Top speed', 'Speed stops rising here.', m.scroll, 'max', 0.3, 1.6, 0.01),
    knob('Speed gained per obstacle', 'How quickly it ramps toward top speed.', m.scroll, 'perObstacle', 0, 0.03, 0.001),
    knob('Starting opening (px)', 'Height of the safe opening at the start, for the smallest animal. Bigger animals get extra automatically.', m.gap, 'start', 26, 80, 1),
    knob('Smallest opening (px)', 'Openings never shrink below this.', m.gap, 'min', 26, 80, 1),
    knob('Shrink per obstacle (px)', 'How quickly openings tighten.', m.gap, 'shrinkPerObstacle', 0, 2, 0.05),
    knob('Keep openings off the edges (px)', 'Minimum distance between an opening and the surface or seabed.', m.gap, 'edgeMargin', 0, 24, 1),
    knob('Warm-up obstacles', `Easy obstacles at the start before the mix below kicks in (always "${LEVELS.maps[view.map].openers.piece}").`, m.openers, 'count', 0, 6, 1),
    rangeKnob('Distance after a wall (px)', 'Room before the next obstacle when the last one was a wall with an opening.', m.spacing, 'afterGap', 30, 140, 1),
    rangeKnob('Distance after a floating thing (px)', 'Room before the next obstacle when the last one floated.', m.spacing, 'afterFloat', 30, 140, 1),
  );

  const mix = card('What appears', `${mapName} · weights are shares; the bars on the right show the result`);
  for (const p of LEVELS.maps[view.map].pieces) mix.append(pieceCard(p as unknown as Bag));

  const cur = card('Currents', mapName);
  cur.append(
    knob('Chance per obstacle', 'How often a current column sits in the space after an obstacle. 0 turns currents off.', m.currents, 'chance', 0, 1, 0.01),
    knob('First obstacle with currents', 'No currents before this obstacle number.', m.currents, 'from', 0, 30, 1),
    knob('Share that push up', 'The rest push down.', m.currents, 'upChance', 0, 1, 0.05),
    rangeKnob('Width (px)', 'How wide a current column is.', m.currents, 'width', 8, 60, 1),
    rangeKnob('Upward push', 'Force of a rising current. Gravity is 0.11, so above that the animal floats up.', m.currents, 'up', 0, 0.3, 0.01),
    rangeKnob('Downward push', 'Force of a sinking current, added to gravity.', m.currents, 'down', 0, 0.3, 0.01),
  );

  const coins = card('Coins', mapName);
  coins.append(
    knob('Chance per obstacle', 'How often a trail of coins follows an obstacle. 0 turns coins off.', m.coins, 'chance', 0, 1, 0.01),
    knob('First obstacle with coins', 'No coins before this obstacle number.', m.coins, 'from', 0, 30, 1),
    rangeKnob('Coins per trail', 'Coins in one trail.', m.coins, 'count', 1, 10, 1),
    knob('Distance between coins (px)', 'Spacing along the trail.', m.coins, 'step', 4, 16, 1),
    rangeKnob('Risk (0 safe, 1 far off the path)', 'How far a trail bends away from the safe path. 0 puts coins right on it; 1 pulls them about 22 px off.', m.coins, 'risk', 0, 1.5, 0.05),
  );

  const diff = card(`Difficulty: ${diffName}`, 'multipliers applied on top of every level');
  diff.append(
    knob('Opening size', 'Above 1 makes openings bigger.', d, 'gap', 0.6, 1.5, 0.01),
    knob('Speed', 'Above 1 scrolls faster.', d, 'speed', 0.6, 1.5, 0.01),
    knob('Distance between obstacles', 'Above 1 spreads them out.', d, 'spacing', 0.6, 1.5, 0.01),
    knob('Hazards', 'Multiplies the weight of every piece marked "scales with difficulty".', d, 'hazards', 0, 2.5, 0.05),
    knob('Currents', 'Multiplies the chance of currents.', d, 'currents', 0, 2.5, 0.05),
  );

  const shared = [swimCard(), rideCard(), treasureCard(), portalCard(), ...animalCards(), feelCard(), levellingCard()];
  const tn = tunnelOf() as unknown as Record<string, Bag> | undefined;
  if (!tn) { left.replaceChildren(fair, forgive, pace, mix, cur, coins, diff, ...shared); return; }
  const tb = tn as unknown as Bag;
  const view2 = card('View', `${mapName} · how far the camera is pulled back`);
  view2.append(
    knob('Width shown (game px)', 'Pixels of world across the screen. Larger is more zoomed out: the animal looks smaller and the player sees further ahead. The open-water maps use 78.', tb, 'view', 78, 220, 1),
    knob('World height (px)', 'Height of the world the tunnel winds through. Screens shorter than this follow the animal up and down.', tb, 'worldHeight', 160, 360, 1),
    knob('Least look-ahead (seconds)', 'Speed is held down so the player always sees at least this far ahead, whatever the speed settings say. 0 turns the limit off.', tb, 'minLookAhead', 0, 4, 0.1),
    knob('Animal position from the left (px)', 'Further right leaves less time to react.', tb, 'playerX', 8, 70, 1),
  );
  const shape = card('Tunnel shape', mapName);
  shape.append(
    knob('Ramp distance (px)', 'How far into a run speed, corridor and opening reach their end values. At normal speed 1,000 px is about 20 seconds.', tb, 'rampDistance', 1000, 30000, 100),
    rangeKnob('Opening: start to end (px)', 'Usual roof-to-floor height at the start of a run and at the end of the ramp. Moves widen or pinch it.', tb, 'open', 40, 220, 1),
    knob('Corridor at start (px)', 'Height that is always kept clear around the safe path, at the start. Nothing may enter it: not rock, not obstacles.', m.gap, 'start', 26, 90, 1),
    knob('Corridor at end of ramp (px)', 'The same, once the ramp distance is covered.', m.gap, 'min', 26, 90, 1),
    knob('Tightest pinch (x corridor)', 'A squeeze never closes below the corridor times this. 1 means rock on both sides of the corridor.', tb, 'tightest', 1, 2, 0.05),
    knob('Speed at start', 'Pixels the tunnel scrolls per step at the start.', m.scroll, 'start', 0.3, 1.4, 0.01),
    knob('Speed at end of ramp', 'Faster travel also flattens the route, because the safe path may only be as steep as the animal can follow.', m.scroll, 'max', 0.3, 1.8, 0.01),
    rangeKnob('Path swing at obstacles (0-1)', 'How far toward a wall the safe path moves to get round an obstacle, as a share of the free space. Higher means bigger dodges.', tb, 'laneSwing', 0, 1, 0.05),
    ...(tn.pacing ? [
      knob('Rest every (px)', 'A calm, wide stretch with no obstacles is inserted this often. 0 turns rests off. 1,000 px is about 20 seconds.', tn.pacing, 'restEvery', 0, 6000, 50),
      rangeKnob('Rest length (px)', 'How long each rest stretch runs.', tn.pacing, 'restLength', 60, 400, 5),
      knob('Breather after a peak (x obstacles)', 'The stretch after a pinch, spikes or zigzag gets this share of its usual obstacles. 1 means no breather.', tn.pacing, 'breather', 0, 1, 0.05),
    ] : []),
    knob('Rock roughness (px)', 'Random bumps on the rock. They only ever cut away from the path, so they never make it harder.', tb, 'roughness', 0, 12, 1),
    knob('Least rock at top and bottom (px)', 'Keeps a strip of rock visible at the edges of the world.', tb, 'rockMin', 4, 40, 1),
    rangeKnob('Distance after a wall piece (px)', 'Room before the next obstacle after a wall with an opening. Each move scales this by its density.', m.spacing, 'afterGap', 30, 240, 1),
    rangeKnob('Distance after a floating piece (px)', 'Room before the next obstacle after a floating one.', m.spacing, 'afterFloat', 30, 240, 1),
    knob('Warm-up obstacles', `Obstacles at the start that are always "${LEVELS.maps[view.map].openers.piece}".`, m.openers, 'count', 0, 6, 1),
  );
  const wallsBox = el('div', 'knob');
  const wallsSel = el('select');
  for (const [v, label] of [['hurt', 'Touching rock costs a life'], ['bounce', 'Rock only pushes back']]) { const o = el('option', '', label); o.value = v; wallsSel.append(o); }
  wallsSel.value = String(tb.walls);
  wallsSel.setAttribute('aria-label', 'What rock does');
  wallsSel.addEventListener('change', () => { tb.walls = wallsSel.value; changed(); });
  const wallsNums = el('div', 'nums');
  wallsNums.append(wallsSel);
  wallsBox.append(el('label', '', 'What rock does'), wallsNums, el('div', 'hint', 'With lives above 1, a hit also gives the safe time set under Forgiveness.'));
  shape.append(wallsBox);
  const score = card('Score', mapName);
  score.append(
    knob('Distance per point (px)', 'One point each time this many pixels are covered.', tn.score, 'pxPerPoint', 10, 400, 5),
    knob('Points per obstacle passed', 'Bonus for each obstacle left behind.', tn.score, 'perObstacle', 0, 10, 1),
  );
  const moves = card('Tunnel moves', `${mapName} · each stretch of tunnel is one move, drawn by weight`);
  for (const mv of LEVELS.maps[view.map].tunnel!.moves) moves.append(pieceCard(mv as unknown as Bag));
  left.replaceChildren(view2, shape, moves, ...grottoCard(), mix, coins, forgive, score, fair, diff, ...shared);
}

function treasureCard(): HTMLElement {
  const t = LEVELS.treasure as unknown as Record<string, Bag>;
  const c = card('Doubloons and bricks', 'shared by every map; an area may carry its own numbers');
  c.append(
    rangeKnob('Distance between doubloons (px)', '0 to 0 turns them off.', t.doubloon, 'every', 0, 6000, 10),
    knob('Points per doubloon', 'Added to the score.', t.doubloon, 'points', 0, 50, 1),
    rangeKnob('Off the path (0-1)', '0 sits on the safe path, 1 at the edge of the clear corridor.', t.doubloon, 'risk', 0, 1, 0.05),
    rangeKnob('Distance between brick rows (px)', '0 to 0 turns them off.', t.brick, 'every', 0, 6000, 10),
    rangeKnob('Bricks in a row', '', t.brick, 'row', 1, 6, 1),
    knob('Points per brick', 'Every brick pays this once, whether or not something pops out.', t.brick, 'points', 0, 20, 1),
    knob('Chance a doubloon pops out', '0 never, 1 always.', t.brick, 'popChance', 0, 1, 0.01),
    knob('How far in front it lands (px)', '', t.brick, 'ahead', 20, 120, 1),
    knob('Knock-back', 'Share of a push the animal gets from a bump.', t.brick, 'bounce', 0, 1, 0.05));
  return c;
}

function portalCard(): HTMLElement {
  const m = LEVELS.maps[view.map];
  const c = card('Portals', `${m.name} · they keep coming for the whole run`);
  if (!m.portals) { c.append(el('p', 'note', 'This map has none.')); return c; }
  const p = m.portals;
  const list = el('div');
  list.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 14px';
  for (const id of Object.keys(LEVELS.grottoes)) {
    const lab = el('label', 'check');
    const tick = el('input');
    tick.type = 'checkbox';
    tick.checked = p.areas.includes(id);
    tick.addEventListener('change', () => { p.areas = Object.keys(LEVELS.grottoes).filter((a) => (a === id ? tick.checked : p.areas.includes(a))); changed(); });
    lab.append(tick, LEVELS.grottoes[id].name);
    list.append(lab);
  }
  c.append(el('p', 'note', 'Areas they may lead to. None ticked means no portals.'), list,
    rangeKnob('First portal after (px)', 'Distance into the run.', p as unknown as Bag, 'first', 200, 30000, 50),
    rangeKnob('From one portal to the next (px)', 'They keep coming for the whole run.', p as unknown as Bag, 'every', 300, 30000, 50));
  c.append(knob('Time in the area (px)', 'Distance swum there before coming back.', m.portals as unknown as Bag, 'length', 200, 2000, 10));
  if (m.tunnel) c.append(rangeKnob('Comes out further on (px)', '0 to 0 comes back to where it went in.', m.portals as unknown as Bag, 'forward', 0, 3000, 10));
  return c;
}

/** The bonus passage under this map's hatches. */
function grottoCard(): HTMLElement[] {
  const g = LEVELS.maps[view.map].grotto;
  if (!g) return [];
  const c = card(`Grotto: ${LEVELS.grottoes[g.id].name}`, 'where a broken hatch leads; its moves are shared by every map that uses it');
  c.append(knob('Length (px)', 'How long the bonus passage runs before it rejoins the tunnel. Distance in it counts toward the score.', g as unknown as Bag, 'length', 200, 2000, 10));
  for (const mv of LEVELS.grottoes[g.id].tunnel!.moves) c.append(pieceCard(mv as unknown as Bag));
  return [c];
}

/** How the chosen animal swims, dives and where it is solid. */
function animalCards(): HTMLElement[] {
  const a = animal(view.animal);
  const name = nameOf(view.animal);

  const swim = card(`Swimming: ${name}`, `type "${a.handling}"`);
  const pickBox = el('div', 'knob');
  const pick = el('select');
  for (const id of Object.keys(ROSTER.handling)) { const o = el('option', '', id); o.value = id; pick.append(o); }
  pick.value = a.handling;
  pick.setAttribute('aria-label', 'Swimming type');
  pick.addEventListener('change', () => { a.handling = pick.value; buildControls(); changed(); restartPlay(); });
  const users = Object.keys(ROSTER.animals).filter((id) => ROSTER.animals[id].handling === a.handling).map(nameOf).join(', ');
  pickBox.append(el('label', '', 'Swimming type'), pick, el('div', 'hint', `Animals share a few types instead of having one set of physics each. The numbers below change every animal of this type: ${users}.`));
  const h = ROSTER.handling[a.handling] as unknown as Bag;
  swim.append(pickBox,
    knob('Gravity', 'Multiplies the shared gravity. Higher sinks faster.', h, 'gravity', 0.4, 1.8, 0.05),
    knob('Swim-up strength', 'Multiplies the shared push. It also sets how steep the tunnel may be for this animal.', h, 'up', 0.4, 1.8, 0.05),
    knob('Plain push down', 'Used by the harbor seal, and by any animal while its dive recharges.', h, 'down', 0.4, 1.8, 0.05),
    knob('Top speed', 'Multiplies the shared limit on falling and rising.', h, 'maxV', 0.4, 1.8, 0.05));

  const d = diveOf(view.animal, view.dive);
  const bag = d as unknown as Bag;
  const dive = card(`Dive: ${d.name}`, d.blurb);
  if (a.second) {
    const box = el('div', 'knob');
    const which = el('select');
    [a.dive, a.second].forEach((x, i) => { const o = el('option', '', `${i ? 'Second' : 'First'}: ${x.name}`); o.value = String(i); which.append(o); });
    which.value = String(view.dive);
    which.setAttribute('aria-label', 'Which dive');
    which.addEventListener('change', () => { view.dive = Number(which.value); buildControls(); changed(); restartPlay(); });
    box.append(el('label', '', 'Which dive'), which, el('div', 'hint', 'The second dive is earned in the game. Here both are open, and "Try it" uses this one.'));
    dive.append(box);
  }
  const picture = el('div');
  picture.style.cssText = 'width:200px;background:var(--bg);border:1px solid var(--line);border-radius:8px';
  const draw = (): void => { picture.innerHTML = diveSvg(d, animalPhysics(view.animal)); };
  draw();
  const textKnob = (label: string, hint: string, value: string, read: (text: string) => boolean): HTMLElement => {
    const box = el('div', 'knob');
    const i = el('input');
    i.value = value;
    i.setAttribute('aria-label', label);
    i.style.cssText = 'grid-column:1/-1;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:7px 8px;font-family:var(--mono);font-size:13px';
    i.addEventListener('input', () => { const ok = read(i.value); i.style.borderColor = ok ? 'var(--line)' : 'var(--danger)'; if (ok) { draw(); changed(); } });
    box.append(el('label', '', label), el('span'), el('div', 'hint', hint), i);
    return box;
  };
  dive.append(picture);
  if (d.path) {
    dive.append(textKnob('Path (step:speed)', 'Vertical speed at chosen steps, joined by straight lines. 60 steps are one second; plus is down, minus is up.', d.path.map((k) => k.join(':')).join('  '), (text) => {
      const keys = text.trim().split(/\s+/).map((k) => k.split(':').map(Number) as [number, number]);
      if (keys.length < 2 || keys[0][0] !== 0 || keys.some((k, i) => k.length !== 2 || !k.every(Number.isFinite) || (i > 0 && k[0] <= keys[i - 1][0]))) return false;
      d.path = keys;
      return true;
    }));
  }
  dive.append(
    knob('Commit (steps)', 'How long before a swim-up tap can interrupt the dive.', bag, 'commit', 0, 40, 1),
    rangeKnob('Breaks hatches from step, to step', 'The yellow part of the picture. Outside it the animal just bumps the hatch.', bag, 'smash', 0, 60, 1),
    knob('Recharge (steps)', 'Wait before the pattern can be used again. Until then the button gives a plain push.', bag, 'cooldown', 0, 240, 1),
    knob('Lean', 'How far the nose points down. Picture and hitboxes lean together.', bag, 'tilt', 0, 0.6, 0.01));
  if (d.surge !== undefined) dive.append(knob('Forward surge', 'Multiplies the scroll speed while the dive plays.', bag, 'surge', 1, 2, 0.05));
  dive.addEventListener('input', draw);

  const solid = card(`Hitboxes: ${name}`, 'the parts of the picture that count as solid');
  const show = el('label', 'check');
  const tick = el('input');
  tick.type = 'checkbox';
  tick.checked = view.boxes;
  tick.addEventListener('change', () => { view.boxes = tick.checked; play.showHitboxes = view.boxes; });
  show.append(tick, 'Show hitboxes in "Try it" (in the game: H key, or ?hitboxes in the address)');
  solid.append(show, textKnob('Boxes (x,y,width,height)', 'In pixels of the picture, from its top left. Separate boxes with spaces.', a.hitboxes!.map((b) => [b.x, b.y, b.w, b.h].join(',')).join('  '), (text) => {
    const boxes = text.trim().split(/\s+/).map((b) => b.split(',').map(Number));
    if (boxes.some((b) => b.length !== 4 || !b.every(Number.isInteger) || b[2] < 1 || b[3] < 1)) return false;
    a.hitboxes = boxes.map(([x, y, w, h2]) => ({ x, y, w, h: h2 }));
    return true;
  }));
  return [swim, dive, solid];
}

function swimCard(): HTMLElement {
  const w = LEVELS.swim as unknown as Bag;
  const c = card('Swim mode', 'shared by every map · used when Mode is Swim');
  c.append(
    knob('Rise when idle', 'Added to the rising speed each step when nothing is pressed.', w, 'lift', 0, 0.05, 0.002),
    knob('Water drag', 'Share of speed kept each step. Lower stops sooner.', w, 'drag', 0.85, 0.99, 0.005),
    knob('Stroke', 'Speed of one tap up.', w, 'stroke', 0.4, 3, 0.05),
    knob('Hold', 'Rising speed while the left side is held.', w, 'hold', 0.2, 2, 0.05),
    knob('Sink', 'Sinking speed while the right side stays held after a dive.', w, 'sink', 0.2, 2, 0.05),
    knob('Dive push', 'Speed of a plain dive. Dives with a pattern keep their own.', w, 'dive', 0.6, 3.5, 0.05),
    knob('Dive patterns', 'Multiplier on the speed of dives that follow a pattern.', w, 'pattern', 0.3, 1.5, 0.05),
    knob('Rise after a dive', 'Share kept of the climb that ends some dives.', w, 'rebound', 0, 1, 0.05),
    knob('Share of currents felt', 'There is no gravity to hold against, so currents carry further here.', w, 'current', 0, 1, 0.05),
    knob('Carry', 'Share of a tunnel\'s rise and fall the water gives for free. 0 means every bend needs an input.', w, 'carry', 0, 1, 0.05),
    knob('Most carry', 'Steeper stretches than this still need the player. Pixels per step.', w, 'carryMax', 0, 1, 0.05),
    knob('Cushion', 'How near rock the water starts to push back, in pixels.', w, 'cushion', 0, 20, 1),
    knob('Cushion push', 'How hard it pushes at the rock itself.', w, 'cushionPush', 0, 0.2, 0.01),
    knob('Extra room', 'Multiplier on the clear corridor.', w, 'gap', 0.8, 1.5, 0.01),
    knob('Pace', 'Multiplier on speed.', w, 'speed', 0.5, 1.3, 0.01),
    knob('Distance between obstacles', 'Multiplier on spacing.', w, 'spacing', 0.7, 2.5, 0.05),
    knob('Obstacles in the middle', 'In tunnels, chance that an obstacle bars the middle and not the edge.', w, 'block', 0, 1, 0.05),
    knob('Fewest lives', 'A map with more keeps its own number.', w, 'lives', 1, 5, 1),
    knob('Points for a heart back', '0 turns it off.', w, 'heart', 0, 200, 5),
  );
  return c;
}

function rideCard(): HTMLElement {
  const r = LEVELS.ride as unknown as Bag;
  const c = card('Dives and currents', 'both modes · every map');
  c.append(
    knob('Points for a ride', 'Paid once per sinking current.', r, 'points', 0, 20, 1),
    knob('Speed while riding', 'Multiplier.', r, 'surge', 1, 2, 0.05),
    knob('Steps before it counts', 'How long the dive must last inside the current.', r, 'after', 1, 40, 1),
    knob('Rising water felt in a dive', 'Share of a rising current that still pushes. Lower cuts through more easily.', r, 'cut', 0, 1, 0.05),
  );
  return c;
}

function feelCard(): HTMLElement {
  const f = LEVELS.feel as unknown as Bag;
  const c = card('Feel', 'shared by every animal and level');
  c.append(
    knob('Gravity', 'Added to the sinking speed each step.', f, 'gravity', 0.04, 0.25, 0.005),
    knob('Push', 'Speed given by a tap, up or down.', f, 'impulse', 0.8, 3, 0.05),
    knob('Top speed', 'Fastest rise or fall outside a dive pattern.', f, 'maxV', 1, 4, 0.05),
    knob('Water drag', 'Share of speed kept each step. Lower feels thicker.', f, 'drag', 0.94, 1, 0.001),
    knob('Climb counted on', 'Share of the push the generator assumes a player can keep up. Lower makes tunnels flatter.', f, 'climbShare', 0.2, 0.9, 0.05),
    knob('Bounce off the roof', 'Share of the push.', f, 'roofBounce', 0, 1.2, 0.05),
    knob('Bounce off the floor', 'Share of the push.', f, 'floorBounce', 0, 1.2, 0.05),
    knob('Bounce after a hit', 'Open-water levels: share of the push after losing a life.', f, 'hurtBounce', 0, 1.2, 0.05),
    knob('Coin reach (px)', 'How far outside its hitboxes an animal picks up coins.', f, 'coinReach', 0, 8, 1),
    knob('Camera follow', 'Share of the distance the camera catches up each step.', f, 'cameraEase', 0.02, 0.5, 0.01),
    knob('Grotto fade (steps)', 'Length of the closing and opening circle.', f, 'warpSteps', 6, 90, 1),
    knob('Safe time after a grotto (seconds)', 'Nothing can hurt the animal this long after it rejoins the tunnel.', f, 'returnMercy', 0, 4, 0.1),
    knob('Pause before the results (steps)', 'Time between the last hit and the results screen.', f, 'deathSteps', 0, 120, 1));
  return c;
}

function levellingCard(): HTMLElement {
  const p = ROSTER.progression;
  const c = card('Levelling', 'each level gives one upgrade point');
  c.append(
    knob('XP per point', '', p.xp as unknown as Bag, 'perPoint', 0, 10, 0.5),
    knob('XP per coin', '', p.xp as unknown as Bag, 'perCoin', 0, 10, 0.5),
    knob('XP per grotto', '', p.xp as unknown as Bag, 'perGrotto', 0, 100, 1),
    knob('XP per portal', '', p.xp as unknown as Bag, 'perPortal', 0, 100, 1),
    knob('XP per doubloon', '', p.xp as unknown as Bag, 'perDoubloon', 0, 100, 1),
    knob('XP for the first level-up', 'Later levels cost this times the level raised to the growth below.', p.curve as unknown as Bag, 'base', 5, 200, 1),
    knob('Growth', '1 is a straight line; higher makes late levels slower.', p.curve as unknown as Bag, 'growth', 1, 2.5, 0.05),
    knob('Top level', '', p.curve as unknown as Bag, 'maxLevel', 2, 50, 1));
  (['swim', 'arcade'] as Style[]).forEach((half) => p.upgrades[half].forEach((u) => {
    const size = Math.abs(u.each);
    c.append(knob(`${half === 'swim' ? 'Swim' : 'Arcade'}: ${u.name.toLowerCase()}`, `${u.text}. Strength of one rank; the wording does not follow.`, u as unknown as Bag, 'each', u.each < 0 ? -size * 2 : 0, u.each < 0 ? 0 : size * 2, size / 5));
  }));
  return c;
}

/* ---------- right column: what the numbers do ---------- */

const previewCard = card('Level preview', 'the first stretch of this run, as the game would build it');
const stripBox = el('div', 'strip');
const stripCanvas = el('canvas');
stripBox.append(stripCanvas);
const legend = el('div', 'legend');
previewCard.append(stripBox, legend);

const mixCard = card('Spawn mix', 'share of obstacles each piece gets');
const mixRows = el('div', 'rows');
const mixNote = el('p', 'note');
mixCard.append(mixRows, mixNote);

const curveCard = card('Speed and opening over a run');
const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
chart.setAttribute('class', 'chart');
chart.setAttribute('viewBox', '0 0 400 130');
chart.setAttribute('role', 'img');
const curveNote = el('p', 'note');
curveCard.append(chart, curveNote);

const simCard = card('Balance check', 'an automatic player runs this level many times');
const simStats = el('div', 'stats');
const simRows = el('div', 'rows');
const simNote = el('p', 'note', 'Not run yet.');
const simBtn = el('button', 'primary', 'Run 40 games');
simBtn.type = 'button';
const skillRow = el('div', 'seg');
for (const k of Object.keys(SKILLS) as (keyof typeof SKILLS)[]) {
  const b = el('button', '', k[0].toUpperCase() + k.slice(1));
  b.type = 'button';
  b.dataset.skill = k;
  b.addEventListener('click', () => { view.skill = k; skillRow.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.skill === k))); });
  b.setAttribute('aria-pressed', String(k === view.skill));
  skillRow.append(b);
}
simCard.append(el('p', 'note', 'Simulated player (tunnel maps):'), skillRow, simBtn, simStats, simRows, simNote);

const playCard = card('Try it', 'plays with the numbers as they are now');
const playBox = el('div', 'play');
const playCanvas = el('canvas');
const playSide = el('div', 'side');
const playInfo = el('p', '', 'Tap the left half to swim up, the right half to dive.');
const playScore = el('p', 'note');
const playAgain = el('button', '', 'Restart');
playAgain.type = 'button';
playSide.append(playInfo, playScore, playAgain);
playBox.append(playCanvas, playSide);
playCard.append(playBox);

const saveCard = card('Save', 'nothing changes in the game until you choose');
const saveRow = el('div', 'seg');
const useBtn = el('button', 'primary', 'Use in game');
const resetBtn = el('button', '', 'Back to shipped numbers');
const copyBtn = el('button', '', 'Copy as levels.json');
const copyAnimals = el('button', '', 'Copy as animals.json');
for (const b of [useBtn, resetBtn, copyBtn, copyAnimals]) b.type = 'button';
saveRow.append(useBtn, resetBtn, copyBtn, copyAnimals);
const problems = el('p', 'note');
const json = el('textarea');
json.readOnly = true;
json.setAttribute('aria-label', 'levels.json with the current numbers');
const who = el('input');
who.placeholder = 'Your name';
who.setAttribute('aria-label', 'Your name');
who.style.cssText = 'background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:7px 8px;min-width:0;flex:1';
const note = el('textarea');
note.placeholder = 'What did you change, and what did it feel like? What should we keep, fix or cut?';
note.setAttribute('aria-label', 'Notes for your proposal');
note.style.minHeight = '84px';
const sendRow = el('div', 'seg');
const dl = el('button', 'primary', 'Download proposal');
const up = el('button', '', 'Open a proposal');
dl.type = 'button'; up.type = 'button';
const picker = el('input');
picker.type = 'file'; picker.accept = '.json,application/json'; picker.hidden = true;
const cp = el('button', '', 'Copy proposal');
cp.type = 'button';
sendRow.append(who, cp, dl, up, picker);
const proposalText = (): string => JSON.stringify({ format: 'flappyseal-proposal/1', author: who.value.trim(), note: note.value.trim(), map: view.map, difficulty: view.diff, animal: view.animal, style: view.style, seed: view.seed, simulation: simNote.textContent, runs: playRuns, levels: LEVELS, animals: ROSTER }, null, 2);
cp.addEventListener('click', () => {
  json.value = proposalText();
  json.select();
  navigator.clipboard?.writeText(json.value).then(() => { cp.textContent = 'Copied'; setTimeout(() => { cp.textContent = 'Copy proposal'; }, 1200); }, () => { /* selection is the fallback */ });
});
dl.addEventListener('click', () => {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([proposalText()], { type: 'application/json' }));
  a.download = `proposal-${view.map}-${(who.value.trim() || 'tester').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
up.addEventListener('click', () => picker.click());
picker.addEventListener('change', async () => {
  const file = picker.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const levels = data.levels ?? data;
    if (!levels.maps || !levels.difficulties || !levels.fairness) throw new Error('not a proposal');
    for (const key of Object.keys(LEVELS)) delete (LEVELS as unknown as Bag)[key];
    const shippedNow = JSON.parse(JSON.stringify(SHIPPED_LEVELS));
    Object.assign(LEVELS, mergeLevels(shippedNow, levels));      // proposals from before a map or field existed still open
    if (data.animals && !animalProblems(data.animals).length) replaceRoster(data.animals);
    if (data.animal && playableIds().includes(data.animal)) view.animal = data.animal;
    if (data.map && LEVELS.maps[data.map]) view.map = data.map;
    if (typeof data.seed === 'number') view.seed = data.seed;
    who.value = data.author ?? ''; note.value = data.note ?? '';
    buildControls(); changed(); restartPlay();
  } catch { problems.className = 'note warn'; problems.textContent = 'That file is not a FlappySeal proposal.'; }
  picker.value = '';
});
saveCard.append(saveRow, problems, el('h3', '', 'Send your changes back'), el('p', 'note', 'A proposal is one file holding every number as you have it now, your notes, and the last balance check. Send it to the team; they open it here with "Open a proposal" to play exactly what you played. If the download does nothing, use Copy proposal and paste it into a message or a .json file.'), note, sendRow, json);

right.append(previewCard, mixCard, curveCard, simCard, playCard, saveCard);

function generator(): Generator {
  const art = animalArt(view.animal);
  return new Generator(LEVELS.maps[view.map], LEVELS.difficulties[view.diff], mulberry32(view.seed), PREVIEW_H, art.hit.h, animalPhysics(view.animal).climb);
}

function drawPreview(): void {
  if (tunnelOf()) {
    const gen = renderTunnelStrip(stripCanvas, view.map, view.diff, view.animal, view.seed, 2200, view.style);
    stripCanvas.style.width = `${stripCanvas.width * 2}px`;
    stripCanvas.style.height = `${stripCanvas.height * 2}px`;
    legend.replaceChildren(
      el('span', '', 'Dotted line: the safe path. Yellow lines: where each move starts.'),
      el('span', '', `${gen.spawns.filter((s) => s.x < 2200).length} obstacles`), el('span', '', `${gen.coins.filter((c) => c.x < 2200).length} coins`),
      el('span', '', `${gen.skipped} dropped for lack of room`),
    );
    return;
  }
  const spawns = renderRunStrip(stripCanvas, view.map, view.diff, view.animal, view.seed, 24);
  stripCanvas.style.width = `${stripCanvas.width * 2}px`;
  stripCanvas.style.height = `${stripCanvas.height * 2}px`;
  const coins = spawns.reduce((n, s) => n + s.coins.length, 0);
  const currents = spawns.reduce((n, s) => n + s.currents.length, 0);
  legend.replaceChildren(
    el('span', '', 'Dotted line: the safe path the generator guarantees'),
    el('span', '', `${spawns.length} obstacles`), el('span', '', `${coins} coins`), el('span', '', `${currents} currents`),
  );
}

function shareRow(name: string, share: number, hazard: boolean): HTMLElement {
  const row = el('div', 'row');
  const track = el('div', 'track');
  const fill = el('div', hazard ? 'fill hazard' : 'fill');
  fill.style.width = `${(share * 100).toFixed(1)}%`;
  track.append(fill);
  row.append(el('span', '', name), track, el('span', 'val', `${(share * 100).toFixed(1)}%`));
  return row;
}

function drawMix(): void {
  if (tunnelOf()) {
    const g = makeTunnel(mapFor(LEVELS.maps[view.map], view.style), LEVELS.difficulties[view.diff], view.animal, view.seed);
    mixRows.replaceChildren(el('h3', '', 'Obstacles'));
    for (const s of g.pieceShares(99).sort((a, b) => b.share - a.share)) mixRows.append(shareRow(PIECE_NAMES[s.entry.piece] ?? s.entry.piece, s.share, s.entry.hazard === true));
    mixRows.append(el('h3', '', 'Tunnel moves'));
    for (const s of g.moveShares(1e9).sort((a, b) => b.share - a.share)) mixRows.append(shareRow((PIECE_NAMES[s.entry.move] ?? s.entry.move).split(':')[0], s.share, false));
    mixNote.textContent = 'Shares once everything has unlocked. Red bars scale with difficulty. Weights are rescaled to 100%.';
    return;
  }
  const gen = generator();
  const m = LEVELS.maps[view.map];
  const late = Math.max(m.openers.count, ...m.pieces.map((p) => p.from ?? 0));
  const shares = gen.shares(late);
  mixRows.replaceChildren();
  for (const s of [...shares].sort((a, b) => b.share - a.share)) {
    const row = el('div', 'row');
    const track = el('div', 'track');
    const fill = el('div', s.entry.hazard ? 'fill hazard' : 'fill');
    fill.style.width = `${(s.share * 100).toFixed(1)}%`;
    track.append(fill);
    row.append(el('span', '', PIECE_NAMES[s.entry.piece] ?? s.entry.piece), track, el('span', 'val', `${(s.share * 100).toFixed(1)}%`));
    mixRows.append(row);
  }
  const mine = shares.find((s) => s.entry.piece === 'mine');
  const total = m.pieces.reduce((n, p) => n + p.weight, 0);
  mixNote.textContent = `Once everything has unlocked (obstacle ${late} on). Red bars scale with difficulty. Sea mines: ${mine ? `1 in ${(1 / mine.share).toFixed(1)}` : 'none'}. Weights add up to ${total.toFixed(3)}; they are rescaled to 100%, so they need not add to 1.`;
}

function drawCurves(): void {
  const tn = tunnelOf();
  if (tn) {
    const g = makeTunnel(mapFor(LEVELS.maps[view.map], view.style), LEVELS.difficulties[view.diff], view.animal, view.seed);
    const far = tn.rampDistance * 1.25;
    const K = 50;
    const at = (f: (d: number) => number): number[] => Array.from({ length: K + 1 }, (_, i) => f((i / K) * far));
    const line = (vals: number[], lo: number, hi: number, color: string): string =>
      `<polyline points="${vals.map((v, i) => `${(34 + (i / K) * 356).toFixed(1)},${(112 - ((v - lo) / (hi - lo || 1)) * 96).toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2"/>`;
    const opens = at((d) => g.openAt(d)); const cors = at((d) => g.corridorAt(d)); const speeds = at((d) => g.speedAt(d)); const slopes = at((d) => g.slopeAt(d));
    chart.innerHTML = `<line x1="34" y1="112" x2="390" y2="112" stroke="#2a355c"/>`
      + [0, 0.5, 1].map((f) => `<text x="${34 + f * 356}" y="126" fill="#9aa6cc" font-size="9" text-anchor="middle">${Math.round(f * far)} px</text>`).join('')
      + line(opens, 0, 230, '#7ddc8a') + line(cors, 0, 230, '#4cc2ff') + line(speeds, 0.2, 1.8, '#f7d51d')
      + `<text x="4" y="14" fill="#7ddc8a" font-size="10">opening</text><text x="4" y="27" fill="#4cc2ff" font-size="10">corridor</text><text x="4" y="40" fill="#f7d51d" font-size="10">speed</text>`;
    const look = (tn.view - tn.playerX - 16) / speeds[0] / 60;
    curveNote.textContent = `Opening ${opens[0].toFixed(0)} to ${opens[K].toFixed(0)} px, corridor ${cors[0].toFixed(0)} to ${cors[K].toFixed(0)} px, speed ${speeds[0].toFixed(2)} to ${speeds[K].toFixed(2)} px per step. Steepest safe path: ${Math.round(Math.atan(slopes[0]) * 57.3)} degrees at the start, ${Math.round(Math.atan(slopes[K]) * 57.3)} at the end. The player sees ${look.toFixed(1)} seconds ahead at the start, ${((tn.view - tn.playerX - 16) / speeds[K] / 60).toFixed(1)} at the end.`;
    return;
  }
  const gen = generator();
  const N = 60;
  const speeds: number[] = [];
  const gaps: number[] = [];
  for (let n = 0; n <= N; n++) { speeds.push(gen.speedAt(n)); gaps.push(gen.gapAt(n)); }
  const line = (vals: number[], lo: number, hi: number, color: string): string => {
    const pts = vals.map((v, i) => `${(34 + (i / N) * 356).toFixed(1)},${(112 - ((v - lo) / (hi - lo || 1)) * 96).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/>`;
  };
  const ticks = [0, 20, 40, 60].map((n) => `<text x="${34 + (n / N) * 356}" y="126" fill="#9aa6cc" font-size="9" text-anchor="middle">${n}</text>`).join('');
  chart.innerHTML = `<line x1="34" y1="112" x2="390" y2="112" stroke="#2a355c"/>${ticks}`
    + line(gaps, 20, 90, '#4cc2ff') + line(speeds, 0.2, 1.8, '#f7d51d')
    + `<text x="4" y="14" fill="#4cc2ff" font-size="10">opening</text><text x="4" y="27" fill="#f7d51d" font-size="10">speed</text>`;
  curveNote.textContent = `Opening ${gaps[0].toFixed(0)} px at the start, ${gaps[N].toFixed(0)} px by obstacle ${N}. Speed ${speeds[0].toFixed(2)} to ${speeds[N].toFixed(2)} px per step. Horizontal axis: obstacle number.`;
}

/* ---------- balance simulation ---------- */

let simToken = 0;

function runSim(): void {
  const token = ++simToken;
  const runs = 40;
  const tunnel = tunnelOf();
  const cap = tunnel ? 150 : 60;
  const skill = tunnel && view.skill !== 'perfect' ? { ...SKILLS[view.skill], rnd: mulberry32(99) } : undefined;
  const canvas = el('canvas');
  const scores: number[] = [];
  const coinCounts: number[] = [];
  const deaths: Record<string, number> = {};
  let over = false;
  const g = new Game(canvas, PREVIEW_H, {
    onStart() { /* headless */ }, onScore() { /* headless */ }, onCoins() { /* headless */ }, onLives() { /* headless */ },
    onGameOver() { over = true; },
  });
  simBtn.disabled = true;
  let i = 0;
  const batch = (): void => {
    if (token !== simToken) { simBtn.disabled = false; return; }
    const until = performance.now() + 24;
    while (i < runs && performance.now() < until) {
      over = false;
      g.resize(tunnel ? tunnel.worldHeight : PREVIEW_H);
      g.start(view.animal, view.map, view.diff, 1000 + i * 7919, false, undefined, view.dive, view.style);
      let steps = 0;
      while (!over && steps++ < 60 * 240 && g.debugState().score < cap) { botStep(g, skill); g.step(); }
      const s = g.debugState();
      scores.push(s.score);
      coinCounts.push(s.coins);
      if (over) deaths[s.lastHit || 'edge'] = (deaths[s.lastHit || 'edge'] ?? 0) + 1;
      i++;
    }
    simNote.textContent = `Running ${i} of ${runs}...`;
    if (i < runs) { setTimeout(batch, 0); return; }
    simBtn.disabled = false;
    showSim(scores, coinCounts, deaths, cap);
  };
  batch();
}

function showSim(scores: number[], coins: number[], deaths: Record<string, number>, cap: number): void {
  const sorted = [...scores].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const early = scores.filter((s) => s < 5).length;
  const capped = scores.filter((s) => s >= cap).length;
  const avgCoins = coins.reduce((a, b) => a + b, 0) / coins.length;
  const stat = (v: string, label: string): HTMLElement => { const s = el('div', 'stat'); s.append(el('b', '', v), el('span', '', label)); return s; };
  simStats.replaceChildren(
    stat(String(median), 'median score'), stat(String(sorted[0]), 'worst'), stat(`${sorted[sorted.length - 1]}${capped ? '+' : ''}`, 'best'),
    stat(`${Math.round((early / scores.length) * 100)}%`, 'end before 5'), stat(avgCoins.toFixed(1), 'coins per run'),
  );
  const total = Object.values(deaths).reduce((a, b) => a + b, 0) || 1;
  simRows.replaceChildren();
  for (const [piece, n] of Object.entries(deaths).sort((a, b) => b[1] - a[1])) {
    const row = el('div', 'row');
    const track = el('div', 'track');
    const fill = el('div', 'fill hazard');
    fill.style.width = `${(n / total) * 100}%`;
    track.append(fill);
    row.append(el('span', '', PIECE_NAMES[piece] ?? piece), track, el('span', 'val', String(n)));
    simRows.append(row);
  }
  if (tunnelOf()) { simNote.textContent = `${scores.length} runs as ${nameOf(view.animal)} on ${LEVELS.maps[view.map].name}, ${LEVELS.difficulties[view.diff].name}, simulated ${view.skill} player, stopped at ${cap}${capped ? ` (${capped} got there)` : ''}. Bars: what ended the run. The simulated player follows the safe path but misses some chances to act and lets its aim wander; use it to compare settings, not to predict real scores.`; return; }
  simNote.textContent = `${scores.length} runs as ${nameOf(view.animal)} on ${LEVELS.maps[view.map].name}, ${LEVELS.difficulties[view.diff].name}, stopped at ${cap}${capped ? ` (${capped} got there)` : ''}. Bars: what ended the run. The automatic player only steers toward the widest clear space, so it is weaker than a person against things that move toward you; read these as a comparison between settings, not as what players will score.`;
}

simBtn.addEventListener('click', runSim);

/* ---------- test play ---------- */

let playCoins = 0;
/** Runs played in the test panel this visit; they travel with a proposal so the team can replay them. */
const playRuns: unknown[] = [];
const play = new Game(playCanvas, PREVIEW_H, {
  onStart() { playInfo.textContent = view.style === 'swim' ? 'Hold to rise or dive, let go to glide.' : 'Left click or arrow: swim up. Right click or arrow: dive.'; },
  onScore(s) { playScore.textContent = `Score ${s} · coins ${playCoins} · lives ${play.livesLeft()}`; },
  onCoins(c) { playCoins = c; },
  onLives() { /* shown with the score */ },
  onGameOver(score, coins) { playRuns.push(play.lastRun()); if (playRuns.length > 20) playRuns.shift(); playInfo.textContent = `Run over: ${score} passed, ${coins} coins. Tap to go again.`; },
});

function restartPlay(): void {
  playCoins = 0;
  play.resize(tunnelOf() ? tunnelOf()!.worldHeight : PREVIEW_H);
  play.start(view.animal, view.map, view.diff, undefined, true, undefined, view.dive, view.style);
  playCanvas.style.width = `${playCanvas.width * 2}px`;
  playScore.textContent = '';
  playInfo.textContent = view.style === 'swim' ? 'Hold to rise or dive, let go to glide. Left click or arrow rises, right click or arrow dives. On a phone use the two halves.' : 'Left click or arrow swims up, right click or arrow dives. On a phone use the two halves.';
}

const SIDE: Record<string, 'up' | 'down'> = { ArrowLeft: 'up', ArrowUp: 'up', a: 'up', w: 'up', ArrowRight: 'down', ArrowDown: 'down', d: 'down', s: 'down' };
playCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (play.debugState().state === 'over') { restartPlay(); return; }
  const box = playCanvas.getBoundingClientRect();
  const left = e.pointerType === 'mouse' ? e.button !== 2 : e.clientX < box.left + box.width / 2;
  play.tap(left ? 'up' : 'down');
});
playCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  const side = SIDE[e.key];
  if (!side || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  if (!e.repeat) play.tap(side);
});
window.addEventListener('pointerup', () => play.release());
window.addEventListener('pointercancel', () => play.release());
window.addEventListener('keyup', (e) => { if (SIDE[e.key]) play.release(SIDE[e.key]); });
playAgain.addEventListener('click', restartPlay);

/* ---------- save ---------- */

function showStatus(): void {
  status.textContent = usingOverride() || usingAnimalOverride() ? 'The game is using numbers saved from this board.' : 'The game is using the shipped numbers.';
}

useBtn.addEventListener('click', () => { saveOverride(); saveAnimalOverride(); showStatus(); });
resetBtn.addEventListener('click', () => {
  clearOverride();
  clearAnimalOverride();
  if (!LEVELS.maps[view.map]) view.map = mapIds()[0];
  buildControls();
  changed();
  showStatus();
});
copyBtn.addEventListener('click', () => {
  json.value = JSON.stringify(LEVELS, null, 2);
  json.select();
  navigator.clipboard?.writeText(json.value).then(() => { copyBtn.textContent = 'Copied'; setTimeout(() => { copyBtn.textContent = 'Copy as levels.json'; }, 1200); }, () => { /* selection is the fallback */ });
});

copyAnimals.addEventListener('click', () => {
  json.value = JSON.stringify(ROSTER, null, 2);
  json.select();
  navigator.clipboard?.writeText(json.value).then(() => { copyAnimals.textContent = 'Copied'; setTimeout(() => { copyAnimals.textContent = 'Copy as animals.json'; }, 1200); }, () => { /* selection is the fallback */ });
});

/* ---------- refresh ---------- */

let pending = 0;
function changed(): void {
  simToken++;
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    drawPreview();
    drawMix();
    drawCurves();
    const found = [...levelProblems(Object.keys(PIECES), Object.keys(THEMES)), ...animalProblems(ROSTER)];
    problems.className = found.length ? 'note warn' : 'note';
    problems.textContent = found.length ? `Problems: ${found.join('; ')}` : '"Use in game" saves these numbers in this browser so the game picks them up. To make them permanent, use the two copy buttons and paste into src/pixel/levels.json and src/pixel/animals.json.';
    json.value = JSON.stringify(LEVELS, null, 2);
  });
}

buildControls();
changed();
showStatus();
restartPlay();
