// What a gunshot does to a body, in layers:
//  · a flinch keyed to where the round lands: head snaps back, a shoulder spins round, the gut folds, a leg buckles
//  · an entry puff and a cone of droplets and mist out of the exit side
//  · splatter that lands on whatever is behind: a wall within a few metres, or the ground
//  · dark wound marks that stay on the body where it was hit
//  · a glossy pool that spreads out from under the body once it falls
// The death itself (reaction, knees buckling, toppling away from the shot, limbs trailing) is animated in rig.js.
import * as THREE from 'three';
import { G, clamp } from './util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 0, 1);
let TEX = null, plane = null, woundGeo = null, woundMat = null;

// splat textures drawn once: a ragged central blot, satellite droplets, and droplets streaked out along +x
function splatTex(seed, streak) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blot = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); const n = 22; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = r * (0.75 + R() * 0.45); x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); };
  const g = x.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S * 0.3); g.addColorStop(0, 'rgba(110,4,8,1)'); g.addColorStop(0.7, 'rgba(140,10,14,0.95)'); g.addColorStop(1, 'rgba(95,4,8,0.9)');
  blot(S / 2, S / 2, S * (streak ? 0.12 : 0.2), g);
  for (let i = 0; i < 70; i++) { const a = (R() - 0.5) * (streak ? 0.9 : Math.PI * 2), d = S * (0.1 + Math.pow(R(), 0.7) * 0.38), r = 1 + R() * (streak ? 6 : 9) * (1 - d / S);
    const cx = S / 2 + Math.cos(a) * d, cy = S / 2 + Math.sin(a) * d * (streak ? 0.5 : 1);
    if (streak && R() < 0.6) { x.strokeStyle = 'rgba(125,8,12,0.95)'; x.lineCap = 'round'; x.lineWidth = r * 0.9; x.beginPath(); x.moveTo(cx - Math.cos(a) * r * 4, cy - Math.sin(a) * r * 2); x.lineTo(cx, cy); x.stroke(); }
    blot(cx, cy, r, `rgba(${110 + R() * 50 | 0},${4 + R() * 10 | 0},${8 + R() * 8 | 0},${0.8 + R() * 0.2})`); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function poolTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.48); g.addColorStop(0, 'rgba(105,4,8,1)'); g.addColorStop(0.75, 'rgba(125,8,12,1)'); g.addColorStop(0.92, 'rgba(150,14,18,0.95)'); g.addColorStop(1, 'rgba(110,6,10,0)');
  x.fillStyle = g; x.beginPath(); const n = 40; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = S * (0.36 + 0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7) + Math.random() * 0.03); x.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function init() {
  if (TEX) return; TEX = { splat: [1, 2, 3].map(k => splatTex(k * 7919, false)), streak: [4, 5, 6].map(k => splatTex(k * 104729, true)), pool: poolTex() };
  plane = new THREE.PlaneGeometry(1, 1);
  woundGeo = new THREE.CircleGeometry(0.018, 10); woundMat = new THREE.MeshStandardMaterial({ color: 0x3a0204, roughness: 0.2, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
}

export class Gore {
  constructor() { this.decals = []; init(); }
  decal(tex, pos, normal, size, rotZ, pool) {
    if (this.decals.length > 70) { const o = this.decals.shift(); G.scene.remove(o.m); o.m.material.dispose(); }
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: pool ? 0.3 : 0.7, metalness: 0, emissive: 0x1a0000, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, envMapIntensity: pool ? 0.08 : 0.03 });
    const m = new THREE.Mesh(plane, mat); m.position.copy(pos).addScaledVector(normal, 0.012); m.quaternion.setFromUnitVectors(UP, normal); m.rotateZ(rotZ); m.scale.setScalar(pool ? 0.05 : size); m.renderOrder = 2;
    G.scene.add(m); const d = { m, t: 0, size, pool }; this.decals.push(d); return d;
  }
  // one of each material, for shader warm-up before play starts
  warm(g) { const d = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: TEX.splat[0], transparent: true, depthWrite: false, roughness: 0.7, metalness: 0, emissive: 0x1a0000, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, envMapIntensity: 0.03 }));
    g.add(d, new THREE.Mesh(woundGeo, woundMat)); }
  // a round hits someone: p = hit point, dir = travel direction (unit), head = headshot, kill = it killed them
  wound(n, p, dir, head, kill) {
    const rel = (p.y - n.pos.y) / (n.rig.root.scale.x || 1), fx = Math.sin(n.yaw), fz = Math.cos(n.yaw), rx = Math.cos(n.yaw), rz = -Math.sin(n.yaw);
    const side = Math.sign((p.x - n.pos.x) * rx + (p.z - n.pos.z) * rz) || 1, back = (dir.x * fx + dir.z * fz) > 0 ? -1 : 1;   // back: +1 shot from the front
    const part = head ? 'head' : rel > 1.12 ? 'chest' : rel > 0.82 ? 'gut' : 'leg';
    n.flinch = { t: 0, part, side, back }; n.deathInfo = { part, side, back, dir: dir.clone() };
    // spray: a tight cone of droplets out of the exit side, a puff back toward the shooter, a hanging mist
    const k = head ? 1.6 : 1;
    G.vfx.emit('blood', p, { n: Math.round(26 * k), speed: 6.5 * k, life: 0.9, size: 0.07, spread: 0.22, dir: _a.copy(dir).multiplyScalar(6 * k).setY(0.8) });
    G.vfx.emit('blood', p, { n: 6, speed: 2, life: 0.6, size: 0.06, spread: 0.3, dir: _a.copy(dir).multiplyScalar(-2) });
    G.vfx.emit('bloodmist', _b.copy(p).addScaledVector(dir, 0.3), { n: Math.round(4 * k), speed: 1.2, life: 1.4, size: 0.18, grow: 3.2, dir: _a.copy(dir).multiplyScalar(1.2) });
    G.vfx.emit('dust', p, { n: 2, speed: 0.8, life: 0.5, size: 0.18 });
    // a dark wound left on the body, riding the nearest joint
    const R = n.rig, bone = head ? R.head : rel > 1.0 ? R.chest : rel > 0.82 ? R.body : (side > 0 ? (rel > 0.45 ? R.legL : R.shinL) : (rel > 0.45 ? R.legR : R.shinR));
    if (bone && (n.wounds = (n.wounds || 0) + 1) <= 5) { const w = new THREE.Mesh(woundGeo, woundMat); n.rig.root.updateMatrixWorld(true); const lp = bone.worldToLocal(_b.copy(p).addScaledVector(dir, -0.02)); w.position.copy(lp);
      _n.copy(dir).negate(); _q.copy(bone.getWorldQuaternion(new THREE.Quaternion())).invert(); _n.applyQuaternion(_q); w.quaternion.setFromUnitVectors(UP, _n); w.scale.setScalar((head ? 1.3 : 1) * (0.8 + Math.random() * 0.5) / (R.root.scale.x || 1)); bone.add(w); }
    // splatter onto what's behind: march along the shot for a few metres looking for a wall, else drop it on the ground
    if (Math.random() < (kill || head ? 1 : 0.6) && p.distanceTo(G.camera.position) < 120) {
      let hit = null; _a.copy(dir).setY(Math.max(-0.25, Math.min(0.25, dir.y))).normalize();
      for (let s = 0.4; s < 3.6 && !hit; s += 0.2) { _b.copy(p).addScaledVector(_a, s); if (G.world.insideAny(_b, 0.15)) hit = s; }
      const sz = (head ? 1.1 : 0.8) * (0.7 + Math.random() * 0.5);
      if (hit) { _b.copy(p).addScaledVector(_a, hit - 0.2); _n.copy(_a).negate().setY(0).normalize(); this.decal(TEX.streak[Math.random() * 3 | 0], _b, _n, sz * 1.1, Math.random() * 0.6 - 0.3 + Math.PI, false); }
      const gd = 0.9 + Math.random() * 1.4; _b.copy(p).addScaledVector(_a, gd); _b.y = G.world.groundAt(_b.x, _b.z);
      if (Math.abs(_b.y - n.pos.y) < 1.5) { const d = this.decal(TEX.streak[Math.random() * 3 | 0], _b, _n.set(0, 1, 0), sz, -Math.atan2(_a.z, _a.x), false); }
      if (Math.random() < 0.6) { _b.copy(p).addScaledVector(_a, 0.3); _b.y = G.world.groundAt(_b.x, _b.z); if (Math.abs(_b.y - n.pos.y) < 1.5) this.decal(TEX.splat[Math.random() * 3 | 0], _b, _n.set(0, 1, 0), 0.35 + Math.random() * 0.3, Math.random() * 6.28, false); }
    }
  }
  // the body is down: a pool spreads out from under the chest
  pool(n) {
    const lie = n.deathInfo ? n.deathInfo.fall || 1 : 1; _b.set(Math.sin(n.yaw) * 0.55 * lie, 0, Math.cos(n.yaw) * 0.55 * lie).add(n.pos); _b.y = G.world.groundAt(_b.x, _b.z);
    if (Math.abs(_b.y - n.pos.y) > 0.6) return; const d = this.decal(TEX.pool, _b, _n.set(0, 1, 0), 1.3 + Math.random() * 0.5, Math.random() * 6.28, true); d.grow = true;
  }
  update(dt) {
    const cp = G.camera.position;
    for (let i = this.decals.length - 1; i >= 0; i--) { const d = this.decals[i]; d.t += dt;
      if (d.pool && d.m.scale.x < d.size) d.m.scale.setScalar(Math.min(d.size, 0.05 + d.size * (1 - Math.exp(-d.t / 3.5))));
      if (d.t > 50) d.m.material.opacity = clamp((60 - d.t) / 10, 0, 1);
      if (d.t > 60 || d.m.position.distanceToSquared(cp) > 600 * 600) { G.scene.remove(d.m); d.m.material.dispose(); this.decals.splice(i, 1); } }
  }
}
