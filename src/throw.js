// Throwables: frag grenades, Molotov cocktails, sticky bombs (thrown, then set off with a second press), flashbangs
// and EMP grenades. Also the effects of the shop's special weapons: the singularity (a black hole that drags in
// people and cars, then bursts) and the orbital strike.
import * as THREE from 'three';
import { G, clamp } from './util.js';

export const THROWN = {
  frag: { name: 'Frag grenade', icon: '💣', price: 600, pack: 3, blurb: 'Bounces, then blows. 2-second fuse.' },
  molotov: { name: 'Molotov cocktail', icon: '🔥', price: 750, pack: 3, blurb: 'Shatters into a pool of fire that burns for seconds.' },
  sticky: { name: 'Sticky bomb', icon: '🧨', price: 1200, pack: 3, blurb: 'Sticks to walls, cars and people. Throw again to set them all off.' },
  flash: { name: 'Flashbang', icon: '✨', price: 500, pack: 3, blurb: 'Blinds and stuns everyone nearby for a few seconds.' },
  emp: { name: 'EMP grenade', icon: '⚡', price: 900, pack: 3, blurb: 'Kills every engine nearby: cars, police and helicopters stall.' },
};
const ORDER = Object.keys(THROWN);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
let mats = null;
function M() { if (mats) return mats; mats = { olive: new THREE.MeshStandardMaterial({ color: 0x4a5a32, roughness: 0.6, metalness: 0.3 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x6a3a10, roughness: 0.1, transmission: 0.3, transparent: true, opacity: 0.85 }), rag: new THREE.MeshBasicMaterial({ color: 0xffa040 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb01818, roughness: 0.5 }), led: new THREE.MeshBasicMaterial({ color: 0xff2020 }), grey: new THREE.MeshStandardMaterial({ color: 0x8a8e92, roughness: 0.4, metalness: 0.6 }), blue: new THREE.MeshStandardMaterial({ color: 0x2050c0, emissive: 0x3080ff, emissiveIntensity: 1.5 }) }; return mats; }
function model(kind) {
  const m = M(), g = new THREE.Group();
  if (kind === 'frag') { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1.2, 1), m.olive)); const l = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.03), m.grey); l.position.set(0.05, 0.06, 0); g.add(l); }
  else if (kind === 'molotov') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 10), m.glass); g.add(b); const n = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.1, 8), m.glass); n.position.y = 0.14; g.add(n); const r = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), m.rag); r.position.y = 0.2; g.add(r); g.userData.rag = r; }
  else if (kind === 'sticky') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.1), m.red)); const l = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), m.led); l.position.y = 0.05; g.add(l); g.userData.led = l; }
  else if (kind === 'flash') g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), m.grey));
  else g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), m.blue));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}

export class Throwables {
  constructor() {
    this.list = []; this.fires = []; this.vortices = []; this.strikes = []; this.sel = 0; this.count = { frag: 3, molotov: 2, sticky: 0, flash: 0, emp: 0 };
    try { const c = JSON.parse(localStorage.getItem('eh.throw')); if (c) Object.assign(this.count, c); } catch (e) { }
  }
  save() { try { localStorage.setItem('eh.throw', JSON.stringify(this.count)); } catch (e) { } }
  get kind() { return ORDER[this.sel]; }
  cycle() { for (let k = 1; k <= ORDER.length; k++) { const i = (this.sel + k) % ORDER.length; if (this.count[ORDER[i]] > 0 || k === ORDER.length) { this.sel = i; break; } } G.ui.toast(THROWN[this.kind].icon + ' ' + THROWN[this.kind].name, this.count[this.kind] + ' left'); }
  label() { const k = this.kind; return THROWN[k].icon + ' ' + (this.count[k] || 0); }
  // throw the selected item (or set off planted sticky bombs)
  throw() {
    const p = G.player; if (p.mode !== 'foot' || p.dead) return; const k = this.kind;
    const planted = this.list.filter(t => t.kind === 'sticky' && t.stuck); if (k === 'sticky' && planted.length) { for (const t of planted) t.fuse = 0; return; }
    if (!(this.count[k] > 0)) { G.ui.toast('Out of ' + THROWN[k].name.toLowerCase() + 's', 'Buy more at a gun shop'); return; }
    this.count[k]--; this.save();
    const cam = G.camera; cam.getWorldDirection(_a); const from = _b.copy(p.pos).add(_c.set(Math.cos(p.camYaw) * 0.35, 1.7, -Math.sin(p.camYaw) * 0.35));
    const vel = _a.clone().multiplyScalar(19).add(_c.set(0, 5.5, 0)).addScaledVector(p.vel, 0.5);
    const m = model(k); m.position.copy(from); G.scene.add(m);
    this.list.push({ kind: k, m, pos: m.position, vel, fuse: k === 'frag' ? 2.2 : k === 'flash' || k === 'emp' ? 1.6 : k === 'sticky' ? 1e9 : 6, stuck: null, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9) });
    p.punch = 0.01; p.side = 1; p.yaw = p.camYaw + Math.PI; G.audio.whoosh && G.audio.whoosh(0.6);
  }
  update(dt) {
    const W = G.weapons;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i]; t.fuse -= dt;
      if (t.stuck) { if (t.stuck.ent) { const e = t.stuck.ent; if (e.dead && e.removed) t.stuck.ent = null; else t.pos.copy(e.pos).add(t.stuck.off); } if (t.m.userData.led) t.m.userData.led.visible = (G.time * 3 % 1) < 0.5; }
      else {
        t.vel.y -= 18 * dt; const step = t.vel.length() * dt, dir = _a.copy(t.vel).normalize(), h = W.trace(t.pos, dir, step + 0.1);
        if (h.type !== 'none' && h.t <= step + 0.1) {
          if (t.kind === 'molotov') { this.burst(t, h.p); this.list.splice(i, 1); continue; }
          if (t.kind === 'sticky') { t.stuck = { ent: h.type === 'npc' || h.type === 'car' ? h.ent : null, off: h.ent ? h.p.clone().sub(h.ent.pos) : null }; t.pos.copy(h.p); G.audio.ping && G.audio.ping(h.p); G.ui.toast('Sticky bomb planted', 'Throw again to detonate'); continue; }
          const n = _b.set(h.n ? h.n.x : 0, h.n ? h.n.y : 1, h.n ? h.n.z : 0); if (n.lengthSq() < 0.5) n.set(0, 1, 0); t.vel.reflect(n).multiplyScalar(0.4); t.pos.copy(h.p).addScaledVector(n, 0.1); if (t.vel.length() > 2) G.audio.ping && G.audio.ping(h.p);
        } else t.pos.addScaledVector(dir, step);
        const g = G.world.groundAt(t.pos.x, t.pos.z) + 0.08; if (t.pos.y < g) { if (t.kind === 'molotov') { this.burst(t, t.pos.clone().setY(g)); this.list.splice(i, 1); continue; } if (t.kind === 'sticky') { t.stuck = { ent: null }; t.pos.y = g; continue; } t.pos.y = g; t.vel.y = Math.abs(t.vel.y) * 0.35; t.vel.x *= 0.7; t.vel.z *= 0.7; }
        t.m.rotation.x += t.spin.x * dt; t.m.rotation.z += t.spin.z * dt;
        if (t.kind === 'molotov' && Math.random() < dt * 40) G.vfx.emit('fire', _c.copy(t.pos).setY(t.pos.y + 0.2), { n: 1, speed: 0.4, life: 0.25, size: 0.25 });
      }
      if (t.fuse <= 0) { this.detonate(t); this.list.splice(i, 1); }
    }
    // pools of fire
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t -= dt; if (f.t <= 0) { this.fires.splice(i, 1); continue; } const k = Math.min(1, f.t / 2);
      for (let j = 0; j < 3; j++) if (Math.random() < dt * 30 * k) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * f.r; G.vfx.emit('fire', _c.set(f.p.x + Math.cos(a) * r, f.p.y + 0.2, f.p.z + Math.sin(a) * r), { n: 1, speed: 1, life: 0.6, size: 0.9 + Math.random() * 0.6 }); }
      if (Math.random() < dt * 4) G.vfx.emit('smoke', _c.copy(f.p).setY(f.p.y + 2), { n: 1, speed: 1, life: 3, size: 2 });
      G.ents.inRange(f.p, f.r, n => { n.burning = Math.max(n.burning || 0, 4); n.hit(18 * dt, null, 0, 'player'); });
      G.ents.carsIn(f.p, f.r + 1, c => { c.onFire = Math.max(c.onFire || 0, 5); });
      const pl = G.player; if (pl.mode === 'foot' && pl.pos.distanceTo(f.p) < f.r && pl.pos.y < f.p.y + 2) pl.damage(14 * dt);
    }
    // black holes
    for (let i = this.vortices.length - 1; i >= 0; i--) { const v = this.vortices[i]; v.t += dt;
      const pull = (pos, vel, k) => { const d = _a.subVectors(v.p, pos), l = d.length(); if (l < 0.5 || l > 26) return; d.multiplyScalar(1 / l); vel.addScaledVector(d, k * dt * (1 - l / 30)); vel.addScaledVector(_b.set(-d.z, 0.4, d.x), k * 0.4 * dt); };
      G.ents.inRange(v.p, 26, n => { pull(n.pos, n.vel, 60); n.vel.y = Math.max(n.vel.y, 1.5); }); G.ents.carsIn(v.p, 26, c => { pull(c.pos, c.vel, 40); c.grounded = false; c.vy = Math.max(c.vy || 0, 2); if (c.ai === 'traffic') c.ai = 'none'; });
      for (let j = 0; j < 6; j++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 12; G.vfx.emit('glow', _c.set(v.p.x + Math.cos(a) * r, v.p.y + Math.random() * 3, v.p.z + Math.sin(a) * r), { n: 1, speed: 0, life: 0.5, size: 0.3, color: 0x9a40ff, dir: _b.set(-Math.sin(a) * 10 - Math.cos(a) * r, 0, Math.cos(a) * 10 - Math.sin(a) * r) }); }
      v.core.scale.setScalar(1 + Math.sin(v.t * 20) * 0.1 + v.t * 0.4); v.core.rotation.y += dt * 6;
      if (v.t > 2.6) { G.scene.remove(v.core); W.explode(v.p.clone(), { ...v.w, burst: true, blast: v.w.blast * 1.2 }); G.vfx.shock(v.p, { radius: 14, color: 0x9a40ff, life: 0.5 }); this.vortices.splice(i, 1); } }
    // orbital strikes
    for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t -= dt;
      if (Math.random() < dt * 20) G.vfx.emit('glow', _c.copy(s.p).add(_b.set((Math.random() - 0.5) * s.w.blast, 0.2, (Math.random() - 0.5) * s.w.blast)), { n: 1, speed: 0, life: 0.3, size: 0.4, color: 0xff3030 });
      s.ring.scale.setScalar(1 + (3 - s.t) * 0.08); s.ring.material.opacity = 0.4 + Math.sin(G.time * 12) * 0.3;
      if (s.t <= 0) { G.scene.remove(s.ring); G.vfx.beam('energy', s.p.clone().setY(s.p.y + 400), s.p.clone(), { width: 4, color: 0xff6040, core: 0xffffff, life: 0.8, n: 2 });
        for (let k = 0; k < 3; k++) G.vfx.timed(k * 0.25, () => { }, () => { const q = s.p.clone().add(_b.set((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)); W.explode(q, { kind: 'rocket', blast: s.w.blast, dmg: s.w.dmg, burst: true }); G.shake = Math.max(G.shake, 1); });
        this.strikes.splice(i, 1); } }
  }
  burst(t, p) { G.scene.remove(t.m); G.audio.crash && G.audio.crash(p, 4); G.fx.burst(p, 0xffb050, 14, 5, 0.6, 0.6, 10, 0.12); this.fires.push({ p: p.clone(), r: 5, t: 7 }); G.ents.panic(p, 30); if (G.ents.nearest(p, 60, n => n.kind === 'cop')) G.wanted.crime(1.5); }
  detonate(t) {
    G.scene.remove(t.m); const p = t.pos.clone(), W = G.weapons;
    if (t.kind === 'frag') W.explode(p, { kind: 'grenade', blast: 7.5, dmg: 150 });
    else if (t.kind === 'sticky') W.explode(p, { kind: 'rocket', blast: 8.5, dmg: 210 });
    else if (t.kind === 'molotov') this.burst(t, p.setY(G.world.groundAt(p.x, p.z)));
    else if (t.kind === 'flash') { G.fx.flash(p, 0xffffff, 300, 0.25); G.vfx.emit('glow', p, { n: 20, speed: 8, life: 0.3, size: 0.8, color: 0xffffff });
      G.ents.inRange(p, 18, n => { if (n.kind !== 'ped') { n.frozen = Math.max(n.frozen || 0, 3.5); n.alert = true; } else { n.state = 'flee'; n.t = 6; n.fx = p.x; n.fz = p.z; } });
      const pl = G.player; if (pl.pos.distanceTo(p) < 14) G.ui.flashbang && G.ui.flashbang(); G.ents.panic(p, 40); }
    else if (t.kind === 'emp') { G.vfx.shock(p, { radius: 22, color: 0x60a0ff, life: 0.6 }); G.vfx.emit('electric', p, { n: 40, speed: 12, life: 0.5, size: 0.6, color: 0x9fd0ff });
      G.ents.carsIn(p, 24, c => { c.emp = Math.max(c.emp || 0, 10); }); const h = G.wanted.heli; if (h && !h.down && h.pos.distanceTo(p) < 40) G.wanted.hitHeli(120);
      if (G.air) for (const e of G.air.foes) if (!e.dead && e.pos.distanceTo(p) < 40) G.air.hitFoe(e, 150); }
  }
  // the singularity cannon's black hole
  vortex(p, w) { const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14), new THREE.MeshBasicMaterial({ color: 0x050008 })); const halo = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.25, 8, 32), new THREE.MeshBasicMaterial({ color: 0xa050ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.rotation.x = Math.PI / 2; core.add(halo); core.position.copy(p).setY(p.y + 1.6); G.scene.add(core); this.vortices.push({ p: core.position, core, t: 0, w }); G.ents.panic(p, 50); }
  // the orbital strike: a red ring paints the target, then three beams hit
  strike(p, w) { const ring = new THREE.Mesh(new THREE.RingGeometry(w.blast * 0.8, w.blast, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); ring.position.copy(p).setY(p.y + 0.15); G.scene.add(ring); this.strikes.push({ p, w, t: 3, ring }); G.ui.toast('Orbital strike inbound', 'Three seconds: get clear!'); }
  clear() { for (const t of this.list) G.scene.remove(t.m); for (const v of this.vortices) G.scene.remove(v.core); for (const s of this.strikes) G.scene.remove(s.ring); this.list = []; this.fires = []; this.vortices = []; this.strikes = []; }
}
