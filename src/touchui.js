// HUD v2: compact notifications that stack at the top left (never over the middle of the screen), a small
// level-up flourish instead of a full-screen takeover, and, on phones, a thumb cluster laid out on two arcs round
// JUMP that re-flows for walking, armed, driving and flying so no button ever sits on another.
import { G, clamp } from './util.js';

const $ = id => document.getElementById(id);
const I = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ICON = {
  'jump': I('<path d="M6 13l6-6 6 6"/><path d="M6 19l6-6 6 6" opacity=".55"/>'),
  't-trav': I('<path d="M4 21C5 11 11 5 20 3"/><circle cx="20" cy="3" r="1.6" fill="currentColor"/><path d="M4 21l3-1"/>'),
  't-atk': I('<path d="M12 2.5l2.3 6 6.2.4-4.8 4 1.6 6.3L12 15.7l-5.3 3.5 1.6-6.3-4.8-4 6.2-.4z"/>'),
  't-fire': I('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>'),
  't-dodge': I('<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>'),
  't-aim': I('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'),
  't-use': I('<path d="M14 4h5v16h-5"/><path d="M4 12h11M11 8l4 4-4 4"/>'),
  't-wpn': I('<path d="M3 10h14l2-2h2v4h-4l-1 2h-3l-1 4H8l1-4H3z"/>'),
  't-boost': I('<path d="M5 7l6 5-6 5M12 7l6 5-6 5"/>'),
  't-msl': I('<path d="M4 20L16 8M13 5l6 0 0 6M4 20l-1-4M4 20l4 1"/>'),
  't-roll': I('<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>'),
  't-flare': I('<path d="M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3.5 3.5M14.5 14.5L18 18M18 6l-3.5 3.5M9.5 14.5L6 18"/>'),
  't-view': I('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  't-throw': '',
};

const CSS = `
/* ---------- notifications: a compact stack at the top left ---------- */
#toasts{left:calc(12px + var(--sal))!important;right:auto!important;top:var(--toastTop,120px)!important;bottom:auto!important;transform:none!important;align-items:flex-start!important;width:min(300px,42vw)!important;gap:4px!important;pointer-events:none}
.toast{position:relative;padding:5px 10px 5px 11px!important;text-align:left!important;border-radius:9px!important;max-width:100%;opacity:1!important;animation:tSlide .22s ease-out;transition:opacity .35s,transform .35s;overflow:hidden}
.toast::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--tc,var(--hero))}
.toast b{display:block;font-size:12.5px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.01em}
.toast span{display:block;font-size:10.5px!important;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.toast i{position:absolute;left:0;bottom:0;height:2px;background:var(--tc,var(--hero));opacity:.6;animation:tLife var(--tl,3.2s) linear forwards}
.toast.out{opacity:0!important;transform:translateX(-14px)}
@keyframes tSlide{from{opacity:0;transform:translateX(-16px)}}@keyframes tLife{from{width:100%}to{width:0}}
.flying .toast{opacity:.9!important}
.touch .toast b{font-size:11.5px}.touch .toast span{font-size:10px!important}.touch #toasts{width:min(250px,36vw)!important}
/* streak callouts: a small banner under the wanted stars, not a shout in the middle of the screen */
#hxCall{top:calc(46px + var(--sat))!important}.hxC{animation-duration:1.3s!important}
.touch #hxCall{top:calc(60px + var(--sat))!important}
/* level up: the badge flares and an edge glow, no full-screen card */
#hxLevel{display:none!important}
#hxLvl.flare .hex{animation:lvFlare 1.6s ease-out}@keyframes lvFlare{0%{transform:scale(1);filter:none}15%{transform:scale(1.6);filter:drop-shadow(0 0 14px #ffd24a) brightness(1.4)}100%{transform:scale(1);filter:none}}
#lvGlow{position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;box-shadow:inset 0 0 90px 10px rgba(255,200,70,.55)}#lvGlow.on{animation:lvG 1.4s ease-out}@keyframes lvG{0%{opacity:0}15%{opacity:1}100%{opacity:0}}
/* contract results: a small card at the top left that never dims the game */
#hxResult{background:none!important;place-items:start!important;pointer-events:none!important}
#hxResult .card{pointer-events:auto;margin:calc(64px + var(--sat)) 0 0 calc(12px + var(--sal));width:min(270px,44vw)!important;padding:12px 14px 12px!important}
#hxResult h2{font-size:20px!important}#hxResult .med{width:44px!important;height:44px!important;font-size:20px!important;margin:6px auto!important}#hxResult .row2{margin:6px 0 8px!important;font-size:11px!important}#hxResult .row2 b{font-size:15px!important}#hxResult .hxBtn{padding:7px 14px;font-size:12px}
.touch #hxDaily{display:none!important}
#hxCombo{right:calc(18px + var(--sar))!important;top:calc(178px + var(--sat))!important}
.touch #hxCombo{right:auto!important;left:50%!important;top:calc(64px + var(--sat))!important;transform:translateX(-50%) skewX(-8deg)!important;text-align:center}.touch #hxCombo .m{font-size:26px!important}.touch #hxCombo .s{font-size:12px}
.touch #feed{display:none}

/* ---------- phone HUD: a tight status card at the top left ---------- */
.touch #loc{top:calc(6px + var(--sat));left:calc(8px + var(--sal));padding:5px 10px;max-width:min(260px,36vw);border-radius:11px}
.touch #place{font-size:12.5px}.touch #meta{font-size:10px}
.touch #bars{top:calc(52px + var(--sat))!important;left:calc(8px + var(--sal));width:min(190px,30vw)!important;padding:5px 9px 7px;border-radius:11px}
.touch #heroName{font-size:10px;margin-bottom:2px}.touch .bar{height:5px;margin-top:3px}
.touch #hxLvl{top:calc(100px + var(--sat))!important;left:calc(10px + var(--sal))}.touch #hxLvl .hex{width:26px;height:30px;font-size:12px}.touch #hxLvl .bar{width:110px;height:4px}.touch #hxLvl small{font-size:9px}
.touch #wpn{display:none!important}
.touch #speedo{right:auto!important;left:50%;transform:translateX(-50%);bottom:auto!important;top:calc(86px + var(--sat));font-size:24px!important}
.touch #cash{top:calc(36px + var(--sat))!important;font-size:15px!important}
.touch.inmission #bars{top:calc(56px + var(--sat))!important}

/* ---------- phone controls: two arcs round JUMP ---------- */
.touch #tb{display:block;width:var(--tbw,300px)!important;height:var(--tbh,280px)!important}
.tbn{display:grid;grid-template-rows:auto auto;place-items:center;align-content:center;gap:1px;background:radial-gradient(circle at 50% 30%,rgba(40,50,70,.55),rgba(8,12,20,.55))!important;border:1.5px solid rgba(255,255,255,.26)!important;box-shadow:0 4px 14px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.12);color:#eef4ff;transition:transform .08s,background .08s,box-shadow .12s,opacity .2s;touch-action:none}
.tbn svg{width:calc(var(--z,60px)*.34);height:calc(var(--z,60px)*.34);filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
.tbn em{font:800 8.5px/1 system-ui;letter-spacing:.08em;font-style:normal;opacity:.85;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.tbn.dn{transform:scale(.9);background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.4),rgba(255,255,255,.16))!important;box-shadow:0 0 18px var(--glow,rgba(255,255,255,.35))}
#t-jump{border-width:2px!important}
#t-trav{border-color:var(--hero)!important;color:var(--hero);--glow:var(--hero)}
#t-fire{border-color:#ff6a5a!important;color:#ff9a8a;--glow:#ff5a4a}
.intank #t-fire,.intank #t-atk{display:grid!important}.intank #t-aim,.intank #t-wpn{display:none!important}
.touch #trb{gap:5px}.touch #trb button{width:34px!important;height:34px!important;font-size:16px!important;border-radius:10px}
#t-use{border-color:#ffd24a!important;color:#ffd24a;animation:usePulse 1.6s ease-in-out infinite}@keyframes usePulse{50%{box-shadow:0 0 16px rgba(255,210,74,.55)}}
#t-use em{font-size:9.5px}
#t-throw{border-color:#ffb060!important;color:#ffd0a0}#t-throw em{font-size:14px;letter-spacing:0}
#t-wpn em{font-size:8px}#t-wpn b{font:800 11px/1 system-ui;font-variant-numeric:tabular-nums;color:#fff}
#t-aim.on{background:radial-gradient(circle,rgba(255,255,255,.45),rgba(255,255,255,.15))!important}
#t-boost{border-color:#ffa040!important;color:#ffb060}#t-msl{border-color:#ff6a5a!important;color:#ff8a7a}#t-flare{border-color:#ffe080!important;color:#ffe9a0}#t-roll{border-color:#80d0ff!important;color:#a8e0ff}
.touch #powers{position:absolute;left:auto!important;transform:none!important;gap:8px}
.touch .pw{width:var(--pws,50px)!important;height:var(--pws,50px)!important;border-radius:50%!important}.touch .pw b{line-height:calc(var(--pws,50px) - 16px)!important;font-size:19px!important}.touch .pw small{font-size:7.5px;letter-spacing:.02em}
#stick{width:116px;height:116px;background:radial-gradient(circle,rgba(255,255,255,.04),rgba(255,255,255,.1))}#stick i{background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.55),rgba(255,255,255,.22));box-shadow:0 2px 10px rgba(0,0,0,.4)}
#stick.on{background:radial-gradient(circle,rgba(255,255,255,.06),rgba(255,255,255,.14))}
`;

// slots on the two arcs: [ring, angle in degrees (180 = left of JUMP, 90 = straight above), size]
const LAYOUT = {
  foot: { 't-jump': [0, 0, 84], 't-trav': [1, 180, 70], 't-atk': [1, 134, 66], 't-dodge': [1, 88, 58], 't-use': [2, 170, 58], 't-throw': [2, 146, 52], 't-wpn': [2, 84, 52] },
  armed: { 't-jump': [0, 0, 84], 't-trav': [1, 180, 70], 't-fire': [1, 134, 74], 't-dodge': [1, 88, 58], 't-use': [2, 170, 58], 't-throw': [2, 149, 50], 't-aim': [2, 128, 50], 't-atk': [2, 106, 48], 't-wpn': [2, 84, 52] },
  tank: { 't-jump': [0, 0, 84], 't-use': [1, 180, 62], 't-fire': [1, 128, 80], 't-atk': [1, 84, 62] },
  car: { 't-jump': [0, 0, 84], 't-use': [1, 180, 64], 't-fire': [1, 134, 70], 't-atk': [1, 88, 56], 't-wpn': [2, 100, 52] },
  air: { 't-jump': [0, 0, 84], 't-boost': [1, 180, 70], 't-fire': [1, 134, 74], 't-flare': [1, 88, 56], 't-use': [2, 172, 50], 't-msl': [2, 148, 58], 't-roll': [2, 122, 54], 't-view': [2, 98, 50] },
};
const ALL = ['t-jump', 't-trav', 't-atk', 't-dodge', 't-use', 't-fire', 't-throw', 't-aim', 't-wpn', 't-boost', 't-msl', 't-flare', 't-roll', 't-view'];

export function installHudV2(UI) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const glow = document.createElement('div'); glow.id = 'lvGlow'; document.body.appendChild(glow);
  // icons and a label slot in every touch button; the game sets labels through UI.btnLabel
  for (const id of ALL) { const b = $(id); if (!b) continue; const t = b.textContent; b.innerHTML = (ICON[id] ?? ICON.jump) + `<em>${t}</em>`; }
  $('t-jump').innerHTML = ICON.jump + '<em>JUMP</em>';
  UI.btnLabel = (id, text) => { const b = $(id); if (!b) return; let e = b.querySelector('em'); if (!e) { e = document.createElement('em'); b.appendChild(e); } if (e.textContent !== text) e.textContent = text; };
  UI.wpnBtn = (name, ammo) => { const b = $('t-wpn'), h = name === 'FISTS' ? ICON['t-wpn'] + '<em>GUNS</em>' : ICON['t-wpn'] + (ammo != null ? `<b>${ammo}</b>` : '') + `<em>${name}</em>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } };

  // ---------- notifications ----------
  const live = new Map();
  const place = () => {   // the stack starts just below whatever sits at the top left
    let y = 60; for (const id of ['loc', 'bars', 'hxLvl', 'hxMission']) { const e = $(id); if (!e || !e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.left < innerWidth * 0.4 && r.top < innerHeight * 0.45 && r.height > 0) y = Math.max(y, r.bottom); }
    document.documentElement.style.setProperty('--toastTop', (y + 6) + 'px');
  };
  const colorFor = t => /level|complete|cleared|arrived|recovered|best|streak/i.test(t) ? '#ffd24a' : /alert|police|wanted|tank|inbound|knocked|down|flooded|destroyed|not enough|unavailable|locked|collision/i.test(t) ? '#ff6a5a' : /route|welcome|airport|km outside|travel/i.test(t) ? '#5ac8ff' : '';
  UI.toast = (title, sub, o = {}) => {
    const box = $('toasts'); place();
    const kill = e => { if (e.dead) return; e.dead = true; live.delete(e.firstChild.textContent); e.classList.add('out'); setTimeout(() => e.remove(), 360); };
    const old = live.get(title); if (old) { old.querySelector('span') ? (old.querySelector('span').textContent = sub || '') : 0; clearTimeout(old.tm); old.tm = setTimeout(() => kill(old), o.ms || 3200); return; }
    const d = document.createElement('div'); d.className = 'toast glass'; const c = o.col || colorFor(title); if (c) d.style.setProperty('--tc', c);
    const ms = o.ms || (UI.touch ? 2800 : 3400); d.style.setProperty('--tl', ms + 'ms');
    d.innerHTML = `<b></b>${sub ? '<span></span>' : ''}<i></i>`; d.firstChild.textContent = title; if (sub) d.children[1].textContent = sub;
    box.appendChild(d); live.set(title, d);
    d.tm = setTimeout(() => kill(d), ms);
    const max = UI.touch ? 2 : 3; const alive = [...box.children].filter(e => !e.dead); for (let i = 0; i < alive.length - max; i++) { clearTimeout(alive[i].tm); kill(alive[i]); }
  };
  UI.levelUp = (n, cash) => { UI.xpBar && UI.xpBar(); const l = $('hxLvl'); l.classList.remove('flare'); void l.offsetWidth; l.classList.add('flare'); glow.classList.remove('on'); void glow.offsetWidth; glow.classList.add('on');
    UI.toast(`Level ${n} reached`, `+1 perk point · +$${cash.toLocaleString()} · tap the badge`, { col: '#ffd24a', ms: 4200 }); };
  const ct = UI.callout; UI.callout = (text, k = 2) => { ct.call(UI, text, k); const d = $('hxCall').firstChild; if (d) d.style.fontSize = (UI.touch ? 16 + Math.min(5, k) * 2 : 22 + Math.min(5, k) * 2.5) + 'px'; };
  UI.challengeTick = () => { UI.dailyDraw && UI.dailyDraw(); };
  const kf = UI.killfeed; UI.killfeed = (n, head) => { if (!UI.touch) return kf.call(UI, n, head); };

  // ---------- touch layout ----------
  let key = '';
  UI.layoutTouch = force => {
    if (!UI.touch) return; const p = G.player; if (!p) return; const W = G.weapons, armed = !!(W && W.current);
    const tank = p.mode === 'car' && p.car && p.car.m && p.car.m.tank, mode = p.mode === 'air' && p.craft ? 'air' : tank ? 'tank' : p.mode === 'car' ? 'car' : armed ? 'armed' : 'foot', s = clamp(Math.min(innerHeight / 400, innerWidth / 820), 0.74, 1.2);
    const k = mode + s.toFixed(2) + innerWidth; if (k === key && !force) return; key = k;
    const L = LAYOUT[mode], cx = 50 * s, cy = 50 * s, R1 = 100 * s, R2 = 176 * s;
    for (const id of ALL) { const b = $(id); if (!b) continue; const q = L[id]; if (!q) { b.style.visibility = 'hidden'; b.style.pointerEvents = 'none'; continue; }
      const [ring, ang, size] = q, R = ring === 0 ? 0 : ring === 1 ? R1 : R2, a = ang * Math.PI / 180, z = size * s;
      b.style.visibility = ''; b.style.pointerEvents = 'auto'; b.style.width = b.style.height = z + 'px'; b.style.setProperty('--z', z + 'px');
      b.style.right = (cx - R * Math.cos(a) - z / 2) + 'px'; b.style.bottom = (cy + R * Math.sin(a) - z / 2) + 'px'; }
    const tb = $('tb'); tb.style.setProperty('--tbw', (cx + R2 + 40 * s) + 'px'); tb.style.setProperty('--tbh', (cy + R2 + 40 * s) + 'px');
    // powers sit in a row along the bottom, just left of the cluster
    const pw = $('powers'), ps = 50 * s; pw.style.setProperty('--pws', ps + 'px'); pw.style.right = `calc(${(cx + R1 + 50 * s + 22)}px + var(--sar))`; pw.style.bottom = `calc(${10}px + var(--sab))`;
    document.body.classList.toggle('armed', armed); document.body.classList.toggle('intank', !!tank);
    // in a tank its own guns are always live: FIRE is the main cannon, HIT the machine gun
    UI.btnLabel('t-fire', tank ? 'CANNON' : 'FIRE'); UI.btnLabel('t-atk', tank ? 'MG' : 'HIT');
  };
  addEventListener('resize', () => UI.layoutTouch(true));
}

// the fire button doubles as a look pad: hold to shoot and drag your thumb to aim, like a console trigger and stick
export function dragLook(el) {
  let id = -1, lx = 0, ly = 0;
  el.addEventListener('pointerdown', e => { id = e.pointerId; lx = e.clientX; ly = e.clientY; });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id || !G.input) return; G.input.lookX += (e.clientX - lx) * 0.0046; G.input.lookY += (e.clientY - ly) * 0.0038; lx = e.clientX; ly = e.clientY; });
  const up = e => { if (e.pointerId === id) id = -1; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
