// The sky during a police chase: from three stars, pairs of fighter jets scream low over the city with
// contrails, afterburners and a sonic boom; from four stars, a military transport crosses overhead and
// paratroopers jump out and drift down under their canopies to join the hunt; at five and six stars the jets
// drop flares, and gunship searchlights and more drops fill the sky.
import * as THREE from 'three';
import { G, clamp } from './util.js';
import { makeFighter, makeAirliner } from './aircraft.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
let chuteTex = null;
function canopy() {
  if (!chuteTex) { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#56603e' : '#6e7a4c'; x.fillRect(i * 256 / 12, 0, 256 / 12 + 1, 32); } chuteTex = new THREE.CanvasTexture(c); chuteTex.colorSpace = THREE.SRGBColorSpace; }
  const g = new THREE.Group(), cm = new THREE.Mesh(new THREE.SphereGeometry(3.8, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2.4).scale(1, 0.45, 1), new THREE.MeshStandardMaterial({ map: chuteTex, side: THREE.DoubleSide, roughness: 0.85 }));
  cm.position.y = 6; cm.castShadow = true; g.add(cm); const pts = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = 3.8 * Math.sin(Math.PI / 2.4); pts.push(Math.sin(a) * r, 6 + 3.8 * Math.cos(Math.PI / 2.4) * 0.45, Math.cos(a) * r, 0, 1.7, 0); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
  return g;
}

export class SkyShow {
  constructor() { this.jets = []; this.transports = []; this.paras = []; this.jetT = 8; this.dropT = 14; }
  update(dt) {
    const W = G.wanted, P = G.player, lvl = W ? W.level : 0;
    if (lvl >= 3 && G.state === 'play') {
      this.jetT -= dt; if (this.jetT <= 0) { this.flyby(lvl); this.jetT = (lvl >= 5 ? 14 : 24) + Math.random() * 12; }
      if (lvl >= 4) { this.dropT -= dt; if (this.dropT <= 0) { this.transport(lvl); this.dropT = (lvl >= 6 ? 32 : 48) + Math.random() * 15; } }
    } else { this.jetT = Math.max(this.jetT, 6); this.dropT = Math.max(this.dropT, 12); }
    // fighter pairs
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i]; j.t += dt; j.m.position.addScaledVector(j.v, dt); j.m.rotation.z = Math.sin(j.t * 0.8 + j.ph) * 0.12 + j.bank;
      const tail = _a.set(0, 0, -7.5).applyQuaternion(j.m.quaternion).add(j.m.position);
      if (Math.random() < dt * 50) G.vfx.emit('glow', tail, { n: 1, speed: 0.2, life: 0.1, size: 1.6, color: 0xff9040 });
      for (const s of [-1, 1]) if (Math.random() < dt * 40) G.vfx.emit('steam', _b.set(s * 5.6, 0, -2).applyQuaternion(j.m.quaternion).add(j.m.position), { n: 1, speed: 0, life: 1.8, size: 0.5, grav: 0, grow: 3 });
      if (j.flares && !j.flared && j.t > j.tc - 0.4) { j.flared = true; for (let k = 0; k < 14; k++) G.vfx.emit('glow', tail, { n: 1, speed: 8, life: 3, size: 1.6, color: 0xfff0b0, grav: 3, dir: _b.set((Math.random() - 0.5) * 30, 6 + Math.random() * 8, (Math.random() - 0.5) * 30) }); }
      // the boom arrives as it passes
      if (!j.boomed && j.t > j.tc) { j.boomed = true; if (j.lead) { G.audio.boom && G.audio.boom(P.pos, 0.55); G.audio.noise && G.audio.noise(1.6, 0.35, 700, 'lowpass', 120); G.shake = Math.max(G.shake, 0.45); } }
      if (j.t > j.life) { G.scene.remove(j.m); this.jets.splice(i, 1); }
    }
    // transports and their sticks of paratroopers
    for (let i = this.transports.length - 1; i >= 0; i--) {
      const T = this.transports[i]; T.t += dt; T.m.position.addScaledVector(T.v, dt);
      for (const s of [-1, 1]) if (Math.random() < dt * 20) G.vfx.emit('steam', _b.set(s * 7, -0.5, -4).applyQuaternion(T.m.quaternion).add(T.m.position), { n: 1, speed: 0, life: 2.2, size: 1, grav: 0, grow: 3 });
      if (T.t > T.dropAt && T.dropped < T.n && T.t > T.dropAt + T.dropped * 0.45) { this.jump(T); T.dropped++; }
      if (T.t > T.life) { G.scene.remove(T.m); this.transports.splice(i, 1); }
    }
    for (let i = this.paras.length - 1; i >= 0; i--) {
      const q = this.paras[i], n = q.n; q.t += dt;
      if (n.dead || !G.ents.npcs.includes(n)) { G.scene.remove(q.c); this.paras.splice(i, 1); continue; }
      const open = q.t > q.freefall, g = G.world.surfaceAt(n.pos.x, n.pos.z, n.pos.y);
      // freefall a moment, then the canopy blooms and they steer down toward you
      const to = _a.set(P.pos.x - n.pos.x + q.ox, 0, P.pos.z - n.pos.z + q.oz), l = to.length() || 1, hs = open ? Math.min(6, l * 0.15) : 2;
      n.pullV = (n.pullV || new THREE.Vector3()).set(to.x / l * hs + Math.sin(q.t * 0.7 + q.ph) * 1.2, open ? -5.5 : -26, to.z / l * hs + Math.cos(q.t * 0.6 + q.ph) * 1.2); n.pullT = 0.3; n.chuteOn = open;
      q.c.visible = open; if (open) { const k = Math.min(1, (q.t - q.freefall) * 2.5); q.c.scale.set(k, k, k); q.c.position.copy(n.pos); q.c.rotation.y = Math.atan2(to.x, to.z); q.c.rotation.z = Math.sin(q.t * 0.9 + q.ph) * 0.12; }
      if (n.pos.y < g + 0.6) { n.pullV = null; n.chuteOn = false; n.alert = true; G.vfx.emit('dust', n.pos, { n: 6, speed: 2, life: 0.8, size: 0.8 }); q.c.visible = false; this.collapse(q.c); this.paras.splice(i, 1); }
    }
  }
  collapse(c) { const t0 = G.time; G.vfx.timed(1.2, (t) => { c.visible = true; c.scale.set(1 + t * 0.3, Math.max(0.05, 1 - t), 1 + t * 0.3); c.position.y -= 0.05; }, () => { G.scene.remove(c); c.traverse(o => { if (o.isMesh || o.isLineSegments) o.geometry.dispose(); }); }); }
  flyby(lvl) {
    const P = G.player, a = Math.random() * Math.PI * 2, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), alt = 70 + Math.random() * 60, sp = 175;
    const g0 = Math.max(0, G.world.groundAt(P.pos.x, P.pos.z)), side = new THREE.Vector3(dir.z, 0, -dir.x), off = (Math.random() - 0.5) * 120;
    const n = lvl >= 5 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const m = makeFighter(1); m.rotation.order = 'YXZ'; m.rotation.y = a; const lag = k * 55, wing = (k % 2 ? 1 : -1) * k * 22;
      m.position.set(P.pos.x - dir.x * (1400 + lag) + side.x * (off + wing), g0 + alt + k * 6, P.pos.z - dir.z * (1400 + lag) + side.z * (off + wing)); G.scene.add(m);
      this.jets.push({ m, v: dir.clone().multiplyScalar(sp), t: 0, tc: (1400 + lag) / sp, life: 2800 / sp, ph: Math.random() * 6, bank: (Math.random() - 0.5) * 0.3, lead: k === 0, flares: lvl >= 5 && Math.random() < 0.7 });
      m.traverse(o => { if (o.isMesh) o.castShadow = true; });
    }
    if (Math.random() < 0.5) G.ui.toast(lvl >= 5 ? 'Strike fighters overhead' : 'Air force on patrol', 'They are watching you from the sky');
  }
  transport(lvl) {
    const P = G.player, a = Math.random() * Math.PI * 2, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), sp = 70, alt = 260 + Math.random() * 60;
    const m = makeAirliner(0x4a5532); m.traverse(o => { if (o.isMesh && o.material && o.material.color && !o.material.transparent) { o.material = o.material.clone(); const c = o.material.color; const l = (c.r + c.g + c.b) / 3; if (l > 0.6) c.setRGB(0.36, 0.39, 0.3); } });
    m.rotation.order = 'YXZ'; m.rotation.y = a; const g0 = Math.max(0, G.world.groundAt(P.pos.x, P.pos.z)), D = 1600, lead = 180;
    m.position.set(P.pos.x - dir.x * D, g0 + alt, P.pos.z - dir.z * D); G.scene.add(m);
    const n = lvl >= 6 ? 8 : lvl >= 5 ? 6 : 4;
    this.transports.push({ m, v: dir.clone().multiplyScalar(sp), t: 0, dropAt: (D - lead) / sp, dropped: 0, n, life: (D * 2) / sp });
    G.ui.toast('Paratroopers inbound', 'A transport is dropping soldiers on you');
  }
  jump(T) {
    const p = _a.set(0, -2, -10).applyQuaternion(T.m.quaternion).add(T.m.position), n = G.ents.addNPC('cop', p.x, p.z, true);
    n.pos.set(p.x, p.y, p.z); n.vel.set(T.v.x * 0.3, 0, T.v.z * 0.3); n.alert = true; n.para = true; n.gun = true; if (G.weapons) G.weapons.armNPC(n);
    const c = canopy(); c.visible = false; G.scene.add(c);
    this.paras.push({ n, c, t: 0, freefall: 1.2 + Math.random() * 0.8, ph: Math.random() * 6, ox: (Math.random() - 0.5) * 40, oz: (Math.random() - 0.5) * 40 });
  }
  clear() { for (const j of this.jets) G.scene.remove(j.m); for (const t of this.transports) G.scene.remove(t.m); for (const q of this.paras) G.scene.remove(q.c); this.jets = []; this.transports = []; this.paras = []; }
}
