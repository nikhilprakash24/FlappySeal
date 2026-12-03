// Generates static mockup pages into dist/: six CSS libraries, each rendering the same
// six landscape phone screens with its own components. Card art comes from assets/
// (not checked in), cropped from the concept sheets.
import { mkdirSync, writeFileSync } from 'node:fs';

const NM = '../node_modules';
const ART = '../assets/cards';
const font = (name, files) =>
  files.map((f) => `<link rel="stylesheet" href="${NM}/@fontsource/${name}/${f}.css">`).join('\n');

const CHARS = [
  { id: 'seal', name: 'Seal', tag: 'Balanced & Reliable', tone: 'blue' },
  { id: 'sealion', name: 'Sea Lion', tag: 'Power & Reach', tone: 'gold' },
  { id: 'otter', name: 'Otter', tag: 'Agile & Tricky', tone: 'purple' },
];
const STATS = [
  ['Flap Power', 96, 'blue'],
  ['Control', 92, 'cyan'],
  ['Glide', 88, 'green'],
  ['Stamina', 90, 'gold'],
  ['Luck', 85, 'purple'],
];
const EDITIONS = [
  ['base', 'Base', 'silver', true],
  ['uncommon', 'Uncommon', 'green', true],
  ['rare', 'Rare', 'blue', true],
  ['epic', 'Epic', 'purple', true],
  ['legendary', 'Legendary', 'gold', true],
  ['diamond', 'Diamond', 'cyan', true],
  ['blackdiamond', 'Black Diamond', 'purple', false],
  ['siga', 'Signature A', 'gold', false],
  ['sigb', 'Signature B', 'red', false],
  ['sigc', 'Signature C', 'blue', false],
];
const RUN = { score: 37, best: 52, coins: 120, nextUnlock: 'Otter', nextAt: 500 };
const MODES = ['Endless', 'Time Trial', 'Challenge', 'Zen'];

const ICONS = {
  play: '<path d="M7 4.500v15l12-7.500z"/>',
  home: '<path d="M4.500 11.500L12 5l7.500 6.500V19.500h-5v-5h-5v5h-5z"/>',
  paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.500" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3.200 0-5.500 2.600-5.500 4.800 0 1.600 1.400 2.400 2.900 2 1.700-.500 3.500-.500 5.200 0 1.500.400 2.900-.400 2.900-2 0-2.200-2.300-4.800-5.500-4.800z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7M10 17h4"/>',
  cart: '<path d="M4 5h2.500l2 10h9l1.500-7H7.500"/><circle cx="9.500" cy="18.500" r="1.300"/><circle cx="16.500" cy="18.500" r="1.300"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  lock: '<rect x="5.500" y="11" width="13" height="9" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2.300-5.200"/><path d="M19 4.500v4.500h-4.500"/>',
  pause: '<path d="M8.500 5v14M15.500 5v14"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.500 10h4a1.500 1.500 0 0 1 0 3h-3"/>',
  gem: '<path d="M7 4.500h10l3.500 5L12 20 3.500 9.500z"/><path d="M3.500 9.500h17M9.500 4.500l-1 5L12 20l3.500-10.500-1-5"/>',
  shield: '<path d="M12 3.500l7 2.500v5.500c0 4.200-3 7.300-7 9-4-1.700-7-4.800-7-9V6z"/>',
  magnet: '<path d="M6 4.500v8a6 6 0 0 0 12 0v-8h-4v8a2 2 0 0 1-4 0v-8z"/><path d="M6 8h4M14 8h4"/>',
  wrench: '<path d="M14.500 6.500a4 4 0 0 0 5 5L11 20a2.100 2.100 0 0 1-3-3z"/><path d="M14.500 6.500l2.500-2.500"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
};
const icon = (name, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${ICONS[name]}</svg>`;

const card = (name, h, extra = '') =>
  `<img class="fs-card" src="${ART}/${name}.png" alt="" style="height:${h}px;${extra}">`;
const stars = (n) => `<span class="fs-stars">${'★'.repeat(n)}<span style="opacity:.3">${'★'.repeat(5 - n)}</span></span>`;
const num = (n) => n.toLocaleString('en-US');

const BASE_CSS = `
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0}
  :root{--t-blue:#2ea8ff;--t-gold:#ffc233;--t-green:#3ddc6a;--t-purple:#b66bff;--t-red:#ff5252;--t-cyan:#5ee7ff;--t-silver:#c9d6e6}
  .fs-screen{width:932px;height:430px;position:relative;overflow:hidden;display:flex;flex-direction:column}
  .fs-top{height:46px;flex:none;display:flex;align-items:center;gap:10px;padding:0 14px}
  .fs-main{flex:1;min-height:0;display:flex;gap:12px;padding:6px 14px 8px}
  .fs-nav{height:52px;flex:none;display:flex;gap:8px;padding:0 14px 8px;align-items:stretch}
  .fs-nav>*{flex:1}
  .fs-v{display:flex;flex-direction:column}
  .fs-h{display:flex;align-items:center}
  .fs-grow{flex:1;min-width:0;min-height:0}
  .fs-card{display:block;border-radius:8px;flex:none}
  .fs-btn{display:flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;cursor:pointer;margin:0}
  .fs-stars{color:var(--t-gold);letter-spacing:1px}
  .fs-dim{opacity:.32;filter:grayscale(.6)}
  .fs-statgrid{display:grid;grid-template-columns:auto 1fr auto;gap:7px 10px;align-items:center}
  .fs-sea{position:absolute;inset:0;background:linear-gradient(180deg,#0b3a66 0%,#07284a 45%,#031326 100%)}
  .fs-sea::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(105deg,transparent 0 90px,rgba(140,210,255,.05) 90px 130px)}
  .fs-pillar{position:absolute;width:64px;background:linear-gradient(90deg,#0d5a6e,#18879a 45%,#0d5a6e);border:2px solid #052a3a;border-radius:10px}
  .fs-player{position:absolute;left:210px;top:168px;width:74px;height:74px;border-radius:50%;object-fit:cover;object-position:60% 30%;border:2px solid rgba(255,255,255,.8);box-shadow:0 0 18px rgba(94,231,255,.7)}
  .fs-hud{position:absolute;inset:0;padding:12px 14px;display:grid;grid-template-rows:auto 1fr auto}
`;

// ---------------------------------------------------------------------------
// The six screens, written once against the library adapter L
// ---------------------------------------------------------------------------
const topBar = (L, { back = false, title = 'FLAPPY SEAL' } = {}) => `
  <div class="fs-top">
    ${back ? L.btn('', { icon: 'back', square: true, label: 'Back' }) : ''}
    <div class="fs-title fs-logo">${title}</div>
    <div class="fs-grow"></div>
    ${L.chip(`${icon('coin', 14)} ${num(412500)}`, 'gold')}
    ${L.chip(`${icon('gem', 14)} ${num(8750)}`, 'cyan')}
    ${L.btn('', { icon: 'gear', square: true, label: 'Settings' })}
  </div>`;

const navBar = (L, active, cta, ctaIcon = 'wrench') => `
  <div class="fs-nav">
    ${[['Play', 'home'], ['Collection', 'paw'], ['Events', 'trophy'], ['Shop', 'cart']]
      .map(([t, i]) => L.btn(t, { icon: i, tone: t === active ? 'primary' : 'default' })).join('')}
    ${L.btn(cta, { icon: ctaIcon, tone: 'gold', style: 'flex:1.3' })}
  </div>`;

const sectionTabs = (L, active) => L.tabs(['Characters', 'Cards', 'Skins', 'Edit'], active);

const SCREENS = {
  home: (L) => `<div class="fs-screen">
  ${topBar(L)}
  <div class="fs-main">
    ${card('char-seal', 268)}
    <div class="fs-v fs-grow" style="gap:9px">
      <div class="fs-h" style="gap:10px">
        <div class="fs-title" style="font-size:var(--fs-xl)">SEAL</div>
        ${L.chip('Lv. 95', 'blue')}
        ${stars(4)}
      </div>
      <div class="fs-sub">Balanced &amp; Reliable</div>
      ${L.tabs(MODES, 'Endless')}
      ${L.panel(`
        <div class="fs-h" style="justify-content:space-between">
          <span class="fs-h" style="gap:6px">${icon('lock', 14)} Next unlock: ${RUN.nextUnlock}</span>
          <span class="fs-sub">${RUN.best} / ${RUN.nextAt}</span>
        </div>
        ${L.bar((RUN.best / RUN.nextAt) * 100, 'purple')}`, { cls: 'fs-v', style: 'gap:7px' })}
      <div class="fs-grow"></div>
    </div>
    <div class="fs-v" style="width:236px;gap:9px">
      ${L.panel(`<div class="fs-label">Best run</div><div class="fs-num">${RUN.best}</div><div class="fs-sub">Endless mode</div>`, { cls: 'fs-v', style: 'align-items:center;gap:2px', tone: 'blue' })}
      <div class="fs-grow"></div>
      ${L.btn('Play', { icon: 'play', tone: 'gold', lg: true })}
    </div>
  </div>
  ${navBar(L, 'Play', 'Customize')}
</div>`,

  characters: (L) => `<div class="fs-screen">
  ${topBar(L, { back: true, title: 'CHARACTER COLLECTION' })}
  <div class="fs-main">
    <div class="fs-v" style="gap:8px">
      ${sectionTabs(L, 'Characters')}
      <div class="fs-h" style="gap:10px">
        ${CHARS.map((c, i) => `<div class="${i === 0 ? 'fs-sel' : ''}" style="border-radius:10px">${card('char-' + c.id, 222)}</div>`).join('')}
      </div>
    </div>
    ${L.panel(`
      <div class="fs-h" style="gap:10px">
        <div class="fs-title" style="font-size:var(--fs-lg)">SEAL</div>
        <div class="fs-grow"></div>
        <span class="fs-sub">Lv. 95 / 100</span>
      </div>
      <div class="fs-h" style="justify-content:space-between"><span class="fs-sub">Balanced &amp; Reliable</span>${stars(4)}</div>
      <div class="fs-statgrid" style="margin-top:4px">
        ${STATS.map(([n, v, t]) => `<span class="fs-label">${n}</span>${L.bar(v, t)}<b class="fs-val">${v}</b>`).join('')}
      </div>`, { cls: 'fs-v fs-grow', style: 'gap:6px' })}
  </div>
  ${navBar(L, 'Collection', 'Select Seal', 'paw')}
</div>`,

  cards: (L) => `<div class="fs-screen">
  ${topBar(L, { back: true, title: 'CARD COLLECTION' })}
  <div class="fs-main">
    <div class="fs-v" style="gap:8px">
      <div class="fs-h" style="gap:10px">
        ${sectionTabs(L, 'Cards')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,auto);gap:6px 9px;justify-content:start">
        ${EDITIONS.map(([id, label, tone, owned], i) => `
        <div class="fs-v" style="align-items:center;gap:2px">
          <div class="${i === 4 ? 'fs-sel' : ''}" style="border-radius:8px;position:relative">
            ${card('seal-' + id, 98, owned ? '' : 'opacity:.32;filter:grayscale(.6)')}
            ${owned ? '' : `<span style="position:absolute;inset:0;display:grid;place-items:center">${icon('lock', 22)}</span>`}
          </div>
          <span class="fs-label fs-tiny" style="color:var(--t-${tone})">${label}</span>
        </div>`).join('')}
      </div>
    </div>
    <div class="fs-v fs-grow" style="gap:9px">
      <div class="fs-h" style="gap:6px;flex-wrap:wrap">
        ${CHARS.map((c, i) => L.chip(c.name, i === 0 ? c.tone : 'silver')).join('')}
      </div>
      ${L.panel(`
        <div class="fs-h" style="justify-content:space-between"><span class="fs-label">Seal editions</span><b class="fs-val">6 / 10</b></div>
        ${L.bar(60, 'blue')}`, { cls: 'fs-v', style: 'gap:7px' })}
      ${L.panel(`
        <div class="fs-label">Selected</div>
        <div class="fs-title" style="font-size:var(--fs-md)">Legendary</div>
        <div class="fs-h" style="gap:8px">${L.chip('Premium frame', 'gold')}${stars(5)}</div>`, { cls: 'fs-v', style: 'gap:6px', tone: 'gold' })}
      <div class="fs-grow"></div>
    </div>
  </div>
  ${navBar(L, 'Collection', 'View Card', 'play')}
</div>`,

  detail: (L) => `<div class="fs-screen">
  ${topBar(L, { back: true, title: 'SEAL · LEGENDARY' })}
  <div class="fs-main">
    <div class="fs-sel" style="border-radius:10px;align-self:flex-start">${card('seal-legendary', 300)}</div>
    <div class="fs-v fs-grow" style="gap:9px">
      ${L.panel(`
        <div class="fs-h" style="gap:10px">
          <div class="fs-title" style="font-size:var(--fs-lg)">Legendary</div>
          ${L.chip('Edition 5 of 10', 'gold')}
          <div class="fs-grow"></div>${stars(5)}
        </div>
        <div class="fs-statgrid">
          ${STATS.slice(0, 3).map(([n, v, t]) => `<span class="fs-label">${n}</span>${L.bar(v, t)}<b class="fs-val">${v}</b>`).join('')}
        </div>`, { cls: 'fs-v', style: 'gap:8px', tone: 'gold' })}
      ${L.panel(`
        <div class="fs-label">Signature overlay (optional)</div>
        <div class="fs-h" style="gap:12px">
          ${[['siga', 'Gold Foil', 'gold'], ['sigb', 'Red Neon', 'red'], ['sigc', 'Ice Holo', 'blue']].map(([id, label, tone]) => `
          <div class="fs-h" style="gap:7px">${card('seal-' + id, 62)}<div class="fs-v" style="gap:3px"><span class="fs-label fs-tiny" style="color:var(--t-${tone})">${label}</span><span class="fs-sub fs-tiny fs-h" style="gap:3px">${icon('lock', 11)} Locked</span></div></div>`).join('')}
        </div>`, { cls: 'fs-v', style: 'gap:7px' })}
      <div class="fs-grow"></div>
      <div class="fs-h" style="gap:9px">
        ${L.btn(`Upgrade ${icon('coin', 14)} ${num(2500)}`, { tone: 'primary', style: 'flex:1' })}
        ${L.btn('Equip Card', { icon: 'paw', tone: 'gold', style: 'flex:1.4' })}
      </div>
    </div>
  </div>
</div>`,

  hud: (L) => `<div class="fs-screen">
  <div class="fs-sea"></div>
  <div class="fs-pillar" style="left:590px;top:-10px;height:120px"></div>
  <div class="fs-pillar" style="left:590px;top:290px;height:160px"></div>
  <div class="fs-pillar" style="left:820px;top:70px;height:120px"></div>
  <div class="fs-pillar" style="left:820px;top:-200px;height:90px"></div>
  <img class="fs-player" src="${ART}/hero-seal.png" alt="">
  <div class="fs-hud">
    <div class="fs-h" style="gap:10px;align-items:flex-start">
      ${L.panel(`${card('seal-legendary', 40)}<div class="fs-v" style="gap:2px"><span class="fs-label">Seal</span><span class="fs-sub fs-tiny">Legendary</span></div>`, { cls: 'fs-h fs-hudchip', style: 'gap:8px' })}
      <div class="fs-grow fs-v" style="align-items:center"><div class="fs-num fs-score">${RUN.score}</div><div class="fs-sub fs-tiny">BEST ${RUN.best}</div></div>
      ${L.chip(`${icon('coin', 14)} ${RUN.coins}`, 'gold')}
      ${L.btn('', { icon: 'pause', square: true, label: 'Pause' })}
    </div>
    <div></div>
    <div class="fs-h" style="gap:10px;align-items:flex-end">
      ${L.panel(`<span class="fs-h" style="gap:6px;color:var(--t-cyan)">${icon('shield', 18)}<span class="fs-label">Shield</span></span>${L.bar(64, 'cyan')}`, { cls: 'fs-v fs-hudchip', style: 'gap:5px;width:130px' })}
      ${L.panel(`<span class="fs-h" style="gap:6px;color:var(--t-gold)">${icon('magnet', 18)}<span class="fs-label">Magnet</span></span>${L.bar(30, 'gold')}`, { cls: 'fs-v fs-hudchip', style: 'gap:5px;width:130px' })}
      <div class="fs-grow"></div>
      ${L.chip(`${icon('up', 13)} Tap left: swim up`, 'silver')}
      ${L.chip(`${icon('down', 13)} Tap right: dive`, 'silver')}
    </div>
  </div>
</div>`,

  results: (L) => `<div class="fs-screen">
  ${topBar(L, { title: 'RUN COMPLETE' })}
  <div class="fs-main">
    ${card('char-seal', 300)}
    <div class="fs-v fs-grow" style="gap:9px">
      ${L.panel(`
        <div class="fs-v" style="align-items:center;gap:0"><div class="fs-label">Score</div><div class="fs-num">${RUN.score}</div></div>
        <div class="fs-v" style="gap:7px">
          ${L.chip(`Best ${RUN.best}`, 'blue')}
          ${L.chip(`${RUN.best - RUN.score} to beat it`, 'purple')}
          ${L.chip(`${icon('coin', 14)} +${RUN.coins}`, 'gold')}
        </div>`, { cls: 'fs-h', style: 'gap:26px;justify-content:center', tone: 'blue' })}
      ${L.panel(`
        <div class="fs-h" style="justify-content:space-between">
          <span class="fs-h" style="gap:6px">${icon('lock', 14)} Next unlock: ${RUN.nextUnlock}</span>
          <span class="fs-sub">${RUN.best} / ${RUN.nextAt}</span>
        </div>
        ${L.bar((RUN.best / RUN.nextAt) * 100, 'purple')}`, { cls: 'fs-v', style: 'gap:7px' })}
      <div class="fs-grow"></div>
      <div class="fs-h" style="gap:9px">
        ${L.btn('Home', { icon: 'home', style: 'flex:1' })}
        ${L.btn('Collection', { icon: 'paw', style: 'flex:1' })}
        ${L.btn('Play Again', { icon: 'retry', tone: 'gold', lg: true, style: 'flex:1.6' })}
      </div>
    </div>
  </div>
</div>`,
};

// ---------------------------------------------------------------------------
// Library adapters
// ---------------------------------------------------------------------------
const aria = (o) => (o.label ? ` aria-label="${o.label}"` : '');
const attr = (cls, style) => `class="${cls}"${style ? ` style="${style}"` : ''}`;

const openprops = {
  title: 'Open Props',
  head: `<link rel="stylesheet" href="${NM}/open-props/open-props.min.css">
${font('barlow-condensed', ['500', '600', '700', '700-italic', '800-italic'])}`,
  css: `
  body{font-family:'Barlow Condensed',sans-serif;font-size:16px;font-weight:500;color:#dcecff;background:#020812}
  .fs-screen{--fs-xl:38px;--fs-lg:30px;--fs-md:24px;
    background:radial-gradient(120% 90% at 70% 0%,#12406e 0%,#07223f 45%,#030d1c 100%)}
  .fs-title{font-weight:800;font-style:italic;letter-spacing:.5px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.5),0 0 18px rgba(80,170,255,.55);line-height:1}
  .fs-logo{font-size:26px}
  .fs-sub{color:#8fb6dc;font-size:15px}
  .fs-label{font-weight:700;letter-spacing:1.200px;text-transform:uppercase;font-size:13px;color:#b9d6f5}
  .fs-tiny{font-size:11.500px;letter-spacing:.800px}
  .fs-val{font-size:19px;font-weight:700;color:#fff}
  .fs-num{font-weight:800;font-style:italic;font-size:76px;line-height:.95;color:#fff;text-shadow:0 0 26px rgba(80,170,255,.8)}
  .fs-score{font-size:64px}
  .fs-sel{box-shadow:0 0 0 2px #fff,0 0 22px 4px var(--t-blue)}
  .op-panel{padding:10px 14px;border-radius:var(--radius-3);border:1px solid color-mix(in srgb,var(--c,#78beff) 45%,transparent);
    background:linear-gradient(180deg,rgba(22,52,92,.92),rgba(7,22,44,.94));box-shadow:var(--shadow-4),inset 0 1px 0 rgba(255,255,255,.1)}
  .fs-hudchip{padding:6px 10px;background:linear-gradient(180deg,rgba(10,30,58,.8),rgba(4,14,30,.82))}
  .op-btn{font-family:inherit;font-weight:700;font-style:italic;font-size:19px;letter-spacing:.800px;text-transform:uppercase;color:#e6f2ff;
    height:44px;padding:0 14px;border-radius:var(--radius-3);border:1px solid rgba(120,190,255,.4);
    background:linear-gradient(180deg,#1b3d68,#0b2140);box-shadow:var(--shadow-3),inset 0 1px 0 rgba(255,255,255,.14)}
  .op-btn.op-primary{border-color:#8fd0ff;background:linear-gradient(180deg,#39a9ff,#0e5fc4);color:#fff;box-shadow:0 0 18px rgba(46,168,255,.6),inset 0 1px 0 rgba(255,255,255,.35)}
  .op-btn.op-gold{border-color:#ffe9a3;background:linear-gradient(180deg,#ffdc66,#f5a300);color:#3a2300;box-shadow:0 0 18px rgba(255,190,40,.5),inset 0 1px 0 rgba(255,255,255,.6)}
  .op-btn.op-lg{height:62px;font-size:30px}
  .op-btn.op-sq{width:40px;height:40px;padding:0;border-radius:var(--radius-round)}
  .op-tab{height:34px;font-size:16px;padding:0 14px}
  .op-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px;border-radius:var(--radius-round);font-weight:700;font-size:15px;letter-spacing:.500px;
    color:var(--c);border:1px solid color-mix(in srgb,var(--c) 55%,transparent);background:rgba(3,14,30,.75)}
  .op-bar{height:11px;border-radius:var(--radius-round);background:rgba(120,180,255,.16);overflow:hidden;min-width:60px}
  .op-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 70%,#fff),var(--c));box-shadow:0 0 10px var(--c)}
  `,
  btn: (t, o = {}) => `<button ${attr(`fs-btn op-btn ${o.tone ? 'op-' + o.tone : ''} ${o.lg ? 'op-lg' : ''} ${o.square ? 'op-sq' : ''}`, o.style)}${aria(o)}>${o.icon ? icon(o.icon, o.lg ? 26 : 18) : ''}${t}</button>`,
  panel: (inner, o = {}) => `<div ${attr(`op-panel ${o.cls || ''}`, `${o.tone ? `--c:var(--t-${o.tone});` : ''}${o.style || ''}`)}>${inner}</div>`,
  bar: (p, tone) => `<div class="op-bar" style="--c:var(--t-${tone})"><i style="width:${p}%"></i></div>`,
  chip: (t, tone) => `<span class="op-chip" style="--c:var(--t-${tone})">${t}</span>`,
  tabs: (items, active) => `<div class="fs-h" style="gap:6px">${items.map((i) => `<button class="fs-btn op-btn op-tab ${i === active ? 'op-primary' : ''}">${i}</button>`).join('')}</div>`,
};

const DAISY_TONE = { blue: 'primary', gold: 'warning', green: 'success', purple: 'secondary', red: 'error', cyan: 'accent', silver: 'neutral' };
const daisy = {
  title: 'daisyUI',
  head: `<link rel="stylesheet" href="${NM}/daisyui/daisyui.css">
${font('fredoka', ['400', '500', '600', '700'])}`,
  bodyAttrs: 'data-theme="dark"',
  css: `
  [data-theme]{color-scheme:dark;--color-base-100:#12294a;--color-base-200:#0a1b33;--color-base-300:#061224;--color-base-content:#e4f0ff;
    --color-primary:#2ea8ff;--color-primary-content:#02152b;--color-secondary:#b66bff;--color-secondary-content:#190233;
    --color-accent:#5ee7ff;--color-accent-content:#03222b;--color-neutral:#1d3a61;--color-neutral-content:#dcebff;
    --color-info:#5ee7ff;--color-success:#3ddc6a;--color-success-content:#04240f;--color-warning:#ffc233;--color-warning-content:#3a2300;--color-error:#ff5252;
    --radius-selector:1rem;--radius-field:.900rem;--radius-box:1.100rem;--border:1px;--depth:1;--noise:0}
  body{font-family:'Fredoka',sans-serif;font-size:14px;background:#030a16;color:var(--color-base-content)}
  .fs-screen{--fs-xl:34px;--fs-lg:27px;--fs-md:22px;background:linear-gradient(180deg,#0d2747,#06142a)}
  .fs-title{font-weight:700;line-height:1;color:#fff}
  .fs-logo{font-size:21px;letter-spacing:.500px}
  .fs-sub{opacity:.72;font-size:13.500px}
  .fs-label{font-weight:600;font-size:12.500px}
  .fs-tiny{font-size:11px}
  .fs-val{font-size:15px;font-weight:600}
  .fs-num{font-weight:700;font-size:68px;line-height:1}
  .fs-score{font-size:58px;text-shadow:0 3px 0 rgba(0,0,0,.35)}
  .fs-sel{outline:3px solid var(--color-primary);outline-offset:2px}
  .card.fs-h{flex-direction:row}
  .card{padding:10px 14px;border-radius:var(--radius-box);border:1px solid rgba(140,190,255,.18)}
  .fs-hudchip{padding:6px 10px;background:rgba(10,27,51,.85)}
  .btn{font-family:inherit;font-weight:600;font-size:15px;height:44px;border-radius:999px;padding:0 14px}
  .btn.fs-lg{height:62px;font-size:25px}
  .btn.fs-sq{width:40px;height:40px;padding:0}
  .tabs{flex-wrap:nowrap;border-radius:999px;padding:3px}
  .tab{font-weight:500;height:30px;font-size:13.500px;border-radius:999px;padding:0 13px}
  .badge{font-weight:600;gap:4px;height:26px;font-size:13px}
  .progress{height:10px;min-width:60px}
  `,
  btn: (t, o = {}) => `<button ${attr(`fs-btn btn ${{ primary: 'btn-primary', gold: 'btn-warning' }[o.tone] || 'btn-neutral'} ${o.lg ? 'fs-lg' : ''} ${o.square ? 'fs-sq btn-circle' : ''}`, o.style)}${aria(o)}>${o.icon ? icon(o.icon, o.lg ? 24 : 17) : ''}${t}</button>`,
  panel: (inner, o = {}) => `<div ${attr(`card bg-base-100 ${o.cls || ''}`, `${o.tone ? `border-color:color-mix(in srgb,var(--t-${o.tone}) 55%,transparent);` : ''}${o.style || ''}`)}>${inner}</div>`,
  bar: (p, tone) => `<progress class="progress progress-${DAISY_TONE[tone]}" value="${p}" max="100"></progress>`,
  chip: (t, tone) => `<span class="badge ${tone === 'silver' ? 'badge-outline' : 'badge-soft badge-' + DAISY_TONE[tone]}">${t}</span>`,
  tabs: (items, active) => `<div role="tablist" class="tabs tabs-box" style="align-self:flex-start">${items.map((i) => `<a role="tab" class="tab ${i === active ? 'tab-active' : ''}">${i}</a>`).join('')}</div>`,
};

const AUG = 'data-augmented-ui="tl-clip br-clip both"';
const aug = {
  title: 'augmented-ui',
  head: `<link rel="stylesheet" href="${NM}/augmented-ui/augmented-ui.min.css">
${font('orbitron', ['500', '700', '900'])}
${font('rajdhani', ['500', '600', '700'])}`,
  css: `
  body{font-family:'Rajdhani',sans-serif;font-size:15px;font-weight:500;color:#d6f1ff;background:#01060b}
  .fs-screen{--fs-xl:30px;--fs-lg:23px;--fs-md:19px;background:
    linear-gradient(rgba(46,168,255,.07) 1px,transparent 1px) 0 0/100% 30px,
    linear-gradient(90deg,rgba(46,168,255,.07) 1px,transparent 1px) 0 0/30px 100%,
    radial-gradient(110% 80% at 50% 0%,#0a3358 0%,#031425 60%,#010810 100%)}
  .fs-title{font-family:'Orbitron',sans-serif;font-weight:900;letter-spacing:2px;color:#fff;text-shadow:0 0 12px var(--t-blue);line-height:1}
  .fs-logo{font-size:17px}
  .fs-sub{color:#86bcd6;font-size:14.500px}
  .fs-label{font-family:'Orbitron',sans-serif;font-size:10px;letter-spacing:1.800px;text-transform:uppercase;color:#a9dcf5}
  .fs-tiny{font-size:9px;letter-spacing:1.200px}
  .fs-val{font-family:'Orbitron',sans-serif;font-size:14px;font-weight:700;color:#fff}
  .fs-num{font-family:'Orbitron',sans-serif;font-weight:900;font-size:62px;line-height:1;color:#fff;text-shadow:0 0 22px var(--t-blue),0 0 3px var(--t-blue)}
  .fs-score{font-size:54px}
  .fs-sel{filter:drop-shadow(0 0 10px var(--t-cyan));outline:2px solid var(--t-cyan);outline-offset:2px}
  .au-panel{padding:10px 14px;--aug-border-all:1.500px;--aug-border-bg:var(--c,var(--t-blue));--aug-inlay-all:0px;--aug-inlay-bg:rgba(3,20,36,.88);--aug-tl:12px;--aug-br:12px}
  .fs-hudchip{padding:6px 10px}
  .au-btn{font-family:'Orbitron',sans-serif;font-weight:700;letter-spacing:1.500px;text-transform:uppercase;font-size:11.500px;height:44px;padding:0 10px;border:0;background:transparent;
    color:var(--c,var(--t-blue));--aug-border-all:1.500px;--aug-border-bg:var(--c,var(--t-blue));--aug-inlay-all:0px;--aug-inlay-bg:rgba(46,168,255,.09);--aug-tl:9px;--aug-br:9px}
  .au-btn.au-default{--c:#7fb3cf}
  .au-btn.au-primary{color:#021426;--aug-inlay-bg:var(--t-blue);filter:drop-shadow(0 0 9px rgba(46,168,255,.6))}
  .au-btn.au-gold{--c:var(--t-gold);color:#2b1a00;--aug-inlay-bg:var(--t-gold);filter:drop-shadow(0 0 10px rgba(255,194,51,.55))}
  .au-btn.au-lg{height:62px;font-size:20px}
  .au-btn.au-sq{width:42px;height:38px;padding:0}
  .au-tab{height:32px;font-size:10.500px;padding:0 11px}
  .au-chip{display:inline-flex;align-items:center;gap:5px;height:25px;padding:0 9px;font-family:'Orbitron',sans-serif;font-size:10px;letter-spacing:1.400px;text-transform:uppercase;color:var(--c);border:1px solid var(--c);background:rgba(2,12,22,.7)}
  .au-bar{height:9px;background:rgba(46,168,255,.14);min-width:60px}
  .au-bar>i{display:block;height:100%;background:var(--c);box-shadow:0 0 10px var(--c)}
  `,
  btn: (t, o = {}) => `<button ${attr(`fs-btn au-btn au-${o.tone || 'default'} ${o.lg ? 'au-lg' : ''} ${o.square ? 'au-sq' : ''}`, o.style)} ${AUG}${aria(o)}>${o.icon ? icon(o.icon, o.lg ? 24 : 16) : ''}${t}</button>`,
  panel: (inner, o = {}) => `<div ${attr(`au-panel ${o.cls || ''}`, `${o.tone ? `--c:var(--t-${o.tone});` : ''}${o.style || ''}`)} ${AUG}>${inner}</div>`,
  bar: (p, tone) => `<div class="au-bar" style="--c:var(--t-${tone})"><i style="width:${p}%"></i></div>`,
  chip: (t, tone) => `<span class="au-chip" style="--c:var(--t-${tone})">${t}</span>`,
  tabs: (items, active) => `<div class="fs-h" style="gap:6px">${items.map((i) => `<button class="fs-btn au-btn au-tab au-${i === active ? 'primary' : 'default'}" ${AUG}>${i}</button>`).join('')}</div>`,
};

const RP_FILL = { blue: 'blue', cyan: 'blue', green: 'green', red: 'red', purple: 'red', gold: '', silver: '' };
const rpgui = {
  title: 'RPGUI',
  head: `<link rel="stylesheet" href="${NM}/rpgui/rpgui.min.css">
${font('press-start-2p', ['index'])}`,
  wrap: (body) => `<div class="rpgui-content" style="position:static">${body}</div>`,
  css: `
  body{background:#0b0a12;color:#fff}
  .fs-screen{--fs-xl:20px;--fs-lg:15px;--fs-md:13px;font-size:9px;line-height:1.5;
    background:linear-gradient(180deg,#14233f,#0a1326)}
  .fs-screen *{image-rendering:auto}
  .fs-screen .fs-card,.fs-screen .fs-player{image-rendering:auto}
  .fs-title{color:#ffd95a;text-shadow:3px 3px 0 #000;line-height:1.2}
  .fs-logo{font-size:13px}
  .fs-sub{color:#b9c3dc;font-size:8px}
  .fs-label{font-size:8px;color:#fff;text-shadow:2px 2px 0 #000}
  .fs-tiny{font-size:7px}
  .fs-val{font-size:9px;color:#ffd95a}
  .fs-num{font-size:46px;line-height:1.2;color:#ffd95a;text-shadow:4px 4px 0 #000}
  .fs-score{font-size:40px}
  .fs-sel{outline:3px solid #ffd95a;outline-offset:2px}
  .fs-stars{font-family:sans-serif;font-size:14px}
  .rpgui-container{position:relative;z-index:auto}
  .rpgui-container.framed,.rpgui-container.framed-golden,.rpgui-container.framed-grey{padding:6px 8px;border-width:10px;border-image-width:12px}
  .rpgui-button{height:44px;min-width:0;padding:0 14px;font-size:8px;color:#fff}
  .rpgui-button p{margin:0;font-size:8px;color:#fff;text-shadow:2px 2px 0 #000}
  .rpgui-button.golden{height:44px;padding:0 26px;background-size:100% 100%}
  .rpgui-button.golden::before,.rpgui-button.golden::after{display:none}
  .rpgui-button.fs-lg{height:62px}.rpgui-button.fs-lg p{font-size:15px}
  .rpgui-button.fs-sq{width:44px;padding:0}
  .rp-tab{height:34px;padding:0 12px}
  .rp-chip{display:inline-flex;align-items:center;gap:4px;padding:5px 7px;font-size:8px;color:var(--c);border:2px solid var(--c);background:#0a0f1e;text-shadow:1px 1px 0 #000}
  .rp-bar{height:18px;margin:0;min-width:70px}
  .rp-bar .rpgui-progress-left-edge,.rp-bar .rpgui-progress-right-edge{height:18px;width:17px}
  .rp-bar .rpgui-progress-track{height:18px;left:17px;right:17px;background-size:16px 100%}
  .rp-bar .rpgui-progress-fill{top:4px;bottom:4px;background-size:16px 100%}
  `,
  btn: (t, o = {}) => `<button type="button" ${attr(`fs-btn rpgui-button ${o.tone === 'gold' ? 'golden' : ''} ${o.tone === 'primary' ? 'down' : ''} ${o.lg ? 'fs-lg' : ''} ${o.square ? 'fs-sq' : ''}`, o.style)}${aria(o)}>${o.icon && !t ? icon(o.icon, 16) : ''}<p class="fs-h" style="gap:5px">${t}</p></button>`,
  panel: (inner, o = {}) => `<div ${attr(`rpgui-container ${o.tone === 'gold' ? 'framed-golden' : o.tone ? 'framed' : 'framed-grey'} ${o.cls || ''}`, o.style)}>${inner}</div>`,
  bar: (p, tone) => `<div class="rpgui-progress rp-bar"><div class="rpgui-progress-track"><div class="rpgui-progress-fill ${RP_FILL[tone]}" style="width:${p}%"></div></div><div class="rpgui-progress-left-edge"></div><div class="rpgui-progress-right-edge"></div></div>`,
  chip: (t, tone) => `<span class="rp-chip" style="--c:var(--t-${tone})">${t}</span>`,
  tabs: (items, active) => `<div class="fs-h" style="gap:4px">${items.map((i) => `<button type="button" class="fs-btn rpgui-button rp-tab ${i === active ? 'down' : ''}"><p>${i}</p></button>`).join('')}</div>`,
};

const NES_TONE = { blue: 'is-primary', cyan: 'is-primary', green: 'is-success', gold: 'is-warning', red: 'is-error', purple: 'is-error', silver: '' };
const nes = {
  title: 'NES.css',
  head: `<link rel="stylesheet" href="${NM}/nes.css/css/nes.min.css">
${font('press-start-2p', ['index'])}`,
  css: `
  html,body{font-family:'Press Start 2P',monospace;font-size:9px;line-height:1.5;background:#060a1c;color:#fff}
  .fs-screen{--fs-xl:20px;--fs-lg:15px;--fs-md:13px;background:#101a3a;
    background-image:radial-gradient(#2b3a78 1.500px,transparent 1.500px);background-size:24px 24px}
  .fs-title{color:#fff;text-shadow:3px 3px 0 #209cee;line-height:1.2}
  .fs-logo{font-size:13px}
  .fs-sub{color:#aab4e0;font-size:8px}
  .fs-label{font-size:8px}
  .fs-tiny{font-size:7px}
  .fs-val{font-size:9px;color:#f7d51d}
  .fs-num{font-size:46px;line-height:1.2;color:#f7d51d;text-shadow:4px 4px 0 #e76e55}
  .fs-score{font-size:40px}
  .fs-sel{outline:4px solid #f7d51d;outline-offset:1px}
  .fs-stars{font-family:sans-serif;font-size:14px}
  .nes-container{margin:0;padding:10px 12px;border-width:3px}
  .nes-container.is-dark{background:#0b1026}
  .fs-hudchip{padding:6px 8px}
  .nes-btn{font-size:8px;padding:4px 8px;height:40px;border-width:3px}
  .nes-btn.fs-lg{height:58px;font-size:15px}
  .nes-btn.fs-sq{width:40px;padding:0}
  .ns-tab{height:32px}
  .ns-chip{display:inline-flex;align-items:center;gap:4px;padding:5px 7px;font-size:8px;color:var(--c);border:3px solid var(--c);background:#0b1026}
  .nes-progress{height:14px;margin:0;min-width:70px;border-width:3px}
  `,
  btn: (t, o = {}) => `<button type="button" ${attr(`fs-btn nes-btn ${{ primary: 'is-primary', gold: 'is-warning' }[o.tone] || ''} ${o.lg ? 'fs-lg' : ''} ${o.square ? 'fs-sq' : ''}`, o.style)}${aria(o)}>${o.icon && !t ? icon(o.icon, 16) : ''}${t.toUpperCase()}</button>`,
  panel: (inner, o = {}) => `<div ${attr(`nes-container is-dark ${o.cls || ''}`, `${o.tone ? `border-color:var(--t-${o.tone});border-image:none;border-style:solid;` : ''}${o.style || ''}`)}>${inner}</div>`,
  bar: (p, tone) => `<progress class="nes-progress ${NES_TONE[tone]}" value="${p}" max="100"></progress>`,
  chip: (t, tone) => `<span class="ns-chip" style="--c:var(--t-${tone})">${t}</span>`,
  tabs: (items, active) => `<div class="fs-h" style="gap:10px">${items.map((i) => `<button type="button" class="fs-btn nes-btn ns-tab ${i === active ? 'is-primary' : ''}">${i.toUpperCase()}</button>`).join('')}</div>`,
};

const PP_TONE = { blue: 'secondary', cyan: 'secondary', green: 'success', gold: 'warning', red: 'danger', purple: 'primary', silver: 'muted' };
const paper = {
  title: 'PaperCSS',
  head: `<link rel="stylesheet" href="${NM}/papercss/dist/paper.css">
${font('neucha', ['index'])}
${font('patrick-hand-sc', ['index'])}`,
  css: `
  html{font-size:15px}
  :root{--t-blue:#0b63c4;--t-gold:#a26b00;--t-green:#2f7d32;--t-purple:#7a3cc2;--t-red:#c62828;--t-cyan:#0b7f96;--t-silver:#5f5d5a}
  body{background:#e9dfc8}
  .fs-screen{--fs-xl:2.400rem;--fs-lg:1.800rem;--fs-md:1.450rem;background:#fbf6ea;
    background-image:repeating-linear-gradient(0deg,transparent 0 27px,rgba(65,64,62,.07) 27px 28px)}
  .fs-title{font-family:'Patrick Hand SC',sans-serif;line-height:1;color:#41403e}
  .fs-logo{font-size:1.700rem}
  .fs-sub{color:#868482;font-size:.950rem}
  .fs-label{font-size:.950rem}
  .fs-tiny{font-size:.800rem}
  .fs-val{font-size:1rem}
  .fs-num{font-family:'Patrick Hand SC',sans-serif;font-size:4.600rem;line-height:.95;color:#41403e}
  .fs-score{font-size:4rem;color:#fff;text-shadow:0 2px 0 #41403e}
  .fs-stars{color:#d4a017}
  .fs-sel{outline:3px dashed #0b74d4;outline-offset:3px;transform:rotate(-1.500deg)}
  .fs-card{box-shadow:3px 4px 0 rgba(65,64,62,.25)}
  .pp-sheet{background:#fff;padding:9px 13px}
  .fs-hudchip{padding:5px 9px}
  button.fs-btn{font-size:1rem;padding:0 .700rem;height:44px;align-self:stretch}
  .fs-h>button.fs-btn{align-self:auto}
  button.fs-btn.fs-lg{height:62px;font-size:1.700rem}
  button.fs-btn.fs-sq{width:42px;padding:0}
  button.pp-tab{height:34px;font-size:.950rem}
  .badge{font-size:.850rem;display:inline-flex;align-items:center;gap:4px}
  .progress{margin:0;height:.900rem;min-width:60px}
  `,
  btn: (t, o = {}) => `<button ${attr(`fs-btn ${{ primary: 'btn-secondary', gold: 'btn-warning' }[o.tone] || ''} ${o.lg ? 'fs-lg' : ''} ${o.square ? 'fs-sq' : ''}`, o.style)}${aria(o)}>${o.icon ? icon(o.icon, o.lg ? 24 : 17) : ''}${t}</button>`,
  panel: (inner, o = {}) => `<div ${attr(`pp-sheet border border-2 ${o.tone ? `border-${PP_TONE[o.tone]} shadow shadow-small` : ''} ${o.cls || ''}`, o.style)}>${inner}</div>`,
  bar: (p, tone) => `<div class="progress"><div class="bar ${PP_TONE[tone]}" style="width:${p}%"></div></div>`,
  chip: (t, tone) => `<span class="badge ${PP_TONE[tone] === 'muted' ? '' : PP_TONE[tone]}">${t}</span>`,
  tabs: (items, active) => `<div class="fs-h" style="gap:8px">${items.map((i) => `<button class="fs-btn pp-tab ${i === active ? 'btn-secondary' : ''}">${i}</button>`).join('')}</div>`,
};

export const LIBS = { openprops, daisyui: daisy, augmented: aug, rpgui, nescss: nes, papercss: paper };

mkdirSync('dist', { recursive: true });
for (const [lib, L] of Object.entries(LIBS)) {
  for (const [screen, render] of Object.entries(SCREENS)) {
    const body = render(L);
    writeFileSync(`dist/${lib}-${screen}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FlappySeal ${L.title} ${screen}</title>
${L.head}
<style>${BASE_CSS}${L.css}</style>
</head>
<body ${L.bodyAttrs || ''}>
${L.wrap ? L.wrap(body) : body}
</body>
</html>`);
  }
}
console.log(`Wrote ${Object.keys(LIBS).length * Object.keys(SCREENS).length} pages to dist/`);
