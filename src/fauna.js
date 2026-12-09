// Wildlife and livestock in open country: herds that graze, wander and scatter when you come close.
// Species follow the land: cattle and sheep on farmland, deer in northern forests, camels in deserts,
// zebra on African savanna.
import * as THREE from 'three';
import { G, clamp, damp, angDiff, freeTree } from './util.js';
import { Geo } from './geo.js';
import { City } from './city.js';

const SPECIES = {
  cow: { body: [1.1, 0.75, 1.9], leg: 0.75, neck: 0.55, head: [0.45, 0.45, 0.7], col: [0x2a2420, 0xf0ece4, 0x7a4a2a, 0x3a2a1e], speed: 7, n: [5, 9] },
  sheep: { body: [0.75, 0.6, 1.0], leg: 0.45, neck: 0.25, head: [0.3, 0.32, 0.45], col: [0xe8e4d8, 0xd8d0c0], headCol: 0x2a2420, speed: 7, n: [8, 14] },
  deer: { body: [0.55, 0.6, 1.25], leg: 0.85, neck: 0.75, head: [0.3, 0.32, 0.55], col: [0x8a5a34, 0x7a4e2e], speed: 13, n: [3, 6] },
  camel: { body: [0.8, 0.9, 1.8], leg: 1.2, neck: 1.0, head: [0.32, 0.35, 0.75], col: [0xc8a070, 0xb8905e], speed: 9, n: [3, 6], hump: true },
  zebra: { body: [0.65, 0.7, 1.45], leg: 0.85, neck: 0.65, head: [0.3, 0.35, 0.65], col: [0xffffff], stripes: true, speed: 14, n: [5, 10] },
};
let stripeTex = null;
function stripes() { if (stripeTex) return stripeTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f2f0e8'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#141414'; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 8, 0); x.bezierCurveTo(i * 8 + 6, 20, i * 8 - 4, 44, i * 8 + 3, 64); x.lineTo(i * 8 + 7, 64); x.bezierCurveTo(i * 8, 44, i * 8 + 10, 20, i * 8 + 4, 0); x.fill(); } stripeTex = new THREE.CanvasTexture(c); stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping; return stripeTex; }
const geoCache = {}, _v = new THREE.Vector3();
function animal(kind) {
  const S = SPECIES[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const col = S.col[Math.random() * S.col.length | 0], mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, map: S.stripes ? stripes() : null }), dark = new THREE.MeshStandardMaterial({ color: S.headCol ?? new THREE.Color(col).multiplyScalar(0.8), roughness: 0.9, map: S.stripes ? stripes() : null });
  const [bw, bh, bl] = S.body, legH = S.leg;
  const b = new THREE.Mesh(geoCache['b' + kind] || (geoCache['b' + kind] = new THREE.SphereGeometry(1, 14, 10).scale(bw / 2, bh / 2, bl / 2)), mat); b.position.y = legH + bh * 0.4; b.castShadow = true; body.add(b);
  if (S.hump) { const h = new THREE.Mesh(new THREE.SphereGeometry(bw * 0.35, 10, 8), mat); h.position.set(0, legH + bh * 0.85, -0.1); body.add(h); }
  const neck = new THREE.Group(); neck.position.set(0, legH + bh * 0.55, bl * 0.42); body.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(bw * 0.18, bw * 0.24, S.neck, 8).translate(0, S.neck / 2, 0), mat); nk.rotation.x = 0.6; neck.add(nk);
  const head = new THREE.Mesh(new THREE.BoxGeometry(...S.head), dark); head.position.set(0, Math.cos(0.6) * S.neck + 0.05, Math.sin(0.6) * S.neck + S.head[2] * 0.3); neck.add(head);
  const legs = []; const lg = new THREE.CylinderGeometry(0.07 + bw * 0.04, 0.05 + bw * 0.03, legH, 6).translate(0, -legH / 2, 0);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const l = new THREE.Mesh(lg, dark); l.position.set(x * bw * 0.3, legH, z * bl * 0.33); body.add(l); legs.push(l); }
  return { g, body, neck, legs };
}
export class Fauna {
  constructor() { this.herds = []; this.t = 2; }
  speciesAt(x, z) {
    const lat = Math.abs(Geo.toLat(z)), c = [0, 0, 0]; Geo.color(Geo.toLat(z), Geo.toLon(x), c);
    const arid = c[0] > c[1] * 1.05 && c[1] < 0.42, reg = G.ents.regKey;
    if (arid && (reg === 'gulf' || lat < 35)) return 'camel';
    if (lat < 22 && (reg === 'africa' || reg === 'westafrica' || reg === 'eastafrica')) return Math.random() < 0.5 ? 'zebra' : 'cow';
    if (lat > 50) return Math.random() < 0.5 ? 'deer' : 'sheep';
    return Math.random() < 0.55 ? 'cow' : Math.random() < 0.6 ? 'sheep' : 'deer';
  }
  spawn() {
    const p = G.player.pos; for (let tries = 0; tries < 6; tries++) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 140, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, h = Geo.height(x, z);
      if (h < 2 || Geo.urban(x, z) > 0.08 || (City.active && City.inside(x, z, 100)) || G.world.insideAny(_v.set(x, h + 1, z))) continue;
      const kind = this.speciesAt(x, z), S = SPECIES[kind], n = S.n[0] + (Math.random() * (S.n[1] - S.n[0]) | 0), herd = { kind, x, z, members: [] };
      for (let i = 0; i < n; i++) { const m = animal(kind), ax = x + (Math.random() - 0.5) * 14, az = z + (Math.random() - 0.5) * 14; m.pos = new THREE.Vector3(ax, Geo.height(ax, az), az); m.yaw = Math.random() * 6.28; m.state = 'graze'; m.h = S.leg + S.body[1] + S.neck * 0.5; m.r = Math.max(S.body[0], S.body[2]) * 0.42; m.hp = 40 + S.body[2] * 40; m.t = Math.random() * 4; m.phase = Math.random() * 6; m.sp = 0; G.scene.add(m.g); herd.members.push(m); }
      this.herds.push(herd); return;
    }
  }
  update(dt) {
    if (!G.player) return; const p = G.player.pos, rural = Geo.urban(p.x, p.z) < 0.12 && !(City.active && City.inside(p.x, p.z));
    this.t -= dt; if (this.t <= 0) { this.t = 3; if (rural && this.herds.length < 4) this.spawn(); }
    for (let h = this.herds.length - 1; h >= 0; h--) {
      const herd = this.herds[h]; let far = true;
      for (const m of herd.members) {
        const dx = m.pos.x - p.x, dz = m.pos.z - p.z, d = Math.hypot(dx, dz); if (d < 450) far = false;
        if (m.dead) { if (m.fall < 1) { m.fall = Math.min(1, m.fall + dt * 2.2); m.g.rotation.z = m.fallDir * Math.PI / 2 * (1 - (1 - m.fall) ** 3); m.g.position.y = m.pos.y + 0.1 * Math.sin(m.fall * Math.PI); } continue; }
        const S = SPECIES[herd.kind]; m.t -= dt;
        // scatter from the player, cars, gunfire and explosions nearby
        const scare = d < (G.player.mode === 'foot' ? 16 : 30) || (G.weapons && G.weapons.firedT < 0.3 && d < 60);
        if (scare) { m.state = 'flee'; m.t = 3 + Math.random() * 2; m.fy = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.8; }
        if (m.t <= 0) { m.state = m.state === 'graze' ? 'walk' : 'graze'; m.t = 3 + Math.random() * 6; if (m.state === 'walk') m.fy = m.yaw + (Math.random() - 0.5) * 2; }
        const want = m.state === 'flee' ? S.speed : m.state === 'walk' ? 1.2 : 0; m.sp = damp(m.sp, want, 3, dt);
        if (m.fy !== undefined) m.yaw += angDiff(m.yaw, m.fy) * Math.min(1, 3 * dt);
        const nx = m.pos.x + Math.sin(m.yaw) * m.sp * dt, nz = m.pos.z + Math.cos(m.yaw) * m.sp * dt, gh = Geo.height(nx, nz);
        if (gh > 1 && !G.world.insideAny(_v.set(nx, gh + 0.8, nz))) { m.pos.set(nx, gh, nz); } else { m.fy = m.yaw + Math.PI * 0.7; }
        m.g.position.copy(m.pos); m.g.rotation.y = m.yaw;
        m.phase += dt * m.sp * 2.2; const sw = Math.sin(m.phase) * Math.min(0.6, m.sp * 0.08);
        m.legs[0].rotation.x = sw; m.legs[3].rotation.x = sw; m.legs[1].rotation.x = -sw; m.legs[2].rotation.x = -sw;
        m.neck.rotation.x = damp(m.neck.rotation.x, m.state === 'graze' ? 1.1 : 0, 3, dt); m.body.position.y = Math.abs(Math.sin(m.phase)) * Math.min(0.12, m.sp * 0.01);
        // run over or blown up
        for (const c of G.ents.cars) if (Math.abs(c.vf) > 8 && c.pos.distanceTo(m.pos) < 2.5 && !m.dead) { this.kill(m, 0); }
      }
      if (far) { for (const m of herd.members) { G.scene.remove(m.g); freeTree(m.g, true); } this.herds.splice(h, 1); }
    }
  }
  // shot, blown up or run over
  hit(m, dmg, dir) { if (m.dead) return; m.hp -= dmg; _v.copy(m.pos).setY(m.pos.y + m.h * 0.7); G.vfx.blood(_v, 14, dir ? dir.clone().multiplyScalar(3) : null, 3, 2);
    if (m.hp <= 0) this.kill(m, dir); else { m.state = 'flee'; m.t = 6; m.fy = Math.atan2(m.pos.x - G.player.pos.x, m.pos.z - G.player.pos.z); } G.ui.hitmarker(m.dead, false); }
  kill(m, dir) { m.dead = true; m.sp = 0; m.state = 'dead'; m.t = 1e9; m.fall = 0; m.fallDir = dir && (dir.x * Math.cos(m.yaw) - dir.z * Math.sin(m.yaw)) < 0 ? -1 : 1;
    // the rest of the herd bolts
    for (const h of this.herds) for (const o of h.members) if (!o.dead && o.pos.distanceTo(m.pos) < 60) { o.state = 'flee'; o.t = 6; o.fy = Math.atan2(o.pos.x - m.pos.x, o.pos.z - m.pos.z) + (Math.random() - 0.5); } }
  blast(p, r, dmg) { for (const h of this.herds) for (const m of h.members) if (!m.dead) { const d = m.pos.distanceTo(p); if (d < r) this.hit(m, dmg * (1 - d / r * 0.6), _v.subVectors(m.pos, p).normalize().clone()); } }
  clear() { for (const h of this.herds) for (const m of h.members) G.scene.remove(m.g); this.herds.length = 0; }
}
