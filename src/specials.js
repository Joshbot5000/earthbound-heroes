// The shop's special weapons that live on in the world after the trigger is pulled:
// the singularity (a black hole that drags in and crushes people and cars), the storm cannon's tornado,
// sentry turrets, the cluster mortar's bomblets and the carpet bomber's air strike.
// Things caught by a pull get a velocity in `pullV` that their own physics uses for that frame.
import * as THREE from 'three';
import { G, clamp } from './util.js';
import { makeFighter } from './aircraft.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const hostile = n => !n.dead && (n.kind !== 'ped' || n.infected > 0 || n.alert);

// a swirling funnel: a cone whose alpha is streaked noise scrolling up and round
function funnelMat(col) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(col) }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uT, uA; uniform vec3 uCol; varying vec2 vUv; varying float vF;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 q = vec2(vUv.x * 9. + vUv.y * 5. - uT * 2.6, vUv.y * 6. - uT * 1.4); float s = n2(q) * .6 + n2(q * 2.3) * .4;
        float a = (.35 + smoothstep(.3, .8, s) * .65) * (.45 + .55 * vF) * smoothstep(0., .08, vUv.y) * smoothstep(1., .85, vUv.y) * uA;
        gl_FragColor = vec4(uCol * (.55 + .6 * s), min(1., a * .95)); }`,
  });
}

export class Specials {
  constructor() { this.storms = []; this.turrets = []; this.bombers = []; this.bombs = []; }
  // grab: drag a body toward a point with a spin round it; returns its distance
  pullBody(e, to, strength, swirl, R, car) {
    const d = _a.subVectors(to, e.pos), l = d.length(); if (l > R || l < 0.01) return l; d.multiplyScalar(1 / l);
    const k = 1 - l / R, sp = strength * (0.35 + k * k * 1.4), t = _b.set(-d.z, 0, d.x).multiplyScalar(swirl * (0.4 + k) * Math.min(1, strength / 12));
    const v = e.pullV || (e.pullV = new THREE.Vector3()); v.copy(d).multiplyScalar(Math.min(sp, l * 6)).add(t); if (car) v.y += 2; e.pullT = 0.3;
    return l;
  }
  // ---------- the singularity ----------
  vortexTick(v, dt, W) {
    if (!v.base) v.base = v.p.clone(); const R = 34, core = _c.copy(v.base).setY(v.base.y + 3.5), grow = Math.min(1, 0.2 + v.t / 0.3);
    G.ents.inRange(core, R, n => { if (n.dead && n.state !== 'down') return; const l = this.pullBody(n, core, 26 * grow, 9, R); if (l < 4.5) { n.hit(90 * dt, null, 0, 'player'); n.crushed = true; } });
    G.ents.carsIn(core, R + 2, c => { if (c === G.player.car) return; const l = this.pullBody(c, core, 20 * grow * Math.min(1, 9000 / c.spec.mass) ** 0.35, 7, R + 2, true); c.av += dt * 2.5; if (c.ai === 'traffic' || c.ai === 'road') c.ai = 'none'; if (l < 6) c.damage(70 * dt); });
    if (G.props) G.props.forNear(core.x, core.z, 22, q => { if (q.m < 900 && !q.loose && Math.random() < dt * 3) G.props.knock(q, _d.subVectors(core, q).normalize().multiplyScalar(12).setY(8), core); });
    const h = G.wanted.heli; if (h && !h.down && h.pos.distanceTo(core) < 45) G.wanted.hitHeli(40 * dt);
    // the player is tugged, not caught
    const P = G.player; if (P.mode === 'foot') { const d = _a.subVectors(core, P.pos), l = d.length(); if (l < 22 && l > 3) P.vel.addScaledVector(d.multiplyScalar(1 / l), 9 * dt * (1 - l / 22)); }
    // an accretion disc of glowing streaks spiralling in, and the light bending round it
    for (let j = 0; j < 10; j++) { const a = Math.random() * 6.283, r = 4 + Math.random() * 16; G.vfx.emit('glow', _a.set(core.x + Math.cos(a) * r, core.y + (Math.random() - 0.5) * 2, core.z + Math.sin(a) * r), { n: 1, speed: 0, life: 0.45, size: 0.35, color: j % 3 ? 0xa050ff : 0xffb0ff, dir: _b.set(-Math.sin(a) * 16 - Math.cos(a) * r * 1.6, 0, Math.cos(a) * 16 - Math.sin(a) * r * 1.6) }); }
    if (Math.random() < dt * 14) G.vfx.emit('dust', _a.set(core.x + (Math.random() - 0.5) * 30, G.world.groundAt(core.x, core.z) + 0.3, core.z + (Math.random() - 0.5) * 30), { n: 1, speed: 1, life: 1, size: 1.4, dir: _b.subVectors(core, _a).multiplyScalar(0.8) });
    v.core.position.copy(core); v.core.scale.setScalar((1 + Math.sin(v.t * 20) * 0.08) * (0.6 + grow * 1.6 + v.t * 0.2)); v.core.rotation.y += dt * 6; G.shake = Math.max(G.shake, 0.12 * grow * (1 - Math.min(1, P.pos.distanceTo(core) / 80)));
    if (v.t > 4.2) { W.explode(core.clone(), { ...v.w, burst: true, blast: v.w.blast * 1.5, dmg: v.w.dmg * 1.2 }); G.vfx.shock(core, { radius: 22, color: 0x9a40ff, life: 0.7 }); G.fx.flash(core, 0xc080ff, 200, 0.3);
      // collapse: everything still caught is hurled outward
      G.ents.inRange(core, 30, n => { const d = _a.subVectors(n.pos, core).setY(0).normalize(); n.vel.copy(d.multiplyScalar(24)).setY(14); });
      G.ents.carsIn(core, 30, c => { const d = _a.subVectors(c.pos, core).setY(0).normalize(); c.vel.addScaledVector(d, 22); c.vy = 14; c.grounded = false; c.launch = (Math.random() - 0.5) * 6; });
      return true; }
    return false;
  }
  // ---------- storm cannon: a tornado that wanders forward, lifting everything into its funnel ----------
  tornado(p, dir) {
    const g = new THREE.Group(), mats = [];
    for (let i = 0; i < 3; i++) { const m = funnelMat(i === 0 ? 0x8a8478 : i === 1 ? 0x6a665e : 0xa8a298); mats.push(m); const cone = new THREE.Mesh(new THREE.CylinderGeometry(9 + i * 3, 1.4 + i * 0.6, 46 + i * 4, 28, 1, true), m); cone.position.y = 23 + i * 2; cone.userData.spin = 2.5 - i * 0.6; g.add(cone); }
    g.position.copy(p); g.position.y = G.world.groundAt(p.x, p.z); G.scene.add(g);
    this.storms.push({ g, mats, t: 0, dir: _a.copy(dir).setY(0).normalize().clone(), life: 9 });
    G.ui.toast('Storm Cannon', 'A tornado tears down the street'); G.audio.whoosh && G.audio.whoosh(2);
  }
  stormTick(s, dt) {
    s.t += dt; const g = s.g, k = Math.min(1, s.t / 0.8) * Math.min(1, (s.life - s.t) / 1.2);
    // wander: forward with a lazy weave, sliding round buildings rather than through them
    s.dir.applyAxisAngle(_b.set(0, 1, 0), Math.sin(s.t * 0.9) * dt * 0.7); const step = _a.copy(s.dir).multiplyScalar(7 * dt), nx = g.position.x + step.x, nz = g.position.z + step.z;
    if (G.world.insideAny(_c.set(nx, g.position.y + 1, nz))) s.dir.applyAxisAngle(_b.set(0, 1, 0), 1.3); else { g.position.x = nx; g.position.z = nz; }
    g.position.y += (G.world.groundAt(g.position.x, g.position.z) - g.position.y) * Math.min(1, dt * 4);
    g.scale.set(k, 0.4 + 0.6 * k, k); for (const c of g.children) c.rotation.y += c.userData.spin * dt * 3; for (const m of s.mats) { m.uniforms.uT.value = s.t; m.uniforms.uA.value = k; }
    const base = g.position, R = 16;
    const lift = (e, car) => { const dx = e.pos.x - base.x, dz = e.pos.z - base.z, l = Math.hypot(dx, dz); if (l > R) return; const h = e.pos.y - base.y, tx = -dz / (l || 1), tz = dx / (l || 1), inw = l > 3 + h * 0.15 ? -1 : 0.3;
      const v = e.pullV || (e.pullV = new THREE.Vector3()); v.set(tx * 16 + dx / (l || 1) * inw * 9, h < 26 ? (car ? 8 : 10) : -2, tz * 16 + dz / (l || 1) * inw * 9).multiplyScalar(k); v.x += s.dir.x * 7; v.z += s.dir.z * 7; e.pullT = 0.3;
      if (h > 22 && Math.random() < dt * 0.8) { v.set(tx * 26, 8, tz * 26); e.pullV = null; if (car) { e.vel.set(v.x, 0, v.z); e.vy = 8; } else e.vel.copy(v); } };   // flung out of the top
    G.ents.inRange(base, R + 2, n => { if (!n.dead || n.state === 'down') { lift(n, false); if (Math.random() < dt) n.hit(14, null, 0, 'player'); } });
    G.ents.carsIn(base, R + 3, c => { if (c === G.player.car) return; lift(c, true); c.av += dt * 3; c.grounded = false; if (c.ai === 'traffic' || c.ai === 'road') c.ai = 'none'; if (Math.random() < dt) c.damage(20); });
    if (G.props) G.props.forNear(base.x, base.z, R, q => { if (q.m < 1500 && Math.random() < dt * 2) G.props.knock(q, _d.set(-(q.z - base.z), 10, q.x - base.x).normalize().multiplyScalar(16), base); });
    const P = G.player; if (P.mode === 'foot') { const d = Math.hypot(P.pos.x - base.x, P.pos.z - base.z); if (d < 9) P.vel.addScaledVector(_a.set(-(P.pos.z - base.z), 0, P.pos.x - base.x).normalize(), 18 * dt); }
    // dust skirt at the base and debris whipping round
    for (let j = 0; j < 4; j++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 9; G.vfx.emit('dust', _a.set(base.x + Math.cos(a) * r, base.y + 0.5, base.z + Math.sin(a) * r), { n: 1, speed: 1, life: 1.3, size: 2.4 * k, dir: _b.set(-Math.sin(a) * 12, 3, Math.cos(a) * 12) }); }
    if (Math.random() < dt * 10) { const a = Math.random() * 6.283, y = Math.random() * 30; G.fx.burst(_a.set(base.x + Math.cos(a) * (3 + y * 0.2), base.y + y, base.z + Math.sin(a) * (3 + y * 0.2)), 0x4a4238, 2, 6, 0.6, 0.3, 8, 0.12, _b.set(-Math.sin(a) * 14, 4, Math.cos(a) * 14)); }
    G.shake = Math.max(G.shake, 0.18 * k * (1 - Math.min(1, P.pos.distanceTo(base) / 70)));
    if (s.t >= s.life) { G.scene.remove(g); for (const c of g.children) c.geometry.dispose(); for (const m of s.mats) m.dispose(); return true; }
    return false;
  }
  // ---------- sentry turret ----------
  sentry(p, w) {
    if (this.turrets.length >= 3) this.killTurret(this.turrets[0]);
    const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x23272c, metalness: 0.7, roughness: 0.4 }), lite = new THREE.MeshStandardMaterial({ color: 0x8a929a, metalness: 0.8, roughness: 0.3 }), eye = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3020, emissiveIntensity: 3 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 6), dark); leg.position.set(Math.cos(a) * 0.38, 0.55, Math.sin(a) * 0.38); leg.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55); g.add(leg); }
    const head = new THREE.Group(); head.position.y = 1.15; g.add(head);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.6), lite); head.add(body); const sh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.5), dark); sh.position.y = 0.2; head.add(sh);
    for (const s of [-0.09, 0.09]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 8).rotateX(Math.PI / 2), dark); b.position.set(s, 0, 0.62); head.add(b); }
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), eye); e.position.set(0, 0.06, 0.31); head.add(e);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.position.copy(p); g.position.y = G.world.surfaceAt(p.x, p.z, p.y + 1); G.scene.add(g);
    this.turrets.push({ g, head, eye: e, w, t: 0, life: 30, cool: 0.6, target: null, hp: 160, side: 1 });
    G.vfx.emit('dust', g.position, { n: 8, speed: 2, life: 0.8, size: 0.6 }); G.audio.click && G.audio.click(); G.ui.toast('Sentry deployed', '30 seconds of covering fire');
  }
  killTurret(T) { const i = this.turrets.indexOf(T); if (i >= 0) this.turrets.splice(i, 1); G.scene.remove(T.g); G.fx.explosion(T.g.position.clone().setY(T.g.position.y + 1), 0.4); T.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
  turretTick(T, dt) {
    T.t += dt; T.cool -= dt; const W = G.weapons, mz = _d.copy(T.g.position).setY(T.g.position.y + 1.15);
    if (!T.target || T.cool < -0.5 || (T.target.dead || T.target.down) || T.target.pos.distanceTo(mz) > 60) {
      T.target = null; let bd = 60;
      for (const n of G.ents.npcs) { if (!hostile(n)) continue; const d = n.pos.distanceTo(mz); if (d < bd && G.world.los(mz, _a.copy(n.pos).setY(n.pos.y + 1.3))) { bd = d; T.target = n; } }
      for (const c of G.ents.cars) if (!c.dead && c.ai === 'cop' && c.pos.distanceTo(mz) < bd * 0.8) { bd = c.pos.distanceTo(mz); T.target = c; }
      const h = G.wanted.heli; if (h && !h.down && h.pos.distanceTo(mz) < 120) T.target = h;
    }
    const tg = T.target; T.eye.material.emissiveIntensity = tg ? 4 + Math.sin(T.t * 30) * 2 : 1.5;
    if (!tg) { T.head.rotation.y += dt * 0.8; }
    else {
      const aim = _a.copy(tg.pos).setY(tg.pos.y + (tg.spec ? 1 : tg === G.wanted.heli ? -0.8 : 1.25)), dx = aim.x - mz.x, dz = aim.z - mz.z, want = Math.atan2(dx, dz), dy = aim.y - mz.y;
      let da = want - T.head.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); T.head.rotation.y += clamp(da, -6 * dt, 6 * dt); T.head.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
      if (Math.abs(da) < 0.15 && T.cool <= 0) {
        T.cool = 0.11; T.side = -T.side; const d = _b.subVectors(aim, mz).normalize(); d.x += (Math.random() - 0.5) * 0.03; d.y += (Math.random() - 0.5) * 0.03; d.z += (Math.random() - 0.5) * 0.03; d.normalize();
        const o = _c.copy(mz).addScaledVector(d, 0.95).add(_a.set(Math.cos(T.head.rotation.y) * 0.09 * T.side, 0, -Math.sin(T.head.rotation.y) * 0.09 * T.side));
        const h = W.trace(o, d, 140); W.impact(T.w, h, d, o.clone(), true); G.vfx.tracer(o, h.p, 0xffd080, 0.05); G.fx.flash(o, 0xffc070, 15, 0.04); G.audio.gun && G.audio.gun('smg', T.g.position);
      }
    }
    if (T.t > T.life) { this.killTurret(T); }
  }
  // ---------- cluster mortar: the shell splits into bomblets that carpet the area ----------
  cluster(p, w, W) {
    G.fx.flash(p, 0xffd080, 40, 0.1); G.vfx.emit('smoke', p, { n: 6, speed: 3, life: 1.4, size: 1 });
    const sub = { ...w, cluster: 0, sub: true, blast: 5.5, dmg: w.dmg, kind: 'grenade' };
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + Math.random() * 0.4, s = 4 + Math.random() * 7, m = new THREE.Mesh(W.nadeGeo, W.nadeMat()); m.scale.setScalar(0.7); m.position.copy(p).setY(p.y + 0.6); G.scene.add(m);
      W.projectiles.push({ w: sub, m, vel: new THREE.Vector3(Math.cos(a) * s, 9 + Math.random() * 5, Math.sin(a) * s), life: 0.9 + Math.random() * 0.9, bounces: 4, age: 0, prev: m.position.clone() }); }
  }
  // ---------- carpet bomber: a jet runs in low along your line of sight and lays a string of bombs ----------
  carpet(p, heading, w) {
    const jet = makeFighter(1); jet.rotation.order = 'YXZ'; const yaw = Math.atan2(heading.x, heading.z); jet.rotation.y = yaw;
    const alt = Math.max(p.y, G.world.groundAt(p.x, p.z)) + 120; jet.position.set(p.x - heading.x * 1400, alt, p.z - heading.z * 1400); G.scene.add(jet);
    const ring = new THREE.Mesh(new THREE.RingGeometry(8, 10, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); ring.position.copy(p).setY(p.y + 0.2); G.scene.add(ring);
    this.bombers.push({ jet, p: p.clone(), h: heading.clone().setY(0).normalize(), w, dropped: 0, ring, t: 0 });
    G.ui.toast('Carpet bomber inbound', 'Get clear of the orange marker'); G.audio.whoosh && G.audio.whoosh(2);
  }
  bomberTick(B, dt) {
    B.t += dt; const j = B.jet; j.position.addScaledVector(B.h, 150 * dt); j.rotation.z = Math.sin(B.t * 1.3) * 0.05; B.ring.material.opacity = 0.35 + Math.sin(G.time * 10) * 0.25;
    if (Math.random() < dt * 30) G.vfx.emit('steam', _a.copy(j.position).addScaledVector(B.h, -8), { n: 1, speed: 0.2, life: 2.5, size: 1.2, grav: 0 });
    const along = (j.position.x - B.p.x) * B.h.x + (j.position.z - B.p.z) * B.h.z;
    // bombs released so they fall across 70 m centred on the mark
    const lead = 150 * Math.sqrt(2 * (j.position.y - B.p.y) / 26); while (B.dropped < 12 && along > -35 - lead + B.dropped * 6.5 - 6) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3e34, metalness: 0.5, roughness: 0.5 })); m.position.copy(j.position).setY(j.position.y - 1.5); G.scene.add(m);
      this.bombs.push({ m, v: B.h.clone().multiplyScalar(150), w: B.w }); B.dropped++; }
    if (B.dropped >= 12 && B.ring) { G.scene.remove(B.ring); B.ring.geometry.dispose(); B.ring = null; }
    if (along > 1500) { G.scene.remove(j); if (B.ring) G.scene.remove(B.ring); return true; }
    return false;
  }
  update(dt) {
    const W = G.weapons;
    for (let i = this.storms.length - 1; i >= 0; i--) if (this.stormTick(this.storms[i], dt)) this.storms.splice(i, 1);
    for (let i = this.turrets.length - 1; i >= 0; i--) { const T = this.turrets[i]; if (T) this.turretTick(T, dt); }
    for (let i = this.bombers.length - 1; i >= 0; i--) if (this.bomberTick(this.bombers[i], dt)) this.bombers.splice(i, 1);
    for (let i = this.bombs.length - 1; i >= 0; i--) { const b = this.bombs[i]; b.v.y -= 26 * dt; b.v.multiplyScalar(1 - 0.25 * dt); b.m.position.addScaledVector(b.v, dt); b.m.lookAt(_a.copy(b.m.position).add(b.v));
      const g = G.world.surfaceAt(b.m.position.x, b.m.position.z, b.m.position.y + 2); if (b.m.position.y <= g + 0.3 || G.world.insideAny(b.m.position)) { W.explode(b.m.position.clone().setY(Math.max(g, b.m.position.y)), { kind: 'rocket', blast: b.w.blast, dmg: b.w.dmg }); G.shake = Math.max(G.shake, 0.6); G.scene.remove(b.m); b.m.geometry.dispose(); this.bombs.splice(i, 1); } }
  }
  clear() { for (const s of this.storms) G.scene.remove(s.g); for (const T of this.turrets) G.scene.remove(T.g); for (const B of this.bombers) { G.scene.remove(B.jet); if (B.ring) G.scene.remove(B.ring); } for (const b of this.bombs) G.scene.remove(b.m); this.storms = []; this.turrets = []; this.bombers = []; this.bombs = []; }
}
