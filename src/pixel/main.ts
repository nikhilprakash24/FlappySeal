/**
 * Pixel build entry: screens, input and wiring around the game canvas.
 */

import 'nes.css/css/nes.min.css';
import '@fontsource/press-start-2p/index.css';
import './style.css';

import { animal, animalPhysics, animalProblems, playableIds, ROSTER, usingAnimalOverride, type AnimalId } from './animals';
import { version } from '../../package.json';
import { animalSvg, PIECES, THEMES } from './art';
import { dailyFor, type Daily } from './daily';
import { diveSvg as drawDive } from './dive';
import { applyRun, chosenDive, diveOf, fillGoals, fits, goalNeed, goalText, goalWhere, goalXp, loadExtras, newGoal, possible, progress, secondOpen, skillForRun, skillNeed, writeExtras, type Goal, type RunCounts } from './goals';
import { livesFor, botStep, Game, type Haul, renderGallery, renderThumb, VIEW_W } from './game';
import { difficultyIds, levelProblems, LEVELS, mapIds, usingOverride, type Style } from './levels';
import { awardRun, isUnlocked, levelFor, loadSave, totalLevels, unlockGoal, writeSave } from './progress';
import { buildOf, buy, costOf, keepBuild, loadUpgrades, nextCost, noBuild, pointsAt, pointsLeft, rankAt, upgradesOf, type Build } from './upgrades';
import { schedule, Sound, SOUNDS } from './sound';
import { decodeRun, encodeRun, type RunRecord } from './replay';

const UI_SCALE = 5;                    // the screens are laid out for 5 screen pixels per game pixel
const KEY = { best: 'flappyseal_px_best', animal: 'flappyseal_selected_character', map: 'flappyseal_px_map', difficulty: 'flappyseal_px_difficulty', style: 'flappyseal_px_style', bestSwim: 'flappyseal_px_best_swim', bank: 'flappyseal_px_coins' };

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } };
const pad = (n: number): string => String(n).padStart(4, '0');
/** Names come from the tuning file, which a tester's proposal can replace, so they are never trusted as HTML. */
const esc = (s: string): string => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const RUNS_KEY = 'flappyseal_px_runs';
const DAILY_KEY = 'flappyseal_px_daily';
/** Links open the frozen copy of this version, so they keep working after later releases. */
const SITE = 'https://nikhilprakash24.github.io/FlappySeal/';
const linkTo = (run: RunRecord): string => `${location.hostname === 'localhost' ? location.href.split('#')[0] : `${SITE}v${version}/`}#run=${encodeRun(run)}`;

/** What a run is for. A free run uses the menu's choices; the others fix everything, so runs can be compared. */
interface Setup { kind: 'free' | 'daily' | 'race' | 'replay'; animal: AnimalId; map: string; difficulty: string; level: number; dive: number; style: Style; build: Build; seed?: number; height?: number; ghost?: RunRecord }
interface DailyBest { number: number; score: number; code: string; style?: Style }

const SOUND_KEY = 'flappyseal_px_sound';
const sound = new Sound(read(SOUND_KEY) !== 'off');
const savedRuns = (): unknown[] => { try { return JSON.parse(read(RUNS_KEY) ?? '[]') as unknown[]; } catch { return []; } };

/** Each half remembers its own choices. Swim falls back to what version 1 had, when both shared them. */
const recall = (key: string, style: Style): string | null => (style === 'swim' ? read(`${key}_swim`) : null) ?? read(key);
const keep = (key: string, style: Style, value: string): void => write(style === 'swim' ? `${key}_swim` : key, value);

/** The last map chosen. New players start on a map with three lives; anyone with a score keeps the old default. */
function firstMap(style: Style): string {
  const saved = recall(KEY.map, style) ?? '';
  if (mapIds().includes(saved)) return saved;
  const map = !Number(read(KEY.best)) && mapIds().includes('trench') ? 'trench' : mapIds()[0];
  keep(KEY.map, style, map);
  return map;
}

const state = {
  screen: 'home' as 'home' | 'upgrades' | 'menu' | 'maps' | 'animals' | 'goals' | 'daily' | 'sent' | 'play' | 'over',
  animal: 'seal' as AnimalId,
  /** The animal whose card is open: it can be one that is still locked. */
  looking: 'seal' as AnimalId,
  map: mapIds()[0],
  difficulty: 'normal',
  style: (read(KEY.style) === 'arcade' ? 'arcade' : 'swim') as Style,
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
  /** The run just finished, and the one a link brought. */
  last: null as RunRecord | null,
  sent: null as ReturnType<typeof decodeRun> | null,
  /** Shown on the button that copies a link, and the link itself when copying is refused. */
  copied: '',
  link: '',
  ghostScore: -1,
  grottoes: 0,
  haul: { doubloons: 0, bricks: 0, portals: 0, rides: 0, diveCoins: 0 } as Haul,
  /** Goals the last run moved, the dive skill it earned, and whether that opened the second dive. */
  moved: [] as { goal: Goal; done: boolean }[],
  skill: 0,
  opened: false,
  /** The dive shown on the animal screen. */
  dive: 0,
  gained: { gained: 0, from: 1, to: 1 },
  fresh: [] as AnimalId[],
};
/** Swim and Arcade are two halves with their own levels, goals, upgrades and choices. */
const HALVES: Style[] = ['swim', 'arcade'];
const saves = { swim: loadSave('swim'), arcade: loadSave('arcade') };
const extrasOf = { swim: loadExtras('swim'), arcade: loadExtras('arcade') };
writeSave(saves.swim, 'swim');      // from here on the halves go their own way
writeExtras(extrasOf.swim, 'swim');
const upgrades = loadUpgrades();
/** Those of the half that is open. `openHalf` switches them. */
let save = saves[state.style];
let extras = extrasOf[state.style];
/** An animal opened in one half is open in both. */
const unlocked = (id: AnimalId): boolean => HALVES.some((h) => isUnlocked(id, state.top, saves[h]));
const unlockNeeds = (id: AnimalId): ReturnType<typeof unlockGoal> => unlockGoal(id, state.top, totalLevels(saves.swim) > totalLevels(saves.arcade) ? saves.swim : saves.arcade);
const openAnimals = (): AnimalId[] => playableIds().filter(unlocked);

function choicesOf(half: Style): { animal: AnimalId; map: string; difficulty: string } {
  const id = recall(KEY.animal, half) ?? '';
  const d = recall(KEY.difficulty, half) ?? '';
  return { animal: playableIds().includes(id) && unlocked(id) ? id : 'seal', map: firstMap(half), difficulty: difficultyIds().includes(d) ? d : 'normal' };
}
function openHalf(half: Style): void {
  state.style = half;
  write(KEY.style, half);
  save = saves[half];
  extras = extrasOf[half];
  Object.assign(state, choicesOf(half));
  state.looking = state.animal;
  if (extras.goals.length < 3) { fillGoals(extras, openAnimals(), save.xp, Math.random); writeExtras(extras, half); }
}
openHalf(state.style);

const levelNow = (id: AnimalId, half: Style = state.style): number => levelFor(saves[half].xp[id] ?? 0).level;
const buildNow = (id: AnimalId, half: Style = state.style): Build => buildOf(upgrades, half, id, levelNow(id, half));
/** Points an animal has left that could buy something now. */
const spendable = (id: AnimalId, half: Style = state.style): number => {
  const build = buildNow(id, half);
  const left = pointsLeft(half, build, levelNow(id, half));
  return upgradesOf(half).some((_, i) => nextCost(half, build, i) > 0 && nextCost(half, build, i) <= left) ? left : 0;
};
const freeSetup = (): Setup => ({ kind: 'free', animal: state.animal, map: state.map, difficulty: state.difficulty, level: levelNow(state.animal), build: buildNow(state.animal), dive: chosenDive(extras, state.animal), style: state.style });
/** The run on screen now, or the last one. */
let now: Setup = freeSetup();

const customTuning = (): boolean => usingOverride() || usingAnimalOverride();
const dailyBest = (d: Daily): { score: number; run: RunRecord | null } => {
  try {
    const b = JSON.parse(read(DAILY_KEY) ?? 'null') as DailyBest | null;
    if (b?.number === d.number && b.style === d.style && Number.isFinite(b.score)) { const run = decodeRun(String(b.code)); return { score: b.score, run: typeof run === 'string' ? null : run }; }
  } catch { /* damaged: no best yet */ }
  return { score: 0, run: null };
};
const fromLink = (): ReturnType<typeof decodeRun> | null => location.hash.startsWith('#run=') ? decodeRun(location.hash.slice(5)) : null;

const thumbs = new Map<string, string>();
const thumb = (id: string): string => {
  if (!thumbs.has(id)) { const cv = document.createElement('canvas'); renderThumb(cv, id); thumbs.set(id, cv.toDataURL()); }
  return thumbs.get(id)!;
};

/** The path of an animal's dive, drawn to scale so the shapes can be compared. */
function diveSvg(id: AnimalId, which: number): string {
  return drawDive(diveOf(id, which), animalPhysics(id));
}

const levelBar = (id: AnimalId): string => {
  const l = levelFor(save.xp[id] ?? 0);
  return `<div class="hbox" style="justify-content:space-between"><span class="small" style="color:${rankAt(l.level).trail}">${rankAt(l.level).name}</span>${spendable(id) ? `<span class="small gold">${spendable(id)} TO SPEND</span>` : ''}</div><div class="hbox lvl"><span class="gold">LV ${l.level}</span><progress class="nes-progress is-success grow" value="${l.need ? l.into : 1}" max="${l.need || 1}"></progress><span class="small">${l.need ? `${l.into}/${l.need}` : 'MAX'}</span></div>`;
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

  const playing = (): boolean => state.screen === 'play' || state.screen === 'over';
  let k = 1;
  let H = 150;
  const measure = (): void => {
    const t = LEVELS.maps[playing() ? now.map : state.map].tunnel;
    if (playing() && now.height && !t) {
      // an open-water run from another screen keeps the height it was made with
      H = now.height;
      k = Math.min(window.innerWidth / VIEW_W, window.innerHeight / H);
      return;
    }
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

  const counts = (): RunCounts => { const h = game.tally(); return { score: state.score, coins: state.coins, diveCoins: h.diveCoins, bricks: h.bricks, doubloons: h.doubloons, portals: h.portals, hatches: game.hatches, animal: now.animal, map: now.map }; };
  /** Goals already announced in this run. */
  const cheered = new Set<Goal>();
  /** Says so the moment a goal is reached. It is paid at the end of the run. */
  const cheer = (): void => {
    if (now.kind === 'replay' || !unlocked(now.animal)) return;
    const run = counts();
    for (const g of extras.goals) if (!cheered.has(g) && progress(g, run) >= goalNeed(g)) { cheered.add(g); toast(`GOAL! ${goalText(g)}`); sound.play('level'); }
  };

  const game = new Game(canvas, H, {
    onStart: () => { state.started = true; render(); },
    onScore: (n) => { state.score = n; cheer(); const el = ui.querySelector('[data-score]'); if (el) el.textContent = pad(n); },
    onCoins: (n) => { state.coins = n; cheer(); const el = ui.querySelector('[data-coins]'); if (el) el.textContent = String(n); },
    onLives: () => render(),
    onArea: (name) => { toast(name + '!'); cheer(); },
    onBonus: (what, points) => { if (what === 'doubloon') toast(`DOUBLOON! +${points}`); if (what === 'ride') toast(`CURRENT RIDE! +${points}`); if (what === 'heart') toast('A HEART BACK!');
      const el = ui.querySelector('[data-score]');
      if (el) { el.classList.remove('bump'); void (el as HTMLElement).offsetWidth; el.classList.add('bump'); }      // reading the width restarts the animation
    },
    onCue: (cue) => sound.play(cue),
    onGhostOver: (n) => { state.ghostScore = n; toast(`GHOST OUT AT ${n}`); },
    onGameOver: (n, coins, grottoes) => {
      if (now.kind === 'replay') {
        state.score = n;
        state.screen = 'over';
        render();
        return;
      }
      const before = playableIds().filter(unlocked);
      state.grottoes = grottoes;
      state.haul = game.tally();
      state.score = n;
      state.coins = coins;
      state.newBest = n > state.bests[now.style];
      if (state.newBest) { state.bests[now.style] = n; write(now.style === 'swim' ? KEY.bestSwim : KEY.best, String(n)); }
      if (coins > 0) { state.bank += coins; write(KEY.bank, String(state.bank)); }
      // a borrowed animal that is still locked earns nothing, so daily runs cannot open animals by themselves
      const mine = before.includes(now.animal);
      const run0 = counts();
      state.moved = mine ? applyRun(extras, run0, before, save.xp, Math.random) : [];
      const hadSecond = secondOpen(extras, now.animal);
      state.skill = mine && !hadSecond ? skillForRun(run0) : 0;
      if (state.skill) extras.skill[now.animal] = (extras.skill[now.animal] ?? 0) + state.skill;
      state.opened = !hadSecond && secondOpen(extras, now.animal);
      writeExtras(extras, state.style);
      const goalXpTotal = state.moved.reduce((sum, m) => sum + (m.done ? goalXp(m.goal) : 0), 0);
      state.gained = !mine ? { gained: 0, from: 1, to: 1 } : awardRun(save, now.animal, { score: n, coins, grottoes, difficulty: now.difficulty, portals: state.haul.portals, doubloons: state.haul.doubloons }, goalXpTotal);
      writeSave(save, state.style);
      state.fresh = playableIds().filter((id) => unlocked(id) && !before.includes(id));
      if (state.newBest) sound.play('record'); else if (state.gained.to > state.gained.from || state.opened) sound.play('level');
      state.screen = 'over';
      state.overAt = performance.now();
      state.flagged = false;
      const run = game.lastRun();
      state.seed = run.seed;
      state.last = { ...run, level: now.level };
      state.copied = '';
      state.link = '';
      if (now.kind === 'daily') {
        const d = dailyFor(new Date());
        // a run that started before midnight belongs to yesterday's cave
        if (d.seed === run.seed && (n > dailyBest(d).score || !dailyBest(d).run)) write(DAILY_KEY, JSON.stringify({ number: d.number, score: n, code: encodeRun(state.last), style: d.style } satisfies DailyBest));
      }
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
    Object.assign(window, { __game: game, __sound: sound, __cues: SOUNDS, __schedule: schedule, __bot: () => botStep(game) });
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
    if (state.screen !== 'play') game.resize(H, playing() ? now.map : state.map);
    applyLayout();
  });

  const play = (setup: Setup): void => {
    now = setup;
    state.screen = 'play';
    state.score = 0;
    state.coins = 0;
    state.started = false;
    state.ghostScore = -1;
    cheered.clear();
    game.pace = 1;
    held.clear();
    game.setPaused(false);
    measure();
    game.resize(H, now.map);
    state.grottoes = 0;
    if (now.kind !== 'replay' && now.style !== state.style) openHalf(now.style);      // what it earns belongs to its own half
    game.trail = rankAt(now.level).trail;
    if (now.kind === 'replay') game.replay(now.ghost!);
    else {
      game.start(now.animal, now.map, now.difficulty, now.seed, true, now.build, now.dive, now.style);
      if (now.ghost) game.race(now.ghost);
    }
    applyLayout();
    render();
  };
  const dailySetup = (): Setup => { const d = dailyFor(new Date()); return { ...d, kind: 'daily', ghost: dailyBest(d).run ?? undefined }; };
  const raceSetup = (run: RunRecord): Setup => ({ ...run, kind: 'race', ghost: run });
  const watchSetup = (run: RunRecord): Setup => ({ ...run, kind: 'replay', ghost: run });
  /** Where watching a replay goes back to. */
  let after: typeof state.screen = 'home';
  let finished: Setup = now;

  /** Hands a link to the phone's share sheet or the clipboard; if both refuse, shows it to copy by hand. */
  const send = async (words: string, run: RunRecord): Promise<void> => {
    const link = linkTo(run);
    const touch = window.matchMedia('(pointer: coarse)').matches;
    try {
      if (touch && navigator.share) { await navigator.share({ text: words, url: link }); state.copied = 'SENT'; }
      else { await navigator.clipboard.writeText(`${words} ${link}`); state.copied = 'LINK COPIED'; }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;                      // the player closed the share sheet
      state.link = link;
    }
    render();
  };
  const soundButton = (): string => `<button class="nes-btn sound" data-act="sound" aria-pressed="${sound.on}" aria-label="Sound"><svg class="px" viewBox="0 0 11 9" width="22" height="18" aria-hidden="true"><path fill="#212529" d="M0 3h2v3h-2zM2 2h1v5h-1zM3 1h1v7h-1zM4 0h1v9h-1z${sound.on ? 'M6 3h1v3h-1zM8 1h1v1h-1zM9 2h1v5h-1zM8 7h1v1h-1z' : 'M6 2h1v1h-1zM7 3h1v1h-1zM8 4h1v1h-1zM9 5h1v1h-1zM10 6h1v1h-1zM10 2h1v1h-1zM9 3h1v1h-1zM7 5h1v1h-1zM6 6h1v1h-1z'}"/></svg></button>`;
  /** Before a run: the goals it can move, or how the map works for a new player. */
  /** A computer with a mouse: the hints name buttons and keys. */
  const desk = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const tips = (): string => {
    const mine = now.kind !== 'replay' && state.top >= 5 && unlocked(now.animal) ? extras.goals.filter((g) => fits(g, now.animal, now.map)) : [];
    if (mine.length) return `<p class="small shadow">${mine.map((g) => `${goalText(g)} <span class="gold">${g.have}/${goalNeed(g)}</span>`).join('<br>')}</p>`;
    return `${LEVELS.maps[now.map].grotto ? '<p class="small shadow">DIVE THROUGH <span class="gold">CRACKED FLOOR</span> FOR A BONUS</p>' : ''}<p class="small shadow">DIVE WITH <span class="gold">SINKING CURRENTS</span> TO RIDE THEM</p><p class="small shadow">SWIM INTO <span class="gold">PIPES</span> TO TRAVEL</p>`;
  };
  const linkBox = (): string => state.link ? `<input class="link" readonly aria-label="Link to this run" value="${esc(state.link)}"><p class="small center">COPY THIS LINK</p>` : '';
  const where = (map: string, difficulty: string): string => `${esc(LEVELS.maps[map].name)} &middot; ${esc(LEVELS.difficulties[difficulty].name)}`;
  const heading = (text: string): string => `<div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>${text}</h2></div>`;
  const runCard = (map: string, id: AnimalId, difficulty: string, style: Style): string => `<div class="nes-container is-dark vbox card center" style="gap:14px"><img class="wide" src="${thumb(map)}" alt=""><p class="small center">${where(map, difficulty)} &middot; ${style.toUpperCase()}</p>${animalSvg(id, 6)}<p class="small">${esc(animal(id).name)}</p></div>`;

  const screens = {
    home: (): string => `<div class="screen home">${soundButton()}
      <div class="vbox center" style="margin-top:10px;gap:10px"><h1>FLAPPY<br>SEAL</h1><p class="small" style="opacity:.7">V${version}</p>${customTuning() ? '<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>' : ''}</div>
      ${HALVES.map((h) => {
        const { animal: who } = choicesOf(h);
        const points = spendable(who, h);
        return `<button class="half ${h}" data-act="half" data-id="${h}" aria-label="Play ${h}">
          <span class="art">${animalSvg(who, 6)}</span>
          <span class="name">${h.toUpperCase()}</span>
          <span class="small">${h === 'swim' ? 'FLOAT, DIVE AND RIDE THE CURRENTS' : 'QUICK TAPS AGAINST GRAVITY'}</span>
          <span class="small foot"><span class="gold">BEST ${pad(state.bests[h])}</span><span>LV ${levelNow(who, h)} ${rankAt(levelNow(who, h)).name}</span>${points ? `<span class="tag">${points} TO SPEND</span>` : ''}</span>
        </button>`;
      }).join('')}
      <div class="stack"><button class="nes-btn is-warning" data-act="daily">DAILY CAVE</button></div>
    </div>`,

    menu: (): string => `<div class="screen">${soundButton()}
      <div class="hbox" style="gap:14px"><button class="nes-btn" aria-label="Back" data-act="home" style="padding:8px 10px">&lt;</button><h2 style="font-size:22px">${state.style.toUpperCase()}</h2></div>
      <div class="vbox center" style="gap:10px;min-height:120px;justify-content:center;flex:1">${animalSvg(state.animal, 9)}<p class="gold">HI-SCORE ${pad(state.best)}</p><p class="small">${animal(state.animal).name}</p>${customTuning() ? '<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>' : ''}</div>
      <div class="vbox" style="gap:8px;padding:0 4px">${levelBar(state.animal)}</div>
      <div class="stack">
        <button class="mapbtn" data-act="maps" aria-label="Choose map"><img src="${thumb(state.map)}" alt=""><span><span class="small">MAP</span><br>${esc(LEVELS.maps[state.map].name)}</span><span class="gold">&gt;</span></button>
        <div class="trio">${difficultyIds().map((d) => `<button class="nes-btn ${state.difficulty === d ? 'is-warning' : ''}" data-act="difficulty" data-id="${esc(d)}" aria-pressed="${state.difficulty === d}">${esc(LEVELS.difficulties[d].name)}</button>`).join('')}</div>
        <button class="nes-btn is-primary lg" data-act="play">PLAY</button>
        <div class="trio"><button class="nes-btn" data-act="animals">ANIMALS</button><button class="nes-btn ${spendable(state.animal) ? 'is-success' : ''}" data-act="upgrades" data-id="${state.animal}">UPGRADE</button><button class="nes-btn" data-act="goals">GOALS</button></div>
      </div>
    </div>`,

    upgrades: (): string => {
      const id = state.looking;
      const half = state.style;
      const level = levelNow(id);
      const build = buildNow(id);
      const left = pointsLeft(half, build, level);
      const still = [animal(id).dive, animal(id).second].every((d) => !d || d.cooldown === 0);
      return `<div class="screen">
        ${heading(`UPGRADES`)}
        <div class="nes-container is-dark card hbox" style="gap:12px">${animalSvg(id, 4)}<div class="vbox grow" style="gap:8px"><span class="name">${animal(id).name}</span>${levelBar(id)}</div></div>
        <p class="center ${left ? 'gold' : 'small'}">${left ? `${left} POINT${left > 1 ? 'S' : ''} TO SPEND` : pointsAt(level) ? 'ALL SPENT. LEVEL UP FOR MORE' : 'REACH LEVEL 2 FOR YOUR FIRST POINT'}</p>
        <div class="vbox" style="gap:8px;padding:0 4px">${upgradesOf(half).map((u, i) => {
          const cost = nextCost(half, build, i);
          const none = u.effect === 'cooldownScale' && still;
          return `<div class="up ${build[i] ? 'on' : ''}"><div class="vbox grow" style="gap:5px"><span class="name">${u.name}</span><span class="small">${none ? 'NO USE HERE: THIS ANIMAL\'S DIVES NEVER RECHARGE' : u.text}</span><span class="pips" role="img" aria-label="Rank ${build[i]} of ${u.cost.length}">${u.cost.map((_, n) => `<i class="${n < build[i] ? 'on' : ''}"></i>`).join('')}</span></div>
            <button class="nes-btn ${cost && cost <= left && !none ? 'is-success' : 'is-disabled'}" ${cost && cost <= left && !none ? '' : 'disabled'} data-act="buy" data-id="${i}" aria-label="Buy ${u.name}">${cost ? `${cost} PT` : 'MAX'}</button></div>`;
        }).join('')}</div>
        <p class="small center">THESE WORK IN ${half.toUpperCase()} ONLY. THE DAILY CAVE IS SWUM WITHOUT UPGRADES.</p>
        <div class="grow"></div>
        <div class="stack"><button class="nes-btn is-primary lg" data-act="play">PLAY</button>${costOf(half, build) ? '<button class="nes-btn" data-act="refund">TAKE ALL POINTS BACK</button>' : ''}</div>
      </div>`;
    },

    daily: (): string => {
      const d = dailyFor(new Date());
      const best = dailyBest(d);
      return `<div class="screen">
        ${heading(`DAILY CAVE<br>${new Date().toLocaleDateString('en', { month: 'long', day: 'numeric' }).toUpperCase()}`)}
        <p class="small" style="padding:0 4px">THE SAME CAVE AND ANIMAL FOR EVERYONE. A NEW ONE OPENS AT MIDNIGHT.</p>
        ${runCard(d.map, d.animal, d.difficulty, d.style)}
        <p class="gold center">${best.score ? `YOUR BEST TODAY ${pad(best.score)}` : 'NOT PLAYED YET'}</p>
        ${best.run ? '<p class="small center">YOUR BEST RUN SWIMS BESIDE YOU</p>' : ''}
        <div class="grow"></div>
        <div class="stack">${customTuning() ? '<p class="small center" style="color:#e76e55">RESET YOUR CUSTOM TUNING ON THE TUNING BOARD TO PLAY THIS</p>' : '<button class="nes-btn is-primary lg" data-act="play-daily">PLAY</button>'}
          ${best.run ? `<div class="pair"><button class="nes-btn" data-act="watch-daily">WATCH BEST</button><button class="nes-btn is-warning" data-act="send-daily">${state.copied || 'SEND IT'}</button></div>${linkBox()}` : ''}</div>
      </div>`;
    },

    sent: (): string => {
      const run = state.sent;
      if (!run || typeof run === 'string') {
        return `<div class="screen">${heading('RUN LINK')}<div class="nes-container is-dark card"><p class="small">${run === 'version' ? `THIS RUN WAS MADE WITH OTHER SETTINGS OR ANOTHER VERSION, SO IT CANNOT BE PLAYED HERE.${customTuning() ? ' RESET YOUR CUSTOM TUNING AND TRY AGAIN.' : ''}` : 'THIS LINK IS INCOMPLETE. ASK FOR IT AGAIN.'}</p></div><div class="stack"><button class="nes-btn is-primary lg" data-act="home">MENU</button></div></div>`;
      }
      return `<div class="screen">
        ${heading('RACE<br>THIS RUN').replace('data-act="menu"', 'data-act="home"')}
        ${runCard(run.map, run.animal, run.difficulty, run.style)}
        <div class="vbox center" style="gap:8px"><p class="small">SCORE TO BEAT</p><div class="score" style="font-size:44px">${pad(run.score)}</div></div>
        <div class="grow"></div>
        <div class="stack"><button class="nes-btn is-primary lg" data-act="race-sent">RACE THE GHOST</button><button class="nes-btn" data-act="watch-sent">WATCH IT FIRST</button></div>
      </div>`;
    },

    maps: (): string => {
      const grid = (ids: string[]): string => `<div class="grid2">${ids.map((id) => { const m = LEVELS.maps[id]; return `<button class="tile ${id === state.map ? 'sel' : ''}" data-act="map" data-id="${id}"><img src="${thumb(id)}" alt=""><span class="name">${m.name}</span><span class="small">${'&#9829;'.repeat(livesFor(id, state.style))}${m.grotto ? ' <span class="gold">+ GROTTO</span>' : ''}</span></button>`; }).join('')}</div>`;
      return `<div class="screen">
        <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE MAP</h2></div>
        <p class="small">TUNNELS</p>${grid(mapIds().filter((id) => LEVELS.maps[id].tunnel))}
        <p class="small">CLASSIC OPEN WATER</p>${grid(mapIds().filter((id) => !LEVELS.maps[id].tunnel))}
      </div>`;
    },

    goals: (): string => `<div class="screen">
      ${heading('GOALS')}
      <p class="small" style="padding:0 4px">FINISH ONE FOR XP. IT GOES TO THE ANIMAL YOU SWIM WITH, AND A NEW GOAL OPENS.</p>
      ${extras.goals.map((g, i) => `<div class="nes-container is-dark vbox card" style="gap:10px">
        <div class="hbox" style="justify-content:space-between;gap:10px;align-items:flex-start"><span style="font-size:11px;line-height:1.5">${goalText(g)}</span><span class="small gold" style="white-space:nowrap">+${goalXp(g)} XP</span></div>
        <div class="hbox" style="gap:10px;min-height:28px">${g.animal ? animalSvg(g.animal, 2) : g.map ? `<img src="${thumb(g.map)}" alt="" style="width:46px;image-rendering:pixelated">` : ''}<span class="small">${esc(goalWhere(g))}</span></div>
        <div class="hbox" style="gap:10px"><progress class="nes-progress is-success grow" value="${g.have}" max="${goalNeed(g)}"></progress><span class="small">${g.have}/${goalNeed(g)}</span></div>
        <div class="pair"><button class="nes-btn is-primary" data-act="play-goal" data-id="${i}">PLAY</button><button class="nes-btn" data-act="swap" data-id="${i}">SWAP</button></div>
      </div>`).join('')}
    </div>`,

    animals: (): string => {
      const id = state.looking;
      const a = animal(id);
      const open = unlocked(id);
      const goal = unlockNeeds(id);
      const stats = a.stats ?? { weight: 100, power: 100, agility: 100 };
      return `<div class="screen">
      <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE<br>YOUR ANIMAL</h2></div>
      <div class="grid4">${playableIds().map((x) => `<button class="tile ${x === id ? 'sel' : ''} ${unlocked(x) ? '' : 'off'}" data-act="look" data-id="${x}"><span class="art">${animalSvg(x, 3)}</span><span class="small">${animal(x).short ?? animal(x).name}</span></button>`).join('')}</div>
      <div class="nes-container is-dark vbox card" style="gap:10px">
        <div class="hbox" style="justify-content:space-between"><span class="name">${a.name}</span><span class="small gold">${a.level ?? ''}</span></div>
        <p class="small">${a.blurb ?? ''}</p>
        ${open ? levelBar(id) : `<p class="small gold">LOCKED: ${goal.text}</p><progress class="nes-progress is-warning" value="${goal.have}" max="${goal.need || 1}"></progress>`}
        <div class="hbox" style="gap:12px;align-items:flex-start">${diveSvg(id, state.dive)}<div class="vbox" style="gap:6px"><span class="small">DIVE</span><span class="gold" style="font-size:11px">${diveOf(id, state.dive).name}</span><span class="small">${diveOf(id, state.dive).blurb}</span></div></div>
        <div class="pair dives">${[0, 1].map((n) => `<button class="nes-btn ${state.dive === n ? 'is-warning' : ''}" aria-pressed="${state.dive === n}" data-act="dive" data-id="${n}">${n && !secondOpen(extras, id) ? `SECOND ${extras.skill[id] ?? 0}/${skillNeed()}` : diveOf(id, n).name}</button>`).join('')}</div>
        ${state.dive === 1 && !secondOpen(extras, id) ? `<p class="small gold">${open ? '' : 'UNLOCK THIS ANIMAL FIRST. '}EARN DIVE SKILL TO OPEN IT: +${ROSTER.progression.skill.perDiveCoin} FOR A COIN TAKEN IN A DIVE, +${ROSTER.progression.skill.perHatch} FOR A HATCH.</p>` : ''}
        <div class="stats3">
          ${([['WEIGHT', stats.weight, 'is-primary'], ['POWER', stats.power, 'is-success'], ['AGILITY', stats.agility, 'is-warning']] as [string, number, string][])
          .map(([n, v, cls]) => `<span>${n}</span><progress class="nes-progress ${cls}" value="${v}" max="200"></progress><span>${v}</span>`).join('')}
        </div>
      </div>
      <div class="grow"></div>
      <div class="stack">${open ? `<button class="nes-btn ${spendable(id) ? 'is-success' : ''}" data-act="upgrades" data-id="${id}">UPGRADES</button>` : ''}<button class="nes-btn ${open ? 'is-primary' : 'is-disabled'} lg" ${open ? 'data-act="play"' : 'disabled'}>${open ? 'PLAY' : 'LOCKED'}</button></div>
    </div>`;
    },

    play: (): string => `<div class="hud">
      <div class="hbox" style="justify-content:space-between;align-items:flex-start">
        <button class="nes-btn" aria-label="Pause" data-act="pause">${game.isPaused() ? '&gt;' : 'II'}</button>
        <p class="small shadow">${now.kind === 'replay' ? 'REPLAY' : now.ghost ? `GHOST ${pad(now.ghost.score)}` : `HI ${pad(state.bests[now.style])}`}</p>
      </div>
      <div class="vbox center" style="margin-top:-14px;gap:4px"><div class="score" data-score>${pad(state.score)}</div>
        <div class="hbox shadow" style="gap:10px;font-size:10px">
          ${game.livesFull() > 1 ? `<span style="color:#ff6b6b">${'&#9829;'.repeat(game.livesLeft())}<span style="opacity:.3">${'&#9829;'.repeat(Math.max(0, game.livesFull() - game.livesLeft()))}</span></span>` : ''}
          <span class="gold">&#9679; <span data-coins>${state.coins}</span></span>
        </div>
      </div>
      <p class="gold shadow center" style="margin-top:14px" data-toast></p>
      ${game.isPaused() ? `<div class="vbox center hint"><p class="shadow">PAUSED</p></div>` : ''}
      ${now.kind === 'replay' ? `<div class="hbox replay"><button class="nes-btn" data-act="pace">${game.pace}X</button><button class="nes-btn" data-act="boxes">${game.showHitboxes ? 'HIDE' : 'SHOW'} HITBOXES</button><button class="nes-btn" data-act="leave">EXIT</button></div>` : ''}
      ${state.started || game.isPaused() ? '' : `<div class="vbox center hint" style="gap:14px">
        <p class="shadow blink">${desk ? 'CLICK' : 'TAP'} TO START</p>
        <div class="hbox" style="justify-content:space-between;align-self:stretch"><p class="small shadow">${desk ? 'LEFT CLICK OR ARROW' : '&lt; LEFT SIDE'}<br>${now.style === 'swim' ? 'HOLD TO RISE' : 'SWIM UP'}</p><p class="small shadow" style="text-align:right">${desk ? 'RIGHT CLICK OR ARROW' : 'RIGHT SIDE &gt;'}<br>${now.style === 'swim' ? 'HOLD TO DIVE' : diveOf(now.animal, now.dive).name}</p></div>
        ${now.style === 'swim' ? '<p class="small shadow">LET GO TO GLIDE. THE WATER CARRIES YOU</p>' : ''}
        ${tips()}
      </div>`}
    ${game.isPaused() ? soundButton() : ''}</div>`,

    over: (): string => {
      if (now.kind === 'replay') {
        return `<div class="screen"><div class="vbox center" style="gap:14px;margin:auto"><h2>END OF REPLAY</h2><div class="score">${pad(state.score)}</div>
          ${now.ghost!.score !== state.score ? `<p class="small">THIS BROWSER PLAYED IT DIFFERENTLY. THE RUN SCORED ${now.ghost!.score}.</p>` : ''}</div>
          <div class="stack"><button class="nes-btn is-primary lg" data-act="again">WATCH AGAIN</button><button class="nes-btn" data-act="leave">BACK</button></div></div>`;
      }
      const next = playableIds().find((id) => !unlocked(id));
      const goal = next ? unlockNeeds(next) : null;
      const g = state.gained;
      return `<div class="screen">
      <div class="vbox center" style="gap:8px"><h1 style="font-size:24px;text-shadow:4px 4px 0 #e76e55">GAME OVER</h1><p class="small">${esc(LEVELS.maps[now.map].name)} · ${esc(LEVELS.difficulties[now.difficulty].name)} · ${now.style.toUpperCase()} · RUN ${state.seed}</p></div>
      <div class="nes-container is-dark is-rounded vbox center" style="gap:8px;padding:12px">
        <p class="small">SCORE</p><div class="score">${pad(state.score)}</div>
        <p>HI-SCORE ${pad(state.bests[now.style])}</p>
        <p class="small ${state.newBest ? 'gold' : ''}">${state.newBest ? 'NEW RECORD!' : `${state.bests[now.style] - state.score + 1} MORE TO BEAT IT`}</p>
        ${now.ghost ? `<p class="gold">${state.score > now.ghost.score ? `YOU BEAT THE GHOST BY ${state.score - now.ghost.score}!` : state.score === now.ghost.score ? 'LEVEL WITH THE GHOST' : `THE GHOST WON BY ${now.ghost.score - state.score}`}</p>` : ''}
        ${state.coins > 0 || state.grottoes > 0 || state.haul.doubloons + state.haul.bricks + state.haul.portals + state.haul.rides > 0 ? `<p class="small gold">${[state.coins > 0 ? `+${state.coins} COINS` : '', ...([[state.haul.doubloons, 'DOUBLOON', 'S'], [state.haul.bricks, 'BRICK', 'S'], [state.haul.portals, 'PORTAL', 'S'], [state.haul.rides, 'RIDE', 'S'], [state.grottoes, 'GROTTO', 'ES']] as [number, string, string][]).map(([n, one, more]) => (n > 0 ? `${n} ${one}${n > 1 ? more : ''}` : ''))].filter(Boolean).join(' &middot; ')}</p>` : ''}
      </div>
      <div class="nes-container is-dark vbox card" style="gap:8px">
        <div class="hbox" style="justify-content:space-between"><span class="small">${animal(now.animal).name}</span><span class="small gold">${unlocked(now.animal) ? `+${g.gained} XP` : 'ON LOAN'}</span></div>
        ${unlocked(now.animal) ? levelBar(now.animal) : '<p class="small">UNLOCK THIS ANIMAL TO EARN XP WITH IT</p>'}
        ${g.to > g.from ? `<p class="gold center blink">LEVEL UP! ${g.from} &gt; ${g.to}</p>${rankAt(g.to).name !== rankAt(g.from).name ? `<p class="small center" style="color:${rankAt(g.to).trail}">YOU ARE NOW A ${rankAt(g.to).name}</p>` : ''}` : ''}
        ${unlocked(now.animal) && spendable(now.animal) ? `<button class="nes-btn is-warning" data-act="upgrades" data-id="${now.animal}">SPEND ${spendable(now.animal)} POINT${spendable(now.animal) > 1 ? 'S' : ''}</button>` : ''}
        ${state.moved.map(({ goal, done }) => `<div class="hbox" style="justify-content:space-between;gap:10px"><span class="small ${done ? 'gold' : ''}">${done ? 'GOAL! ' : ''}${goalText(goal)}</span><span class="small ${done ? 'gold' : ''}" style="white-space:nowrap">${done ? `+${goalXp(goal)} XP` : `${goal.have}/${goalNeed(goal)}`}</span></div>`).join('')}
        ${state.opened ? `<p class="gold center blink">SECOND DIVE OPEN: ${diveOf(now.animal, 1).name}!</p>` : state.skill ? `<div class="hbox" style="justify-content:space-between"><span class="small">DIVE SKILL +${state.skill}</span><span class="small">${extras.skill[now.animal]}/${skillNeed()}</span></div>` : ''}
        ${state.fresh.map((id) => `<div class="hbox center" style="gap:10px;justify-content:center">${animalSvg(id, 2)}<span class="gold" style="font-size:10px">${animal(id).name} UNLOCKED!</span></div>`).join('')}
      </div>
      ${next && goal && now.kind === 'free' ? `<div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
        <div class="hbox" style="gap:12px">${animalSvg(next, 3)}
          <div class="vbox grow" style="gap:8px">
            <div class="vbox" style="font-size:10px;gap:4px"><span>${animal(next).name}</span><span class="small">${goal.text}: ${goal.have}/${goal.need}</span></div>
            <progress class="nes-progress is-warning" value="${goal.have}" max="${goal.need || 1}"></progress>
          </div>
        </div></div>` : ''}
      <div class="grow"></div>
      <div class="stack">
        <button class="nes-btn is-primary lg" data-act="again">PLAY AGAIN</button>
        <div class="pair"><button class="nes-btn" data-act="watch-last">WATCH IT</button><button class="nes-btn is-success" data-act="send-last">${state.copied || (state.flagged ? 'SEND TO US' : 'CHALLENGE')}</button></div>
        ${linkBox()}
        <button class="nes-btn ${state.flagged ? 'is-disabled' : 'is-error'}" data-act="unfair">${state.flagged ? 'MARKED. NOW SEND IT' : 'THAT FELT UNFAIR'}</button>
        <div class="pair"><button class="nes-btn" data-act="animals">ANIMALS</button><button class="nes-btn" data-act="menu">MENU</button></div>
      </div>
    </div>`;
    },
  };

  let shown = '';
  function render(): void {
    ui.dataset.half = state.screen === 'home' ? '' : state.screen === 'sent' ? '' : playing() ? now.style : state.style;
    const before = ui.firstElementChild?.scrollTop ?? 0;
    ui.innerHTML = screens[state.screen]();
    if (shown === state.screen && ui.firstElementChild) ui.firstElementChild.scrollTop = before;      // a tap in a long list must not jump to its top
    shown = state.screen;
  }

  const act = (name: string, id?: string): void => {
    sound.play('button');
    if (name === 'play') return play(freeSetup());
    if (name === 'again') return play(now.kind === 'free' ? { ...freeSetup(), animal: now.animal, map: now.map, difficulty: now.difficulty, style: now.style, level: levelNow(now.animal), build: buildNow(now.animal), dive: chosenDive(extras, now.animal) } : now.kind === 'daily' ? dailySetup() : now);
    if (name === 'play-daily') return play(dailySetup());
    const sent = state.sent && typeof state.sent !== 'string' ? state.sent : null;
    if (name === 'race-sent' && sent) return play(raceSetup(sent));
    const run = name.endsWith('-daily') ? dailyBest(dailyFor(new Date())).run : name.endsWith('-sent') ? sent : state.last;
    if (name.startsWith('watch-') && run) { after = state.screen; finished = now; return play(watchSetup(run)); }
    if (name === 'send-daily' && run) return void send(`I swam ${run.score} in today's FlappySeal cave. Beat my ghost:`, run);
    if (name === 'send-last' && run) return void send(state.flagged ? `This FlappySeal run felt unfair (${run.score}):` : `I swam ${run.score} in FlappySeal. Beat my ghost:`, run);
    if (name === 'leave') { game.stop(); game.showHitboxes = false; game.pace = 1; now = finished; state.screen = after; if (after === 'over' && state.last) state.score = state.last.score; measure(); game.resize(H, playing() ? now.map : state.map); applyLayout(); }
    if (name === 'pace') game.pace = game.pace === 1 ? 2 : game.pace === 2 ? 4 : 1;
    if (name === 'boxes') game.showHitboxes = !game.showHitboxes;
    if (name === 'swap') { const i = Number(id); extras.goals[i] = newGoal(extras, i, openAnimals(), save.xp, Math.random, '', extras.goals[i]); writeExtras(extras, state.style); }
    if (name === 'play-goal') {
      const g = extras.goals[Number(id)];
      if (g.animal) { state.animal = g.animal; keep(KEY.animal, state.style, g.animal); }
      const map = g.map ?? (possible(g.kind, state.map) ? state.map : mapIds().find((m) => possible(g.kind, m))!);
      state.map = map;
      keep(KEY.map, state.style, map);
      return play(freeSetup());
    }
    if (name === 'dive') {
      state.dive = Number(id);
      const who = state.looking;
      if (secondOpen(extras, who)) { extras.second = extras.second.filter((x) => x !== who); if (state.dive === 1) extras.second.push(who); writeExtras(extras, state.style); }
    }
    if (name === 'daily') { openHalf(dailyFor(new Date()).style); measure(); game.resize(H, state.map); applyLayout(); state.screen = 'daily'; state.copied = ''; state.link = ''; }
    if (name === 'sound') { sound.on = !sound.on; write(SOUND_KEY, sound.on ? 'on' : 'off'); if (sound.on) sound.wake(); else sound.sleep(); }
    if (name === 'pause') game.setPaused(!game.isPaused());
    if (name === 'unfair' && !state.flagged) {
      state.flagged = true;
      state.copied = '';
      const runs = savedRuns() as { unfair: boolean }[];
      if (runs.length) { runs[runs.length - 1].unfair = true; write(RUNS_KEY, JSON.stringify(runs)); }
    }
    if (name === 'home' || name === 'menu' || name === 'animals' || name === 'maps' || name === 'goals') {
      game.stop(); state.screen = name; state.looking = state.animal; state.dive = chosenDive(extras, state.animal);
      if (location.hash.startsWith('#run=')) history.replaceState(null, '', location.pathname + location.search);
      measure(); game.resize(H, state.map); applyLayout();
    }
    if (name === 'map' && id) { state.map = id; keep(KEY.map, state.style, id); state.screen = 'menu'; measure(); game.resize(H, id); applyLayout(); }
    if (name === 'half' && id) { openHalf(id === 'arcade' ? 'arcade' : 'swim'); state.dive = chosenDive(extras, state.animal); state.screen = 'menu'; measure(); game.resize(H, state.map); applyLayout(); }
    if (name === 'upgrades') { game.stop(); state.screen = 'upgrades'; state.looking = id ?? state.looking; if (!unlocked(state.looking)) state.looking = state.animal; measure(); game.resize(H, state.map); applyLayout(); }
    if (name === 'buy' || name === 'refund') {
      const who = state.looking;
      const level = levelNow(who);
      const build = buildNow(who);
      const next = name === 'refund' ? noBuild(state.style) : buy(state.style, build, level, Number(id));
      if (next !== build) { keepBuild(upgrades, state.style, who, next); if (name === 'buy') sound.play('level'); }
    }
    if (name === 'difficulty' && id) { state.difficulty = id; keep(KEY.difficulty, state.style, id); }
    if (name === 'look' && id) { state.looking = id; state.dive = chosenDive(extras, id); if (unlocked(id)) { state.animal = id; keep(KEY.animal, state.style, id); } }
    render();
  };

  /**
   * Fingers, keys and mouse buttons now holding a side, oldest first. In Swim the newest counts; when it is let
   * go, an older one that is still down takes over again.
   */
  const held = new Map<string, 'up' | 'down'>();
  const press = (by: string, side: 'up' | 'down'): void => { held.delete(by); held.set(by, side); game.tap(side); };
  const letGo = (by: string): void => {
    const side = held.get(by);
    if (!held.delete(by) || !side) return;
    const left = [...held.values()].pop();
    if (left === side) return;
    game.release(side);
    if (left && state.screen === 'play' && now.style === 'swim' && state.started) game.tap(left);
  };
  const letAllGo = (): void => { held.clear(); game.release(); };
  const button = (e: Event): boolean => {
    const target = (e.target as HTMLElement).closest?.('[data-act]') as HTMLElement | null;
    if (target) act(target.dataset.act!, target.dataset.id);
    return target !== null;
  };

  // during a run a touch counts anywhere on the screen, not only on the picture: left half swims up, right half dives
  let mouse = true;
  window.addEventListener('pointerdown', (e) => {
    mouse = e.pointerType === 'mouse';
    if (mouse || state.screen !== 'play') return;           // the other screens scroll, so they wait for a full click
    e.preventDefault();
    if (!button(e)) press(`p${e.pointerId}`, e.clientX < window.innerWidth / 2 ? 'up' : 'down');
  });
  for (const end of ['pointerup', 'pointercancel'] as const) window.addEventListener(end, (e) => letGo(`p${e.pointerId}`));

  // with a mouse the button decides, wherever the pointer is. Mouse events, because pointer events skip a second button.
  window.addEventListener('mousedown', (e) => {
    if (!mouse || state.screen !== 'play') return;
    e.preventDefault();
    window.focus();
    if (e.button === 0 && button(e)) return;
    if (e.button === 0 || e.button === 2) press(`m${e.button}`, e.button === 0 ? 'up' : 'down');
  });
  window.addEventListener('mouseup', (e) => letGo(`m${e.button}`));
  window.addEventListener('mousemove', (e) => { if (held.has('m0') && !(e.buttons & 1)) letGo('m0'); if (held.has('m2') && !(e.buttons & 2)) letGo('m2'); });      // let go outside the window
  window.addEventListener('contextmenu', (e) => { if (playing()) e.preventDefault(); });
  window.addEventListener('blur', letAllGo);

  const KEYS: Record<string, 'up' | 'down'> = { ArrowLeft: 'up', ArrowUp: 'up', a: 'up', w: 'up', ' ': 'up', ArrowRight: 'down', ArrowDown: 'down', d: 'down', s: 'down' };
  const keyOf = (e: KeyboardEvent): string => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keyup', (e) => letGo(`k${keyOf(e)}`));

  stage.addEventListener('click', (e) => {
    if (state.screen === 'play') return;
    const target = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (target) act(target.dataset.act!, target.dataset.id);
  });

  // touch screens count a tap as permission for sound only when the finger lifts
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, () => sound.wake(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    sound.sleep();
    if (state.screen === 'play' && state.started && !game.isPaused()) { game.setPaused(true); render(); }      // coming back never costs a life
  });
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  game.shakes = !calm.matches;
  calm.addEventListener('change', () => { game.shakes = !calm.matches; });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') act('sound');
    if (e.key === 'h' || e.key === 'H') game.showHitboxes = !game.showHitboxes;
    if (state.screen === 'play') {
      const side = KEYS[keyOf(e)];
      if (side && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (!e.repeat) press(`k${keyOf(e)}`, side); return; }
      if (['p', 'P', 'Escape'].includes(e.key)) act('pause');
    } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('button')) {
      e.preventDefault();
      if (state.screen === 'over') act('again'); else if (state.screen === 'menu') act('play'); else if (state.screen === 'home') act('half', state.style);
    }
  });

  const openLink = (): void => { state.sent = fromLink(); if (state.sent) { game.stop(); state.screen = 'sent'; measure(); game.resize(H, state.map); applyLayout(); render(); } };
  window.addEventListener('hashchange', openLink);
  openLink();
  render();
  document.body.dataset.ready = '1';
}
