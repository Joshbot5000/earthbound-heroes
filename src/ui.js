// Input (keyboard + mouse, touch, gamepad), the HUD, radar, and the tap-anywhere globe map.
import * as THREE from 'three';
import { G, clamp, rad, isTouch } from './util.js';
import { Geo, BLOCK, CH } from './geo.js';
import { HEROES } from './powers.js';
import { City } from './city.js';
import { Landmarks } from './landmarks.js';
import { WEAPONS, BY_ID, DEFAULT_LOADOUT } from './weapons.js';
import { dragLook } from './touchui.js';
import { MapTiles } from './maptiles.js';

const $ = id => document.getElementById(id);
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'lf', ArrowLeft: 'lf', KeyD: 'rt', ArrowRight: 'rt', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyE: 'traverse', KeyQ: 'p1', KeyR: 'p2', KeyX: 'p3', KeyC: 'dodge', KeyF: 'interact', Enter: 'interact', KeyV: 'melee', KeyT: 'reload', KeyG: 'throw', KeyB: 'tcycle', KeyZ: 'aimToggle' };
const SLOTKEYS = { Digit0: 0, Backquote: 0, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 };
const HELP = [['Throw grenade / Molotov', 'G throw · B switch · THROW (hold to switch)'], ['Shops', 'Walk to a gun or clothes shop door · F'], ['Fly (jets, helicopters)', 'Space / C throttle or climb · stick back to climb, hold for a loop · hold left/right to barrel roll · FIRE guns · Q lock-on missile · Shift BOOST · R flares · V cockpit · F bail out'], ['Move', 'W A S D · left stick'], ['Look', 'Mouse · drag right side'], ['Jump / double jump', 'Space · JUMP'], ['Sprint', 'Shift · push stick fully'],
  ['Swing / traverse (hold)', 'E · HOLD'], ['Change direction mid-swing', 'Steer, or let go and press E again'], ['Swing jump', 'Space while swinging'], ['Web wings (Vesper)', 'Hold Space while falling'],
  ['Fire', 'Left mouse · FIRE'], ['Aim / scope', 'Right-click or Z to toggle aim on/off (Ctrl+click on Mac) · first person · scroll = zoom · hold Shift = hold breath · use the drop marks for range'], ['Choose weapon', '1–5, 0 fists, scroll · GUN'], ['Reload', 'T (automatic when empty)'], ['Melee', 'V · HIT'], ['Arsenal', 'Tab · hold GUN'],
  ['Dodge', 'C · DODGE'], ['Powers', 'Q · R · X'], ['Enter / leave car', 'F · CAR'], ['Wall-run / climb', 'Run or jump into a wall and keep pushing'], ['Switch hero', 'Z · ⇄'], ['World map', 'M · 🌍'], ['Where am I (local map)', 'N · tap the minimap'], ['Pause', 'Esc · Ⅱ']];

export class UI {
  constructor() {
    const I = G.input = { mx: 0, my: 0, lookX: 0, lookY: 0, down: {}, hit: {} }; this.keys = {}; this.touch = isTouch(); this.stick = { id: -1, x: 0, y: 0 }; this.lookId = -1; this.tAcc = 0; this.toasts = [];
    document.body.classList.toggle('touch', this.touch);
    const press = (k, v) => { if (v && !I.down[k]) I.hit[k] = true; I.down[k] = v; };
    this.press = press;
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return; const k = KEYS[e.code];
      if (k) { if (!e.repeat) { this.keys[k] = true; press(k, true); } e.preventDefault(); }
      if (e.repeat) return;
      if (e.code === 'KeyM') G.state === 'map' ? G.closeMap() : G.state === 'play' && G.openMap();
      if (e.code === 'KeyN' || (e.code === 'Escape' && G.state === 'lmap')) G.state === 'lmap' ? G.closeLocal() : G.state === 'play' && G.openLocal();
      if (e.code === 'KeyZ' && G.state === 'play') G.cycleHero();
      if ((e.code === 'KeyP' || e.code === 'Escape') && (G.state === 'play' || G.state === 'pause')) G.setPause(G.state === 'play');
      else if (e.code === 'Escape' && G.state === 'arsenal') this.closeArsenal();
      if (e.code === 'Tab') { e.preventDefault(); if (G.state === 'play') this.openArsenal(); else if (G.state === 'arsenal') this.closeArsenal(); }
      if (SLOTKEYS[e.code] !== undefined && G.state === 'play' && G.weapons) G.weapons.select(SLOTKEYS[e.code]);
    });
    addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) { this.keys[k] = false; press(k, false); } });
    addEventListener('blur', () => { for (const k in this.keys) this.keys[k] = false; for (const k in I.down) I.down[k] = false; });
    const cv = $('c');
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      if (G.state !== 'play') return;
      if (e.pointerType !== 'mouse') { if (!this.touchEvents && !e.__stick && e.pointerId !== this.stick.id && this.lookId === -1) { this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; } return; }
      if (!document.pointerLockElement && cv.requestPointerLock) { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); }
      this.drag = true;
    });
    // mouse buttons via mouse events: unlike pointer events these fire for every button, so you can hold right to aim
    // and click left to shoot at the same time; the buttons bitmask keeps both in sync if an event is missed
    addEventListener('touchstart', () => { this.lastTouch = performance.now(); }, { capture: true, passive: true });
    // right-click (or Ctrl+click on a Mac trackpad) toggles aim: click once to aim, click again to stop.
    // Left-click fires whether or not you are aiming, so you never have to hold two buttons at once.
    this.setAim = on => { this.mouseAim = on; press('aim', on); if (on && !this.aimHinted) { this.aimHinted = true; this.toast('Aiming', 'Right-click again to stop aiming · left-click to fire'); } };
    // a toggle ignores a repeat within 0.3 s: some Mac trackpads and browsers report one right-click twice
    this.toggleAim = () => { const now = performance.now(); if (now - (this.aimT || 0) < 300) return; this.aimT = now; this.setAim(!this.mouseAim); };
    addEventListener('mousedown', e => { if (G.state !== 'play' || performance.now() - (this.lastTouch || -1e9) < 1000) return;
      if (e.target !== cv && e.target.closest && e.target.closest('button, input, a, #mini, #trb')) return;
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { e.preventDefault(); this.toggleAim(); return; }
      if (e.button === 0) press('attack', true); }, true);
    addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); }, true);
    addEventListener('mouseup', e => { if (e.button === 0) press('attack', false); });
    addEventListener('blur', () => press('attack', false));
    addEventListener('pointerup', e => { if (!this.touchEvents && e.pointerId === this.lookId) this.lookId = -1; if (e.pointerType !== 'touch') { this.drag = false; } });
    addEventListener('wheel', e => { if (e.ctrlKey && G.state === 'play' && G.weapons && G.weapons.current && G.weapons.current.zooms) { e.preventDefault(); G.weapons.zoomBy(Math.exp(-e.deltaY * 0.01)); return; }   // trackpad pinch
    if (G.state === 'play' && G.weapons && G.player && G.player.fps && G.weapons.current && G.weapons.current.zooms) { const now = performance.now(); if (Math.abs(e.deltaY) > 4 && now - (this.wheelT || 0) > 120) { this.wheelT = now; G.weapons.zoomStep(e.deltaY > 0 ? -1 : 1); } return; } if (G.state === 'play' && G.weapons && Math.abs(e.deltaY) > 4) { const now = performance.now(); if (now - (this.wheelT || 0) > 120) { this.wheelT = now; G.weapons.cycle(e.deltaY > 0 ? 1 : -1); } } }, { passive: false });
    addEventListener('pointercancel', e => { if (!this.touchEvents && e.pointerId === this.lookId) this.lookId = -1; });
    addEventListener('pointermove', e => {
      if (G.state !== 'play') return;
      if (e.pointerType !== 'mouse') { if (!this.touchEvents && e.pointerId === this.lookId) { I.lookX += (e.clientX - this.lx) * 0.0052; I.lookY += (e.clientY - this.ly) * 0.0042; this.lx = e.clientX; this.ly = e.clientY; } return; }
      if (document.pointerLockElement === cv || this.drag) { const k = G.player && G.player.fps ? Math.max(0.06, G.camera.fov / 72) * 0.85 : 1; I.lookX += e.movementX * 0.0024 * k; I.lookY += e.movementY * 0.0021 * k; }
    });
    // virtual stick appears wherever the left thumb lands
    // movement stick: any touch that starts on the left half of the screen (and not on a button) drives it,
    // so it works wherever your thumb lands; it rests visibly at bottom-left
    const st = $('stick'), nub = st.firstElementChild;
    const stickStart = (id, x, y, target) => {
      // looking down a zoom scope the whole screen is for looking and pinch-zooming, so the stick stays away
      const W = G.weapons, scoped = W && W.current && W.current.zooms && W.aimK > 0.5;
      if (G.state !== 'play' || scoped || this.stick.id !== -1 || x > innerWidth * 0.5 || y < 70 || (target && target.closest && target.closest('button'))) return false;
      this.stick.id = id; this.sx = x; this.sy = y; st.classList.add('on'); st.style.left = x + 'px'; st.style.top = y + 'px'; return true;
    };
    const stickMove = (id, x, y) => { if (id !== this.stick.id) return; let dx = (x - this.sx) / 52, dy = (y - this.sy) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } this.stick.x = dx; this.stick.y = dy; nub.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
    const stickEnd = id => { if (id !== this.stick.id) return; this.stick.id = -1; this.stick.x = this.stick.y = 0; st.classList.remove('on'); st.style.left = ''; st.style.top = ''; nub.style.transform = ''; };
    // Phones (iPhone Safari especially) get classic touch events for the stick and camera: they are the most
    // reliable input there. Buttons keep pointer events. Desktop mice never go through this path.
    this.touchEvents = 'ontouchstart' in window;
    if (this.touchEvents) {
      const blocked = el => el && el.closest && el.closest('button, input, #arsenal, #pause, #title, #mapScreen, #lmap, #mini');
      addEventListener('touchstart', e => {
        if (G.state !== 'play') return; let used = false;
        for (const t of e.changedTouches) {
          const el = document.elementFromPoint(t.clientX, t.clientY) || t.target; if (blocked(el)) continue;
          const id = 't' + t.identifier;
          if (stickStart(id, t.clientX, t.clientY, el)) { used = true; continue; }
          if (this.lookId === -1) { this.lookId = id; this.lx = t.clientX; this.ly = t.clientY; used = true; }
          // a second finger on the open screen while scoped: pinch to zoom the sight
          else if (this.pinchId === undefined || this.pinchId === -1) { this.pinchId = id; this.px = t.clientX; this.py = t.clientY; this.pinchD = 0; used = true; }
        }
        if (used && e.cancelable) e.preventDefault();   // stop Safari treating the drag as scroll or zoom
      }, { passive: false, capture: true });
      addEventListener('touchmove', e => {
        let used = false;
        for (const t of e.changedTouches) {
          const id = 't' + t.identifier;
          if (id === this.stick.id) { stickMove(id, t.clientX, t.clientY); used = true; }
          else if (id === this.lookId) { if (this.pinchId === -1 || this.pinchId === undefined) { G.input.lookX += (t.clientX - this.lx) * 0.0052; G.input.lookY += (t.clientY - this.ly) * 0.0042; } this.lx = t.clientX; this.ly = t.clientY; used = true; }
          else if (id === this.pinchId) { this.px = t.clientX; this.py = t.clientY; used = true; }
        }
        // two fingers: spread to zoom in, pinch to zoom out (scoped weapons); the view holds still meanwhile
        if (this.pinchId !== -1 && this.pinchId !== undefined && this.lookId !== -1) {
          const d = Math.hypot(this.px - this.lx, this.py - this.ly);
          if (this.pinchD > 0 && G.weapons && G.weapons.zoomBy) G.weapons.zoomBy(d / this.pinchD);
          this.pinchD = d;
        }
        if (used && e.cancelable) e.preventDefault();
      }, { passive: false, capture: true });
      const tEnd = e => { for (const t of e.changedTouches) { const id = 't' + t.identifier; stickEnd(id); if (id === this.lookId) { this.lookId = -1; if (this.pinchId !== -1 && this.pinchId !== undefined) { this.lookId = this.pinchId; this.lx = this.px; this.ly = this.py; this.pinchId = -1; } } else if (id === this.pinchId) this.pinchId = -1; } };
      addEventListener('touchend', tEnd, { capture: true }); addEventListener('touchcancel', tEnd, { capture: true });
    } else if (window.PointerEvent) {
      addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && stickStart(e.pointerId, e.clientX, e.clientY, e.target)) { e.__stick = true; e.preventDefault(); } }, true);
      addEventListener('pointermove', e => stickMove(e.pointerId, e.clientX, e.clientY), true);
      addEventListener('pointerup', e => stickEnd(e.pointerId), true); addEventListener('pointercancel', e => stickEnd(e.pointerId), true);
    }
    const hold = (el, k) => { el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('dn'); press(k, true); el.setPointerCapture(e.pointerId); }); const up = () => { el.classList.remove('dn'); press(k, false); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
    dragLook($('t-fire')); dragLook($('t-atk')); hold($('t-jump'), 'jump'); hold($('t-trav'), 'traverse'); hold($('t-atk'), 'melee'); hold($('t-dodge'), 'dodge'); hold($('t-use'), 'interact'); hold($('t-fire'), 'attack'); hold($('t-boost'), 'sprint'); hold($('t-msl'), 'p1'); hold($('t-flare'), 'p2'); if ($('t-roll')) hold($('t-roll'), 'p3'); hold($('t-view'), 'melee');
    $('t-aim').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.touchAim = !this.touchAim; $('t-aim').classList.toggle('on', this.touchAim); press('aim', this.touchAim); });
    { const b = $('t-throw'); let tm = null; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('dn'); tm = setTimeout(() => { tm = null; G.throwables.cycle(); }, 450); });
      b.addEventListener('pointerup', () => { b.classList.remove('dn'); if (tm) { clearTimeout(tm); tm = null; press('throw', true); press('throw', false); } }); b.addEventListener('pointercancel', () => { b.classList.remove('dn'); if (tm) clearTimeout(tm); tm = null; }); }
    $('shop-close').onclick = () => G.shop.close();
    $('p-assist').onclick = () => { G.settings.assist = !G.settings.assist; $('p-assist').textContent = 'Aim assist: ' + (G.settings.assist ? 'On' : 'Off'); try { localStorage.setItem('eh.settings', JSON.stringify(G.settings)); } catch (e) { } };
    $('p-assist').textContent = 'Aim assist: ' + (G.settings && G.settings.assist === false ? 'Off' : 'On');
    // GUN: tap to cycle weapons, hold to open the arsenal
    { const b = $('t-wpn'); let t = 0, tm = null; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); t = performance.now(); tm = setTimeout(() => { tm = null; this.openArsenal(); }, 550); });
      b.addEventListener('pointerup', () => { if (tm) { clearTimeout(tm); tm = null; G.weapons && G.weapons.cycle(1); } }); b.addEventListener('pointercancel', () => { if (tm) clearTimeout(tm); tm = null; }); }
    this.slotBtns = [0, 1, 2, 3, 4, 5].map(i => { const b = document.createElement('button'); b.className = 'glass'; $('slots').appendChild(b); b.onclick = () => G.weapons && G.weapons.select(i); return b; });
    $('ars-done').onclick = () => this.closeArsenal(); $('ars-reset').onclick = () => { G.weapons.setLoadout(DEFAULT_LOADOUT); this.renderArsenal(); };
    $('p-ars').onclick = () => { G.setPause(false); this.openArsenal(); };
    // HUD skeleton
    $('stars').innerHTML = '<i>★</i>'.repeat(6);
    this.pw = [0, 1, 2].map(i => { const b = document.createElement('button'); b.className = 'pw glass'; b.innerHTML = `<kbd>${'QRX'[i]}</kbd><b></b><small></small><u></u>`; $('powers').appendChild(b); hold(b, 'p' + (i + 1)); return b; });
    $('keys').innerHTML = HELP.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    $('b-map').onclick = () => G.openMap(); $('b-pause').onclick = () => G.setPause(true); $('b-hero').onclick = () => G.cycleHero();
    $('p-resume').onclick = () => G.setPause(false); $('p-map').onclick = () => { G.setPause(false); G.openMap(); };
    $('p-mute').onclick = e => { G.muted = !G.muted; G.audio.mute(G.muted); e.target.textContent = 'Sound: ' + (G.muted ? 'Off' : 'On'); };
    $('p-q').textContent = 'Graphics: ' + G.qName; $('p-q').onclick = () => { const o = ['Auto', 'Low', 'Medium', 'High'], n = o[(o.indexOf(G.qName) + 1) % 4]; try { localStorage.setItem('eh.q', n); } catch (e) { } location.reload(); };
    $('heroes').innerHTML = HEROES.map((h, i) => `<button class="hero glass" data-i="${i}" style="--c:${h.color}"><b>${h.name}</b><i>${h.title}</i><span>${h.blurb}</span></button>`).join('');
    $('heroes').onclick = e => { const b = e.target.closest('.hero'); if (b) G.setHero(+b.dataset.i); };
    this.mini = $('mini').getContext('2d'); this.map = new GlobeMap();
    $('mini').style.cursor = 'pointer'; $('mini').addEventListener('pointerup', e => { e.stopPropagation(); if (G.state === 'play') G.openLocal(); });
  }
  setHero(h, i) {
    document.documentElement.style.setProperty('--hero', h.color);
    $('heroName').innerHTML = `${h.name}<span>${h.traverse}</span>`; this.btnLabel ? this.btnLabel('t-trav', h.traverse.split(' ').pop().toUpperCase()) : $('t-trav').textContent = h.traverse.split(' ').pop().toUpperCase();
    h.powers.forEach((p, k) => { this.pw[k].children[1].textContent = p.icon; this.pw[k].children[2].textContent = p.name; });
    document.querySelectorAll('.hero').forEach((b, k) => b.classList.toggle('sel', k === i));
  }
  toast(title, sub) {
    const d = document.createElement('div'); d.className = 'toast glass'; d.innerHTML = `<b>${title}</b>` + (sub ? `<span>${sub}</span>` : ''); const box = $('toasts'); box.appendChild(d);
    while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => d.remove(), 3600);
  }
  weaponChanged() {
    const W = G.weapons; if (!W) return; const w = W.current; $('wname').textContent = w ? w.name : 'Fists';
    this.slotBtns.forEach((b, i) => { const id = i ? W.loadout[i - 1] : null; b.innerHTML = `${i}<br>${id ? BY_ID[id].name.split(' ')[0].slice(0, 6) : 'Fists'}`; b.classList.toggle('on', i === W.slot); });
    $('t-fire').style.display = w ? 'grid' : 'none'; $('t-aim').style.display = w ? 'grid' : 'none'; this.wpnBtn ? this.wpnBtn(w ? w.name.split(' ')[0].slice(0, 7).toUpperCase() : 'FISTS', null) : 0; this.layoutTouch && this.layoutTouch(true);
  }
  hitmarker(kill, head) { const h = $('hitm'); h.classList.toggle('kill', !!kill); h.style.opacity = 1; clearTimeout(this.hmT); this.hmT = setTimeout(() => h.style.opacity = 0, kill ? 260 : 120); G.audio.hitmark && G.audio.hitmark(kill); }
  killfeed(n, head) { const d = document.createElement('div'); d.className = 'glass'; d.innerHTML = `${n.kind === 'cop' ? 'Officer down' : n.kind === 'thug' ? (n.heavy ? '<b>Syndicate heavy</b> down' : '<b>Syndicate</b> down') : 'Civilian down'}${head ? ' · headshot' : ''}`; const f = $('feed'); f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 3500); }
  openArsenal() { if (G.state !== 'play' && G.state !== 'pause') return; this.arsSel = this.arsSel || 1; this.renderArsenal(); G.setState('arsenal'); }
  closeArsenal() { G.setState('play'); }
  renderArsenal() {
    const W = G.weapons, lo = W.loadout, max = k => Math.max(...WEAPONS.map(w => k(w)));
    const dps = w => w.dmg * (w.pellets || 1) * w.rate * (w.kind === 'swarm' ? 4 : 1), rng = w => w.range || (w.kind === 'grenade' ? 120 : 300);
    $('arsSlots').innerHTML = lo.map((id, i) => `<button class="glass ${this.arsSel === i + 1 ? 'sel' : ''}" data-s="${i + 1}"><small>Slot ${i + 1}</small>${BY_ID[id].name}</button>`).join('');
    $('arsSlots').onclick = e => { const b = e.target.closest('button'); if (b) { this.arsSel = +b.dataset.s; this.renderArsenal(); } };
    const bar = (v, m) => `<u><s style="width:${Math.round(Math.min(1, v / m) * 100)}%"></s></u>`;
    $('arsGrid').innerHTML = WEAPONS.map(w => `<button class="wcard glass ${lo.includes(w.id) ? 'in' : ''} ${W.owns(w.id) ? '' : 'locked'}" data-w="${w.id}"><b>${w.name}${W.owns(w.id) ? '' : ' 🔒'}</b>${W.owns(w.id) ? '' : `<small>$${w.price.toLocaleString()} at a gun shop</small>`}<i>${w.blurb}</i><div class="st"><span>Damage</span>${bar(w.dmg * (w.pellets || 1), 240)}<span>Fire rate</span>${bar(w.rate, 28)}<span>Firepower</span>${bar(dps(w), 600)}<span>Range</span>${bar(rng(w), 500)}</div></button>`).join('');
    $('arsGrid').onclick = e => { const b = e.target.closest('.wcard'); if (!b) return; if (!W.owns(b.dataset.w)) { this.toast('Locked', 'Buy it at a gun shop (red $ on your radar)'); return; } const lo2 = W.loadout.slice(), id = b.dataset.w, at = lo2.indexOf(id); if (at >= 0) lo2[at] = lo2[this.arsSel - 1]; lo2[this.arsSel - 1] = id; W.setLoadout(lo2); this.arsSel = this.arsSel % 5 + 1; this.renderArsenal(); };
  }
  flashSoft() { const h = $('flashOv'); h.style.transition = 'none'; h.style.opacity = 0.18; requestAnimationFrame(() => { h.style.transition = 'opacity .25s ease-out'; h.style.opacity = 0; }); }
  flashbang() { const h = $('flashOv'); h.style.transition = 'none'; h.style.opacity = 1; requestAnimationFrame(() => { h.style.transition = 'opacity 2.5s ease-in'; h.style.opacity = 0; }); }
  // hit read-out under the crosshair: HEADSHOT · 412 m
  snipe(text, big) { const e = $('snipe'); e.textContent = text; e.className = big ? 'big' : ''; e.style.transition = 'none'; e.style.opacity = 1; e.style.transform = 'translate(-50%,0) scale(1.15)'; requestAnimationFrame(() => { e.style.transition = 'opacity 1.6s ease-in 0.6s, transform .25s'; e.style.opacity = 0; e.style.transform = 'translate(-50%,0) scale(1)'; }); }
  // the rifle scope: black tube, tinted lens, fine crosshair with heavy posts, mil-dots, bullet-drop marks labelled in
  // metres (accurate for this rifle: zeroed at 100 m), live rangefinder, zoom, breath meter
  scope(w) {
    const cv = $('scopeC'), d = Math.min(2, devicePixelRatio || 1), Wd = innerWidth, H = innerHeight; if (cv.width !== (Wd * d | 0) || cv.height !== (H * d | 0)) { cv.width = Wd * d | 0; cv.height = H * d | 0; }
    const x = cv.getContext('2d'), W = G.weapons, cam = G.camera; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, Wd, H);
    const cx = Wd / 2, cy = H / 2, R = Math.min(Wd, H) * 0.47, ppm = (H / 2) / Math.tan(cam.fov * Math.PI / 360) * 1e-3;
    // lens: slight vignette and a cool tint at the rim
    const lg = x.createRadialGradient(cx, cy, R * 0.55, cx, cy, R); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.85, 'rgba(10,20,30,0.25)'); lg.addColorStop(1, 'rgba(0,0,0,0.85)'); x.fillStyle = lg; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    // the tube
    x.fillStyle = '#000'; x.beginPath(); x.rect(0, 0, Wd, H); x.arc(cx, cy, R, 0, Math.PI * 2, true); x.fill(); x.strokeStyle = 'rgba(40,46,52,0.9)'; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, R + 3, 0, 7); x.stroke();
    // crosshair: heavy posts outside, hairlines inside
    x.fillStyle = '#050505'; const post = 5, gap = R * 0.28; x.fillRect(cx - R, cy - post / 2, R - gap, post); x.fillRect(cx + gap, cy - post / 2, R - gap, post); x.fillRect(cx - post / 2, cy + gap, post, R - gap); x.fillRect(cx - post / 2, cy - R, post, R - gap);
    x.strokeStyle = '#050505'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(cx - gap, cy); x.lineTo(cx + gap, cy); x.moveTo(cx, cy - gap); x.lineTo(cx, cy + gap); x.stroke();
    // mil-dots, 1 mrad apart
    x.fillStyle = '#050505'; for (let i = 1; i * ppm < gap; i++) for (const [a, b] of [[i, 0], [-i, 0], [0, -i]]) { x.beginPath(); x.arc(cx + a * ppm, cy + b * ppm, 2, 0, 7); x.fill(); }
    // bullet-drop marks below the centre, labelled with the range they are for; the one for the current range glows
    const rng = W.scopeRange || 0; let bestD = 0, bd = 1e9; const marks = [200, 300, 400, 500, 600, 700, 800, 900, 1000];
    for (const D of marks) if (Math.abs(D - rng) < bd) { bd = Math.abs(D - rng); bestD = D; }
    x.font = '700 11px ui-monospace, monospace'; x.textAlign = 'left'; x.textBaseline = 'middle';
    let lastY = cy; for (const D of marks) { const y = cy + W.dropAt(w, D) / D * 1000 * ppm; if (y > cy + R - 12) break; const on = D === bestD && rng > 150, wd = D % 200 === 0 ? 14 : 8;
      x.fillStyle = on ? '#ff3a2a' : '#050505'; x.fillRect(cx - wd, y - 1, wd * 2, 2); if (y - cy > 7 && (y - lastY > 12 || on)) { lastY = y; x.fillStyle = on ? '#ff3a2a' : 'rgba(5,5,5,.85)'; x.fillText(D + '', cx + wd + 4, y); } }
    // centre dot turns red on a target
    x.fillStyle = W.scopeTarget ? 'rgba(255,40,40,.75)' : 'rgba(255,70,60,.6)'; x.beginPath(); x.arc(cx, cy, 1.1, 0, 7); x.fill();
    // read-outs under the lens
    const by = cy + R * 0.62; x.textAlign = 'center'; x.font = '800 15px ui-monospace, monospace'; x.fillStyle = W.scopeTarget ? '#ff6a5a' : 'rgba(180,255,200,0.95)'; x.shadowColor = '#000'; x.shadowBlur = 4;
    x.fillText(rng ? `RNG ${Math.round(rng)} m` + (W.scopeTarget ? '  ·  TARGET' : '') : 'RNG ----', cx, by);
    x.font = '700 11px ui-monospace, monospace'; x.fillStyle = 'rgba(220,240,230,0.85)'; x.fillText(`${W.zoomLvl || w.zoom}×  ·  ZERO 100 m  ·  ${this.touch ? 'pinch' : 'scroll'} to zoom`, cx, by + 18);
    const bw = 120; x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(cx - bw / 2, by + 30, bw, 5); x.fillStyle = W.steady ? '#7dffb0' : W.breath < 0.25 ? '#ff6a5a' : 'rgba(200,230,255,.8)'; x.fillRect(cx - bw / 2, by + 30, bw * (W.breath ?? 1), 5);
    x.fillText(W.steady ? 'HOLDING BREATH' : 'SHIFT · HOLD BREATH', cx, by + 46);
    if (W.reloadT > 0) { x.font = '800 14px system-ui'; x.fillStyle = '#ffd24a'; x.fillText('RELOADING', cx, cy - R * 0.55); } else { x.font = '700 12px ui-monospace, monospace'; x.fillStyle = 'rgba(220,240,230,.8)'; x.textAlign = 'left'; x.fillText(`${W.ammo[w.id]} / ${w.mag}`, cx - R * 0.55, cy - R * 0.5); }
    x.shadowBlur = 0;
  }
  hurt() { if (G.grade) G.grade.uHurt.value = Math.min(1, G.grade.uHurt.value + 0.45); const h = $('hurt'); h.style.opacity = 1; clearTimeout(this.hT); this.hT = setTimeout(() => h.style.opacity = 0, 180); }
  poll() {
    if (G.input.hit.aimToggle) { G.input.hit.aimToggle = false; this.toggleAim(); }
    const I = G.input, k = this.keys; let mx = (k.rt ? 1 : 0) - (k.lf ? 1 : 0), my = (k.up ? 1 : 0) - (k.dn ? 1 : 0);
    if (this.stick.id !== -1) { mx = this.stick.x; my = -this.stick.y; I.down.sprint = Math.hypot(mx, my) > 0.88; }
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null;
    if (gp) {
      const dz = v => Math.abs(v) < 0.16 ? 0 : v; if (dz(gp.axes[0]) || dz(gp.axes[1])) { mx = dz(gp.axes[0]); my = -dz(gp.axes[1]); }
      I.lookX += dz(gp.axes[2]) * 0.05; I.lookY += dz(gp.axes[3]) * 0.035;
      const map = { 0: 'jump', 1: 'dodge', 2: 'melee', 3: 'interact', 7: 'attack', 6: 'aim', 5: 'traverse', 4: 'p1', 12: 'p2', 13: 'p3', 10: 'sprint', 11: 'reload' };
      if (gp.buttons[14] && gp.buttons[14].pressed && !this.gpL) G.weapons && G.weapons.cycle(-1); this.gpL = gp.buttons[14] && gp.buttons[14].pressed;
      if (gp.buttons[15] && gp.buttons[15].pressed && !this.gpR) G.weapons && G.weapons.cycle(1); this.gpR = gp.buttons[15] && gp.buttons[15].pressed;
      this.gpd = this.gpd || {}; for (const b in map) { const v = gp.buttons[b] && gp.buttons[b].pressed; if (v !== !!this.gpd[b]) { this.gpd[b] = v; this.press(map[b], v); } }
    }
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } I.mx = mx; I.my = my;
  }
  frame(dt) {
    const p = G.player, w = G.wanted; this.tAcc += dt;
    const W = G.weapons, cw = W && W.current;
    if (W) {
      const bcOn = W.bcam && W.bcam.phase !== 'pre', scoped = cw && cw.zoom && p.fps && p.mode === 'foot' && !bcOn; document.body.classList.toggle('scoped', !!scoped); document.body.classList.toggle('bcam', !!bcOn);
      $('scope').style.display = 'none'; $('scopeC').style.display = scoped ? 'block' : 'none'; if (scoped) this.scope(cw); $('cross').style.display = cw ? 'none' : ''; const xh = $('xhair'); xh.style.display = cw && !scoped ? 'block' : 'none';
      if (cw) { const g = 4 + (cw.spread[0] * (1 - W.aimK) + cw.spread[1] * W.aimK + W.bloom * 0.03) * 380; const [a, b2, c2, d2] = xh.children; a.style.top = (-g - 9) + 'px'; b2.style.top = g + 'px'; c2.style.left = (-g - 9) + 'px'; d2.style.left = g + 'px'; }
      $('wpn').style.display = cw ? 'block' : 'none';
      if (cw && this.touch && this.wpnBtn && this.tAcc >= 0.15) this.wpnBtn(cw.name.split(' ')[0].slice(0, 7).toUpperCase(), W.reloadT > 0 ? '…' : W.ammo[cw.id]);
      if (cw) { $('wammo').innerHTML = W.reloadT > 0 ? 'Reloading' : `${W.ammo[cw.id]}<small> / ${cw.mag}</small>`; $('wrl').style.width = (W.reloadT > 0 ? (1 - W.reloadT / cw.reload) * 100 : cw.charge ? Math.min(1, W.chargeT / cw.charge) * 100 : 0) + '%'; }
    }
    if (G.events) $('cash').textContent = '$' + Math.round(G.events.cash).toLocaleString();
    $('hp').firstChild.style.width = clamp(p.hp, 0, 100) + '%'; $('ar').style.display = p.armor > 0 ? 'block' : 'none'; $('ar').firstChild.style.width = clamp(p.armor, 0, 100) + '%'; $('en').firstChild.style.width = p.energy + '%';
    p.hero.powers.forEach((d, i) => { const c = G.powers.cd[i]; this.pw[i].lastChild.style.height = (c > 0 ? c / d.cd * 100 : p.energy < d.cost ? 100 : 0) + '%'; });
    if (p.mode === 'air') this.flightHud();
    if (this.tAcc >= 0.2 && G.throwables) { const l = G.throwables.label(); this.btnLabel ? this.btnLabel('t-throw', l) : 0; $('thr').textContent = l + '  G'; }
    if (this.tAcc < 0.2) return; this.tAcc = 0;
    const st = $('stars'); for (let i = 0; i < 6; i++) st.children[i].className = i < w.level ? (i === 5 ? 'on six' : 'on') : ''; st.className = w.state === 'search' ? 'search' : ''; st.style.display = w.level ? 'flex' : 'none';
    const air = p.mode === 'air', car = p.mode === 'car'; document.body.classList.toggle('flying', air && !!p.craft); $('speedo').style.display = car || air ? 'block' : 'none'; if (car) $('speedo').firstChild.textContent = Math.round(Math.abs(p.car.vf) * 3.6); else if (air && p.craft) $('speedo').firstChild.textContent = Math.round(p.craft.speed * 3.6) + ' · ' + Math.round(p.craft.pos.y - G.world.groundAt(p.craft.pos.x, p.craft.pos.z)) + 'm';
    const job = p.mode === 'foot' && G.missions && !G.missions.active && G.missions.near(p.pos), shop = !job && p.mode === 'foot' && G.shop && G.shop.near(p.pos), plane = p.mode === 'foot' && G.air && G.air.nearest(p.pos, 9), near = !car && !air && (job || shop || plane || p.nearestCar()), pr = $('prompt'); $('t-use').style.display = (near || car || air) ? 'grid' : 'none'; this.btnLabel('t-use', car || air ? 'EXIT' : job ? 'START' : shop ? 'SHOP' : plane ? 'FLY' : 'CAR'); this.layoutTouch && this.layoutTouch();
    pr.style.display = (near || car || air) && !this.touch ? 'block' : 'none'; pr.textContent = air ? 'F · Bail out    V · Cockpit view    Shift · Boost' + (p.craft && p.craft.T.cannon ? '    Q · Missile (locks on by itself)    R · Flares' : '') + '    X · Barrel roll'             : car ? 'F · Leave car    E · Leap out' : job ? `F · Start ${job.kind.toUpperCase()} contract` : shop ? `F · Enter ${shop.kind === 'gun' ? 'gun' : 'clothes'} shop` : plane ? 'F · Steal aircraft' : 'F · Drive';
    const lat = Geo.toLat(p.pos.z), lon = Geo.toLon(p.pos.x), nc = Geo.nearestCity(lat, lon), c = nc.city, sea = Geo.land(lat, lon) < 0.5;
    const inCity = c && nc.km < Geo.cityRadiusKm(c[3]);
    const real = City.inside(p.pos.x, p.pos.z), street = real ? City.roadName(p.pos.x, p.pos.z) : '', lm = Landmarks.nearest(p.pos.x, p.pos.z, 160);
    $('place').textContent = real ? `${lm || street || (City.maskAt(p.pos.x, p.pos.z) === 0 ? 'River' : City.active.name)} · ${City.active.name}` : !c ? (sea ? 'Open ocean' : 'Wilderness') : inCity ? `${lm ? lm + ' · ' : ''}${c[0]}, ${c[4]}` : `${sea ? 'At sea · ' : ''}${nc.km < 10 ? nc.km.toFixed(1) : Math.round(nc.km)} km from ${c[0]}`;
    const wx = G.sky.override ? { label: 'Whiteout', temp: -12 } : G.sky.w;
    $('meta').textContent = `${G.sky.localTime(lon)} local · ${wx.label} ${wx.temp}°C${G.sky.w.live ? '' : ' (est.)'} · ${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;
    { const g = $('gps'), n = G.nav; if (n && n.target) { g.style.display = 'block'; const d = n.distance(); g.textContent = `▲ ${n.target.name} · ${d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'}`; } else g.style.display = 'none'; }
    this.radar();
  }
  // flight HUD: gunsight where the nose points, a horizon bar, speed/altitude tapes, boost and hull bars, missile lock box, warnings
  flightHud() {
    const p = G.player, c = p.craft, cv = $('fhud'); if (!c || p.mode !== 'air') return;
    const d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (cv.width !== (W * d | 0)) { cv.width = W * d | 0; cv.height = H * d | 0; }
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); const cam = G.camera, green = 'rgba(120,255,160,0.9)';
    const proj = v => { const q = v.clone().project(cam); return q.z < 1 ? [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H] : null; };
    const f = G.air.forward(c, new THREE.Vector3()), aimP = proj(c.pos.clone().addScaledVector(f, 400));
    x.strokeStyle = green; x.fillStyle = green; x.lineWidth = 2; x.font = '700 13px system-ui'; x.textAlign = 'center';
    if (aimP) { const [a, b] = aimP; x.beginPath(); x.arc(a, b, 16, 0, 7); x.moveTo(a - 28, b); x.lineTo(a - 18, b); x.moveTo(a + 18, b); x.lineTo(a + 28, b); x.moveTo(a, b - 28); x.lineTo(a, b - 18); x.stroke(); x.beginPath(); x.arc(a, b, 2, 0, 7); x.fill(); }
    if (p.cockpit && !c.T.heli) { // artificial horizon
      x.save(); x.translate(W / 2, H / 2); x.rotate(-c.roll); const py = c.pitch * H * 0.6; x.beginPath(); x.moveTo(-W * 0.22, py); x.lineTo(-60, py); x.moveTo(60, py); x.lineTo(W * 0.22, py); x.stroke();
      for (const k of [-2, -1, 1, 2]) { const yy = py + k * H * 0.6 * 0.17; x.globalAlpha = 0.6; x.beginPath(); x.moveTo(-70, yy); x.lineTo(-35, yy); x.moveTo(35, yy); x.lineTo(70, yy); x.stroke(); x.fillText((-k * 10) + '', -86, yy + 4); } x.restore(); x.globalAlpha = 1; }
    const agl = Math.round(c.pos.y - G.world.groundAt(c.pos.x, c.pos.z)), bx = W / 2;
    x.font = '700 15px system-ui'; x.textAlign = 'right'; x.fillText(Math.round(c.speed * 3.6) + ' km/h', bx - 150, H * 0.62); x.textAlign = 'left'; x.fillText(agl + ' m', bx + 150, H * 0.62);
    if (!c.T.heli) { x.textAlign = 'right'; x.font = '600 12px system-ui'; x.fillText('THR ' + Math.round(c.thr * 100) + '%', bx - 150, H * 0.62 + 18); }
    // boost and hull bars
    const bar = (yy, k, col, label) => { x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(bx - 90, yy, 180, 7); x.fillStyle = col; x.fillRect(bx - 90, yy, 180 * clamp(k, 0, 1), 7); x.font = '700 10px system-ui'; x.textAlign = 'right'; x.fillText(label, bx - 96, yy + 7); };
    bar(H * 0.62 + 30, c.fuel, c.boosting ? '#ffb040' : 'rgba(255,170,60,.85)', 'BOOST'); bar(H * 0.62 + 44, c.hp / c.T.hp, c.hp < c.T.hp * 0.3 ? '#ff4040' : green, 'HULL');
    // missile lock box on the target, and arrows to every enemy aircraft
    // gun pipper: where to put the sight so the rounds meet the target nearest the nose
    if (c.gunTgt) { const gt = c.gunTgt, dd = gt.pos.distanceTo(c.pos), lead = proj(gt.pos.clone().addScaledVector(gt.vel || new THREE.Vector3(), dd / 1000)); if (lead) { x.strokeStyle = '#ffe060'; x.lineWidth = 2; x.beginPath(); x.arc(lead[0], lead[1], 9, 0, 7); x.stroke(); x.beginPath(); x.arc(lead[0], lead[1], 1.8, 0, 7); x.fillStyle = '#ffe060'; x.fill(); } }
    // missile seeker: the circle the target must sit in, a growing ring while it locks, a red box once locked
    if (c.seek || c.lock) { const sc = proj(c.pos.clone().addScaledVector(f, 600)), rr = H * 0.5 / Math.tan(cam.fov * Math.PI / 360) * Math.tan(G.settings && G.settings.assist === false ? 0.18 : 0.3);
      if (sc) { x.strokeStyle = c.lock ? '#ff4040' : 'rgba(255,255,255,.85)'; x.lineWidth = 2; x.setLineDash(c.lock ? [] : [6, 5]); x.beginPath(); x.arc(sc[0], sc[1], rr, 0, 7); x.stroke(); x.setLineDash([]); }
      const tg = c.lock || c.seek; if (tg) { const s2 = proj(tg.pos); if (s2) { const R2 = c.lock ? 20 : 15; x.strokeStyle = c.lock ? '#ff3030' : '#ffd040'; x.lineWidth = c.lock ? 3 : 2; x.beginPath(); x.moveTo(s2[0], s2[1] - R2); x.lineTo(s2[0] + R2, s2[1]); x.lineTo(s2[0], s2[1] + R2); x.lineTo(s2[0] - R2, s2[1]); x.closePath(); x.stroke();
        if (!c.lock && c.lockK > 0) { x.beginPath(); x.arc(s2[0], s2[1], R2 + 7, -Math.PI / 2, -Math.PI / 2 + c.lockK * Math.PI * 2); x.stroke(); }
        x.fillStyle = x.strokeStyle; x.font = '800 12px system-ui'; x.textAlign = 'center'; x.fillText(c.lock ? 'LOCKED · MSL' : c.lockK > 0 ? 'LOCKING' : '', s2[0], s2[1] - R2 - 8); } }
      x.font = '800 13px system-ui'; x.textAlign = 'center'; x.fillStyle = c.lock ? '#ff5050' : '#fff'; x.fillText(c.lock ? 'LOCKED  ·  PRESS MSL / Q' : 'MSL  SEEKING', W / 2, H * 0.18); }
    for (const e of G.air.foes) { if (e.dead) continue; const s = proj(e.pos), dist = Math.round(e.pos.distanceTo(c.pos)); if (s && s[0] > 0 && s[0] < W && s[1] > 0 && s[1] < H) { x.strokeStyle = 'rgba(255,90,90,.85)'; x.lineWidth = 1.5; const r = 14; x.strokeRect(s[0] - r, s[1] - r, r * 2, r * 2); x.fillStyle = x.strokeStyle; x.font = '700 11px system-ui'; x.textAlign = 'center'; x.fillText(dist + ' m', s[0], s[1] + r + 13); }
      else { const v = e.pos.clone().applyMatrix4(cam.matrixWorldInverse), ang = Math.atan2(-v.y, v.x), rr = Math.min(W, H) * 0.42; x.save(); x.translate(W / 2 + Math.cos(ang) * rr, H / 2 + Math.sin(ang) * rr); x.rotate(ang); x.fillStyle = '#ff5050'; x.beginPath(); x.moveTo(14, 0); x.lineTo(-6, -9); x.lineTo(-6, 9); x.fill(); x.restore(); } }
    // incoming missiles: a flashing warning, the range of the closest, and an arrow at the screen edge for each one
    { let near = 1e9; for (const m of G.air.missiles) { if (m.decoy || m.lost) continue; const dd = m.pos.distanceTo(c.pos); near = Math.min(near, dd); const v = m.pos.clone().applyMatrix4(cam.matrixWorldInverse), ang = Math.atan2(-v.y, v.x), rr = Math.min(W, H) * 0.36; x.save(); x.translate(W / 2 + Math.cos(ang) * rr, H / 2 + Math.sin(ang) * rr); x.rotate(ang); x.fillStyle = (G.realTime || G.time) % 0.3 < 0.18 ? '#ffffff' : '#ff3030'; x.beginPath(); x.moveTo(18, 0); x.lineTo(-8, -11); x.lineTo(-3, 0); x.lineTo(-8, 11); x.fill(); x.restore(); }
      if (near < 1e9 && (G.realTime || G.time) % 0.4 < 0.25) { x.fillStyle = '#ff3030'; x.font = '900 22px system-ui'; x.textAlign = 'center'; x.fillText('MISSILE  ' + Math.round(near) + ' m', W / 2, H * 0.25); x.font = '700 12px system-ui'; x.fillText(this.touch ? 'ROLL · FLARE · or break hard toward it' : 'X barrel roll · R flares · or break hard toward it', W / 2, H * 0.25 + 18); }
      if (near < 1e9) { c.rwrT = (c.rwrT || 0) - 1 / 60; if (c.rwrT <= 0) { c.rwrT = clamp(near / 1500, 0.08, 0.5); G.audio.tone && G.audio.tone(near < 400 ? 1100 : 900, 0.07, 'square', 0.04); } } }
    if (c.T.cannon) { x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 11px system-ui'; x.textAlign = 'center'; x.fillText((c.flareT > 0 ? 'FLARES ' + Math.ceil(c.flareT) + 's' : 'FLARES READY') + (c.lock ? '  ·  MISSILE LOCKED' : ''), W / 2, H * 0.62 + 70); }
  }
  radar() { const p = G.player; if (p.mode === 'air' && p.craft && !p.craft.dead) return this.airRadar(this.mini, 264, p.craft); this.paint(this.mini, 264, 264, p.pos.x, p.pos.z, 264 / 340, true); }
  // flying: the minimap becomes a heading-up radar (3 km) with enemy aircraft, missile sites and incoming missiles
  airRadar(x, S, c) {
    const R = 3000, k = S / 2 / R, t = G.realTime || G.time, yaw = c.yaw; x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.clip();
    x.fillStyle = '#061810'; x.fillRect(0, 0, S, S); x.strokeStyle = 'rgba(90,255,150,.25)'; x.lineWidth = 1.5; for (const r of [1000, 2000, 3000]) { x.beginPath(); x.arc(S / 2, S / 2, r * k, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S / 2, S); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke();
    // the sweep
    const sw = (t * 2.2) % (Math.PI * 2), g = x.createConicGradient ? x.createConicGradient(sw - 0.9, S / 2, S / 2) : null; if (g) { g.addColorStop(0, 'rgba(90,255,150,0)'); g.addColorStop(0.14, 'rgba(90,255,150,.28)'); g.addColorStop(0.145, 'rgba(90,255,150,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
    const P = (wx, wz) => { const dx = wx - c.pos.x, dz = wz - c.pos.z, cs = Math.cos(yaw), sn = Math.sin(yaw), r = dx * cs - dz * sn, f = dx * sn + dz * cs; return [S / 2 - r * k, S / 2 - f * k, Math.hypot(dx, dz)]; };
    const blip = (wx, wz, col, size, hd, label) => { let [a, b, d] = P(wx, wz); if (d > R) { const an = Math.atan2(b - S / 2, a - S / 2); a = S / 2 + Math.cos(an) * (S / 2 - 8); b = S / 2 + Math.sin(an) * (S / 2 - 8); }
      x.save(); x.translate(a, b); x.fillStyle = col; if (hd !== undefined) { x.rotate(-(hd - yaw)); x.beginPath(); x.moveTo(0, -size * 1.4); x.lineTo(size, size); x.lineTo(-size, size); x.fill(); } else x.fillRect(-size, -size, size * 2, size * 2); x.restore(); if (label) { x.fillStyle = col; x.font = '700 15px system-ui'; x.textAlign = 'center'; x.fillText(label, a, b + size + 15); } };
    for (const e of G.air.foes) if (!e.dead) blip(e.pos.x, e.pos.z, e.kind === 'sam' ? '#ffb040' : '#ff4a4a', e.kind === 'sam' ? 6 : 8, e.kind === 'sam' ? undefined : e.yaw, Math.round(e.pos.y - c.pos.y) > 150 ? '▲' : Math.round(e.pos.y - c.pos.y) < -150 ? '▼' : '');
    const h = G.wanted.heli; if (h && !h.down) blip(h.pos.x, h.pos.z, '#ff4a4a', 7);
    for (const m of G.air.missiles) if (!m.decoy && !m.lost) { if (t % 0.25 < 0.15) blip(m.pos.x, m.pos.z, '#ffffff', 5); }
    for (const pr of G.weapons.projectiles) if (pr.w && pr.w.id === 'airmissile') blip(pr.m.position.x, pr.m.position.z, '#60e0ff', 3);
    if (c.lock) { const [a, b] = P(c.lock.pos.x, c.lock.pos.z); x.strokeStyle = '#ff3030'; x.lineWidth = 2.5; x.strokeRect(a - 13, b - 13, 26, 26); }
    // you, pointing up
    x.fillStyle = '#7dffb0'; x.beginPath(); x.moveTo(S / 2, S / 2 - 12); x.lineTo(S / 2 + 8, S / 2 + 9); x.lineTo(S / 2, S / 2 + 4); x.lineTo(S / 2 - 8, S / 2 + 9); x.fill();
    x.restore(); x.fillStyle = 'rgba(125,255,176,.8)'; x.font = '700 15px system-ui'; x.textAlign = 'center'; x.fillText('RADAR 3 km', S / 2, S - 14);
  }
  // draws the area around (cx, cz) at k pixels per metre: water, parks, streets, buildings, people, the player.
  // round = the HUD minimap (clipped circle, north up, heading cone); else the full-screen local map with labels
  paint(x, W, H, cx, cz, k, round) {
    const p = G.player, px = p.pos.x, pz = p.pos.z, Rx = W / 2 / k, Rz = H / 2 / k, R = Math.max(Rx, Rz), T = (wx, wz) => [W / 2 + (wx - cx) * k, H / 2 + (wz - cz) * k];
    x.clearRect(0, 0, W, H); x.save(); if (round) { x.beginPath(); x.arc(W / 2, H / 2, W / 2, 0, 7); x.clip(); }
    const real = City.active && City.inside(cx, cz), ch = G.world.chunkAt(cx, cz), urban = ch && ch.urban;
    if (!round) {
      // the big map: cached tiles of terrain, the whole city and the towns around it; loaded buildings on top when zoomed in
      this.lmMissing = this.tiles.draw(x, W, H, cx, cz, k);
      if (k > 0.35) G.world.forBoxes(cx - Rx, cz - Rz, cx + Rx, cz + Rz, b => { if (b.bridge || b.bid !== undefined) return; const h = b.maxy - b.miny; x.fillStyle = `hsl(220,12%,${Math.min(80, 52 + h * 0.35)}%)`;
        if (b.rings) { x.beginPath(); for (const r of b.rings) for (let i = 0; i < r.length; i += 2) { const [a, c] = T(r[i], r[i + 1]); i ? x.lineTo(a, c) : x.moveTo(a, c); } x.fill('evenodd'); } else { const [a, c] = T(b.minx, b.minz); x.fillRect(a, c, (b.maxx - b.minx) * k, (b.maxz - b.minz) * k); } });
    } else {
      x.fillStyle = Geo.height(cx, cz) < 0 ? '#0d2a44' : real || urban ? '#3b3f47' : '#22301f'; x.fillRect(0, 0, W, H);
      if (!real && !round) { // open land: shade by height so hills and coast read
        const st = Math.max(6, 6 / k); for (let gz = -Rz; gz < Rz; gz += st) for (let gx = -Rx; gx < Rx; gx += st) { const h = Geo.height(cx + gx, cz + gz); x.fillStyle = h < 0 ? '#0f3352' : `hsl(${100 - Math.min(60, h / 30)},${Math.max(10, 28 - h / 80)}%,${Math.min(40, 16 + h / 60)}%)`; x.fillRect(W / 2 + gx * k, H / 2 + gz * k, st * k + 0.8, st * k + 0.8); } }
      if (real) {
        const C = City.active, st = Math.max(3, (round ? 2.2 : 4) / k); for (let gz = -Rz; gz < Rz; gz += st) for (let gx = -Rx; gx < Rx; gx += st) { const m = City.maskAt(cx + gx, cz + gz); if (m === 1 || m === 6) continue; x.fillStyle = m === 0 ? '#163a5a' : m === 3 ? '#8a7a50' : '#2f5a2a'; x.fillRect(W / 2 + gx * k, H / 2 + gz * k, st * k + 0.6, st * k + 0.6); }
        const Rr = C.r; x.strokeStyle = round ? '#6a6f78' : '#9aa0aa'; x.lineCap = 'round'; x.lineJoin = 'round';
        for (let gx = Math.floor((cx - Rx) / 192); gx <= Math.floor((cx + Rx) / 192); gx++) for (let gz = Math.floor((cz - Rz) / 192); gz <= Math.floor((cz + Rz) / 192); gz++) for (const e of C.eHome.get(gx + ',' + gz) || []) { const w = [0, 15, 13, 11.5, 10, 8.5, 7, 6, 4.5, 0, 6, 2.6, 2.6][Rr.cls[e]]; if (!w) continue; x.lineWidth = Math.max(1, w * k); x.beginPath(); for (let j = Rr.ps[e]; j < Rr.ps[e + 1]; j++) { const [a, b] = T(Rr.v[j * 2], Rr.v[j * 2 + 1]); j === Rr.ps[e] ? x.moveTo(a, b) : x.lineTo(a, b); } x.stroke(); }
      } else if (urban || (!round && Geo.urban(cx, cz) > 0.2)) { x.fillStyle = '#23262c'; for (let gx = Math.floor((cx - Rx) / BLOCK); gx <= Math.ceil((cx + Rx) / BLOCK); gx++) for (let gz = Math.floor((cz - Rz) / BLOCK); gz <= Math.ceil((cz + Rz) / BLOCK); gz++) { if (!round && Geo.urban(gx * BLOCK, gz * BLOCK) < 0.2) continue; const [a, b] = T(gx * BLOCK + 7, gz * BLOCK + 7); x.fillRect(a, b, (BLOCK - 14) * k, (BLOCK - 14) * k); } }
      // buildings: a soft drop shadow, then the footprint shaded by height (taller = lighter), with a crisp outline on the big map
      const bldg = (dx, dz, shade) => G.world.forBoxes(cx - Rx, cz - Rz, cx + Rx, cz + Rz, b => { if (b.bridge) return; const h = b.maxy - b.miny; x.fillStyle = shade ? 'rgba(0,0,0,0.35)' : `hsl(220,${round ? 10 : 12}%,${Math.min(78, 50 + h * 0.35)}%)`;
        if (b.rings) { x.beginPath(); for (const r of b.rings) for (let i = 0; i < r.length; i += 2) { const [a, c] = T(r[i], r[i + 1]); i ? x.lineTo(a + dx, c + dz) : x.moveTo(a + dx, c + dz); } x.fill('evenodd'); if (!round && !shade && k > 0.5) { x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 1; x.stroke(); } return; }
        const [a, c] = T(b.minx, b.minz); x.fillRect(a + dx, c + dz, (b.maxx - b.minx) * k, (b.maxz - b.minz) * k); });
      if (!round) bldg(Math.max(1.5, 3 * k), Math.max(1.5, 3 * k), true); bldg(0, 0, false);
    }
    const dot = (wx, wz, col, r) => { const [a, b] = T(wx, wz); x.fillStyle = col; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
    for (const c of G.ents.cars) if (!c.dead && c !== p.car) dot(c.pos.x, c.pos.z, c.ai === 'cop' ? '#4f8dff' : '#e9edf3', c.ai === 'cop' ? 5 : 3);
    for (const n of G.ents.npcs) if (!n.dead && n.kind !== 'ped') dot(n.pos.x, n.pos.z, n.kind === 'cop' ? '#4f8dff' : '#ff4455', 4);
    for (const c of G.world.chunks.values()) for (const o of c.orbs) if (Math.abs(o[0] - cx) < Rx && Math.abs(o[2] - cz) < Rz) dot(o[0], o[2], '#66f6ff', 3);
    for (const g of G.ents.gangs) { const dx = g.x - px, dz = g.z - pz, d = Math.hypot(dx, dz), m = round ? Math.min(d, R - 8) : d; const [a, b] = T(px + dx / (d || 1) * m, pz + dz / (d || 1) * m); x.strokeStyle = '#ff4455'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 9 + Math.sin(G.time * 5) * 2, 0, 7); x.stroke(); }
    { const w = G.wanted; if (w.level > 0 && w.state === 'search') { const [a, c] = T(w.last.x, w.last.z); x.lineWidth = round ? 3 : 4; x.strokeStyle = (G.realTime || G.time) % 0.8 < 0.4 ? 'rgba(255,60,70,0.9)' : 'rgba(70,120,255,0.9)'; x.fillStyle = 'rgba(255,60,70,0.12)'; x.beginPath(); x.arc(a, c, (w.searchR || 100) * k, 0, 7); x.fill(); x.stroke(); }
      else if (w.level > 0) { x.strokeStyle = (G.realTime || G.time) % 0.6 < 0.3 ? 'rgba(255,60,70,0.55)' : 'rgba(70,120,255,0.55)'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6); } }
    if (G.bases) for (const b of G.bases.markers(cx, cz, R * 1.4)) { const [a, c] = T(b.x, b.z); const inR = round ? Math.hypot(a - W / 2, c - H / 2) < W / 2 - 6 : true; const [ax, az] = inR ? [a, c] : [W / 2 + (a - W / 2) / Math.hypot(a - W / 2, c - H / 2) * (W / 2 - 10), H / 2 + (c - H / 2) / Math.hypot(a - W / 2, c - H / 2) * (W / 2 - 10)];
      x.fillStyle = b.cleared ? '#7a8a6a' : b.camp ? '#ff7a3a' : '#e8c040'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.rect(ax - 6, az - 6, 12, 12); x.fill(); x.stroke(); x.fillStyle = '#000'; x.font = '900 10px system-ui'; x.textAlign = 'center'; x.fillText('★', ax, az + 4);
      if (!round && k > 0.045) { x.font = '600 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; const nm = (b.camp ? 'Bandit camp' : 'Military base') + (b.cleared ? ' (cleared)' : ''); x.strokeText(nm, ax, az - 12); x.fillStyle = '#ffe9a0'; x.fillText(nm, ax, az - 12); } }
    if (!round) { // landmark labels
      x.font = '600 13px system-ui'; x.textAlign = 'center';
      for (const L of Landmarks.within(cx, cz, R * 1.2)) { const [a, b] = T(L.x, L.z); if (a < -60 || b < -20 || a > W + 60 || b > H + 20) continue; x.fillStyle = '#ffd24a'; x.beginPath(); x.moveTo(a, b - 9); x.lineTo(a + 6, b); x.lineTo(a, b + 9); x.lineTo(a - 6, b); x.fill(); x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText(L.name, a, b - 14); x.fillStyle = '#fff'; x.fillText(L.name, a, b - 14); }
    }
    if (G.air) for (const ap of G.air.markers(cx, cz, R * 1.4)) { const [a, c] = T(ap.x, ap.z); x.fillStyle = '#5ac8ff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, c, 8, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#000'; x.font = '900 11px system-ui'; x.textAlign = 'center'; x.fillText('✈', a, c + 4); if (!round) { x.font = '600 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText(ap.name, a, c - 12); x.fillStyle = '#bfe8ff'; x.fillText(ap.name, a, c - 12); } }
    if (G.air) { // helipads (pinned to the radar edge) and an arrow to the nearest airport
      const pin = (a, c, m) => { if (!round) return [a, c]; const dd = Math.hypot(a - W / 2, c - H / 2); return dd > W / 2 - m ? [W / 2 + (a - W / 2) / dd * (W / 2 - m), H / 2 + (c - H / 2) / dd * (W / 2 - m)] : [a, c]; };
      for (const hp of G.air.padMarkers()) { const [a, c] = pin(...T(hp.x, hp.z), 10); x.fillStyle = '#f2c230'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, c, 8, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#000'; x.font = '900 11px system-ui'; x.textAlign = 'center'; x.fillText('H', a, c + 4);
        if (!round) { x.font = '600 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText('Helicopter', a, c - 12); x.fillStyle = '#ffe9a0'; x.fillText('Helicopter', a, c - 12); } }
      const na = G.air.nearestAirport(px, pz); if (na) { const [a0, c0] = T(na.x, na.z), off = round ? Math.hypot(a0 - W / 2, c0 - H / 2) > W / 2 - 12 : (a0 < 0 || c0 < 0 || a0 > W || c0 > H);
        if (off) { let a = a0, c = c0; if (round) [a, c] = pin(a0, c0, 12); else { const dx = a0 - W / 2, dz = c0 - H / 2, s2 = Math.min((W / 2 - 40) / Math.abs(dx || 1), (H / 2 - 40) / Math.abs(dz || 1)); a = W / 2 + dx * s2; c = H / 2 + dz * s2; }
          x.fillStyle = '#5ac8ff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, c, 9, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#000'; x.font = '900 11px system-ui'; x.textAlign = 'center'; x.fillText('✈', a, c + 4);
          const km = na.d / 1000, lbl = (round ? '' : na.name + ' · ') + (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km'; x.font = round ? '700 10px system-ui' : '600 13px system-ui'; x.lineWidth = 3; if (!round) x.textAlign = a < W * 0.3 ? 'left' : a > W * 0.7 ? 'right' : 'center'; const lx = !round && a < W * 0.3 ? a - 9 : !round && a > W * 0.7 ? a + 9 : a; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(lbl, lx, c - 13); x.fillStyle = '#bfe8ff'; x.fillText(lbl, lx, c - 13); x.textAlign = 'center'; } } }
    if (G.shop) for (const m of G.shop.markers()) { let [a, c] = T(m.x, m.z); if (round) { const dd = Math.hypot(a - W / 2, c - H / 2); if (dd > W / 2 - 10) { a = W / 2 + (a - W / 2) / dd * (W / 2 - 10); c = H / 2 + (c - H / 2) / dd * (W / 2 - 10); } }
      x.fillStyle = m.kind === 'gun' ? '#ff4a3a' : '#c05aff'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(a, c, 8, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.font = '900 10px system-ui'; x.textAlign = 'center'; x.fillText(m.kind === 'gun' ? '$' : '👕', a, c + 4);
      if (!round) { x.font = '600 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; const nm = m.kind === 'gun' ? 'Gun shop' : 'Clothes shop'; x.strokeText(nm, a, c - 13); x.fillStyle = '#fff'; x.fillText(nm, a, c - 13); } }
    if (G.events) for (const e of G.events.markers()) { const [a0, c0] = T(e.x, e.z); let a = a0, c = c0; if (round) { const dd = Math.hypot(a - W / 2, c - H / 2); if (dd > W / 2 - 10) { a = W / 2 + (a - W / 2) / dd * (W / 2 - 10); c = H / 2 + (c - H / 2) / dd * (W / 2 - 10); } }
      x.fillStyle = '#ff3a4a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(a, c, 7 + Math.sin((G.realTime || 0) * 6) * 1.5, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.font = '900 11px system-ui'; x.textAlign = 'center'; x.fillText('!', a, c + 4);
      if (!round) { x.font = '600 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.65)'; x.strokeText(e.title, a, c - 13); x.fillStyle = '#ffb0b8'; x.fillText(e.title, a, c - 13); } }
    if (G.missions) { const M = G.missions, pinE = (a, c, m) => { if (!round) return [a, c]; const dd = Math.hypot(a - W / 2, c - H / 2); return dd > W / 2 - m ? [W / 2 + (a - W / 2) / dd * (W / 2 - m), H / 2 + (c - H / 2) / dd * (W / 2 - m)] : [a, c]; }, CI = { hit: ['#ff4a5a', '⌖'], rush: ['#ffd24a', '◎'], boost: ['#5ac8ff', '⛟'], holdout: ['#b07aff', '⛨'] };
      const dot = (wx, wz, col, ic, r, lbl) => { const [a, c] = pinE(...T(wx, wz), r + 2); x.fillStyle = col; x.strokeStyle = '#0a0c12'; x.lineWidth = 2.5; x.beginPath(); x.arc(a, c, r, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#0a0c12'; x.font = `900 ${r + 3}px system-ui`; x.textAlign = 'center'; x.fillText(ic, a, c + r * 0.45);
        if (!round && lbl) { x.font = '700 13px system-ui'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(lbl, a, c - r - 5); x.fillStyle = col; x.fillText(lbl, a, c - r - 5); } };
      if (!M.active) for (const q of M.givers) dot(q.x, q.z, CI[q.kind][0], CI[q.kind][1], 8 + Math.sin((G.realTime || 0) * 5) * 1.2, q.kind[0].toUpperCase() + q.kind.slice(1) + ' contract');
      const A = M.active; if (A && A.where) { const pulse = 9 + Math.sin((G.realTime || 0) * 7) * 2; dot(A.where.x, A.where.z, A.info.col, A.info.icon, pulse, 'Objective'); if (A.kind === 'rush') for (let i = A.next + 1; i < A.rings.length; i++) { const [a, c] = T(A.rings[i].position.x, A.rings[i].position.z); x.fillStyle = 'rgba(255,210,74,.6)'; x.beginPath(); x.arc(a, c, 4, 0, 7); x.fill(); }
        if (A.kind === 'holdout') for (const n of A.npcs) if (!n.dead) { const [a, c] = T(n.pos.x, n.pos.z); x.fillStyle = '#ff3a4a'; x.beginPath(); x.arc(a, c, 4, 0, 7); x.fill(); } } }
    if (G.nav) G.nav.draw(x, T, k, round);
    const [ax, az] = T(px, pz); x.translate(ax, az);
    x.rotate(-p.camYaw); x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, round ? W / 2 : 70, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); x.fill(); x.rotate(p.camYaw);
    if (!round) { const pulse = 14 + (G.realTime || 0) % 1.2 * 18; x.strokeStyle = p.hero.color; x.globalAlpha = 1 - ((G.realTime || 0) % 1.2) / 1.2; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, pulse, 0, 7); x.stroke(); x.globalAlpha = 1; }
    x.rotate(Math.PI - (p.mode === 'car' ? p.car.yaw : p.yaw)); const s = round ? 1 : 1.3; x.fillStyle = p.hero.color; x.strokeStyle = '#fff'; x.lineWidth = round ? 0 : 2; x.beginPath(); x.moveTo(0, -11 * s); x.lineTo(8 * s, 9 * s); x.lineTo(0, 4 * s); x.lineTo(-8 * s, 9 * s); x.closePath(); x.fill(); if (!round) x.stroke(); x.restore();
    if (!round) { x.font = '700 14px system-ui'; x.textAlign = 'left'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText('You are here', ax + 16, az + 5); x.fillStyle = '#fff'; x.fillText('You are here', ax + 16, az + 5);
      // scale bar
      const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(v => v * k > 70) || 5000; x.fillStyle = '#fff'; x.fillRect(16, H - 28, m * k, 4); x.font = '600 12px system-ui'; x.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', 16, H - 34); }
    x.fillStyle = '#fff'; x.font = '700 18px system-ui'; x.textAlign = 'center'; x.fillText('N', W / 2, round ? 20 : 26);
  }
  // ---------- full-screen local map ----------
  openLocal() {
    const el = $('lmap'), cv = $('lmapC'); this.lm = this.lm || { k: 0.9, ox: 0, oz: 0, ptr: new Map() }; const L = this.lm; L.ox = L.oz = 0;
    if (!L.wired) {
      L.wired = true; const fit = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; L.d = d; }; fit(); addEventListener('resize', fit);
      const zoom = f => { L.k = clamp(L.k * f, 0.008, 6); };
      cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); L.ptr.set(e.pointerId, [e.clientX, e.clientY]); });
      cv.addEventListener('pointermove', e => { const q = L.ptr.get(e.pointerId); if (!q) return; if (L.ptr.size === 2) { const o = [...L.ptr.entries()].find(a => a[0] !== e.pointerId)[1], d0 = Math.hypot(q[0] - o[0], q[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); zoom(d1 / Math.max(1, d0)); } else { L.ox -= (e.clientX - q[0]) / L.k; L.oz -= (e.clientY - q[1]) / L.k; } L.ptr.set(e.pointerId, [e.clientX, e.clientY]); });
      cv.addEventListener('pointerdown', e => { L.down = [e.clientX, e.clientY]; L.moved = 0; }, true);
      cv.addEventListener('pointermove', e => { if (L.down) L.moved = Math.max(L.moved, Math.hypot(e.clientX - L.down[0], e.clientY - L.down[1])); }, true);
      const up = e => { L.ptr.delete(e.pointerId); if (e.type === 'pointerup' && L.down && L.moved < 8 && L.ptr.size === 0) { const r = cv.getBoundingClientRect(), p = G.player, wx = p.pos.x + L.ox + (e.clientX - r.left - r.width / 2) / L.k, wz = p.pos.z + L.oz + (e.clientY - r.top - r.height / 2) / L.k;
        const t = G.nav.target; if (t && Math.hypot(t.x - wx, t.z - wz) * L.k < 18) { G.nav.clear(); G.ui.toast('Route cleared'); this.lmInfo(); } else { const lm = Landmarks.within(wx, wz, 30 / L.k + 20)[0]; G.nav.set(lm ? lm.x : wx, lm ? lm.z : wz, lm ? lm.name : null); this.lmInfo(); } } L.down = null; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', e => { zoom(Math.exp(-e.deltaY * 0.0015)); e.preventDefault(); }, { passive: false });
      $('lm-in').onclick = () => zoom(1.6); $('lm-out').onclick = () => zoom(1 / 1.6); $('lm-me').onclick = () => { L.ox = L.oz = 0; };
      $('lmi-ft').onclick = () => { const t = G.nav.target; if (t) G.fastTravel(t.x, t.z, t.name); }; $('lmi-clr').onclick = () => { G.nav.clear(); this.lmInfo(); };
      $('lm-places').onclick = () => { const P = $('lmPlaces'); if (P.classList.toggle('on')) this.placesList(); };
      $('lmPlaces').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('lmPlaces').classList.remove('on'); G.fastTravel(+b.dataset.x, +b.dataset.z, b.dataset.n); };
      $('lm-air').onclick = () => { const na = G.air.nearestAirport(G.player.pos.x, G.player.pos.z); if (!na) return; G.closeLocal(); G.air.goto(na.a); }; $('lm-close').onclick = () => G.closeLocal(); $('lm-world').onclick = () => { G.closeLocal(); G.openMap(); };
    }
    const p = G.player, lat = Geo.toLat(p.pos.z), lon = Geo.toLon(p.pos.x);
    $('lmPlaces').classList.remove('on'); this.lmInfo();
    $('lm-name').textContent = $('place').textContent; $('lm-sub').textContent = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? 'E' : 'W'} · ${G.sky.localTime(lon)} local`;
  }
  // the panel under a chosen destination: its distance, fast travel and clear
  lmInfo() { const t = G.nav && G.nav.target, el = $('lmInfo'); el.classList.toggle('on', !!t); if (!t) return; const d = Math.hypot(t.x - G.player.pos.x, t.z - G.player.pos.z);
    $('lmi-t').textContent = t.name || 'Dropped pin'; $('lmi-s').textContent = `${d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} away · route shown on your minimap`; }
  placesList() { const p = G.player.pos, L = Landmarks.within(p.x, p.z, 40000).map(l => ({ ...l, d: Math.hypot(l.x - p.x, l.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, 40);
    const air = G.air && G.air.nearestAirport(p.x, p.z), fmt = d => d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m', esc = t => t.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
    $('lmPlaces').innerHTML = '<h4>FAST TRAVEL</h4>' + L.map(l => `<button data-x="${l.x}" data-z="${l.z}" data-n="${esc(l.name)}">${esc(l.name)}<span>${fmt(l.d)}</span></button>`).join('') + (air && air.d < 60000 ? `<button data-x="${air.x}" data-z="${air.z}" data-n="${esc(air.name)}">✈ ${esc(air.name)}<span>${fmt(air.d)}</span></button>` : '') + (L.length ? '' : '<h4>No landmarks nearby · tap the map to pick a spot</h4>'); }
  // redraw only when the view changes (or twice a second for moving dots): zoomed-out maps are expensive to paint
  drawLocal() { if (!this.tiles) this.tiles = new MapTiles(); if (this.lmMissing) this.lm.at = 0; const L = this.lm, cv = $('lmapC'), x = cv.getContext('2d'), p = G.player, key = [L.k, L.ox, L.oz, cv.width, G.nav.target ? G.nav.target.x : 0].join(','), now = performance.now(); if (key === L.key && now - (L.at || 0) < 500) return; L.key = key; L.at = now; x.setTransform(L.d, 0, 0, L.d, 0, 0); this.paint(x, cv.width / L.d, cv.height / L.d, p.pos.x + L.ox, p.pos.z + L.oz, L.k, false); }
}

// ---------- globe ----------
const ll2v = (lat, lon, r = 1) => { const ph = rad(lon + 180), th = rad(90 - lat); return new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(ph) * Math.sin(th) * r); };
class GlobeMap {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, 0.01, 50); this.lat = 30; this.lon = 0; this.dist = 3.1; this.sel = null; this.ptr = new Map(); this.moved = 0;
    const day = new THREE.Texture(Geo.dayImage), night = new THREE.Texture(Geo.nightImage); for (const t of [day, night]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; }
    this.mat = new THREE.ShaderMaterial({ uniforms: { uDay: { value: day }, uNight: { value: night }, uSun: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D uDay,uNight; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float d=dot(vN,uSun); float k=smoothstep(-0.12,0.22,d); vec3 day=texture2D(uDay,vUv).rgb*(0.35+0.95*max(d,0.)); vec3 nt=texture2D(uNight,vUv).rgb*1.6+texture2D(uDay,vUv).rgb*0.05;
          vec3 c=mix(nt,day,k); float rim=pow(1.-max(dot(vN,vV),0.),3.); c+=vec3(.3,.55,1.)*rim*(0.25+0.75*k); gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
        }` });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), this.mat); this.scene.add(this.globe);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec3 vN; void main(){ float a=pow(0.72-dot(vN,vec3(0,0,1.)),3.); gl_FragColor=vec4(.35,.6,1.,clamp(a,0.,1.)*1.4); }` })); this.scene.add(halo);
    const pin = c => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: c })), r = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.019, 32), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); g.add(m, r); g.visible = false; this.scene.add(g); return g; };
    this.pinSel = pin(0xffd24a); this.pinMe = pin(0x37f5d6); this.ray = new THREE.Raycaster();
    this.labels = Array.from({ length: 46 }, () => { const s = document.createElement('span'); $('labels').appendChild(s); return s; });
    const el = $('mapScreen');
    el.addEventListener('pointerdown', e => { if (e.target.closest('button,input,#mapInfo,#results')) return; this.ptr.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; $('search').blur(); });
    el.addEventListener('pointermove', e => {
      const p = this.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1];
      if (this.ptr.size === 2) { const o = [...this.ptr.entries()].find(q => q[0] !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); this.zoom(d0 / Math.max(1, d1)); this.moved = 99; }
      else { const k = (this.dist - 1) * 0.13; this.lon -= dx * k; this.lat = clamp(this.lat + dy * k, -85, 85); this.moved += Math.abs(dx) + Math.abs(dy); }
      p[0] = e.clientX; p[1] = e.clientY;
    });
    const up = e => { if (!this.ptr.delete(e.pointerId)) return; if (this.moved < 9 && e.type === 'pointerup') this.pick(e.clientX, e.clientY); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { this.zoom(Math.exp(e.deltaY * 0.0012)); e.preventDefault(); }, { passive: false });
    $('m-close').onclick = () => G.closeMap(); $('m-go').onclick = () => this.sel && G.travel(this.sel.lat, this.sel.lon);
    $('m-city').onclick = () => this.sel && this.sel.city && G.travel(this.sel.city[1], this.sel.city[2]);
    const sr = $('search'), res = $('results');
    sr.oninput = () => { const q = sr.value.trim().toLowerCase(); if (q.length < 2) { res.style.display = 'none'; return; } const m = []; for (const c of Geo.cities) { const n = c[0].toLowerCase(); if (n.startsWith(q)) m.unshift(c); else if (n.includes(q)) m.push(c); if (m.length > 60) break; }
      m.sort((a, b) => (b[0].toLowerCase().startsWith(q) - a[0].toLowerCase().startsWith(q)) || b[3] - a[3]); res.innerHTML = ''; m.slice(0, 7).forEach(c => { const b = document.createElement('button'); b.innerHTML = `${c[0]}<span>${c[4]}</span>`; b.onclick = () => { this.select(c[1], c[2]); this.lat = c[1]; this.lon = c[2]; this.dist = Math.min(this.dist, 1.5); res.style.display = 'none'; sr.value = ''; sr.blur(); }; res.appendChild(b); }); res.style.display = m.length ? 'block' : 'none'; };
  }
  zoom(f) { this.dist = clamp(1 + (this.dist - 1) * f, 1.035, 4.2); }
  open(lat, lon) { this.lat = lat; this.lon = lon; this.dist = Math.max(this.dist, 1.6); this.me = { lat, lon }; this.place(this.pinMe, lat, lon); }
  place(pin, lat, lon) { pin.position.copy(ll2v(lat, lon, 1.002)); pin.lookAt(0, 0, 0); pin.visible = true; }
  pick(cx, cy) {
    this.ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), this.cam); const h = this.ray.intersectObject(this.globe)[0]; if (!h) return;
    this.select(h.uv.y * 180 - 90, h.uv.x * 360 - 180);
  }
  select(lat, lon) {
    const nc = Geo.nearestCity(lat, lon), c = nc.city, sea = Geo.land(lat, lon) < 0.5; this.sel = { lat, lon, city: c && nc.km < 400 ? c : null }; this.place(this.pinSel, lat, lon);
    const inCity = c && nc.km < Geo.cityRadiusKm(c[3]);
    $('mi-t').textContent = inCity ? `${c[0]}, ${c[4]}` : sea ? 'Open ocean' : c && nc.km < 400 ? `${Math.round(nc.km)} km from ${c[0]}` : 'Wilderness';
    $('mi-s').textContent = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}` + (sea ? ' · you will land on the water' : '') + (c && !inCity && nc.km < 400 ? ` · nearest city: ${c[0]}, ${c[4]}` : '');
    $('m-go').style.display = ''; const mc = $('m-city'); mc.style.display = c && !inCity && nc.km < 400 ? '' : 'none'; if (c) mc.textContent = `Go to ${c[0]}`;
  }
  render(renderer) {
    const now = new Date(G.sky.now()), h = now.getUTCHours() + now.getUTCMinutes() / 60, doy = (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
    this.mat.uniforms.uSun.value.copy(ll2v(-23.44 * Math.cos(6.283 * (doy + 10) / 365), -(h - 12) * 15));
    this.cam.aspect = innerWidth / innerHeight; this.cam.fov = this.cam.aspect < 1 ? 58 : 40; this.cam.updateProjectionMatrix(); this.cam.position.copy(ll2v(this.lat, this.lon, this.dist)); this.cam.lookAt(0, 0, 0);
    const s = (this.dist - 1) * 1.6 + 0.12; this.pinSel.scale.setScalar(s); this.pinMe.scale.setScalar(s);
    const exp = renderer.toneMappingExposure, tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x02040a); renderer.render(this.scene, this.cam); renderer.toneMapping = tm; renderer.toneMappingExposure = exp;
    // label the biggest cities facing the camera
    const N = clamp(Math.round(14 / Math.pow(this.dist - 1, 1.3)), 14, 900), cd = this.cam.position.clone().normalize(), lim = Math.cos(Math.acos(1 / this.dist) * 0.92), v = new THREE.Vector3(); let k = 0;
    for (let i = 0; i < N && k < this.labels.length; i++) { const c = Geo.cities[i]; v.copy(ll2v(c[1], c[2])); if (v.dot(cd) < lim) continue; v.project(this.cam); if (Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.9) continue; const s2 = this.labels[k++]; s2.style.display = ''; s2.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; s2.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; if (s2.textContent !== c[0]) s2.textContent = c[0]; }
    for (; k < this.labels.length; k++) this.labels[k].style.display = 'none';
  }
}
