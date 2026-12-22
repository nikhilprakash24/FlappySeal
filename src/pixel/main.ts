/**
 * Pixel build entry: screens, input and wiring around the game canvas.
 */

import 'nes.css/css/nes.min.css';
import '@fontsource/press-start-2p/index.css';
import './style.css';

import { getCharacterConfig } from '../config/characters';
import { animalSvg, PIECES, THEMES, type AnimalId } from './art';
import { Game, renderGallery, VIEW_W } from './game';
import { difficultyIds, levelProblems, LEVELS, mapIds, usingOverride } from './levels';

const UI_SCALE = 5;                    // the screens are laid out for 5 screen pixels per game pixel
const KEY = { best: 'flappyseal_px_best', animal: 'flappyseal_selected_character', map: 'flappyseal_px_map', difficulty: 'flappyseal_px_difficulty', bank: 'flappyseal_px_coins' };

/** Placeholder unlock scores for the pixel build, low enough to reach while the game is being tuned. */
const UNLOCK_AT: Record<AnimalId, number> = { seal: 0, otter: 10, sealion: 25 };
const ANIMALS: { id: AnimalId; name: string; blurb: string; size: string; level: string; cls: string }[] = [
  { id: 'seal', name: 'HARBOR SEAL', blurb: 'Balanced and friendly', size: 'MEDIUM', level: 'MEDIUM', cls: 'is-warning' },
  { id: 'otter', name: 'RIVER OTTER', blurb: 'Light and nimble', size: 'SMALL', level: 'HARD', cls: 'is-error' },
  { id: 'sealion', name: 'SEA LION', blurb: 'Heavy and powerful', size: 'LARGE', level: 'EASY', cls: 'is-success' },
];

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };
const pad = (n: number): string => String(n).padStart(4, '0');
/** Names come from the tuning file, which a tester's proposal can replace, so they are never trusted as HTML. */
const esc = (s: string): string => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const RUNS_KEY = 'flappyseal_px_runs';
const savedRuns = (): unknown[] => { try { return JSON.parse(read(RUNS_KEY) ?? '[]') as unknown[]; } catch { return []; } };

const state = {
  screen: 'menu' as 'menu' | 'animals' | 'play' | 'over',
  animal: (ANIMALS.some((a) => a.id === read(KEY.animal)) ? read(KEY.animal) : 'seal') as AnimalId,
  map: mapIds().includes(read(KEY.map) ?? '') ? read(KEY.map)! : mapIds()[0],
  difficulty: difficultyIds().includes(read(KEY.difficulty) ?? '') ? read(KEY.difficulty)! : 'normal',
  best: Number(read(KEY.best)) || 0,
  bank: Number(read(KEY.bank)) || 0,
  score: 0,
  coins: 0,
  started: false,
  newBest: false,
  overAt: 0,
  seed: 0,
  flagged: false,
};
const unlocked = (id: AnimalId): boolean => state.best >= UNLOCK_AT[id];
if (!unlocked(state.animal)) state.animal = 'seal';

const app = document.getElementById('app')!;

const problems = levelProblems(Object.keys(PIECES), Object.keys(THEMES));
if (problems.length) console.error('levels.json problems:\n' + problems.join('\n'));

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
    onGameOver: (n, coins) => {
      state.score = n;
      state.coins = coins;
      state.newBest = n > state.best;
      if (state.newBest) { state.best = n; write(KEY.best, String(n)); }
      if (coins > 0) { state.bank += coins; write(KEY.bank, String(state.bank)); }
      state.screen = 'over';
      state.overAt = performance.now();
      state.flagged = false;
      const run = game.lastRun();
      state.seed = run.seed;
      write(RUNS_KEY, JSON.stringify([...savedRuns(), { ...run, at: new Date().toISOString(), unfair: false }].slice(-20)));
      render();
    },
  });

  if (new URLSearchParams(location.search).has('debug')) {
    (window as unknown as { __game: Game }).__game = game;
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
    game.start(state.animal, state.map, state.difficulty);
    applyLayout();
    render();
  };

  const screens = {
    menu: (): string => `<div class="screen">
      <div class="vbox center" style="margin-top:10px;gap:10px"><h1>FLAPPY<br>SEAL</h1><p class="small">MASTER THE DEPTHS</p></div>
      <div class="vbox center" style="gap:12px;min-height:118px;justify-content:center">${animalSvg(state.animal, 9)}<p class="gold">HI-SCORE ${pad(state.best)}</p>${state.bank > 0 ? `<p class="small">COINS ${state.bank}</p>` : ''}${usingOverride() ? '<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>' : ''}</div>
      <div class="grow"></div>
      <div class="stack">
        <div class="vbox" style="gap:6px">
          <p class="small">MAP: <span class="gold">${esc(LEVELS.maps[state.map].name)}</span></p>
          <div class="maprow">${mapIds().map((m) => `<button class="nes-btn ${state.map === m ? 'is-success' : ''}" data-act="map" data-id="${esc(m)}">${esc(LEVELS.maps[m].short)}</button>`).join('')}</div>
        </div>
        <div class="vbox" style="gap:6px">
          <p class="small">DIFFICULTY</p>
          <div class="trio">${difficultyIds().map((d) => `<button class="nes-btn ${state.difficulty === d ? 'is-warning' : ''}" data-act="difficulty" data-id="${esc(d)}">${esc(LEVELS.difficulties[d].name)}</button>`).join('')}</div>
        </div>
        <button class="nes-btn is-primary lg" data-act="play">PLAY</button>
        <button class="nes-btn is-warning" data-act="animals">CHOOSE ANIMAL</button>
      </div>
    </div>`,

    animals: (): string => {
      const stats = getCharacterConfig(state.animal).stats;
      return `<div class="screen">
      <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE<br>YOUR ANIMAL</h2></div>
      <div class="vbox" style="gap:12px">${ANIMALS.map((a) => `
        <div class="nes-container is-dark animal ${a.id === state.animal ? 'sel' : ''} ${unlocked(a.id) ? '' : 'off'}" data-act="pick" data-id="${a.id}">
          <div class="art">${animalSvg(a.id, 5)}</div>
          <div class="vbox" style="gap:5px">
            <div class="name">${a.name}</div>
            <div class="small">${a.blurb}</div>
            <div class="hbox" style="gap:8px;flex-wrap:wrap"><span class="nes-text ${a.cls}" style="font-size:9px">${a.level}</span><span class="small">${a.size} SIZE</span></div>
            ${unlocked(a.id) ? '' : `<span class="small gold">SCORE ${UNLOCK_AT[a.id]} TO UNLOCK</span>`}
          </div>
        </div>`).join('')}</div>
      <div class="nes-container is-dark with-title"><p class="title">STATS</p><div class="stats3">
        ${([['WEIGHT', stats.weight, 'is-primary'], ['POWER', stats.power, 'is-success'], ['AGILITY', stats.agility, 'is-warning']] as [string, number, string][])
          .map(([n, v, cls]) => `<span>${n}</span><progress class="nes-progress ${cls}" value="${v}" max="200"></progress><span>${v}</span>`).join('')}
      </div></div>
      <div class="grow"></div>
      <div class="stack"><button class="nes-btn is-primary lg" data-act="play">PLAY</button></div>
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
          ${LEVELS.maps[state.map].coins.chance > 0 ? `<span class="gold">&#9679; <span data-coins>${state.coins}</span></span>` : ''}
        </div>
      </div>
      ${game.isPaused() ? `<div class="vbox center hint"><p class="shadow">PAUSED</p></div>` : ''}
      ${state.started || game.isPaused() ? '' : `<div class="vbox center hint" style="gap:14px">
        <p class="shadow blink">TAP TO START</p>
        <div class="hbox" style="justify-content:space-between;align-self:stretch"><p class="small shadow">&lt; LEFT SIDE<br>SWIM UP</p><p class="small shadow" style="text-align:right">RIGHT SIDE &gt;<br>DIVE</p></div>
      </div>`}
    </div>`,

    over: (): string => {
      const next = ANIMALS.find((a) => !unlocked(a.id));
      return `<div class="screen">
      <div class="vbox center" style="margin-top:14px;gap:10px"><h1 style="text-shadow:4px 4px 0 #e76e55">GAME<br>OVER</h1><p class="small">${esc(LEVELS.maps[state.map].name)} · ${esc(LEVELS.difficulties[state.difficulty].name)}</p><p class="small">RUN ${state.seed}</p></div>
      <div class="nes-container is-dark is-rounded vbox center" style="gap:10px;padding:18px 12px">
        <p class="small">SCORE</p><div class="score">${pad(state.score)}</div>
        <p>HI-SCORE ${pad(state.best)}</p>
        <p class="small ${state.newBest ? 'gold' : ''}">${state.newBest ? 'NEW RECORD!' : `${state.best - state.score + 1} MORE TO BEAT IT`}</p>
        ${state.coins > 0 ? `<p class="small gold">+${state.coins} COINS</p>` : ''}
      </div>
      ${next ? `<div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
        <div class="hbox" style="gap:12px">${animalSvg(next.id, 4)}
          <div class="vbox grow" style="gap:8px">
            <div class="hbox" style="justify-content:space-between;font-size:10px"><span>${next.name}</span><span class="small">${state.best}/${UNLOCK_AT[next.id]}</span></div>
            <progress class="nes-progress is-warning" value="${state.best}" max="${UNLOCK_AT[next.id]}"></progress>
          </div>
        </div></div>` : ''}
      <div class="grow"></div>
      <div class="stack">
        <button class="nes-btn is-primary lg" data-act="play">PLAY AGAIN</button>
        <p class="small center" style="text-align:center">OR TAP ANYWHERE</p>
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
    if (name === 'menu' || name === 'animals') { game.stop(); state.screen = name; }
    if (name === 'map' && id) { state.map = id; write(KEY.map, id); measure(); game.resize(H, id); applyLayout(); }
    if (name === 'difficulty' && id) { state.difficulty = id; write(KEY.difficulty, id); }
    if (name === 'pick' && id && unlocked(id as AnimalId)) { state.animal = id as AnimalId; write(KEY.animal, id); }
    render();
  };

  // taps count anywhere on the screen, not only on the picture: left half swims up, right half dives
  window.addEventListener('pointerdown', (e) => {
    const target = (e.target as HTMLElement).closest?.('[data-act]') as HTMLElement | null;
    if (target) { e.preventDefault(); act(target.dataset.act!, target.dataset.id); return; }
    if (state.screen === 'over' && performance.now() - state.overAt > 450) { e.preventDefault(); play(); return; }
    if (state.screen !== 'play') return;
    e.preventDefault();
    game.tap(e.clientX < window.innerWidth / 2 ? 'up' : 'down');
  });

  window.addEventListener('keydown', (e) => {
    if (state.screen === 'play') {
      if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) { e.preventDefault(); game.tap('up'); }
      if (['ArrowDown', 's', 'S'].includes(e.key)) { e.preventDefault(); game.tap('down'); }
      if (['p', 'P', 'Escape'].includes(e.key)) act('pause');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      play();
    }
  });

  render();
  document.body.dataset.ready = '1';
}
