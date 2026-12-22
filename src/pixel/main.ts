/**
 * Pixel build entry: screens, input and wiring around the game canvas.
 */

import 'nes.css/css/nes.min.css';
import '@fontsource/press-start-2p/index.css';
import './style.css';

import { animal, animalPhysics, animalProblems, playableIds, ROSTER, usingAnimalOverride, type AnimalId } from './animals';
import { animalSvg, PIECES, THEMES } from './art';
import { diveSvg as drawDive } from './dive';
import { botStep, Game, type Haul, renderGallery, renderThumb, VIEW_W } from './game';
import { difficultyIds, levelProblems, LEVELS, mapIds, usingOverride, type Style } from './levels';
import { awardRun, isUnlocked, levelFor, loadSave, perksAt, unlockGoal, writeSave } from './progress';

declare const __APP_VERSION__: string;   // from package.json, set in vite.config.ts

const UI_SCALE = 5;                    // the screens are laid out for 5 screen pixels per game pixel
const KEY = { best: 'flappyseal_px_best', animal: 'flappyseal_selected_character', map: 'flappyseal_px_map', difficulty: 'flappyseal_px_difficulty', style: 'flappyseal_px_style', bestSwim: 'flappyseal_px_best_swim', bank: 'flappyseal_px_coins' };

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };
const pad = (n: number): string => String(n).padStart(4, '0');
/** Names come from the tuning file, which a tester's proposal can replace, so they are never trusted as HTML. */
const esc = (s: string): string => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const RUNS_KEY = 'flappyseal_px_runs';
const savedRuns = (): unknown[] => { try { return JSON.parse(read(RUNS_KEY) ?? '[]') as unknown[]; } catch { return []; } };

const state = {
  screen: 'menu' as 'menu' | 'maps' | 'animals' | 'play' | 'over',
  animal: (playableIds().includes(read(KEY.animal) ?? '') ? read(KEY.animal) : 'seal') as AnimalId,
  /** The animal whose card is open: it can be one that is still locked. */
  looking: 'seal' as AnimalId,
  map: mapIds().includes(read(KEY.map) ?? '') ? read(KEY.map)! : mapIds()[0],
  difficulty: difficultyIds().includes(read(KEY.difficulty) ?? '') ? read(KEY.difficulty)! : 'normal',
  style: (read(KEY.style) === 'swim' ? 'swim' : 'arcade') as Style,
  /** High scores are kept apart: the two modes score at different rates. */
  bests: { arcade: Number(read(KEY.best)) || 0, swim: Number(read(KEY.bestSwim)) || 0 },
  get best(): number { return this.bests[this.style]; },
  /** Unlocks count the better of the two. */
  get top(): number { return Math.max(this.bests.arcade, this.bests.swim); },
  bank: Number(read(KEY.bank)) || 0,
  score: 0,
  coins: 0,
  started: false,
  newBest: false,
  overAt: 0,
  seed: 0,
  flagged: false,
  grottoes: 0,
  haul: { doubloons: 0, bricks: 0, portals: 0, rides: 0 } as Haul,
  gained: { gained: 0, from: 1, to: 1 },
  fresh: [] as AnimalId[],
};
const save = loadSave();
const unlocked = (id: AnimalId): boolean => isUnlocked(id, state.top, save);
if (!unlocked(state.animal)) state.animal = 'seal';
state.looking = state.animal;

const thumbs = new Map<string, string>();
const thumb = (id: string): string => {
  if (!thumbs.has(id)) { const cv = document.createElement('canvas'); renderThumb(cv, id); thumbs.set(id, cv.toDataURL()); }
  return thumbs.get(id)!;
};

/** The path of an animal's dive, drawn to scale so the shapes can be compared. */
function diveSvg(id: AnimalId): string {
  return drawDive(animal(id).dive, animalPhysics(id));
}

const levelBar = (id: AnimalId): string => {
  const l = levelFor(save.xp[id] ?? 0);
  return `<div class="hbox lvl"><span class="gold">LV ${l.level}</span><progress class="nes-progress is-success grow" value="${l.need ? l.into : 1}" max="${l.need || 1}"></progress><span class="small">${l.need ? `${l.into}/${l.need}` : 'MAX'}</span></div>`;
};

const app = document.getElementById('app')!;

const problems = [...levelProblems(Object.keys(PIECES), Object.keys(THEMES)), ...animalProblems(ROSTER)];
if (problems.length) console.error('Tuning file problems:\n' + problems.join('\n'));

if (new URLSearchParams(location.search).has('gallery')) {
  app.innerHTML = `<div class="gallery"></div>`;
  const host = app.firstElementChild as HTMLElement;
  mapIds().forEach((map) => {
    const cv = document.createElement('canvas');
    renderGallery(cv, map);
    cv.style.width = `${cv.width * 5}px`;
    cv.style.height = `${cv.height * 5}px`;
    host.append(cv);
  });
  document.body.dataset.ready = '1';
} else {
  boot();
}

function boot(): void {
  app.innerHTML = `<div class="stage"><canvas></canvas><div class="ui"></div></div>`;
  const stage = app.querySelector('.stage') as HTMLElement;
  const canvas = app.querySelector('canvas') as HTMLCanvasElement;
  const ui = app.querySelector('.ui') as HTMLElement;

  let k = 1;
  let H = 150;
  const measure = (): void => {
    const t = LEVELS.maps[state.map].tunnel;
    if (t) {
      // tunnel maps set their own zoom; the scale may be fractional so the chosen width always fits
      k = Math.min(window.innerWidth / t.view, window.innerHeight / Math.min(200, t.worldHeight));
      H = Math.min(t.worldHeight, Math.floor(window.innerHeight / k));
      return;
    }
    k = Math.max(1, Math.floor(window.innerWidth / VIEW_W));
    while (k > 1 && window.innerHeight / k < 120) k--;
    H = Math.max(120, Math.min(184, Math.floor(window.innerHeight / k)));
  };
  measure();

  const game = new Game(canvas, H, {
    onStart: () => { state.started = true; render(); },
    onScore: (n) => { state.score = n; const el = ui.querySelector('[data-score]'); if (el) el.textContent = pad(n); },
    onCoins: (n) => { state.coins = n; const el = ui.querySelector('[data-coins]'); if (el) el.textContent = String(n); },
    onLives: () => render(),
    onArea: (name) => toast(name + '!'),
    onBonus: (what, points) => { if (what === 'doubloon') toast(`DOUBLOON! +${points}`); if (what === 'ride') toast(`CURRENT RIDE! +${points}`); },
    onGameOver: (n, coins, grottoes) => {
      const before = playableIds().filter(unlocked);
      state.grottoes = grottoes;
      state.haul = game.tally();
      state.score = n;
      state.coins = coins;
      state.newBest = n > state.best;
      if (state.newBest) { state.bests[state.style] = n; write(state.style === 'swim' ? KEY.bestSwim : KEY.best, String(n)); }
      if (coins > 0) { state.bank += coins; write(KEY.bank, String(state.bank)); }
      state.gained = awardRun(save, state.animal, { score: n, coins, grottoes, difficulty: state.difficulty, portals: state.haul.portals, doubloons: state.haul.doubloons });
      writeSave(save);
      state.fresh = playableIds().filter((id) => unlocked(id) && !before.includes(id));
      state.screen = 'over';
      state.overAt = performance.now();
      state.flagged = false;
      const run = game.lastRun();
      state.seed = run.seed;
      write(RUNS_KEY, JSON.stringify([...savedRuns(), { ...run, at: new Date().toISOString(), unfair: false }].slice(-20)));
      render();
    },
  });

  const toast = (text: string): void => {
    const el = ui.querySelector('[data-toast]');
    if (!el) return;
    el.textContent = text;
    setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 1800);
  };
  game.showHitboxes = new URLSearchParams(location.search).has('hitboxes');

  if (new URLSearchParams(location.search).has('debug')) {
    Object.assign(window, { __game: game, __bot: () => botStep(game) });
  }

  const applyLayout = (): void => {
    const gameH = game.H;
    const scale = (game.W * k) / (VIEW_W * UI_SCALE);     // the screens are drawn 390 wide, then scaled to the stage
    stage.style.width = `${game.W * k}px`;
    stage.style.height = `${gameH * k}px`;
    canvas.style.width = `${game.W * k}px`;
    canvas.style.height = `${gameH * k}px`;
    ui.style.height = `${(gameH * k) / scale}px`;
    ui.style.transform = `scale(${scale})`;
  };
  game.resize(H, state.map);
  applyLayout();
  window.addEventListener('resize', () => {
    measure();
    if (state.screen !== 'play') game.resize(H, state.map);
    applyLayout();
  });

  const play = (): void => {
    state.screen = 'play';
    state.score = 0;
    state.coins = 0;
    state.started = false;
    measure();
    game.resize(H, state.map);
    state.grottoes = 0;
    game.start(state.animal, state.map, state.difficulty, undefined, true, perksAt(levelFor(save.xp[state.animal] ?? 0).level), state.style);
    applyLayout();
    render();
  };

  const screens = {
    menu: (): string => `<div class="screen">
      <div class="vbox center" style="margin-top:10px;gap:10px"><h1>FLAPPY<br>SEAL</h1><p class="small">MASTER THE DEPTHS</p></div>
      <div class="vbox center" style="gap:12px;min-height:118px;justify-content:center">${animalSvg(state.animal, 9)}<p class="gold">HI-SCORE ${pad(state.best)}</p><p class="small">${animal(state.animal).name} &middot; LV ${levelFor(save.xp[state.animal] ?? 0).level}</p>${state.bank > 0 ? `<p class="small">COINS ${state.bank}</p>` : ''}${usingOverride() || usingAnimalOverride() ? '<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>' : ''}</div>
      <div class="grow"></div>
      <div class="stack">
        <button class="mapbtn" data-act="maps" aria-label="Choose map"><img src="${thumb(state.map)}" alt=""><span><span class="small">MAP</span><br>${esc(LEVELS.maps[state.map].name)}</span><span class="gold">&gt;</span></button>
        <div class="trio" style="grid-template-columns:1fr 1fr">${(['arcade', 'swim'] as Style[]).map((s) => `<button class="nes-btn ${state.style === s ? 'is-success' : ''}" data-act="style" data-id="${s}" aria-pressed="${state.style === s}">${s.toUpperCase()}</button>`).join('')}</div>
        <p class="small center">${state.style === 'swim' ? 'FLOAT, HOLD TO RISE, DIVE OFTEN' : 'QUICK TAPS AGAINST GRAVITY'}</p>
        <div class="vbox" style="gap:6px">
          <p class="small">DIFFICULTY</p>
          <div class="trio">${difficultyIds().map((d) => `<button class="nes-btn ${state.difficulty === d ? 'is-warning' : ''}" data-act="difficulty" data-id="${esc(d)}">${esc(LEVELS.difficulties[d].name)}</button>`).join('')}</div>
        </div>
        <button class="nes-btn is-primary lg" data-act="play">PLAY</button>
        <button class="nes-btn is-warning" data-act="animals">CHOOSE ANIMAL</button>
        <p class="small center" style="opacity:.7">V${__APP_VERSION__}</p>
      </div>
    </div>`,

    maps: (): string => {
      const grid = (ids: string[]): string => `<div class="grid2">${ids.map((id) => { const m = LEVELS.maps[id]; return `<button class="tile ${id === state.map ? 'sel' : ''}" data-act="map" data-id="${id}"><img src="${thumb(id)}" alt=""><span class="name">${m.name}</span><span class="small">${'&#9829;'.repeat(m.lives)}${m.grotto ? ' <span class="gold">+ GROTTO</span>' : ''}</span></button>`; }).join('')}</div>`;
      return `<div class="screen">
        <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE MAP</h2></div>
        <p class="small">TUNNELS</p>${grid(mapIds().filter((id) => LEVELS.maps[id].tunnel))}
        <p class="small">CLASSIC OPEN WATER</p>${grid(mapIds().filter((id) => !LEVELS.maps[id].tunnel))}
      </div>`;
    },

    animals: (): string => {
      const id = state.looking;
      const a = animal(id);
      const open = unlocked(id);
      const goal = unlockGoal(id, state.top, save);
      const stats = a.stats ?? { weight: 100, power: 100, agility: 100 };
      return `<div class="screen">
      <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE<br>YOUR ANIMAL</h2></div>
      <div class="grid4">${playableIds().map((x) => `<button class="tile ${x === id ? 'sel' : ''} ${unlocked(x) ? '' : 'off'}" data-act="look" data-id="${x}"><span class="art">${animalSvg(x, 3)}</span><span class="small">${animal(x).short ?? animal(x).name}</span></button>`).join('')}</div>
      <div class="nes-container is-dark vbox card" style="gap:10px">
        <div class="hbox" style="justify-content:space-between"><span class="name">${a.name}</span><span class="small gold">${a.level ?? ''}</span></div>
        <p class="small">${a.blurb ?? ''}</p>
        ${open ? levelBar(id) : `<p class="small gold">LOCKED: ${goal.text}</p><progress class="nes-progress is-warning" value="${goal.have}" max="${goal.need || 1}"></progress>`}
        <div class="hbox" style="gap:12px;align-items:flex-start">${diveSvg(id)}<div class="vbox" style="gap:6px"><span class="small">DIVE</span><span class="gold" style="font-size:11px">${a.dive.name}</span><span class="small">${a.dive.blurb}</span></div></div>
        <div class="stats3">
          ${([['WEIGHT', stats.weight, 'is-primary'], ['POWER', stats.power, 'is-success'], ['AGILITY', stats.agility, 'is-warning']] as [string, number, string][])
          .map(([n, v, cls]) => `<span>${n}</span><progress class="nes-progress ${cls}" value="${v}" max="200"></progress><span>${v}</span>`).join('')}
        </div>
      </div>
      <div class="grow"></div>
      <div class="stack"><button class="nes-btn ${open ? 'is-primary' : 'is-disabled'} lg" ${open ? 'data-act="play"' : 'disabled'}>${open ? 'PLAY' : 'LOCKED'}</button></div>
    </div>`;
    },

    play: (): string => `<div class="hud">
      <div class="hbox" style="justify-content:space-between;align-items:flex-start">
        <button class="nes-btn" aria-label="Pause" data-act="pause">${game.isPaused() ? '&gt;' : 'II'}</button>
        <p class="small shadow">HI ${pad(state.best)}</p>
      </div>
      <div class="vbox center" style="margin-top:-14px;gap:4px"><div class="score" data-score>${pad(state.score)}</div>
        <div class="hbox shadow" style="gap:10px;font-size:10px">
          ${LEVELS.maps[state.map].lives > 1 ? `<span style="color:#ff6b6b">${'&#9829;'.repeat(game.livesLeft())}<span style="opacity:.3">${'&#9829;'.repeat(Math.max(0, LEVELS.maps[state.map].lives - game.livesLeft()))}</span></span>` : ''}
          <span class="gold">&#9679; <span data-coins>${state.coins}</span></span>
        </div>
      </div>
      <p class="gold shadow center" style="margin-top:14px" data-toast></p>
      ${game.isPaused() ? `<div class="vbox center hint"><p class="shadow">PAUSED</p></div>` : ''}
      ${state.started || game.isPaused() ? '' : `<div class="vbox center hint" style="gap:14px">
        <p class="shadow blink">TAP TO START</p>
        <div class="hbox" style="justify-content:space-between;align-self:stretch"><p class="small shadow">&lt; LEFT SIDE<br>${state.style === 'swim' ? 'HOLD TO RISE' : 'SWIM UP'}</p><p class="small shadow" style="text-align:right">RIGHT SIDE &gt;<br>${animal(state.animal).dive.name}</p></div>
        ${LEVELS.maps[state.map].grotto ? '<p class="small shadow">DIVE THROUGH <span class="gold">CRACKED FLOOR</span> FOR A BONUS</p>' : ''}
        <p class="small shadow">DIVE WITH <span class="gold">SINKING CURRENTS</span> TO RIDE THEM</p>
        <p class="small shadow">SWIM INTO <span class="gold">PIPES</span> TO TRAVEL</p>
      </div>`}
    </div>`,

    over: (): string => {
      const next = playableIds().find((id) => !unlocked(id));
      const goal = next ? unlockGoal(next, state.top, save) : null;
      const g = state.gained;
      return `<div class="screen">
      <div class="vbox center" style="gap:8px"><h1 style="font-size:24px;text-shadow:4px 4px 0 #e76e55">GAME OVER</h1><p class="small">${esc(LEVELS.maps[state.map].name)} · ${esc(LEVELS.difficulties[state.difficulty].name)} · ${state.style.toUpperCase()} · RUN ${state.seed}</p></div>
      <div class="nes-container is-dark is-rounded vbox center" style="gap:8px;padding:12px">
        <p class="small">SCORE</p><div class="score">${pad(state.score)}</div>
        <p>HI-SCORE ${pad(state.best)}</p>
        <p class="small ${state.newBest ? 'gold' : ''}">${state.newBest ? 'NEW RECORD!' : `${state.best - state.score + 1} MORE TO BEAT IT`}</p>
        ${state.coins > 0 || state.grottoes > 0 || state.haul.doubloons + state.haul.bricks + state.haul.portals + state.haul.rides > 0 ? `<p class="small gold">${[state.coins > 0 ? `+${state.coins} COINS` : '', ...([[state.haul.doubloons, 'DOUBLOON', 'S'], [state.haul.bricks, 'BRICK', 'S'], [state.haul.portals, 'PORTAL', 'S'], [state.haul.rides, 'RIDE', 'S'], [state.grottoes, 'GROTTO', 'ES']] as [number, string, string][]).map(([n, one, more]) => (n > 0 ? `${n} ${one}${n > 1 ? more : ''}` : ''))].filter(Boolean).join(' &middot; ')}</p>` : ''}
      </div>
      <div class="nes-container is-dark vbox card" style="gap:8px">
        <div class="hbox" style="justify-content:space-between"><span class="small">${animal(state.animal).name}</span><span class="small gold">+${g.gained} XP</span></div>
        ${levelBar(state.animal)}
        ${g.to > g.from ? `<p class="gold center blink">LEVEL UP! ${g.from} &gt; ${g.to}</p>` : ''}
        ${state.fresh.map((id) => `<div class="hbox center" style="gap:10px;justify-content:center">${animalSvg(id, 2)}<span class="gold" style="font-size:10px">${animal(id).name} UNLOCKED!</span></div>`).join('')}
      </div>
      ${next && goal ? `<div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
        <div class="hbox" style="gap:12px">${animalSvg(next, 3)}
          <div class="vbox grow" style="gap:8px">
            <div class="vbox" style="font-size:10px;gap:4px"><span>${animal(next).name}</span><span class="small">${goal.text}: ${goal.have}/${goal.need}</span></div>
            <progress class="nes-progress is-warning" value="${goal.have}" max="${goal.need || 1}"></progress>
          </div>
        </div></div>` : ''}
      <div class="grow"></div>
      <div class="stack">
        <button class="nes-btn is-primary lg" data-act="play">PLAY AGAIN</button>
        <button class="nes-btn ${state.flagged ? 'is-disabled' : 'is-error'}" data-act="unfair">${state.flagged ? 'MARKED. THANKS' : 'THAT FELT UNFAIR'}</button>
        <div class="pair"><button class="nes-btn" data-act="animals">ANIMALS</button><button class="nes-btn" data-act="menu">MENU</button></div>
      </div>
    </div>`;
    },
  };

  function render(): void {
    ui.innerHTML = screens[state.screen]();
  }

  const act = (name: string, id?: string): void => {
    if (name === 'play') return play();
    if (name === 'pause') game.setPaused(!game.isPaused());
    if (name === 'unfair' && !state.flagged) {
      state.flagged = true;
      const runs = savedRuns() as { unfair: boolean }[];
      if (runs.length) { runs[runs.length - 1].unfair = true; write(RUNS_KEY, JSON.stringify(runs)); }
    }
    if (name === 'menu' || name === 'animals' || name === 'maps') { game.stop(); state.screen = name; state.looking = state.animal; }
    if (name === 'map' && id) { state.map = id; write(KEY.map, id); state.screen = 'menu'; measure(); game.resize(H, id); applyLayout(); }
    if (name === 'style' && id) { state.style = id === 'swim' ? 'swim' : 'arcade'; write(KEY.style, state.style); }
    if (name === 'difficulty' && id) { state.difficulty = id; write(KEY.difficulty, id); }
    if (name === 'look' && id) { state.looking = id; if (unlocked(id)) { state.animal = id; write(KEY.animal, id); } }
    render();
  };

  // during a run taps count anywhere on the screen, not only on the picture: left half swims up, right half dives
  window.addEventListener('pointerdown', (e) => {
    if (state.screen !== 'play') return;           // the other screens scroll, so they wait for a full click
    e.preventDefault();
    const target = (e.target as HTMLElement).closest?.('[data-act]') as HTMLElement | null;
    if (target) { act(target.dataset.act!, target.dataset.id); return; }
    game.tap(e.clientX < window.innerWidth / 2 ? 'up' : 'down');
  });

  // Swim mode: rising lasts as long as the finger that started it stays down
  let rising: number | null = null;
  window.addEventListener('pointerdown', (e) => { if (state.screen === 'play' && e.clientX < window.innerWidth / 2) rising = e.pointerId; });
  for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, (e) => { if (e.pointerId === rising) { rising = null; game.release(); } });
  window.addEventListener('blur', () => game.release());
  window.addEventListener('keyup', (e) => { if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) game.release(); });

  stage.addEventListener('click', (e) => {
    if (state.screen === 'play') return;
    const target = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (target) act(target.dataset.act!, target.dataset.id);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') game.showHitboxes = !game.showHitboxes;
    if (state.screen === 'play') {
      if (e.repeat && state.style === 'swim') { e.preventDefault(); return; }
      if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) { e.preventDefault(); game.tap('up'); }
      if (['ArrowDown', 's', 'S'].includes(e.key)) { e.preventDefault(); game.tap('down'); }
      if (['p', 'P', 'Escape'].includes(e.key)) act('pause');
    } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('button')) {
      e.preventDefault();
      play();
    }
  });

  render();
  document.body.dataset.ready = '1';
}
