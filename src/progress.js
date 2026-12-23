// The reward loop. Everything you do feeds it:
//  · XP and hero level, with a perk point every level to spend on six upgrade tracks
//  · the combo meter: chain takedowns, headshots, tricks, near misses and wrecks inside a few seconds and the
//    multiplier climbs to x8; when the chain breaks it banks into XP and cash
//  · kill streaks (double, triple, rampage...) with a short hit-pause on every takedown
//  · three daily challenges from the calendar date, and a login streak
import * as THREE from 'three';
import { G, clamp } from './util.js';

export const PERKS = [
  { id: 'vital', name: 'Vitality', icon: '❤', desc: 'Take 7% less damage per rank', max: 5 },
  { id: 'fire', name: 'Firepower', icon: '✸', desc: 'Every weapon hits 8% harder per rank', max: 5 },
  { id: 'swing', name: 'Momentum', icon: '➶', desc: 'Swing, glide and run 6% faster per rank', max: 5 },
  { id: 'drive', name: 'Wheelman', icon: '⚙', desc: 'Vehicles 8% faster and tougher per rank', max: 5 },
  { id: 'fortune', name: 'Fortune', icon: '$', desc: '12% more cash from everything per rank', max: 5 },
  { id: 'flow', name: 'Flow State', icon: '∞', desc: 'Combos last 0.6 s longer per rank and heal you', max: 5 },
];
const DAILY = [
  { id: 'kills', text: 'Take down {n} enemies', n: 15 }, { id: 'heads', text: 'Land {n} headshots', n: 6 }, { id: 'swingm', text: 'Swing {n} m through a city', n: 2500 },
  { id: 'tricks', text: 'Pull off {n} air tricks', n: 15 }, { id: 'escape', text: 'Escape a chase at 3★ or higher', n: 1 }, { id: 'drivem', text: 'Drive {n} m', n: 5000 },
  { id: 'cash', text: 'Earn ${n}', n: 6000 }, { id: 'contracts', text: 'Complete {n} contracts', n: 2 }, { id: 'combo', text: 'Bank a x{n} combo', n: 5 },
  { id: 'gold', text: 'Win a gold medal', n: 1 }, { id: 'wrecks', text: 'Wreck {n} vehicles', n: 6 }, { id: 'near', text: 'Get {n} near misses in traffic', n: 10 },
];
const STREAK = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'MULTI KILL', 'RAMPAGE', 'UNSTOPPABLE', 'GODLIKE'];
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const _v = new THREE.Vector3();

export class Progress {
  constructor() {
    const s = (() => { try { return JSON.parse(localStorage.getItem('eh.prog')) || {}; } catch (e) { return {}; } })();
    this.xp = s.xp || 0; this.level = s.level || 1; this.points = s.points ?? 0; this.perks = s.perks || {}; this.best = s.best || {}; this.streakDays = s.streakDays || 0; this.lastDay = s.lastDay || 0;
    this.daily = s.daily && s.daily.day === today() ? s.daily : null;
    this.combo = { score: 0, mult: 1, n: 0, t: 0 }; this.kills = []; this.stopT = 0; this.nearT = new Map(); this.dist = { swing: 0, drive: 0 }; this.lastPos = null;
    this.rollDay();
  }
  save() { try { localStorage.setItem('eh.prog', JSON.stringify({ xp: this.xp, level: this.level, points: this.points, perks: this.perks, best: this.best, daily: this.daily, streakDays: this.streakDays, lastDay: this.lastDay })); } catch (e) { } }
  perk(id) { return this.perks[id] || 0; }
  need(l = this.level) { return Math.round(140 * Math.pow(l, 1.55)); }
  // a new day: three fresh challenges picked from the date, and the login streak
  rollDay() {
    const d = today(); if (this.daily) return;
    let seed = d; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280, pool = DAILY.slice(), list = [];
    while (list.length < 3) { const k = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; list.push({ id: k.id, text: k.text.replace('{n}', k.n.toLocaleString()), goal: k.n, n: 0, done: false }); }
    const y = (() => { const t = new Date(); t.setDate(t.getDate() - 1); return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); })();
    this.streakDays = this.lastDay === y ? this.streakDays + 1 : 1; this.lastDay = d; this.daily = { day: d, list, bonus: false }; this.save();
    this.welcome = true;
  }
  tick(id, n = 1) {
    if (!this.daily) return; for (const c of this.daily.list) { if (c.id !== id || c.done) continue; const was = c.n; c.n = id === 'combo' ? Math.max(c.n, n) : c.n + n;
      if (c.n >= c.goal) { c.done = true; c.n = c.goal; G.ui.challengeDone(c); this.gain(400, null, 'Daily challenge'); this.cash(2000, 'Daily challenge complete');
        if (this.daily.list.every(x => x.done) && !this.daily.bonus) { this.daily.bonus = true; this.gain(1200, null, 'All dailies'); this.cash(5000 + this.streakDays * 1000, `All three done · ${this.streakDays}-day streak`); } }
      else if (Math.floor(was / c.goal * 4) !== Math.floor(c.n / c.goal * 4)) G.ui.challengeTick(c); }
    this.save();
  }
  cash(n, why) { n = Math.round(n * (1 + 0.12 * this.perk('fortune'))); if (G.events) G.events.pay(n, why, true); return n; }
  // XP with a popup where it was earned
  gain(xp, pos, label) {
    xp = Math.round(xp); this.xp += xp; if (pos) G.ui.floatText(pos, `+${xp} XP`, '#8fd8ff', 0.8);
    while (this.xp >= this.need()) { this.xp -= this.need(); this.level++; this.points++; const c = this.cash(250 * this.level, `Level ${this.level}`); G.ui.levelUp(this.level, c); G.audio.fanfare && G.audio.fanfare(); G.player.hp = 100; }
    G.ui.xpBar(); this.save();
  }
  // add to the combo chain
  act(pts, pos, label) {
    const C = this.combo; C.n++; C.mult = Math.min(8, 1 + Math.floor(C.n / 3)); C.score += pts * C.mult; C.t = 4 + 0.6 * this.perk('flow');
    if (label && pos) G.ui.floatText(pos, label, '#ffd24a', 1);
    if (this.perk('flow')) G.player.hp = Math.min(100, G.player.hp + this.perk('flow') * 1.5);
    G.ui.comboShow(C); if (C.n % 3 === 0 && C.mult > 1) G.audio.combo && G.audio.combo(C.mult);
  }
  bank() {
    const C = this.combo; if (!C.score) return; const xp = C.score / 8, cash = Math.round(C.score / 3 / 10) * 10;
    this.gain(xp, null); if (cash >= 10) this.cash(cash, `Combo x${C.mult} · ${C.score.toLocaleString()} pts`); this.tick('combo', C.mult);
    if (C.score > (this.best.combo || 0)) { this.best.combo = C.score; G.ui.toast('New best combo!', C.score.toLocaleString() + ' points'); }
    G.ui.comboBank(C); this.combo = { score: 0, mult: 1, n: 0, t: 0 };
  }
  // ---------- events from around the game ----------
  kill(n, head, dist) {
    if (n.kind === 'ped' && !G.wanted) return; const p = _v.copy(n.pos).setY(n.pos.y + 2.1);
    const base = n.kind === 'ped' ? 20 : n.heavy ? 160 : n.soldier ? 140 : 100; let label = head ? 'HEADSHOT' : n.kind === 'ped' ? '' : 'TAKEDOWN', pts = base + (head ? 120 : 0);
    if (dist > 120) { pts += Math.round(dist); label = `LONG SHOT ${Math.round(dist)} m`; }
    this.act(pts, p, label); this.gain(n.kind === 'ped' ? 4 : 18 + (head ? 10 : 0), null);
    if (n.kind !== 'ped') { this.tick('kills'); if (head) this.tick('heads'); }
    // streaks: takedowns within 3.5 s of each other
    const now = G.realTime || 0; this.kills = this.kills.filter(t => now - t < 3.5); this.kills.push(now);
    if (this.kills.length >= 2) { const k = Math.min(this.kills.length, STREAK.length - 1); G.ui.callout(STREAK[k], k); this.act(60 * k, null); G.audio.combo && G.audio.combo(k + 2); }
    if (!(G.weapons && G.weapons.bcam)) { this.stopT = head ? 0.09 : 0.05; if (G.grade) G.grade.uPunch.value = head ? 1 : 0.6; G.shake = Math.max(G.shake || 0, head ? 0.18 : 0.1); }     // hit-pause: the frame holds for a beat
  }
  trick(kind) { this.act(70, _v.copy(G.player.pos).setY(G.player.pos.y + 2.4), kind === 'double' ? 'DOUBLE SPIN' : kind === 'back' ? 'BACKFLIP' : kind === 'spread' ? 'SWAN DIVE' : 'FLIP'); this.tick('tricks'); this.gain(6, null); }
  wreck(c) { this.act(120, _v.copy(c.pos).setY(c.pos.y + 3), 'WRECKED'); this.tick('wrecks'); this.gain(15, null); }
  escape(level) { if (level >= 3) this.tick('escape'); this.gain(80 * level, null); G.ui.callout(`ESCAPED ${level}★`, 3); }
  earned(n) { this.tick('cash', n); }
  // ---------- per frame ----------
  update(rawDt) {
    // hit-pause: freeze the world for a few frames on a takedown
    if (this.stopT > 0) { this.stopT -= rawDt; G.hitStop = this.stopT > 0; } else G.hitStop = false;
    const C = this.combo; if (C.t > 0) { C.t -= rawDt; G.ui.comboShow(C); if (C.t <= 0) this.bank(); }
    const P = G.player; if (!P) return;
    // distance travelled swinging and driving, for the dailies
    if (this.lastPos) { const d = Math.hypot(P.pos.x - this.lastPos.x, P.pos.z - this.lastPos.z); if (d < 60) { if (P.mode === 'car') this.dist.drive += d; else if (P.swing || (!P.grounded && P.mode === 'foot')) this.dist.swing += d; } }
    this.lastPos = this.lastPos || new THREE.Vector3(); this.lastPos.copy(P.pos);
    for (const k of ['swing', 'drive']) if (this.dist[k] >= 50) { this.tick(k === 'swing' ? 'swingm' : 'drivem', Math.floor(this.dist[k])); this.dist[k] -= Math.floor(this.dist[k]); }
    // near misses: flashing past other traffic at speed without touching it
    if (P.mode === 'car' && P.car && Math.abs(P.car.vf) > 18) { const now = G.realTime || 0, c0 = P.car;
      for (const c of G.ents.cars) { if (c === c0 || c.dead) continue; const d = Math.hypot(c.pos.x - c0.pos.x, c.pos.z - c0.pos.z); if (d < 3.6 && d > 2.2 && now - (this.nearT.get(c) || -9) > 4) { this.nearT.set(c, now); this.act(45, _v.copy(c.pos).setY(c.pos.y + 2.5), 'NEAR MISS'); this.tick('near'); } } }
    if (this.welcome && G.state === 'play' && G.realTime > 4) { this.welcome = false; G.ui.dailyWelcome(this); }
  }
}
