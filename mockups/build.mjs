// Generates the static mockup pages into dist/. Each library renders the same three
// screens (menu, animal select, game over) with its own components.
import { mkdirSync, writeFileSync } from 'node:fs';

const NM = '../node_modules';
const font = (name, weights) =>
  weights.map((w) => `<link rel="stylesheet" href="${NM}/@fontsource/${name}/${w}.css">`).join('\n');

const ANIMALS = [
  { id: 'seal', name: 'Harbor Seal', blurb: 'Balanced and friendly', level: 'Medium', stats: [100, 100, 100], locked: null },
  { id: 'otter', name: 'River Otter', blurb: 'Light and nimble', level: 'Hard', stats: [65, 65, 130], locked: 500 },
  { id: 'sealion', name: 'Sea Lion', blurb: 'Heavy and powerful', level: 'Easy', stats: [135, 135, 75], locked: 1000 },
];
const STAT_NAMES = ['Weight', 'Power', 'Agility'];
const RUN = { score: 37, best: 52, nextUnlock: 'River Otter', nextAt: 500 };

const PALETTES = {
  seal: { body: '#8a94a6', belly: '#d9dee8' },
  otter: { body: '#9a6a43', belly: '#e6cfa8' },
  sealion: { body: '#6b4a34', belly: '#b98d5e' },
};

function seal(id, { stroke = 'none', strokeWidth = 0, eye = '#1d2433', size = 120 } = {}) {
  const p = PALETTES[id];
  const s = `stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"`;
  const ear = id === 'sealion' ? `<path d="M86 17l7-6 1 9z" fill="${p.body}" ${s}/>` : '';
  return `<svg viewBox="0 0 130 76" width="${size}" role="img" aria-label="${id}">
    <path d="M22 40L4 26l2 18-4 16z" fill="${p.body}" ${s}/>
    <ellipse cx="58" cy="44" rx="42" ry="24" fill="${p.body}" ${s}/>
    <ellipse cx="56" cy="53" rx="28" ry="12" fill="${p.belly}"/>
    ${ear}
    <circle cx="98" cy="32" r="21" fill="${p.body}" ${s}/>
    <ellipse cx="60" cy="66" rx="14" ry="6" fill="${p.body}" ${s} transform="rotate(-14 60 66)"/>
    <circle cx="104" cy="27" r="4.6" fill="${eye}"/><circle cx="105.6" cy="25.4" r="1.5" fill="#fff"/>
    <ellipse cx="117" cy="35" rx="3.4" ry="2.6" fill="${eye}"/>
    <path d="M112 40l12 3M112 42l10 7" stroke="${eye}" stroke-width="1.2" stroke-linecap="round" fill="none"/>
  </svg>`;
}

const PIXELS = [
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
];
function pixelSeal(id, size = 128) {
  const p = PALETTES[id];
  const fill = { b: p.body, w: p.belly, k: '#111', e: '#fff' };
  const rects = PIXELS.flatMap((row, y) =>
    [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fill[c]}"/>`))
  ).join('');
  return `<svg viewBox="0 0 16 10" width="${size}" shape-rendering="crispEdges" role="img" aria-label="${id}">${rects}</svg>`;
}

const ICONS = {
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
  paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3.2 0-5.5 2.6-5.5 4.8 0 1.6 1.4 2.4 2.9 2 1.7-.5 3.500-.5 5.200 0 1.500.4 2.900-.4 2.900-2 0-2.200-2.300-4.800-5.500-4.800z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  lock: '<rect x="5.500" y="11" width="13" height="9" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2.300-5.200"/><path d="M19 4.500v4.500h-4.500"/>',
  home: '<path d="M4.500 11.500L12 5l7.500 6.500V19.500h-5v-5h-5v5h-5z"/>',
  star: '<path d="M12 4l2.400 5 5.400.700-4 3.800 1 5.400L12 16.300 7.200 18.900l1-5.400-4-3.800 5.400-.700z"/>',
};
const icon = (name, size = 20) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const BASE_CSS = `
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0}
  .phone{width:390px;height:844px;position:relative;overflow:hidden;display:flex;flex-direction:column}
  .vbox{display:flex;flex-direction:column}
  .hbox{display:flex;align-items:center}
  .grow{flex:1}
  .center{align-items:center;text-align:center}
  button{cursor:pointer}
`;

function page(lib, screen, { head, bodyAttrs = '', css, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FlappySeal ${lib} ${screen}</title>
${head}
<style>${BASE_CSS}${css}</style>
</head>
<body ${bodyAttrs}>
${body}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// daisyUI: soft and rounded
// ---------------------------------------------------------------------------
const daisy = {
  head: `<link rel="stylesheet" href="${NM}/daisyui/daisyui.css">
<link rel="stylesheet" href="${NM}/daisyui/themes.css">
${font('fredoka', [400, 500, 600, 700])}`,
  bodyAttrs: 'data-theme="cupcake"',
  css: `
  body{font-family:'Fredoka',sans-serif}
  .phone{background:var(--color-base-200);padding:28px 22px 24px;gap:16px}
  .bubble{position:absolute;border-radius:50%;background:var(--color-primary);opacity:.13}
  .phone>*:not(.bubble){position:relative}
  h1{margin:0;font-size:46px;font-weight:700;letter-spacing:-.5px;color:var(--color-base-content)}
  h2{margin:0;font-size:28px;font-weight:700}
  .tag{font-size:16px;opacity:.7;margin-top:2px}
  .blob{width:210px;height:150px;border-radius:48% 52% 55% 45%/55% 48% 52% 45%;background:var(--color-base-100);display:grid;place-items:center;margin:6px auto 2px;box-shadow:0 10px 0 rgba(0,0,0,.05)}
  .btn{font-family:inherit;font-weight:600;gap:10px;border-radius:999px}
  .btn-xl2{height:68px;font-size:24px}
  .btn-md2{height:54px;font-size:19px}
  .stack{display:flex;flex-direction:column;gap:11px}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:11px}
  .card{border-radius:26px}
  .animal{display:grid;grid-template-columns:96px 1fr;gap:12px;align-items:center;padding:12px 16px}
  .animal.sel{outline:4px solid var(--color-primary);outline-offset:-4px}
  .animal.off .art{opacity:.35}
  .animal .name{font-size:20px;font-weight:600;line-height:1.1}
  .animal .blurb{font-size:14px;opacity:.7}
  .stats3{display:grid;grid-template-columns:62px 1fr 34px;gap:7px 10px;align-items:center;font-size:15px;padding:14px 18px}
  .stats3 b{text-align:right;font-weight:600}
  .big{font-size:84px;font-weight:700;line-height:1}
  .muted{opacity:.7}
  `,
  menu() {
    return `<div class="phone">
  <div class="bubble" style="width:180px;height:180px;left:-60px;top:90px"></div>
  <div class="bubble" style="width:90px;height:90px;right:26px;top:250px"></div>
  <div class="bubble" style="width:260px;height:260px;right:-110px;bottom:-70px"></div>
  <div class="vbox center" style="margin-top:26px">
    <h1>FlappySeal</h1>
    <div class="tag">Master the depths</div>
  </div>
  <div class="blob">${seal('seal', { size: 150 })}</div>
  <div class="hbox" style="justify-content:center;gap:8px">
    <span class="badge badge-secondary badge-lg">Harbor Seal</span>
    <span class="badge badge-outline badge-lg">Best 52</span>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="btn btn-primary btn-xl2">${icon('play', 26)} Quick Play</button>
    <button class="btn btn-secondary btn-md2">${icon('grid')} Play Modes</button>
    <button class="btn btn-accent btn-md2">${icon('paw')} Choose Animal</button>
    <div class="pair">
      <button class="btn btn-md2">${icon('trophy')} Awards</button>
      <button class="btn btn-md2">${icon('gear')} Settings</button>
    </div>
  </div>
</div>`;
  },
  select() {
    const level = { Easy: 'badge-success', Medium: 'badge-warning', Hard: 'badge-error' };
    const cards = ANIMALS.map((a, i) => `
    <div class="card bg-base-100 animal ${i === 0 ? 'sel' : ''} ${a.locked ? 'off' : ''}">
      <div class="art">${seal(a.id, { size: 96 })}</div>
      <div class="vbox" style="gap:5px">
        <div class="name">${a.name}</div>
        <div class="blurb">${a.blurb}</div>
        <div class="hbox" style="gap:6px">
          <span class="badge ${level[a.level]} badge-sm">${a.level}</span>
          ${a.locked ? `<span class="badge badge-ghost badge-sm" style="gap:4px">${icon('lock', 12)} Score ${a.locked}</span>` : ''}
        </div>
      </div>
    </div>`).join('');
    const bars = ANIMALS[0].stats.map((v, i) =>
      `<span>${STAT_NAMES[i]}</span><progress class="progress progress-primary" value="${v}" max="200"></progress><b>${v}</b>`).join('');
    return `<div class="phone">
  <div class="bubble" style="width:220px;height:220px;right:-90px;top:-60px"></div>
  <div class="hbox" style="gap:10px">
    <button class="btn btn-circle" aria-label="Back">${icon('back')}</button>
    <h2>Choose your animal</h2>
  </div>
  <div class="stack">${cards}</div>
  <div class="card bg-base-100 stats3">${bars}</div>
  <div class="grow"></div>
  <button class="btn btn-primary btn-xl2">${icon('play', 26)} Play as Harbor Seal</button>
</div>`;
  },
  over() {
    return `<div class="phone">
  <div class="bubble" style="width:240px;height:240px;left:-90px;top:-70px"></div>
  <div class="bubble" style="width:120px;height:120px;right:-30px;top:330px"></div>
  <div class="vbox center" style="margin-top:34px;gap:2px">
    <h2>Nice swim!</h2>
    <div class="tag">Endless mode</div>
  </div>
  <div class="blob" style="width:170px;height:120px">${seal('seal', { size: 118 })}</div>
  <div class="card bg-base-100 vbox center" style="padding:20px 18px 18px;gap:4px">
    <div class="muted">Score</div>
    <div class="big">${RUN.score}</div>
    <div class="hbox" style="gap:8px;margin-top:6px">
      <span class="badge badge-outline badge-lg">Best ${RUN.best}</span>
      <span class="badge badge-secondary badge-lg">${RUN.best - RUN.score} to beat it</span>
    </div>
  </div>
  <div class="card bg-base-100 vbox" style="padding:14px 18px;gap:8px">
    <div class="hbox" style="justify-content:space-between;font-size:15px">
      <span class="hbox" style="gap:6px">${icon('lock', 15)} ${RUN.nextUnlock}</span><span class="muted">${RUN.best} / ${RUN.nextAt}</span>
    </div>
    <progress class="progress progress-accent" value="${RUN.best}" max="${RUN.nextAt}"></progress>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="btn btn-primary btn-xl2">${icon('retry', 26)} Play Again</button>
    <div class="pair">
      <button class="btn btn-md2">${icon('paw')} Animals</button>
      <button class="btn btn-md2">${icon('home')} Menu</button>
    </div>
  </div>
</div>`;
  },
};

// ---------------------------------------------------------------------------
// PaperCSS: hand-drawn
// ---------------------------------------------------------------------------
const INK = '#41403e';
const paper = {
  head: `<link rel="stylesheet" href="${NM}/papercss/dist/paper.css">
${font('neucha', ['index'])}
${font('patrick-hand-sc', ['index'])}`,
  css: `
  html{font-size:18px}
  body{background:#f6efe0}
  .phone{background:#fbf6ea;padding:26px 22px 22px;gap:14px;
    background-image:repeating-linear-gradient(0deg,transparent 0 33px,rgba(65,64,62,.07) 33px 34px)}
  h1{margin:0;font-size:3.100rem;line-height:1}
  h2{margin:0;font-size:1.900rem;line-height:1.1}
  h4{margin:0}
  p{margin:0}
  .stack{display:flex;flex-direction:column;gap:11px}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:11px}
  button{margin:0;display:flex;align-items:center;justify-content:center;gap:9px;font-size:1.150rem}
  button.btn-large{font-size:1.500rem;padding:.850rem}
  .sheet{background:#fff;padding:14px 16px}
  .tilt-l{transform:rotate(-1.200deg)} .tilt-r{transform:rotate(1deg)}
  .animal{display:grid;grid-template-columns:92px 1fr;gap:12px;align-items:center}
  .animal.off .art{opacity:.3}
  .animal .name{font-size:1.250rem;line-height:1.1}
  .small{font-size:.850rem;color:#868482}
  .stats3{display:grid;grid-template-columns:64px 1fr 30px;gap:8px 10px;align-items:center}
  .progress{margin:0;height:1.100rem}
  .big{font-size:5rem;line-height:1;font-family:'Patrick Hand SC',sans-serif}
  .tape{position:absolute;top:-11px;left:50%;width:84px;height:22px;margin-left:-42px;background:rgba(240,203,102,.75);transform:rotate(-3deg)}
  .badge{font-size:.800rem}
  `,
  menu() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:26px;gap:4px">
    <h1>FlappySeal</h1>
    <p class="small" style="font-size:1rem">Master the depths</p>
  </div>
  <div class="sheet border border-3 shadow tilt-l vbox center" style="position:relative;margin:10px 44px 0;gap:4px">
    <div class="tape"></div>
    ${seal('seal', { stroke: INK, strokeWidth: 2.4, size: 170 })}
    <p>Harbor Seal <span class="badge secondary">Best 52</span></p>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="btn-large btn-block btn-secondary">${icon('play', 24)} Quick Play</button>
    <button class="btn-block btn-success">${icon('grid')} Play Modes</button>
    <button class="btn-block btn-warning">${icon('paw')} Choose Animal</button>
    <div class="pair">
      <button class="btn-block">${icon('trophy')} Awards</button>
      <button class="btn-block">${icon('gear')} Settings</button>
    </div>
  </div>
</div>`;
  },
  select() {
    const level = { Easy: 'success', Medium: 'warning', Hard: 'danger' };
    const cards = ANIMALS.map((a, i) => `
    <div class="sheet border ${i === 0 ? 'border-4 border-secondary shadow' : 'border-2 border-dashed'} animal ${a.locked ? 'off' : ''}">
      <div class="art">${seal(a.id, { stroke: INK, strokeWidth: 2.4, size: 92 })}</div>
      <div class="vbox" style="gap:3px">
        <div class="name">${a.name}</div>
        <div class="small">${a.blurb}</div>
        <div class="hbox" style="gap:6px">
          <span class="badge ${level[a.level]}">${a.level}</span>
          ${a.locked ? `<span class="small hbox" style="gap:4px">${icon('lock', 13)} Score ${a.locked}</span>` : ''}
        </div>
      </div>
    </div>`).join('');
    const bars = ANIMALS[0].stats.map((v, i) =>
      `<span>${STAT_NAMES[i]}</span><div class="progress"><div class="bar secondary" style="width:${v / 2}%"></div></div><span>${v}</span>`).join('');
    return `<div class="phone">
  <div class="hbox" style="gap:12px">
    <button aria-label="Back" style="padding:.400rem .600rem">${icon('back')}</button>
    <h2>Choose your animal</h2>
  </div>
  <div class="stack">${cards}</div>
  <div class="sheet border border-2 stats3 tilt-r">${bars}</div>
  <div class="grow"></div>
  <button class="btn-large btn-block btn-secondary">${icon('play', 24)} Play as Harbor Seal</button>
</div>`;
  },
  over() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:30px;gap:2px">
    <h2>Nice swim!</h2>
    <p class="small" style="font-size:1rem">Endless mode</p>
  </div>
  <div class="sheet border border-3 shadow tilt-r vbox center" style="position:relative;margin:14px 26px 0;gap:2px;padding-top:20px">
    <div class="tape"></div>
    ${seal('seal', { stroke: INK, strokeWidth: 2.4, size: 110 })}
    <p class="small">Score</p>
    <div class="big">${RUN.score}</div>
    <p>Best ${RUN.best} <span class="badge warning">${RUN.best - RUN.score} to beat it</span></p>
  </div>
  <div class="sheet border border-2 border-dashed vbox" style="gap:8px;margin-top:8px">
    <div class="hbox" style="justify-content:space-between">
      <span class="hbox" style="gap:6px">${icon('lock', 16)} ${RUN.nextUnlock}</span><span class="small">${RUN.best} / ${RUN.nextAt}</span>
    </div>
    <div class="progress"><div class="bar striped success" style="width:${(RUN.best / RUN.nextAt) * 100}%"></div></div>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="btn-large btn-block btn-secondary">${icon('retry', 24)} Play Again</button>
    <div class="pair">
      <button class="btn-block">${icon('paw')} Animals</button>
      <button class="btn-block">${icon('home')} Menu</button>
    </div>
  </div>
</div>`;
  },
};

// ---------------------------------------------------------------------------
// NES.css: retro pixel
// ---------------------------------------------------------------------------
const nes = {
  head: `<link rel="stylesheet" href="${NM}/nes.css/css/nes.min.css">
${font('press-start-2p', ['index'])}`,
  css: `
  html,body{font-family:'Press Start 2P',monospace;font-size:12px;background:#0b1026;color:#fff}
  .phone{background:#101a3a;padding:26px 20px 22px;gap:16px;
    background-image:radial-gradient(#2b3a78 1.500px,transparent 1.500px);background-size:26px 26px}
  h1{margin:0;font-size:30px;line-height:1.3;color:#fff;text-shadow:4px 4px 0 #209cee}
  h2{margin:0;font-size:16px;line-height:1.5}
  p{margin:0}
  .stack{display:flex;flex-direction:column;gap:16px;padding:0 4px}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .nes-btn{margin:0;font-size:12px;padding:12px 6px}
  .nes-btn.lg{font-size:16px;padding:18px 6px}
  .nes-container{margin:0 4px}
  .nes-container.is-dark{background:#0b1026}
  .nes-container.with-title>.title{background:#0b1026;font-size:11px}
  .animal{display:grid;grid-template-columns:84px 1fr;gap:12px;align-items:center;padding:12px}
  .animal.off .art{opacity:.5}
  .animal .name{font-size:12px;line-height:1.5}
  .small{font-size:9px;line-height:1.6;color:#aab4e0}
  .stats3{display:grid;grid-template-columns:70px 1fr 34px;gap:10px;align-items:center;font-size:10px}
  .nes-progress{height:22px;margin:0}
  .big{font-size:64px;line-height:1.1;color:#f7d51d;text-shadow:5px 5px 0 #e76e55}
  .blink{color:#f7d51d}
  `,
  menu() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:30px;gap:12px">
    <h1>FLAPPY<br>SEAL</h1>
    <p class="small">MASTER THE DEPTHS</p>
  </div>
  <div class="vbox center" style="margin:18px 0 0;gap:14px">
    ${pixelSeal('seal', 176)}
    <p class="blink">HI-SCORE 0052</p>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="nes-btn is-primary lg">QUICK PLAY</button>
    <button class="nes-btn is-success">PLAY MODES</button>
    <button class="nes-btn is-warning">CHOOSE ANIMAL</button>
    <div class="pair">
      <button class="nes-btn">AWARDS</button>
      <button class="nes-btn">SETTINGS</button>
    </div>
  </div>
</div>`;
  },
  select() {
    const level = { Easy: 'is-success', Medium: 'is-warning', Hard: 'is-error' };
    const cards = ANIMALS.map((a, i) => `
    <div class="nes-container is-dark ${i === 0 ? 'is-rounded' : ''} animal ${a.locked ? 'off' : ''}" ${i === 0 ? 'style="border-image-source:none;border:4px solid #f7d51d"' : ''}>
      <div class="art">${pixelSeal(a.id, 84)}</div>
      <div class="vbox" style="gap:6px">
        <div class="name">${a.name.toUpperCase()}</div>
        <div class="small">${a.blurb}</div>
        <div class="hbox" style="gap:8px">
          <span class="nes-text ${level[a.level]}" style="font-size:9px">${a.level.toUpperCase()}</span>
          ${a.locked ? `<span class="small">LOCKED ${a.locked}</span>` : ''}
        </div>
      </div>
    </div>`).join('');
    const kinds = ['is-primary', 'is-success', 'is-warning'];
    const bars = ANIMALS[0].stats.map((v, i) =>
      `<span>${STAT_NAMES[i].toUpperCase()}</span><progress class="nes-progress ${kinds[i]}" value="${v}" max="200"></progress><span>${v}</span>`).join('');
    return `<div class="phone">
  <div class="hbox" style="gap:14px;padding:0 4px">
    <button class="nes-btn" aria-label="Back" style="padding:8px 10px">&lt;</button>
    <h2>CHOOSE<br>YOUR ANIMAL</h2>
  </div>
  <div class="vbox" style="gap:14px">${cards}</div>
  <div class="nes-container is-dark with-title"><p class="title">STATS</p><div class="stats3">${bars}</div></div>
  <div class="grow"></div>
  <div class="stack"><button class="nes-btn is-primary lg">PLAY</button></div>
</div>`;
  },
  over() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:34px;gap:12px">
    <h1 style="text-shadow:4px 4px 0 #e76e55">GAME<br>OVER</h1>
    <p class="small">ENDLESS MODE</p>
  </div>
  <div class="nes-container is-dark is-rounded vbox center" style="gap:12px;padding:22px 12px">
    <p class="small">SCORE</p>
    <div class="big">${String(RUN.score).padStart(4, '0')}</div>
    <p>HI-SCORE ${String(RUN.best).padStart(4, '0')}</p>
    <p class="small">${RUN.best - RUN.score} MORE TO BEAT IT</p>
  </div>
  <div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
    <div class="vbox" style="gap:10px">
      <div class="hbox" style="justify-content:space-between;font-size:10px"><span>${RUN.nextUnlock.toUpperCase()}</span><span class="small">${RUN.best}/${RUN.nextAt}</span></div>
      <progress class="nes-progress is-warning" value="${RUN.best}" max="${RUN.nextAt}"></progress>
    </div>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="nes-btn is-primary lg">PLAY AGAIN</button>
    <div class="pair">
      <button class="nes-btn">ANIMALS</button>
      <button class="nes-btn">MENU</button>
    </div>
  </div>
</div>`;
  },
};

// ---------------------------------------------------------------------------
// augmented-ui: neon sci-fi
// ---------------------------------------------------------------------------
const aug = {
  head: `<link rel="stylesheet" href="${NM}/augmented-ui/augmented-ui.min.css">
${font('orbitron', [500, 700, 900])}
${font('rajdhani', [500, 600, 700])}`,
  css: `
  :root{--cy:#22e6ff;--mg:#ff3ddc;--lm:#b6ff3d;--ink:#031019}
  body{font-family:'Rajdhani',sans-serif;font-size:17px;font-weight:500;background:#01060b;color:#d6f6ff}
  .phone{padding:28px 22px 24px;gap:15px;
    background:
      linear-gradient(rgba(34,230,255,.07) 1px,transparent 1px) 0 0/100% 34px,
      linear-gradient(90deg,rgba(34,230,255,.07) 1px,transparent 1px) 0 0/34px 100%,
      radial-gradient(120% 60% at 50% 0%,#06304a 0%,#020b14 62%)}
  h1{margin:0;font-family:'Orbitron',sans-serif;font-weight:900;font-size:36px;letter-spacing:3px;color:#fff;text-shadow:0 0 14px var(--cy),0 0 2px var(--cy)}
  h2{margin:0;font-family:'Orbitron',sans-serif;font-weight:700;font-size:20px;letter-spacing:2px;color:#fff}
  .label{font-family:'Orbitron',sans-serif;font-size:11px;letter-spacing:3px;color:var(--cy);text-transform:uppercase}
  .stack{display:flex;flex-direction:column;gap:12px}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .abtn{font-family:'Orbitron',sans-serif;font-weight:700;letter-spacing:2px;text-transform:uppercase;font-size:14px;height:54px;border:0;color:var(--c,var(--cy));
    display:flex;align-items:center;justify-content:center;gap:10px;background:transparent;
    --aug-border-all:2px;--aug-border-bg:var(--c,var(--cy));--aug-inlay-all:0px;--aug-inlay-bg:rgba(34,230,255,.08);--aug-tl:12px;--aug-br:12px}
  .abtn.solid{color:var(--ink);--aug-inlay-bg:var(--c,var(--cy));height:68px;font-size:19px;filter:drop-shadow(0 0 12px rgba(34,230,255,.55))}
  .panel{padding:16px 18px;--aug-border-all:1.500px;--aug-border-bg:var(--c,var(--cy));--aug-inlay-all:0px;--aug-inlay-bg:rgba(3,22,34,.86);--aug-tl:16px;--aug-br:16px;--aug-tr:8px;--aug-bl:8px}
  .animal{display:grid;grid-template-columns:92px 1fr;gap:12px;align-items:center;padding:12px 16px}
  .animal.off{--c:#3d6475;color:#6f95a4}
  .animal.off .art{opacity:.3}
  .animal.sel{--c:var(--lm);--aug-border-all:2.500px}
  .animal .name{font-family:'Orbitron',sans-serif;font-weight:700;font-size:15px;letter-spacing:1.500px;color:#fff}
  .small{font-size:15px;color:#8fc3d3}
  .chip{font-family:'Orbitron',sans-serif;font-size:10px;letter-spacing:2px;padding:3px 8px;border:1px solid currentColor;text-transform:uppercase}
  .stats3{display:grid;grid-template-columns:70px 1fr 34px;gap:10px;align-items:center}
  .meter{height:10px;background:rgba(34,230,255,.12);position:relative}
  .meter>i{position:absolute;inset:0 auto 0 0;background:var(--c,var(--cy));box-shadow:0 0 10px var(--c,var(--cy))}
  .big{font-family:'Orbitron',sans-serif;font-weight:900;font-size:88px;line-height:1;color:#fff;text-shadow:0 0 22px var(--mg),0 0 3px var(--mg)}
  .glow{filter:drop-shadow(0 0 14px rgba(34,230,255,.6))}
  `,
  menu() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:30px;gap:8px">
    <div class="label">Deep sector 07</div>
    <h1>FLAPPYSEAL</h1>
    <div class="small">Master the depths</div>
  </div>
  <div class="panel vbox center" data-augmented-ui="tl-clip tr-clip br-clip bl-clip both" style="margin:8px 34px 0;gap:8px">
    <div class="glow">${seal('seal', { stroke: '#22e6ff', strokeWidth: 1.6, size: 160 })}</div>
    <div class="hbox" style="gap:10px"><span class="chip" style="color:var(--lm)">Harbor Seal</span><span class="chip" style="color:var(--mg)">Best 52</span></div>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="abtn solid" data-augmented-ui="tl-clip br-clip both">${icon('play', 24)} Quick Play</button>
    <button class="abtn" data-augmented-ui="tl-clip br-clip both">${icon('grid')} Play Modes</button>
    <button class="abtn" style="--c:var(--lm)" data-augmented-ui="tl-clip br-clip both">${icon('paw')} Choose Animal</button>
    <div class="pair">
      <button class="abtn" style="--c:#7fb6c8" data-augmented-ui="tl-clip br-clip both">${icon('trophy')} Awards</button>
      <button class="abtn" style="--c:#7fb6c8" data-augmented-ui="tl-clip br-clip both">${icon('gear')} Settings</button>
    </div>
  </div>
</div>`;
  },
  select() {
    const level = { Easy: 'var(--lm)', Medium: '#ffc93d', Hard: 'var(--mg)' };
    const cards = ANIMALS.map((a, i) => `
    <div class="panel animal ${i === 0 ? 'sel' : ''} ${a.locked ? 'off' : ''}" data-augmented-ui="tl-clip br-clip both">
      <div class="art">${seal(a.id, { stroke: '#22e6ff', strokeWidth: 1.6, size: 92 })}</div>
      <div class="vbox" style="gap:5px">
        <div class="name">${a.name}</div>
        <div class="small">${a.blurb}</div>
        <div class="hbox" style="gap:8px">
          <span class="chip" style="color:${level[a.level]}">${a.level}</span>
          ${a.locked ? `<span class="hbox small" style="gap:4px">${icon('lock', 14)} Score ${a.locked}</span>` : ''}
        </div>
      </div>
    </div>`).join('');
    const cols = ['var(--cy)', 'var(--mg)', 'var(--lm)'];
    const bars = ANIMALS[0].stats.map((v, i) =>
      `<span class="label" style="letter-spacing:1.500px">${STAT_NAMES[i]}</span><div class="meter" style="--c:${cols[i]}"><i style="width:${v / 2}%"></i></div><span>${v}</span>`).join('');
    return `<div class="phone">
  <div class="hbox" style="gap:12px">
    <button class="abtn" aria-label="Back" style="width:48px;height:44px" data-augmented-ui="tl-clip br-clip both">${icon('back')}</button>
    <h2>Choose your animal</h2>
  </div>
  <div class="stack">${cards}</div>
  <div class="panel stats3" data-augmented-ui="tl-clip tr-clip br-clip bl-clip both">${bars}</div>
  <div class="grow"></div>
  <button class="abtn solid" data-augmented-ui="tl-clip br-clip both">${icon('play', 24)} Deploy Harbor Seal</button>
</div>`;
  },
  over() {
    return `<div class="phone">
  <div class="vbox center" style="margin-top:34px;gap:8px">
    <div class="label" style="color:var(--mg)">Signal lost</div>
    <h1 style="text-shadow:0 0 14px var(--mg),0 0 2px var(--mg)">RUN OVER</h1>
    <div class="small">Endless mode</div>
  </div>
  <div class="panel vbox center" style="--c:var(--mg);gap:6px;padding:22px 18px" data-augmented-ui="tl-clip tr-clip br-clip bl-clip both">
    <div class="label" style="color:var(--mg)">Score</div>
    <div class="big">${RUN.score}</div>
    <div class="hbox" style="gap:10px;margin-top:6px"><span class="chip" style="color:var(--cy)">Best ${RUN.best}</span><span class="chip" style="color:var(--lm)">${RUN.best - RUN.score} to beat it</span></div>
  </div>
  <div class="panel vbox" style="gap:10px" data-augmented-ui="tl-clip br-clip both">
    <div class="hbox" style="justify-content:space-between">
      <span class="hbox" style="gap:8px">${icon('lock', 16)} ${RUN.nextUnlock}</span><span class="small">${RUN.best} / ${RUN.nextAt}</span>
    </div>
    <div class="meter" style="--c:var(--lm)"><i style="width:${(RUN.best / RUN.nextAt) * 100}%"></i></div>
  </div>
  <div class="grow"></div>
  <div class="stack">
    <button class="abtn solid" data-augmented-ui="tl-clip br-clip both">${icon('retry', 24)} Run Again</button>
    <div class="pair">
      <button class="abtn" style="--c:var(--lm)" data-augmented-ui="tl-clip br-clip both">${icon('paw')} Animals</button>
      <button class="abtn" style="--c:#7fb6c8" data-augmented-ui="tl-clip br-clip both">${icon('home')} Menu</button>
    </div>
  </div>
</div>`;
  },
};

const LIBS = { daisyui: daisy, papercss: paper, nescss: nes, augmented: aug };
const SCREENS = { menu: 'menu', select: 'select', gameover: 'over' };

mkdirSync('dist', { recursive: true });
for (const [lib, def] of Object.entries(LIBS)) {
  for (const [screen, fn] of Object.entries(SCREENS)) {
    writeFileSync(`dist/${lib}-${screen}.html`, page(lib, screen, { ...def, body: def[fn]() }));
  }
}
console.log(`Wrote ${Object.keys(LIBS).length * Object.keys(SCREENS).length} pages to dist/`);
