// Something is always happening. In town: gang-versus-police shootouts, getaway cars fleeing patrols, armoured
// van robberies and drug deals. Out of town: bandit camps, herds of animals, convoys. Every event shows on the
// radar, pays cash when you deal with it, and comes and goes around you.
import * as THREE from 'three';
import { G, clamp, hash2 } from './util.js';
import { Geo } from './geo.js';
import { City } from './city.js';

const V = () => new THREE.Vector3(), _a = V();
export class Events {
  constructor() { this.list = []; this.t = 6; this.cash = 0; try { this.cash = +(localStorage.getItem('eh.cash') || 0); } catch (e) { } }
  pay(n, why, raw) { if (!raw && G.progress) n = Math.round(n * (1 + 0.12 * G.progress.perk('fortune'))); if (G.progress) G.progress.earned(n); this.cash += n; if (G.ui.floatText) G.ui.floatText(G.player.pos.clone().setY(G.player.pos.y + 2.6), `+$${n.toLocaleString()}`, '#7dff9a', 1.1); try { localStorage.setItem('eh.cash', this.cash); } catch (e) { } G.ui.toast(`+$${n.toLocaleString()}`, why); G.audio.ping && G.audio.ping(G.player.pos); }
  spot(min, max) { const E = G.ents, p = G.player.pos; return City.active && City.inside(p.x, p.z) ? E.cityRoadSpot(min, max) : E.roadSpot(min, max); }
  start() {
    const p = G.player.pos, urban = (City.active && City.inside(p.x, p.z)) || Geo.urban(p.x, p.z) > 0.15;
    if (!urban || G.wanted.level >= 4) return;
    const kinds = ['shootout', 'getaway', 'heist', 'deal', 'getaway', 'shootout'], kind = kinds[Math.random() * kinds.length | 0];
    const s = this.spot(90, 170); if (!s) return; const at = s.e !== undefined ? (() => { const o = {}; City.along(s.e, s.s, s.dir, 0, o); return o; })() : s;
    const x = at.x, z = at.z, E = G.ents, ev = { kind, x, z, npcs: [], cars: [], t: 0, done: false };
    if (kind === 'shootout' || kind === 'heist') {
      const thugs = [], cops = [];
      for (let i = 0; i < 4; i++) { const n = E.addNPC('thug', x + (Math.random() - 0.5) * 8, z + 10 + Math.random() * 4); n.gun = true; G.weapons.armNPC(n); thugs.push(n); }
      if (kind === 'heist') { const van = E.addCar('swat', 0xf0f0ec, false, { x, z: z - 2, dir: 0 }); van.ai = 'none'; van.occupied = false; van.touched = true; van.hp = 400; ev.cars.push(van); }
      for (let i = 0; i < (kind === 'heist' ? 2 : 3); i++) { const n = E.addNPC('cop', x + (Math.random() - 0.5) * 8, z - 10 - Math.random() * 4, kind === 'heist' ? false : false); cops.push(n); }
      thugs.forEach((n, i) => { n.foe = cops[i % cops.length]; n.event = ev; }); cops.forEach((n, i) => { n.foe = thugs[i % thugs.length]; n.event = ev; n.guard = true; });
      ev.npcs = [...thugs, ...cops]; ev.thugs = thugs; ev.title = kind === 'heist' ? 'Armoured van robbery' : 'Shootout'; ev.hint = kind === 'heist' ? 'Stop the robbers' : 'Gang versus police: take out the gang';
    } else if (kind === 'deal') {
      for (let i = 0; i < 5; i++) { const n = E.addNPC('thug', x + (Math.random() - 0.5) * 6, z + (Math.random() - 0.5) * 6, i === 0); n.state = 'idle'; n.event = ev; ev.npcs.push(n); }
      const c = E.addCar('suv', 0x111111, false, { x: x + 6, z, dir: 0 }); c.ai = 'none'; c.occupied = false; c.touched = true; ev.cars.push(c);
      ev.thugs = ev.npcs; ev.title = 'Drug deal'; ev.hint = 'Bust the deal';
    } else {
      // a getaway car fleeing two patrol cars
      const car = E.addCar('sport', 0xb81a1a, false, s); car.ai = 'flee'; car.hp = 260; car.event = ev; ev.cars.push(car); ev.runner = car;
      for (let i = 0; i < 2; i++) { const s2 = this.spot(140, 220) || s; const c = E.addCar('sedan', 0xf4f4f0, true, s2); c.ai = 'chase'; c.chase = car; c.hp = 140; ev.cars.push(c); }
      ev.title = 'Getaway in progress'; ev.hint = 'Stop the red getaway car';
    }
    this.list.push(ev); G.ui.toast(ev.title, ev.hint + ' · marked on your radar');
  }
  update(dt) {
    if (!G.player) return; const p = G.player.pos;
    this.t -= dt; if (this.t <= 0) { this.t = 18 + Math.random() * 20; if (this.list.length < 3) this.start(); }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const ev = this.list[i]; ev.t += dt;
      if (ev.runner) { ev.x = ev.runner.pos.x; ev.z = ev.runner.pos.z; if (ev.runner.dead || ev.runner.hp < 40) { if (!ev.done) { ev.done = true; this.pay(2500, 'Getaway stopped'); } } }
      else if (ev.thugs && !ev.done && ev.thugs.every(n => n.dead || !G.ents.npcs.includes(n))) { ev.done = true; if (ev.thugs.some(n => n.dead)) this.pay(ev.kind === 'heist' ? 5000 : ev.kind === 'deal' ? 3000 : 1500, ev.title + ' dealt with'); }
      if (ev.done || ev.t > 150 || Math.hypot(ev.x - p.x, ev.z - p.z) > 420) { for (const n of ev.npcs) { n.foe = null; } this.list.splice(i, 1); }
    }
  }
  // cars in events drive themselves
  drive(c, dt) {
    // base patrol jeeps drive a loop of waypoints round the inside of the fence
    if (c.ai === 'patrol') { const w = c.route[c.leg]; if (Math.hypot(w.x - c.pos.x, w.z - c.pos.z) < 12) c.leg = (c.leg + 1) % c.route.length; c.pursue(dt, _a.set(w.x, 0, w.z), 11); return true; }
    if (c.ai === 'flee') { if (!c.goal || Math.hypot(c.goal.x - c.pos.x, c.goal.z - c.pos.z) < 25) { const a = Math.random() * Math.PI * 2; c.goal = { x: c.pos.x + Math.sin(a) * 300, z: c.pos.z + Math.cos(a) * 300 }; } c.pursue(dt, _a.set(c.goal.x, 0, c.goal.z), 34); return true; }
    if (c.ai === 'chase') { if (!c.chase || c.chase.dead) { c.ai = 'none'; return true; } c.pursue(dt, c.chase.pos, 36); return true; }
    return false;
  }
  markers() { return this.list.filter(e => !e.done).map(e => ({ x: e.x, z: e.z, title: e.title })); }
}
