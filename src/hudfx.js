// The reward HUD: level badge and XP bar, the combo meter, floating world text, streak callouts, the level-up screen,
// the mission card and results, the perk screen, and the daily challenges. Its own CSS, injected once.
import * as THREE from 'three';
import { G, clamp } from './util.js';
import { PERKS } from './progress.js';

const CSS = `
.hx{position:absolute;pointer-events:none;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#eef4ff}
.chamf{clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);background:linear-gradient(135deg,rgba(14,18,30,.82),rgba(8,10,18,.7));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#hxLvl{left:calc(12px + var(--sal));top:calc(130px + var(--sat));display:flex;align-items:center;gap:8px}
#hxLvl .hex{width:34px;height:38px;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:linear-gradient(160deg,#ffe08a,#d89a20);display:grid;place-items:center;font:900 15px/1 system-ui;color:#1a1204;text-shadow:0 1px 0 rgba(255,255,255,.4)}
#hxLvl .bar{width:150px;height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden;box-shadow:0 0 0 1px rgba(255,210,100,.2)}
#hxLvl .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4ab8ff,#8fe8ff);box-shadow:0 0 10px #4ab8ff;transition:width .35s cubic-bezier(.2,.9,.3,1.2)}
#hxLvl small{display:block;font:700 10px system-ui;letter-spacing:.12em;color:#9fb0c8;margin-bottom:3px}
#hxLvl .pts{font:800 10px system-ui;color:#ffd24a;margin-left:6px}
.touch #hxLvl{top:calc(134px + var(--sat))}
#hxCombo{right:calc(18px + var(--sar));top:60%;text-align:right;opacity:0;transform:translateX(30px) skewX(-8deg);transition:opacity .2s,transform .25s}
#hxCombo.on{opacity:1;transform:translateX(0) skewX(-8deg)}
#hxCombo .m{font:italic 900 52px/0.9 system-ui;background:linear-gradient(180deg,#fff6c8,#ffb020 60%,#ff6a10);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 8px rgba(255,120,0,.45))}
#hxCombo .s{font:800 18px system-ui;letter-spacing:.04em;text-shadow:0 2px 6px #000}
#hxCombo .k{height:4px;margin-top:6px;background:rgba(255,255,255,.15);border-radius:2px;overflow:hidden}#hxCombo .k i{display:block;height:100%;background:linear-gradient(90deg,#ff6a10,#ffd24a)}
#hxCombo.pop .m{animation:hxPop .22s ease-out}@keyframes hxPop{0%{transform:scale(1.35)}100%{transform:scale(1)}}
#hxCombo.bank{opacity:0;transform:translateY(-40px) skewX(-8deg);transition:opacity .6s,transform .6s}
#hxFloats{inset:0}.hxF{position:absolute;font:italic 900 15px system-ui;letter-spacing:.04em;white-space:nowrap;text-shadow:0 2px 4px #000,0 0 12px currentColor;transform:translate(-50%,-50%);will-change:transform,opacity}
#hxCall{left:50%;top:26%;transform:translateX(-50%);text-align:center}
.hxC{font:italic 900 38px/1 system-ui;letter-spacing:.06em;white-space:nowrap;background:linear-gradient(180deg,#fff,#ffd24a 55%,#ff7a10);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 10px rgba(0,0,0,.7));animation:hxCall 1.5s cubic-bezier(.2,1.4,.4,1) forwards}
@keyframes hxCall{0%{opacity:0;transform:scale(2.2)}12%{opacity:1;transform:scale(1)}75%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.9) translateY(-14px)}}
#hxLevel,#hxResult,#hxPerks{position:fixed!important}
#hxLevel{inset:0;display:none;place-items:center;background:radial-gradient(circle at 50% 45%,rgba(255,200,80,.28),rgba(0,0,0,.55) 60%);z-index:90}
#hxLevel.on{display:grid;animation:hxFade 2.8s forwards}@keyframes hxFade{0%{opacity:0}8%{opacity:1}80%{opacity:1}100%{opacity:0}}
#hxLevel .burst{position:absolute;left:50%;top:45%;width:900px;height:900px;margin:-450px;background:repeating-conic-gradient(from 0deg,rgba(255,220,120,.18) 0 6deg,transparent 6deg 18deg);animation:hxSpin 6s linear infinite;mask:radial-gradient(circle,#000 20%,transparent 60%);-webkit-mask:radial-gradient(circle,#000 20%,transparent 60%)}
@keyframes hxSpin{to{transform:rotate(360deg)}}
#hxLevel .card{position:relative;text-align:center}#hxLevel h1{margin:0;font:italic 900 86px/1 system-ui;background:linear-gradient(180deg,#fff,#ffd24a 50%,#ff8a10);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 18px rgba(0,0,0,.6))}
#hxLevel p{margin:6px 0 0;font:800 16px system-ui;letter-spacing:.24em;color:#ffe9b0}#hxLevel b{display:block;margin-top:12px;font:700 14px system-ui;color:#cfe6ff;letter-spacing:.06em}
#hxMission{left:50%;top:calc(46px + var(--sat));transform:translateX(-50%);min-width:300px;max-width:min(92vw,460px);padding:10px 16px 10px 14px;display:none;align-items:center;gap:12px}
#hxMission.on{display:flex}#hxMission .ic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font:900 20px system-ui;color:#0a0c12;flex:none}
#hxMission .tx{flex:1;min-width:0}#hxMission .tt{font:900 11px system-ui;letter-spacing:.2em;opacity:.85}#hxMission .gl{font:700 14px system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#hxMission .tm{font:italic 900 24px system-ui;font-variant-numeric:tabular-nums;text-align:right}#hxMission .ds{font:700 11px system-ui;color:#9fb0c8;text-align:right}
#hxResult{inset:0;display:none;place-items:center;background:rgba(0,0,0,.45);z-index:91;pointer-events:auto}#hxResult.on{display:grid}
#hxResult .card{width:min(92vw,420px);padding:26px 24px 20px;text-align:center}#hxResult h2{margin:0 0 4px;font:italic 900 34px system-ui;letter-spacing:.04em}
#hxResult .med{width:96px;height:96px;margin:14px auto;border-radius:50%;display:grid;place-items:center;font:900 40px system-ui;color:#1a1204;box-shadow:inset 0 -6px 12px rgba(0,0,0,.35),0 8px 30px rgba(0,0,0,.5);animation:hxMed .6s cubic-bezier(.2,1.6,.4,1)}
@keyframes hxMed{0%{transform:scale(0) rotate(-90deg)}100%{transform:scale(1) rotate(0)}}
#hxResult .row2{display:flex;justify-content:space-around;margin:10px 0 16px;font:800 13px system-ui;color:#cfe0f4}#hxResult .row2 b{display:block;font:italic 900 22px system-ui;color:#fff}
.hxBtn{pointer-events:auto;cursor:pointer;border:0;padding:11px 20px;font:800 14px system-ui;letter-spacing:.06em;color:#1a1204;background:linear-gradient(180deg,#ffe08a,#e0a020);clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.hxBtn.alt{background:linear-gradient(180deg,#3a4458,#262e3e);color:#eef4ff}
#hxPerks{inset:0;display:none;place-items:center;background:rgba(4,6,12,.7);z-index:92;pointer-events:auto}#hxPerks.on{display:grid}
#hxPerks .card{width:min(94vw,720px);max-height:90vh;overflow:auto;padding:20px}#hxPerks h2{margin:0;font:italic 900 30px system-ui}#hxPerks .sub{color:#9fb0c8;font:600 13px system-ui;margin:4px 0 14px}
#hxPerks .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.hxPk{padding:14px;cursor:pointer;border:1px solid rgba(255,210,100,.15);transition:transform .12s}.hxPk:hover{transform:translateY(-2px)}.hxPk .i{font:900 26px system-ui;color:#ffd24a}.hxPk b{display:block;font:900 15px system-ui;margin:4px 0}.hxPk p{margin:0 0 10px;font:500 12px system-ui;color:#9fb0c8}
.hxPk .pips{display:flex;gap:4px}.hxPk .pips i{flex:1;height:6px;background:rgba(255,255,255,.12);clip-path:polygon(3px 0,100% 0,calc(100% - 3px) 100%,0 100%)}.hxPk .pips i.on{background:linear-gradient(90deg,#ffd24a,#ff9a10);box-shadow:0 0 8px #ffb020}
.hxPk.max{opacity:.6}.hxPk.no{cursor:default}
#hxDaily{right:calc(12px + var(--sar));top:calc(190px + var(--sat));width:250px;padding:10px 12px;display:none}#hxDaily.on{display:block;animation:hxIn .4s ease-out}
@keyframes hxIn{from{opacity:0;transform:translateX(20px)}}
#hxDaily h4{margin:0 0 6px;font:900 11px system-ui;letter-spacing:.2em;color:#ffd24a}.hxD{margin:6px 0;font:600 12px system-ui}.hxD .b{height:4px;margin-top:3px;background:rgba(255,255,255,.12);border-radius:2px;overflow:hidden}.hxD .b i{display:block;height:100%;background:linear-gradient(90deg,#4ab8ff,#8fe8ff)}.hxD.done{color:#7dff9a}.hxD.done .b i{background:#7dff9a}
.scoped #hxCombo,.scoped #hxDaily,.bcam #hxLvl,.bcam #hxMission,.bcam #hxDaily,.flying #hxDaily{display:none!important}
.touch #hxCombo{right:calc(var(--sar) + 25%);top:42%}.touch #hxCombo .m{font-size:38px}
.touch.inmission #loc{display:none}.touch #hxDaily.on{right:auto;left:50%;transform:translateX(-50%);top:calc(64px + var(--sat));animation:none;width:240px}.touch #hxMission{top:calc(8px + var(--sat));left:calc(12px + var(--sal));transform:none;min-width:0;max-width:46vw;padding:6px 10px;gap:8px}.touch #hxMission .ic{width:28px;height:28px;font-size:15px}.touch #hxMission .gl{font-size:12px}.touch #hxMission .tm{font-size:18px}.touch #hxMission .ds{font-size:10px}
@media (max-width:760px){#hxCombo .m{font-size:40px}.hxC{font-size:28px}#hxLevel h1{font-size:60px}#hxDaily{display:none!important}}
`;
const fmtT = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); };
const MED = [['FAILED', '#5a6070', '✕'], ['BRONZE', 'linear-gradient(160deg,#f0b080,#a8582a)', 'B'], ['SILVER', 'linear-gradient(160deg,#ffffff,#9aa4b0)', 'S'], ['GOLD', 'linear-gradient(160deg,#fff2a8,#e0a020)', 'G']];

export function installHud(UI) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const hud = document.getElementById('hud'), el = (id, cls, html = '') => { const d = document.createElement('div'); d.id = id; d.className = 'hx ' + (cls || ''); d.innerHTML = html; return d; };
  const lvl = el('hxLvl', '', '<div class="hex">1</div><div><small>LEVEL <span class="pts"></span></small><div class="bar"><i></i></div></div>');
  const combo = el('hxCombo', '', '<div class="m">x1</div><div class="s">0</div><div class="k"><i></i></div>');
  const floats = el('hxFloats'), call = el('hxCall'), mission = el('hxMission', 'chamf', '<div class="ic"></div><div class="tx"><div class="tt"></div><div class="gl"></div></div><div><div class="tm"></div><div class="ds"></div></div>');
  const daily = el('hxDaily', 'chamf');
  for (const d of [lvl, combo, floats, call, mission, daily]) hud.appendChild(d);
  const level = el('hxLevel', '', '<div class="burst"></div><div class="card"><p>LEVEL UP</p><h1>1</h1><b></b></div>'), result = el('hxResult', '', '<div class="card chamf"></div>'), perks = el('hxPerks', '', '<div class="card chamf"></div>');
  for (const d of [level, result, perks]) document.body.appendChild(d);
  lvl.style.pointerEvents = 'auto'; lvl.style.cursor = 'pointer'; lvl.onclick = () => UI.openPerks();
  const pool = []; for (let i = 0; i < 24; i++) { const f = document.createElement('div'); f.className = 'hxF'; f.style.opacity = 0; floats.appendChild(f); pool.push({ el: f, t: 0, life: 0, pos: new THREE.Vector3() }); } let pi = 0;
  const _p = new THREE.Vector3();

  Object.assign(UI, {
    xpBar() { const P = G.progress; if (!P) return; lvl.querySelector('.hex').textContent = P.level; lvl.querySelector('.bar i').style.width = (P.xp / P.need() * 100).toFixed(1) + '%'; lvl.querySelector('.pts').textContent = P.points ? `· ${P.points} PERK POINT${P.points > 1 ? 'S' : ''} — TAP` : ''; },
    floatText(pos, text, col = '#ffd24a', scale = 1) { const f = pool[pi = (pi + 1) % pool.length]; f.el.textContent = text; f.el.style.color = col; f.el.style.fontSize = (15 * scale) + 'px'; f.t = 0; f.life = 1.3; f.pos.copy(pos); f.dx = (Math.random() - 0.5) * 30; const now = performance.now(); this.fStack = now - (this.fLast || 0) < 500 ? (this.fStack + 1) % 5 : 0; this.fLast = now; f.oy = this.fStack * 24; },
    floatsFrame(dt) { dt = clamp(dt, 0, 0.1); const W = innerWidth, H = innerHeight, cam = G.camera; for (const f of pool) { if (f.t >= f.life) continue; f.t += dt; const k = f.t / f.life; _p.copy(f.pos).project(cam); if (_p.z > 1) { f.el.style.opacity = 0; continue; }
      const x = (_p.x + 1) / 2 * W + f.dx * k, y = (1 - _p.y) / 2 * H - 50 * k - (f.oy || 0), s = k < 0.12 ? 0.6 + k / 0.12 * 0.6 : 1.2 - Math.min(0.2, (k - 0.12)); f.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`; f.el.style.left = 0; f.el.style.top = 0; f.el.style.opacity = k > 0.75 ? (1 - k) / 0.25 : 1; } },
    comboShow(C) { combo.classList.add('on'); combo.classList.remove('bank'); const m = 'x' + C.mult; if (combo.querySelector('.m').textContent !== m) { combo.querySelector('.m').textContent = m; combo.classList.remove('pop'); void combo.offsetWidth; combo.classList.add('pop'); }
      combo.querySelector('.s').textContent = C.score.toLocaleString(); combo.querySelector('.k i').style.width = clamp(C.t / (4 + 0.6 * G.progress.perk('flow')) * 100, 0, 100) + '%'; },
    comboBank(C) { combo.classList.add('bank'); combo.querySelector('.s').textContent = `BANKED ${C.score.toLocaleString()}`; setTimeout(() => combo.classList.remove('on', 'bank'), 700); },
    callout(text, k = 2) { const d = document.createElement('div'); d.className = 'hxC'; d.textContent = text; d.style.fontSize = (30 + Math.min(5, k) * 4) + 'px'; call.innerHTML = ''; call.appendChild(d); },
    levelUp(n, cash) { level.querySelector('h1').textContent = n; level.querySelector('b').textContent = `+1 PERK POINT · +$${cash.toLocaleString()} · tap your level badge to spend`; level.classList.remove('on'); void level.offsetWidth; level.classList.add('on'); level.onanimationend = e => { if (e.animationName === 'hxFade') level.classList.remove('on'); }; clearTimeout(this.lvT); this.lvT = setTimeout(() => level.classList.remove('on'), 6000); UI.xpBar(); },
    missionStart(A) { mission.classList.add('on'); mission.querySelector('.ic').style.background = A.info.col; mission.querySelector('.ic').textContent = A.info.icon; mission.querySelector('.tt').textContent = A.info.title.toUpperCase() + ' CONTRACT'; mission.querySelector('.tt').style.color = A.info.col; UI.callout(A.info.title.toUpperCase(), 3); },
    missionFrame() { const A = G.missions && G.missions.active; document.body.classList.toggle('inmission', !!A); if (!A) { mission.classList.remove('on'); return; } mission.querySelector('.gl').textContent = A.goal; const left = A.limit - A.t; mission.querySelector('.tm').textContent = fmtT(A.t); mission.querySelector('.tm').style.color = A.t <= A.par ? '#ffe08a' : A.t <= A.par * 1.35 ? '#e8eef4' : '#f0b080';
      const w = A.where; mission.querySelector('.ds').textContent = (w ? Math.round(Math.hypot(w.x - G.player.pos.x, w.z - G.player.pos.z)) + ' m · ' : '') + (A.t <= A.par ? 'gold pace' : A.t <= A.par * 1.35 ? 'silver pace' : 'bronze') + (left < 30 ? ` · ${Math.ceil(left)} s left` : ''); },
    missionEnd(A, win, medal, t, pay, why) { mission.classList.remove('on'); const M = MED[medal], card = result.querySelector('.card'), best = G.progress ? G.progress.best['m_' + A.kind] || 0 : 0;
      card.innerHTML = `<div style="font:900 11px system-ui;letter-spacing:.24em;color:${A.info.col}">${A.info.title.toUpperCase()} CONTRACT</div><h2>${win ? 'COMPLETE' : 'FAILED'}</h2>${win ? '' : `<div style="color:#9fb0c8;font:600 13px system-ui">${why || ''}</div>`}
        <div class="med" style="background:${M[1]}">${M[2]}</div><div style="font:900 14px system-ui;letter-spacing:.2em">${M[0]}</div>
        <div class="row2"><div>TIME<b>${fmtT(t)}</b></div><div>GOLD<b>${fmtT(A.par)}</b></div><div>PAID<b>$${(pay || 0).toLocaleString()}</b></div></div>
        <div style="color:#9fb0c8;font:600 12px system-ui;margin-bottom:14px">Best medal: ${MED[best][0].toLowerCase()}${medal < 3 && win ? ' · beat the gold time for 80% more pay' : ''}</div><button class="hxBtn">CONTINUE</button>`;
      result.classList.add('on'); const close = () => { result.classList.remove('on'); }; card.querySelector('button').onclick = close; setTimeout(close, 6000); },
    openPerks() { const P = G.progress; if (!P) return; const card = perks.querySelector('.card'); const draw = () => {
        card.innerHTML = `<h2>Perks</h2><div class="sub">Level ${P.level} · ${P.points} point${P.points === 1 ? '' : 's'} to spend · earn one every level</div><div class="grid">${PERKS.map(k => { const r = P.perk(k.id); return `<div class="hxPk chamf ${r >= k.max ? 'max' : P.points ? '' : 'no'}" data-k="${k.id}"><div class="i">${k.icon}</div><b>${k.name}</b><p>${k.desc}</p><div class="pips">${Array.from({ length: k.max }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')}</div></div>`; }).join('')}</div><div style="margin-top:16px;text-align:right"><button class="hxBtn">DONE</button></div>`;
        card.querySelector('.hxBtn').onclick = () => { perks.classList.remove('on'); if (G.state === 'perks') G.setState('play'); };
        card.querySelectorAll('.hxPk').forEach(d => d.onclick = () => { const k = PERKS.find(x => x.id === d.dataset.k); if (!P.points || P.perk(k.id) >= k.max) { G.audio.deny && G.audio.deny(); return; } P.points--; P.perks[k.id] = P.perk(k.id) + 1; P.save(); G.audio.fanfare && G.audio.fanfare(0.5); UI.xpBar(); draw(); }); };
      draw(); perks.classList.add('on'); if (G.state === 'play') G.setState('perks'); },
    challengeTick(c) { UI.toast('Daily · ' + c.text, `${c.n.toLocaleString()} / ${c.goal.toLocaleString()}`); UI.dailyDraw(); },
    challengeDone(c) { UI.callout('CHALLENGE COMPLETE', 4); UI.toast('Daily challenge complete', c.text + ' · +400 XP · +$2,000'); UI.dailyDraw(true); },
    dailyDraw(show) { const P = G.progress; if (!P || !P.daily) return; daily.innerHTML = `<h4>DAILY CHALLENGES · ${P.streakDays}-DAY STREAK</h4>` + P.daily.list.map(c => `<div class="hxD ${c.done ? 'done' : ''}">${c.done ? '✓ ' : ''}${c.text}<div class="b"><i style="width:${(c.n / c.goal * 100).toFixed(0)}%"></i></div></div>`).join('');
      if (show) { daily.classList.add('on'); clearTimeout(this.dT); this.dT = setTimeout(() => daily.classList.remove('on'), 7000); } },
    dailyWelcome(P) { UI.dailyDraw(true); UI.toast(P.streakDays > 1 ? `${P.streakDays}-day streak!` : 'Daily challenges', 'Three new challenges today · finish all three for a bonus'); },
  });
  UI.xpBar(); UI.dailyDraw();
}
