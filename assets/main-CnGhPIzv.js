import"./modulepreload-polyfill-B5Qt9EMX.js";import{a as m,R as E,p as w,d as F,m as L,l as J,b as X,r as Q,G as Z,c as ss,T as as,P as es,L as u,V as _,e as I,u as ts,f as ns,g as ls,h as os,i as is}from"./game-DFRSBdoK.js";const cs="1.1.1",K="flappyseal_px_progress";function P(e){const n=E.progression.curve;return Math.round(n.base*e**n.growth)}function T(e){let n=1,o=Math.max(0,e);for(;n<E.progression.curve.maxLevel&&o>=P(n);)o-=P(n++);return n>=E.progression.curve.maxLevel?{level:n,into:0,need:0}:{level:n,into:o,need:P(n)}}function rs(e){const n=E.progression.xp;return Math.round((e.score*n.perPoint+e.coins*n.perCoin+e.grottoes*n.perGrotto+(e.portals??0)*(n.perPortal??0)+(e.doubloons??0)*(n.perDoubloon??0))*(n.difficulty[e.difficulty]??1))}function ps(e){const n=E.progression.perks;return{mercySeconds:(e-1)*n.mercySecondsPerLevel,cooldownScale:Math.max(.5,1-(e-1)*n.cooldownCutPerLevel)}}function ds(){try{const e=JSON.parse(localStorage.getItem(K)??"null");if((e==null?void 0:e.v)===1&&e.xp&&typeof e.xp=="object")return{v:1,xp:Object.fromEntries(Object.entries(e.xp).filter(([,n])=>Number.isFinite(n)&&n>=0))}}catch{}return{v:1,xp:{}}}function us(e){try{localStorage.setItem(K,JSON.stringify(e))}catch{}}const M=(e,n)=>T(e.xp[n]??0).level,z=e=>w().reduce((n,o)=>n+((e.xp[o]??0)>0?M(e,o):0),0);function ms(e,n,o){const c=M(e,n),v=rs(o);return e.xp[n]=(e.xp[n]??0)+v,{gained:v,from:c,to:M(e,n)}}function vs(e,n,o){const c=m(e).unlock??{};return n>=(c.best??0)&&z(o)>=(c.levels??0)}function j(e,n,o){const c=m(e).unlock??{};return n<(c.best??0)?{text:`SCORE ${c.best}`,have:n,need:c.best}:{text:`${c.levels??0} ANIMAL LEVELS`,have:z(o),need:c.levels??0}}const gs=5,d={best:"flappyseal_px_best",animal:"flappyseal_selected_character",map:"flappyseal_px_map",difficulty:"flappyseal_px_difficulty",bank:"flappyseal_px_coins"},g=e=>{try{return localStorage.getItem(e)}catch{return null}},h=(e,n)=>{try{localStorage.setItem(e,n)}catch{}},$=e=>String(e).padStart(4,"0"),O=e=>String(e).replace(/[&<>"']/g,n=>`&#${n.charCodeAt(0)};`),N="flappyseal_px_runs",B=()=>{try{return JSON.parse(g(N)??"[]")}catch{return[]}},s={screen:"menu",animal:w().includes(g(d.animal)??"")?g(d.animal):"seal",looking:"seal",map:L().includes(g(d.map)??"")?g(d.map):L()[0],difficulty:F().includes(g(d.difficulty)??"")?g(d.difficulty):"normal",best:Number(g(d.best))||0,bank:Number(g(d.bank))||0,score:0,coins:0,started:!1,newBest:!1,overAt:0,seed:0,flagged:!1,grottoes:0,haul:{doubloons:0,bricks:0,portals:0},gained:{gained:0,from:1,to:1},fresh:[]},b=ds(),y=e=>vs(e,s.best,b);y(s.animal)||(s.animal="seal");s.looking=s.animal;const C=new Map,G=e=>{if(!C.has(e)){const n=document.createElement("canvas");is(n,e),C.set(e,n.toDataURL())}return C.get(e)};function fs(e){return ls(m(e).dive,os(e))}const W=e=>{const n=T(b.xp[e]??0);return`<div class="hbox lvl"><span class="gold">LV ${n.level}</span><progress class="nes-progress is-success grow" value="${n.need?n.into:1}" max="${n.need||1}"></progress><span class="small">${n.need?`${n.into}/${n.need}`:"MAX"}</span></div>`},S=document.getElementById("app"),V=[...J(Object.keys(es),Object.keys(as)),...X(E)];V.length&&console.error(`Tuning file problems:
`+V.join(`
`));if(new URLSearchParams(location.search).has("gallery")){S.innerHTML='<div class="gallery"></div>';const e=S.firstElementChild;L().forEach(n=>{const o=document.createElement("canvas");Q(o,n),o.style.width=`${o.width*5}px`,o.style.height=`${o.height*5}px`,e.append(o)}),document.body.dataset.ready="1"}else bs();function bs(){S.innerHTML='<div class="stage"><canvas></canvas><div class="ui"></div></div>';const e=S.querySelector(".stage"),n=S.querySelector("canvas"),o=S.querySelector(".ui");let c=1,v=150;const k=()=>{const a=u.maps[s.map].tunnel;if(a){c=Math.min(window.innerWidth/a.view,window.innerHeight/Math.min(200,a.worldHeight)),v=Math.min(a.worldHeight,Math.floor(window.innerHeight/c));return}for(c=Math.max(1,Math.floor(window.innerWidth/_));c>1&&window.innerHeight/c<120;)c--;v=Math.max(120,Math.min(184,Math.floor(window.innerHeight/c)))};k();const l=new Z(n,v,{onStart:()=>{s.started=!0,x()},onScore:a=>{s.score=a;const t=o.querySelector("[data-score]");t&&(t.textContent=$(a))},onCoins:a=>{s.coins=a;const t=o.querySelector("[data-coins]");t&&(t.textContent=String(a))},onLives:()=>x(),onArea:a=>H(a+"!"),onBonus:(a,t)=>{a==="doubloon"&&H(`DOUBLOON! +${t}`)},onGameOver:(a,t,i)=>{const r=w().filter(y);s.grottoes=i,s.haul=l.tally(),s.score=a,s.coins=t,s.newBest=a>s.best,s.newBest&&(s.best=a,h(d.best,String(a))),t>0&&(s.bank+=t,h(d.bank,String(s.bank))),s.gained=ms(b,s.animal,{score:a,coins:t,grottoes:i,difficulty:s.difficulty,portals:s.haul.portals,doubloons:s.haul.doubloons}),us(b),s.fresh=w().filter(p=>y(p)&&!r.includes(p)),s.screen="over",s.overAt=performance.now(),s.flagged=!1;const f=l.lastRun();s.seed=f.seed,h(N,JSON.stringify([...B(),{...f,at:new Date().toISOString(),unfair:!1}].slice(-20))),x()}}),H=a=>{const t=o.querySelector("[data-toast]");t&&(t.textContent=a,setTimeout(()=>{t.textContent===a&&(t.textContent="")},1800))};l.showHitboxes=new URLSearchParams(location.search).has("hitboxes"),new URLSearchParams(location.search).has("debug")&&Object.assign(window,{__game:l,__bot:()=>ss(l)});const A=()=>{const a=l.H,t=l.W*c/(_*gs);e.style.width=`${l.W*c}px`,e.style.height=`${a*c}px`,n.style.width=`${l.W*c}px`,n.style.height=`${a*c}px`,o.style.height=`${a*c/t}px`,o.style.transform=`scale(${t})`};l.resize(v,s.map),A(),window.addEventListener("resize",()=>{k(),s.screen!=="play"&&l.resize(v,s.map),A()});const U=()=>{s.screen="play",s.score=0,s.coins=0,s.started=!1,k(),l.resize(v,s.map),s.grottoes=0,l.start(s.animal,s.map,s.difficulty,void 0,!0,ps(T(b.xp[s.animal]??0).level)),A(),x()},Y={menu:()=>`<div class="screen">
      <div class="vbox center" style="margin-top:10px;gap:10px"><h1>FLAPPY<br>SEAL</h1><p class="small">MASTER THE DEPTHS</p><p class="small" style="opacity:.6">V${cs}</p></div>
      <div class="vbox center" style="gap:12px;min-height:118px;justify-content:center">${I(s.animal,9)}<p class="gold">HI-SCORE ${$(s.best)}</p><p class="small">${m(s.animal).name} &middot; LV ${T(b.xp[s.animal]??0).level}</p>${s.bank>0?`<p class="small">COINS ${s.bank}</p>`:""}${ts()||ns()?'<p class="small" style="color:#e76e55">CUSTOM TUNING ACTIVE</p>':""}</div>
      <div class="grow"></div>
      <div class="stack">
        <button class="mapbtn" data-act="maps" aria-label="Choose map"><img src="${G(s.map)}" alt=""><span><span class="small">MAP</span><br>${O(u.maps[s.map].name)}</span><span class="gold">&gt;</span></button>
        <div class="vbox" style="gap:6px">
          <p class="small">DIFFICULTY</p>
          <div class="trio">${F().map(a=>`<button class="nes-btn ${s.difficulty===a?"is-warning":""}" data-act="difficulty" data-id="${O(a)}">${O(u.difficulties[a].name)}</button>`).join("")}</div>
        </div>
        <button class="nes-btn is-primary lg" data-act="play">PLAY</button>
        <button class="nes-btn is-warning" data-act="animals">CHOOSE ANIMAL</button>
      </div>
    </div>`,maps:()=>{const a=t=>`<div class="grid2">${t.map(i=>{const r=u.maps[i];return`<button class="tile ${i===s.map?"sel":""}" data-act="map" data-id="${i}"><img src="${G(i)}" alt=""><span class="name">${r.name}</span><span class="small">${"&#9829;".repeat(r.lives)}${r.grotto?' <span class="gold">+ GROTTO</span>':""}</span></button>`}).join("")}</div>`;return`<div class="screen">
        <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE MAP</h2></div>
        <p class="small">TUNNELS</p>${a(L().filter(t=>u.maps[t].tunnel))}
        <p class="small">CLASSIC OPEN WATER</p>${a(L().filter(t=>!u.maps[t].tunnel))}
      </div>`},animals:()=>{const a=s.looking,t=m(a),i=y(a),r=j(a,s.best,b),f=t.stats??{weight:100,power:100,agility:100};return`<div class="screen">
      <div class="hbox" style="gap:14px;padding:0 4px"><button class="nes-btn" aria-label="Back" data-act="menu" style="padding:8px 10px">&lt;</button><h2>CHOOSE<br>YOUR ANIMAL</h2></div>
      <div class="grid4">${w().map(p=>`<button class="tile ${p===a?"sel":""} ${y(p)?"":"off"}" data-act="look" data-id="${p}"><span class="art">${I(p,3)}</span><span class="small">${m(p).short??m(p).name}</span></button>`).join("")}</div>
      <div class="nes-container is-dark vbox card" style="gap:10px">
        <div class="hbox" style="justify-content:space-between"><span class="name">${t.name}</span><span class="small gold">${t.level??""}</span></div>
        <p class="small">${t.blurb??""}</p>
        ${i?W(a):`<p class="small gold">LOCKED: ${r.text}</p><progress class="nes-progress is-warning" value="${r.have}" max="${r.need||1}"></progress>`}
        <div class="hbox" style="gap:12px;align-items:flex-start">${fs(a)}<div class="vbox" style="gap:6px"><span class="small">DIVE</span><span class="gold" style="font-size:11px">${t.dive.name}</span><span class="small">${t.dive.blurb}</span></div></div>
        <div class="stats3">
          ${[["WEIGHT",f.weight,"is-primary"],["POWER",f.power,"is-success"],["AGILITY",f.agility,"is-warning"]].map(([p,D,q])=>`<span>${p}</span><progress class="nes-progress ${q}" value="${D}" max="200"></progress><span>${D}</span>`).join("")}
        </div>
      </div>
      <div class="grow"></div>
      <div class="stack"><button class="nes-btn ${i?"is-primary":"is-disabled"} lg" ${i?'data-act="play"':"disabled"}>${i?"PLAY":"LOCKED"}</button></div>
    </div>`},play:()=>`<div class="hud">
      <div class="hbox" style="justify-content:space-between;align-items:flex-start">
        <button class="nes-btn" aria-label="Pause" data-act="pause">${l.isPaused()?"&gt;":"II"}</button>
        <p class="small shadow">HI ${$(s.best)}</p>
      </div>
      <div class="vbox center" style="margin-top:-14px;gap:4px"><div class="score" data-score>${$(s.score)}</div>
        <div class="hbox shadow" style="gap:10px;font-size:10px">
          ${u.maps[s.map].lives>1?`<span style="color:#ff6b6b">${"&#9829;".repeat(l.livesLeft())}<span style="opacity:.3">${"&#9829;".repeat(Math.max(0,u.maps[s.map].lives-l.livesLeft()))}</span></span>`:""}
          <span class="gold">&#9679; <span data-coins>${s.coins}</span></span>
        </div>
      </div>
      <p class="gold shadow center" style="margin-top:14px" data-toast></p>
      ${l.isPaused()?'<div class="vbox center hint"><p class="shadow">PAUSED</p></div>':""}
      ${s.started||l.isPaused()?"":`<div class="vbox center hint" style="gap:14px">
        <p class="shadow blink">TAP TO START</p>
        <div class="hbox" style="justify-content:space-between;align-self:stretch"><p class="small shadow">&lt; LEFT SIDE<br>SWIM UP</p><p class="small shadow" style="text-align:right">RIGHT SIDE &gt;<br>${m(s.animal).dive.name}</p></div>
        ${u.maps[s.map].grotto?'<p class="small shadow">DIVE THROUGH <span class="gold">CRACKED FLOOR</span> FOR A BONUS</p>':""}
        <p class="small shadow">SWIM INTO <span class="gold">PIPES</span> TO TRAVEL</p>
      </div>`}
    </div>`,over:()=>{const a=w().find(r=>!y(r)),t=a?j(a,s.best,b):null,i=s.gained;return`<div class="screen">
      <div class="vbox center" style="gap:8px"><h1 style="font-size:24px;text-shadow:4px 4px 0 #e76e55">GAME OVER</h1><p class="small">${O(u.maps[s.map].name)} · ${O(u.difficulties[s.difficulty].name)} · RUN ${s.seed}</p></div>
      <div class="nes-container is-dark is-rounded vbox center" style="gap:8px;padding:12px">
        <p class="small">SCORE</p><div class="score">${$(s.score)}</div>
        <p>HI-SCORE ${$(s.best)}</p>
        <p class="small ${s.newBest?"gold":""}">${s.newBest?"NEW RECORD!":`${s.best-s.score+1} MORE TO BEAT IT`}</p>
        ${s.coins>0||s.grottoes>0||s.haul.doubloons+s.haul.bricks+s.haul.portals>0?`<p class="small gold">${[s.coins>0?`+${s.coins} COINS`:"",...[[s.haul.doubloons,"DOUBLOON","S"],[s.haul.bricks,"BRICK","S"],[s.haul.portals,"PORTAL","S"],[s.grottoes,"GROTTO","ES"]].map(([r,f,p])=>r>0?`${r} ${f}${r>1?p:""}`:"")].filter(Boolean).join(" &middot; ")}</p>`:""}
      </div>
      <div class="nes-container is-dark vbox card" style="gap:8px">
        <div class="hbox" style="justify-content:space-between"><span class="small">${m(s.animal).name}</span><span class="small gold">+${i.gained} XP</span></div>
        ${W(s.animal)}
        ${i.to>i.from?`<p class="gold center blink">LEVEL UP! ${i.from} &gt; ${i.to}</p>`:""}
        ${s.fresh.map(r=>`<div class="hbox center" style="gap:10px;justify-content:center">${I(r,2)}<span class="gold" style="font-size:10px">${m(r).name} UNLOCKED!</span></div>`).join("")}
      </div>
      ${a&&t?`<div class="nes-container is-dark with-title"><p class="title">NEXT UNLOCK</p>
        <div class="hbox" style="gap:12px">${I(a,3)}
          <div class="vbox grow" style="gap:8px">
            <div class="vbox" style="font-size:10px;gap:4px"><span>${m(a).name}</span><span class="small">${t.text}: ${t.have}/${t.need}</span></div>
            <progress class="nes-progress is-warning" value="${t.have}" max="${t.need||1}"></progress>
          </div>
        </div></div>`:""}
      <div class="grow"></div>
      <div class="stack">
        <button class="nes-btn is-primary lg" data-act="play">PLAY AGAIN</button>
        <button class="nes-btn ${s.flagged?"is-disabled":"is-error"}" data-act="unfair">${s.flagged?"MARKED. THANKS":"THAT FELT UNFAIR"}</button>
        <div class="pair"><button class="nes-btn" data-act="animals">ANIMALS</button><button class="nes-btn" data-act="menu">MENU</button></div>
      </div>
    </div>`}};function x(){o.innerHTML=Y[s.screen]()}const R=(a,t)=>{if(a==="play")return U();if(a==="pause"&&l.setPaused(!l.isPaused()),a==="unfair"&&!s.flagged){s.flagged=!0;const i=B();i.length&&(i[i.length-1].unfair=!0,h(N,JSON.stringify(i)))}(a==="menu"||a==="animals"||a==="maps")&&(l.stop(),s.screen=a,s.looking=s.animal),a==="map"&&t&&(s.map=t,h(d.map,t),s.screen="menu",k(),l.resize(v,t),A()),a==="difficulty"&&t&&(s.difficulty=t,h(d.difficulty,t)),a==="look"&&t&&(s.looking=t,y(t)&&(s.animal=t,h(d.animal,t))),x()};window.addEventListener("pointerdown",a=>{var i,r;if(s.screen!=="play")return;a.preventDefault();const t=(r=(i=a.target).closest)==null?void 0:r.call(i,"[data-act]");if(t){R(t.dataset.act,t.dataset.id);return}l.tap(a.clientX<window.innerWidth/2?"up":"down")}),e.addEventListener("click",a=>{if(s.screen==="play")return;const t=a.target.closest("[data-act]");t&&R(t.dataset.act,t.dataset.id)}),window.addEventListener("keydown",a=>{(a.key==="h"||a.key==="H")&&(l.showHitboxes=!l.showHitboxes),s.screen==="play"?(["ArrowUp","w","W"," "].includes(a.key)&&(a.preventDefault(),l.tap("up")),["ArrowDown","s","S"].includes(a.key)&&(a.preventDefault(),l.tap("down")),["p","P","Escape"].includes(a.key)&&R("pause")):(a.key==="Enter"||a.key===" ")&&!a.target.closest("button")&&(a.preventDefault(),U())}),x(),document.body.dataset.ready="1"}
