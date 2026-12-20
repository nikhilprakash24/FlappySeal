/**
 * Tuning board: every number in levels.json as a control, next to what it does.
 * Edits change the live LEVELS object; nothing reaches the game until "Use in game" saves it.
 */

import './tune.css';
import { PIECES, THEMES, type AnimalId } from './art';
import { Game, Generator, animalPhysics, botStep, mulberry32, renderRunStrip } from './game';
import { animalArt } from './art';
import {
  LEVELS, clearOverride, difficultyIds, levelProblems, mapIds, saveOverride, usingOverride,
  type Range,
} from './levels';

type Bag = Record<string, unknown>;
const ANIMALS: AnimalId[] = ['seal', 'otter', 'sealion'];
const ANIMAL_NAMES: Record<AnimalId, string> = { seal: 'Seal', otter: 'Otter', sealion: 'Sea lion' };
const PREVIEW_H = 150;

const view = {
  map: mapIds()[0],
  diff: difficultyIds().includes('normal') ? 'normal' : difficultyIds()[0],
  animal: 'seal' as AnimalId,
  seed: 7,
};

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
  iceGap: 'Ice gap', rustMine: 'Rusty sea mine', frostMine: 'Frosted sea mine', ruins: 'Ruined column gap', mine: 'Sea mine', jellyfish: 'Jellyfish', glowJelly: 'Glowing jellyfish',
  anglerfish: 'Anglerfish', iceKeel: 'Drifting ice keel', fallingIcicle: 'Falling icicle', narwhal: 'Narwhal',
  sardineSchool: 'Sardine school', barracuda: 'Barracuda', pufferfish: 'Pufferfish', angelfish: 'Angelfish group',
};
const PARAM_NAMES: Record<string, string> = {
  bob: 'Up-down travel (px)', bobSpeed: 'Up-down speed', charge: 'Swim speed toward you', lead: 'Warning time (steps)',
  puff: 'Puffed size (px)', count: 'Fish in group', cols: 'School width (columns)', density: 'School density (0-1)',
  trigger: 'Drop distance (px)', fallAccel: 'Fall acceleration', y: 'Height band (0 top, 1 seabed)',
};

function pieceCard(entry: Bag): HTMLElement {
  const id = String(entry.piece);
  const box = el('div', 'piece');
  const head = el('header');
  const layout = PIECES[id]?.layout === 'gap' ? 'wall with an opening' : 'floats beside the safe path';
  const title = el('div');
  title.append(el('div', 'name', PIECE_NAMES[id] ?? id), el('div', 'note', `${id} · ${layout}`));
  const hazard = el('label', 'check');
  const tick = el('input');
  tick.type = 'checkbox';
  tick.checked = entry.hazard === true;
  tick.addEventListener('change', () => { if (tick.checked) entry.hazard = true; else delete entry.hazard; changed(); });
  hazard.append(tick, 'Scales with difficulty');
  head.append(title, hazard);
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
  field('First appears at obstacle', numInput((entry.from as number) ?? 0, 0, 60, 1, `${id} first obstacle`, (v) => { entry.from = v; }));
  for (const key of Object.keys(entry)) {
    if (['piece', 'weight', 'hazard', 'from'].includes(key)) continue;
    const v = entry[key];
    const label = PARAM_NAMES[key] ?? key;
    if (Array.isArray(v) && v.length === 2) {
      const r = v as Range;
      field(label,
        numInput(r[0], 0, 200, 0.01, `${id} ${label}, lowest`, (x) => { r[0] = x; }), 'to',
        numInput(r[1], 0, 200, 0.01, `${id} ${label}, highest`, (x) => { r[1] = x; }));
    } else if (typeof v === 'number') {
      field(label, numInput(v, 0, 200, 0.01, `${id} ${label}`, (x) => { entry[key] = x; }));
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
    seg('Difficulty', difficultyIds(), (d) => LEVELS.difficulties[d].name, () => view.diff, (d) => { view.diff = d; }),
    seg('Animal', ANIMALS, (a) => ANIMAL_NAMES[a], () => view.animal, (a) => { view.animal = a; }),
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

  left.replaceChildren(fair, forgive, pace, mix, cur, coins, diff);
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
simCard.append(simBtn, simStats, simRows, simNote);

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
for (const b of [useBtn, resetBtn, copyBtn]) b.type = 'button';
saveRow.append(useBtn, resetBtn, copyBtn);
const problems = el('p', 'note');
const json = el('textarea');
json.readOnly = true;
json.setAttribute('aria-label', 'levels.json with the current numbers');
saveCard.append(saveRow, problems, json);

right.append(previewCard, mixCard, curveCard, simCard, playCard, saveCard);

function generator(): Generator {
  const art = animalArt(view.animal);
  return new Generator(LEVELS.maps[view.map], LEVELS.difficulties[view.diff], mulberry32(view.seed), PREVIEW_H, art.hit.h, animalPhysics(view.animal).up * 0.5);
}

function drawPreview(): void {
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

function drawMix(): void {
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
  const cap = 60;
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
      g.start(view.animal, view.map, view.diff, 1000 + i * 7919, false);
      let steps = 0;
      while (!over && steps++ < 60 * 240 && g.debugState().score < cap) { botStep(g); g.step(); }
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
  simNote.textContent = `${scores.length} runs as ${ANIMAL_NAMES[view.animal]} on ${LEVELS.maps[view.map].name}, ${LEVELS.difficulties[view.diff].name}, stopped at ${cap}${capped ? ` (${capped} got there)` : ''}. Bars: what ended the run. The automatic player only steers toward the widest clear space, so it is weaker than a person against things that move toward you; read these as a comparison between settings, not as what players will score.`;
}

simBtn.addEventListener('click', runSim);

/* ---------- test play ---------- */

let playCoins = 0;
const play = new Game(playCanvas, PREVIEW_H, {
  onStart() { playInfo.textContent = 'Left half: swim up. Right half: dive. Keys: W / S or the arrows.'; },
  onScore(s) { playScore.textContent = `Score ${s} · coins ${playCoins} · lives ${play.livesLeft()}`; },
  onCoins(c) { playCoins = c; },
  onLives() { /* shown with the score */ },
  onGameOver(score, coins) { playInfo.textContent = `Run over: ${score} passed, ${coins} coins. Tap to go again.`; },
});

function restartPlay(): void {
  playCoins = 0;
  play.start(view.animal, view.map, view.diff);
  playCanvas.style.width = `${playCanvas.width * 2}px`;
  playScore.textContent = '';
  playInfo.textContent = 'Tap the left half to swim up, the right half to dive.';
}

playCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (play.debugState().state === 'over') { restartPlay(); return; }
  const box = playCanvas.getBoundingClientRect();
  play.tap(e.clientX < box.left + box.width / 2 ? 'up' : 'down');
});
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (['ArrowUp', 'w', 'W'].includes(e.key)) { e.preventDefault(); play.tap('up'); }
  if (['ArrowDown', 's', 'S'].includes(e.key)) { e.preventDefault(); play.tap('down'); }
});
playAgain.addEventListener('click', restartPlay);

/* ---------- save ---------- */

function showStatus(): void {
  status.textContent = usingOverride() ? 'The game is using numbers saved from this board.' : 'The game is using the shipped numbers.';
}

useBtn.addEventListener('click', () => { saveOverride(); showStatus(); });
resetBtn.addEventListener('click', () => {
  clearOverride();
  if (!LEVELS.maps[view.map]) view.map = mapIds()[0];
  buildControls();
  changed();
  showStatus();
});
copyBtn.addEventListener('click', () => {
  json.select();
  navigator.clipboard?.writeText(json.value).then(() => { copyBtn.textContent = 'Copied'; setTimeout(() => { copyBtn.textContent = 'Copy as levels.json'; }, 1200); }, () => { /* selection is the fallback */ });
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
    const found = levelProblems(Object.keys(PIECES), Object.keys(THEMES));
    problems.className = found.length ? 'note warn' : 'note';
    problems.textContent = found.length ? `Problems: ${found.join('; ')}` : '"Use in game" saves these numbers in this browser so the game picks them up. To make them permanent, copy the text below into src/pixel/levels.json.';
    json.value = JSON.stringify(LEVELS, null, 2);
  });
}

buildControls();
changed();
showStatus();
restartPlay();
