import"./modulepreload-polyfill-B5Qt9EMX.js";import{a as u,R as S,p as $,d as G,m as O,l as Y,b as K,r as q,G as X,c as J,L as d,T as Q,P as Z,V as U,e as I,u as ss,f as as,g as es,h as ts,i as ns}from"./game-DbaBI-0q.js";const W="flappyseal_px_progress";function P(e){const n=S.progression.curve;return Math.round(n.base*e**n.growth)}function T(e){let n=1,l=Math.max(0,e);for(;n<S.progression.curve.maxLevel&&l>=P(n);)l-=P(n++);return n>=S.progression.curve.maxLevel?{level:n,into:0,need:0}:{level:n,into:l,need:P(n)}}function ls(e){const n=S.progression.xp;return Math.round((e.score*n.perPoint+e.coins*n.perCoin+e.grottoes*n.perGrotto+(e.portals??0)*(n.perPortal??0)+(e.doubloons??0)*(n.perDoubloon??0))*(n.difficulty[e.difficulty]??1))}function os(e){const n=S.progression.perks;return{mercySeconds:(e-1)*n.mercySecondsPerLevel,cooldownScale:Math.max(.5,1-(e-1)*n.cooldownCutPerLevel)}}function is(){try{const e=JSON.parse(localStorage.getItem(W)??"null");if((e==null?void 0:e.v)===1&&e.xp&&typeof e.xp=="object")return{v:1,xp:Object.fromEntries(Object.entries(e.xp).filter(([,n])=>Number.isFinite(n)&&n>=0))}}catch{}return{v:1,xp:{}}}function cs(e){try{localStorage.setItem(W,JSON.stringify(e))}catch{}}const M=(e,n)=>T(e.xp[n]??0).level,V=e=>$().reduce((n,l)=>n+((e.xp[l]??0)>0?M(e,l):0),0);function rs(e,n,l){const i=M(e,n),m=ls(l);return e.xp[n]=(e.xp[n]??0)+m,{gained:m,from:i,to:M(e,n)}}function ps(e,n,l){const i=u(e).unlock??{};return n>=(i.best??0)&&V(l)>=(i.levels??0)}function D(e,n,l){const i=u(e).unlock??{};return n<(i.best??0)?{text:`SCORE ${i.best}`,have:n,need:i.best}:{text:`${i.levels??0} ANIMAL LEVELS`,have:V(l),need:i.levels??0}}const ds=5,p={best:"flappyseal_px_best",animal:"flappyseal_selected_character",map:"flappyseal_px_map",difficulty:"flappyseal_px_difficulty",bank:"flappyseal_px_coins"},b=e=>{try{return localStorage.getItem(e)}catch{return null}},E=(e,n)=>{try{localStorage.setItem(e,n)}catch{}},x=e=>String(e).padStart(4,"0"),s={screen:"menu",animal:$().includes(b(p.animal)??"")?b(p.animal):"seal",looking:"seal",map:O().includes(b(p.map)??"")?b(p.map):O()[0],difficulty:G().includes(b(p.difficulty)??"")?b(p.difficulty):"normal",best:Number(b(p.best))||0,bank:Number(b(p.bank))||0,score:0,coins:0,started:!1,newBest:!1,grottoes:0,haul:{doubloons:0,bricks:0,portals:0},gained:{gained:0,from:1,to:1},fresh:[]},f=is(),h=e=>ps(e,s.best,f);h(s.animal)||(s.animal="seal");s.looking=s.animal;const C=new Map,j=e=>{if(!C.has(e)){const n=document.createElement("canvas");ns(n,e),C.set(e,n.toDataURL())}return C.get(e)};function us(e){return es(u(e).dive,ts(e))}const _=e=>{const n=T(f.xp[e]??0);return`<div class="hbox lvl"><span class="gold">LV ${n.level}</span><progress class="nes-progress is-success grow" value="${n.need?n.into:1}" max="${n.need||1}"></progress><span class="small">${n.need?`${n.into}/${n.need}`:"MAX"}</span></div>`},w=document.getElementById("app"),B=[...Y(Object.keys(Z),Object.keys(Q)),...K(S)];B.length&&console.error(`Tuning file problems:
`+B.join(`
`));if(new URLSearchParams(location.search).has("gallery")){w.innerHTML='<div class="gallery"></div>';const e=w.firstElementChild;O().forEach(n=>{const l=document.createElement("canvas");q(l,n),l.style.width=`${l.width*5}px`,l.style.height=`${l.height*5}px`,e.append(l)}),document.body.dataset.ready="1"}else ms();function ms(){w.innerHTML='<div class="stage"><canvas></canvas><div class="ui"></div></div>';const e=w.querySelector(".stage"),n=w.querySelector("canvas"),l=w.querySelector(".ui");let i=1,m=150;const L=()=>{const a=d.maps[s.map].tunnel;if(a){i=Math.min(window.innerWidth/a.view,window.innerHeight/Math.min(200,a.worldHeight)),m=Math.min(a.worldHeight,Math.floor(window.innerHeight/i));return}for(i=Math.max(1,Math.floor(window.innerWidth/U));i>1&&window.innerHeight/i<120;)i--;m=Math.max(120,Math.min(184,Math.floor(window.innerHeight/i)))};L();const o=new X(n,m,{onStart:()=>{s.started=!0,y()},onScore:a=>{s.score=a;const t=l.querySelector("[data-score]");t&&(t.textContent=x(a))},onCoins:a=>{s.coins=a;const t=l.querySelector("[data-coins]");t&&(t.textContent=String(a))},onLives:()=>y(),onArea:a=>R(a+"!"),onBonus:(a,t)=>{a==="doubloon"&&R(`DOUBLOON! +${t}`)},onGameOver:(a,t,c)=>{const r=$().filter(h);s.grottoes=c,s.haul=o.tally(),s.score=a,s.coins=t,s.newBest=a>s.best,s.newBest&&(s.best=a,E(p.best,String(a))),t>0&&(s.bank+=t,E(p.bank,String(s.bank))),s.gained=rs(f,s.animal,{score:a,coins:t,grottoes:c,difficulty:s.difficulty,portals:s.haul.portals,doubloons:s.haul.doubloons}),cs(f),s.fresh=$().filter(g=>h(g)&&!r.includes(g)),s.screen="over",y()}}),R=a=>{const t=l.querySelector("[data-toast]");t&&(t.textContent=a,setTimeout(()=>{t.textContent===a&&(t.textContent="")},1800))};o.showHitboxes=new URLSearchParams(location.search).has("hitboxes"),new URLSearchParams(location.search).has("debug")&&Object.assign(window,{__game:o,__bot:()=>J(o)});const k=()=>{const a=o.H,t=o.W*i/(U*ds);e.style.width=`${o.W*i}px`,e.style.height=`${a*i}px`,n.style.width=`${o.W*i}px`,n.style.height=`${a*i}px`,l.style.height=`${a*i/t}px`,l.style.transform=`scale(${t})`};o.resize(m,s.map),k(),window.addEventListener("resize",()=>{L(),s.screen!=="play"&&o.resize(m,s.map),k()});const H=()=>{s.screen="play",s.score=0,s.coins=0,s.started=!1,L(),o.resize(m,s.map),s.grottoes=0,o.start(s.animal,s.map,s.difficulty,void 0,!0,os(T(f.xp[s.animal]??0).level)),k(),y()},z={menu:()=>`<div class="screen">
      <div class="vbox center" style="margin-top:10px;gap:10px"><h1>FLAPPY<br>SEAL</h1><p class="small">MASTER THE DEPTHS</p></div>
      <div class="vbox center" style="gap:12px;min-height:118px;justify-content:center">${I(s.animal,9)}<p class="gold">HI-SCORE ${x(s.best)}</p><p class="small">${u(s.animal).name} &middot; LV ${T(f.xp[s.animal]??0).level}</p>${s.bank>0?`<p class="small">COINS ${s.bank}</p>`:""}${ss()||as()?'<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>':""}</div>
      <div class="grow"></div>
      <div class="stack">
        <button class="mapbtn" data-act="maps" aria-label="Choose map"><img src="${j(s.map)}" alt=""><span><span class="small">MAP</span><br>${d.maps[s.map].name}</span><span class="gold">&gt;</span></button>
        <div class="vbox" style="gap:6px">
          <p class="small">DIFFICULTY</p>
          <div class="trio">${G().map(a=>`<button class="nes-btn ${s.difficulty===a?"is-warning":""}" data-act="difficulty" data-id="${a}">${d.difficulties[a].name}</button>`).join("")}</div>
        </div>
        <button class="nes-btn is-primary lg" data-act="play">PLAY</button>
        <button class="nes-btn is-warning" data-act="animals">CHOOSE ANIMAL</button>
        <p class="small center" style="opacity:.7">V1.0.0</p>
      </div>
    </div>`,maps:()=>{const a=t=>`<div class="grid2">${t.map(c=>{const r=d.maps[c];return`<button class="tile ${c===s.map?"sel":""}" data-act="map" data-id="${c}"><img src="${j(c)}" alt=""><span class="name">${r.name}</span><span class="small">${"&#9829;".repeat(r.lives)}${r.grotto?' <span class="gold">+ GROTTO</span>':""}</span></button>`}).join("")}</div>`;return`<div class="screen">
        <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE MAP</h2></div>
        <p class="small">TUNNELS</p>${a(O().filter(t=>d.maps[t].tunnel))}
        <p class="small">CLASSIC OPEN WATER</p>${a(O().filter(t=>!d.maps[t].tunnel))}
      </div>`},animals:()=>{const a=s.looking,t=u(a),c=h(a),r=D(a,s.best,f),g=t.stats??{weight:100,power:100,agility:100};return`<div class="screen">
      <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE<br>YOUR ANIMAL</h2></div>
      <div class="grid4">${$().map(v=>`<button class="tile ${v===a?"sel":""} ${h(v)?"":"off"}" data-act="look" data-id="${v}"><span class="art">${I(v,3)}</span><span class="small">${u(v).short??u(v).name}</span></button>`).join("")}</div>
      <div class="nes-container is-dark vbox card" style="gap:10px">
        <div class="hbox" style="justify-content:space-between"><span class="name">${t.name}</span><span class="small gold">${t.level??""}</span></div>
        <p class="small">${t.blurb??""}</p>
        ${c?_(a):`<p class="small gold">LOCKED: ${r.text}</p><progress class="nes-progress is-warning" value="${r.have}" max="${r.need||1}"></progress>`}
        <div class="hbox" style="gap:12px;align-items:flex-start">${us(a)}<div class="vbox" style="gap:6px"><span class="small">DIVE</span><span class="gold" style="font-size:11px">${t.dive.name}</span><span class="small">${t.dive.blurb}</span></div></div>
        <div class="stats3">
          ${[["WEIGHT",g.weight,"is-primary"],["POWER",g.power,"is-success"],["AGILITY",g.agility,"is-warning"]].map(([v,N,F])=>`<span>${v}</span><progress class="nes-progress ${F}" value="${N}" max="200"></progress><span>${N}</span>`).join("")}
        </div>
      </div>
      <div class="grow"></div>
      <div class="stack"><button class="nes-btn ${c?"is-primary":"is-disabled"} lg" ${c?'data-act="play"':"disabled"}>${c?"PLAY":"LOCKED"}</button></div>
    </div>`},play:()=>`<div class="hud">
      <div class="hbox" style="justify-content:space-between;align-items:flex-start">
        <button class="nes-btn" aria-label="Pause" data-act="pause">${o.isPaused()?"&gt;":"II"}</button>
        <p class="small shadow">HI ${x(s.best)}</p>
      </div>
      <div class="vbox center" style="margin-top:-14px;gap:4px"><div class="score" data-score>${x(s.score)}</div>
        <div class="hbox shadow" style="gap:10px;font-size:10px">
          ${d.maps[s.map].lives>1?`<span style="color:#ff6b6b">${"&#9829;".repeat(o.livesLeft())}<span style="opacity:.3">${"&#9829;".repeat(Math.max(0,d.maps[s.map].lives-o.livesLeft()))}</span></span>`:""}
          <span class="gold">&#9679; <span data-coins>${s.coins}</span></span>
        </div>
      </div>
      <p class="gold shadow center" style="margin-top:14px" data-toast></p>
      ${o.isPaused()?'<div class="vbox center hint"><p class="shadow">PAUSED</p></div>':""}
      ${s.started||o.isPaused()?"":`<div class="vbox center hint" style="gap:14px">
        <p class="shadow blink">TAP TO START</p>
        <div class="hbox" style="justify-content:space-between;align-self:stretch"><p class="small shadow">&lt; LEFT SIDE<br>SWIM UP</p><p class="small shadow" style="text-align:right">RIGHT SIDE &gt;<br>${u(s.animal).dive.name}</p></div>
        ${d.maps[s.map].grotto?'<p class="small shadow">DIVE THROUGH <span class="gold">CRACKED FLOOR</span> FOR A BONUS</p>':""}
        <p class="small shadow">SWIM INTO <span class="gold">PIPES</span> TO TRAVEL</p>
      </div>`}
    </div>`,over:()=>{const a=$().find(r=>!h(r)),t=a?D(a,s.best,f):null,c=s.gained;return`<div class="screen">
      <div class="vbox center" style="gap:8px"><h1 style="font-size:24px;text-shadow:4px 4px 0 #e76e55">GAME OVER</h1><p class="small">${d.maps[s.map].name} · ${d.difficulties[s.difficulty].name}</p></div>
      <div class="nes-container is-dark is-rounded vbox center" style="gap:8px;padding:12px">
        <p class="small">SCORE</p><div class="score">${x(s.score)}</div>
        <p>HI-SCORE ${x(s.best)}</p>
        <p class="small ${s.newBest?"gold":""}">${s.newBest?"NEW RECORD!":`${s.best-s.score+1} MORE TO BEAT IT`}</p>
        ${s.coins>0||s.grottoes>0||s.haul.doubloons+s.haul.bricks+s.haul.portals>0?`<p class="small gold">${[s.coins>0?`+${s.coins} COINS`:"",...[[s.haul.doubloons,"DOUBLOON","S"],[s.haul.bricks,"BRICK","S"],[s.haul.portals,"PORTAL","S"],[s.grottoes,"GROTTO","ES"]].map(([r,g,v])=>r>0?`${r} ${g}${r>1?v:""}`:"")].filter(Boolean).join(" &middot; ")}</p>`:""}
      </div>
      <div class="nes-container is-dark vbox card" style="gap:8px">
        <div class="hbox" style="justify-content:space-between"><span class="small">${u(s.animal).name}</span><span class="small gold">+${c.gained} XP</span></div>
        ${_(s.animal)}
        ${c.to>c.from?`<p class="gold center blink">LEVEL UP! ${c.from} &gt; ${c.to}</p>`:""}
        ${s.fresh.map(r=>`<div class="hbox center" style="gap:10px;justify-content:center">${I(r,2)}<span class="gold" style="font-size:10px">${u(r).name} UNLOCKED!</span></div>`).join("")}
      </div>
      ${a&&t?`<div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
        <div class="hbox" style="gap:12px">${I(a,3)}
          <div class="vbox grow" style="gap:8px">
            <div class="vbox" style="font-size:10px;gap:4px"><span>${u(a).name}</span><span class="small">${t.text}: ${t.have}/${t.need}</span></div>
            <progress class="nes-progress is-warning" value="${t.have}" max="${t.need||1}"></progress>
          </div>
        </div></div>`:""}
      <div class="grow"></div>
      <div class="stack">
        <button class="nes-btn is-primary lg" data-act="play">PLAY AGAIN</button>
        <div class="pair"><button class="nes-btn" data-act="animals">ANIMALS</button><button class="nes-btn" data-act="menu">MENU</button></div>
      </div>
    </div>`}};function y(){l.innerHTML=z[s.screen]()}const A=(a,t)=>{if(a==="play")return H();a==="pause"&&o.setPaused(!o.isPaused()),(a==="menu"||a==="animals"||a==="maps")&&(o.stop(),s.screen=a,s.looking=s.animal),a==="map"&&t&&(s.map=t,E(p.map,t),s.screen="menu",L(),o.resize(m,t),k()),a==="difficulty"&&t&&(s.difficulty=t,E(p.difficulty,t)),a==="look"&&t&&(s.looking=t,h(t)&&(s.animal=t,E(p.animal,t))),y()};e.addEventListener("pointerdown",a=>{if(s.screen!=="play")return;a.preventDefault();const t=a.target.closest("[data-act]");if(t){A(t.dataset.act,t.dataset.id);return}const c=e.getBoundingClientRect();o.tap(a.clientX<c.left+c.width/2?"up":"down")}),e.addEventListener("click",a=>{if(s.screen==="play")return;const t=a.target.closest("[data-act]");t&&A(t.dataset.act,t.dataset.id)}),window.addEventListener("keydown",a=>{(a.key==="h"||a.key==="H")&&(o.showHitboxes=!o.showHitboxes),s.screen==="play"?(["ArrowUp","w","W"," "].includes(a.key)&&(a.preventDefault(),o.tap("up")),["ArrowDown","s","S"].includes(a.key)&&(a.preventDefault(),o.tap("down")),["p","P","Escape"].includes(a.key)&&A("pause")):(a.key==="Enter"||a.key===" ")&&!a.target.closest("button")&&(a.preventDefault(),H())}),y(),document.body.dataset.ready="1"}
