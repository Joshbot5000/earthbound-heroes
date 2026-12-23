// Contracts: short, sharp missions that turn up as golden beacons in town. Walk in and press F (or USE).
//  HIT      a marked target and bodyguards somewhere nearby: take them out; long shots pay extra
//  RUSH     a chain of glowing rings through the streets and over the rooftops: swing, glide or drive through them
//  BOOST    steal the marked car and deliver it to the drop-off; damage comes off the fee
//  HOLDOUT  hold your ground against three waves of the Syndicate
// Every contract is timed and graded gold, silver or bronze; your best medals are kept, and the pay rises with level.
import * as THREE from 'three';
import { G, clamp, freeTree } from './util.js';
import { Geo } from './geo.js';
import { City } from './city.js';

// the rush gates: an energy ring, bright rim on the tube, gold chevrons racing round it, and a white-hot core on the next gate
const ringT = { value: 0 };
function ringShader(next) {
  return new THREE.ShaderMaterial({ uniforms: { uT: ringT, uNext: { value: next } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uNext; varying vec2 vUv; varying vec3 vN, vV;
      void main(){
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float chev = smoothstep(0.35, 0.5, abs(fract(vUv.x * 24.0 - uT * (0.8 + uNext)) - 0.5) * 2.0 + abs(vUv.y - 0.5) * 0.6) ;
        float band = smoothstep(0.08, 0.0, abs(fract(vUv.y + 0.25) - 0.5) - 0.18);
        vec3 gold = vec3(1.0, 0.68, 0.16), hot = vec3(1.0, 0.95, 0.8);
        vec3 c = gold * (0.35 + rim * 1.6) + gold * chev * 0.9 + hot * band * uNext * (0.7 + 0.3 * sin(uT * 9.0));
        float a = (0.25 + rim * 0.9 + chev * 0.5) * (0.45 + uNext * 0.55);
        gl_FragColor = vec4(c * (0.6 + uNext * 0.45), clamp(a, 0.0, 1.0)); }` });
}
const KINDS = ['hit', 'rush', 'boost', 'holdout', 'rush', 'hit'];
const INFO = {
  hit: { title: 'Hit', icon: '⌖', col: '#ff4a5a', brief: 'Eliminate the marked target' },
  rush: { title: 'Rush', icon: '◎', col: '#ffd24a', brief: 'Race through every ring' },
  boost: { title: 'Boost', icon: '⛟', col: '#5ac8ff', brief: 'Steal the marked car and deliver it' },
  holdout: { title: 'Holdout', icon: '⛨', col: '#b07aff', brief: 'Survive three waves' },
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
let ringGeo = null, ringMat = null, ringNext = null;

export class Missions {
  constructor() { this.givers = []; this.active = null; this.t = 2; this.offerT = 0; }
  spot(min, max) { const p = G.player.pos; for (let k = 0; k < 10; k++) { const s = City.active && City.inside(p.x, p.z) ? G.ents.cityWalkSpot(min, max) : G.ents.walkSpot(min, max); if (s && s.x !== undefined) return s; } return null; }
  // ---------- contract beacons ----------
  makeGiver(kind, x, z) {
    const g = new THREE.Group(), col = new THREE.Color(INFO[kind].col), y = G.world.groundAt(x, z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 60, 24, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.12, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    const c = document.createElement('canvas'); c.width = c.height = 128; const x2 = c.getContext('2d'); x2.fillStyle = INFO[kind].col; x2.beginPath(); x2.arc(64, 64, 58, 0, 7); x2.fill(); x2.fillStyle = '#0a0c12'; x2.font = '900 70px system-ui'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(INFO[kind].icon, 64, 70);
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, toneMapped: false })); icon.scale.set(2.4, 2.4, 1); icon.position.y = 3.6; icon.renderOrder = 10;
    g.add(beam, ring, icon); g.position.set(x, y + 0.05, z); G.scene.add(g); return { kind, g, ring, icon, x, z };
  }
  near(pos) { for (const q of this.givers) if (Math.hypot(q.x - pos.x, q.z - pos.z) < 3.2) return q; return null; }
  markers() { const out = this.givers.map(q => ({ x: q.x, z: q.z, kind: q.kind })); return out; }
  // ---------- start / finish ----------
  start(q) {
    this.givers = this.givers.filter(o => o !== q); G.scene.remove(q.g); freeTree(q.g, true);
    const lvl = G.progress ? G.progress.level : 1, pay = Math.round((1800 + lvl * 220) / 50) * 50, A = { kind: q.kind, t: 0, pay, xp: 250 + lvl * 25, parts: [], npcs: [], cars: [], info: INFO[q.kind] };
    const ok = this['setup_' + q.kind](A); if (!ok) { G.ui.toast('Contract unavailable here', 'Try another beacon'); return; }
    this.active = A; G.ui.missionStart(A); G.audio.power && G.audio.power(2, 1);
  }
  finish(win, why) {
    const A = this.active; if (!A) return; this.active = null;
    const t = A.t, medal = !win ? 0 : t <= A.par ? 3 : t <= A.par * 1.35 ? 2 : 1;
    for (const o of A.parts) { G.scene.remove(o); if (!o.userData.shared) freeTree(o, true); } for (const n of A.npcs) { n.mission = null; n.base = null; } for (const c of A.cars) c.mission = null;
    if (A.target && A.target.marker) { A.target.rig.root.remove(A.target.marker); }
    let pay = 0; if (win) { pay = Math.round(A.pay * [0, 1, 1.35, 1.8][medal] * (A.payK ?? 1)); pay = G.progress ? G.progress.cash(pay, `${A.info.title} contract`) : pay; G.progress && G.progress.gain(A.xp * [0, 1, 1.3, 1.7][medal], null); G.progress && G.progress.tick('contracts'); if (medal === 3) G.progress && G.progress.tick('gold');
      const P = G.progress; if (P) { const k = 'm_' + A.kind; if (medal > (P.best[k] || 0)) P.best[k] = medal; P.save(); } }
    G.ui.missionEnd(A, win, medal, t, pay, why); G.audio[win ? 'fanfare' : 'deny'] && G.audio[win ? 'fanfare' : 'deny']();
  }
  // ---------- HIT: a marked target with bodyguards ----------
  setup_hit(A) {
    const s = this.spot(140, 320); if (!s) return false; const E = G.ents;
    const tgt = E.addNPC('thug', s.x, s.z, true); tgt.gun = true; G.weapons.armNPC(tgt); tgt.base = 'mission'; tgt.mission = A; tgt.hp = tgt.maxHp = 260;
    const mk = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff3a4a, toneMapped: false })); mk.position.y = 2.6; tgt.rig.root.add(mk); tgt.marker = mk;
    A.target = tgt; A.npcs.push(tgt);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, n = E.addNPC('thug', s.x + Math.cos(a) * 4, s.z + Math.sin(a) * 4); n.gun = true; G.weapons.armNPC(n); n.base = 'mission'; n.mission = A; A.npcs.push(n); }
    A.par = 70 + Math.hypot(s.x - G.player.pos.x, s.z - G.player.pos.z) * 0.15; A.limit = 240; A.goal = 'Eliminate the target · bodyguards are armed';
    return true;
  }
  tick_hit(A, dt) {
    const T = A.target; A.where = T.pos;
    if (T.dead) { const d = T.pos.distanceTo(G.player.pos); if (d > 120) { A.payK = 1.5; G.ui.callout(`LONG SHOT ${Math.round(d)} m · +50%`, 4); } this.finish(true); }
    if (T.marker) T.marker.rotation.y += dt * 3;
  }
  // ---------- RUSH: rings through the city ----------
  setup_rush(A) {
    const P = G.player, car = P.mode === 'car', n = car ? 10 : 9; if (!ringGeo) { ringGeo = new THREE.TorusGeometry(5, 0.5, 16, 96); ringMat = ringShader(0); ringNext = ringShader(1); }
    const pts = []; let x = P.pos.x, z = P.pos.z, a = P.camYaw + Math.PI;
    for (let i = 0; i < n; i++) {
      // wander ahead: turn a little each gate, keep to land, prefer open air above streets
      let best = null; for (let k = 0; k < 8; k++) { const b = a + (Math.random() - 0.5) * 1.3, L = car ? 90 + Math.random() * 40 : 55 + Math.random() * 30, nx = x + Math.sin(b) * L, nz = z + Math.cos(b) * L, g = G.world.groundAt(nx, nz); if (Geo.height(nx, nz) < 0.3 && !(City.active && City.inside(nx, nz))) continue;
        let roof = g; G.world.forBoxes(nx - 6, nz - 6, nx + 6, nz + 6, bb => { roof = Math.max(roof, bb.maxy); }); const y = car ? g + 3 : Math.max(g + 14 + Math.random() * 10, roof + 8); if (car && roof > g + 1) continue; best = { x: nx, z: nz, y, b }; break; }
      if (!best) break; pts.push(best); x = best.x; z = best.z; a = best.b;
    }
    if (pts.length < 5) return false;
    A.rings = pts.map((p, i) => { const r = new THREE.Mesh(ringGeo, i === 0 ? ringNext : ringMat), nx2 = pts[i + 1] || p, pv = pts[i - 1] || { x: P.pos.x, z: P.pos.z }; r.position.set(p.x, p.y, p.z); r.rotation.y = Math.atan2((nx2.x - pv.x), (nx2.z - pv.z)); r.scale.setScalar(car ? 1.2 : 1); r.userData.shared = true; G.scene.add(r); A.parts.push(r); return r; });
    A.next = 0; let len = 0, px = P.pos.x, pz = P.pos.z; for (const p of pts) { len += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z; }
    A.par = len / (car ? 26 : 22); A.limit = A.par * 2.2; A.goal = `Fly through all ${pts.length} rings`;
    return true;
  }
  tick_rush(A, dt) {
    ringT.value = G.time; const r = A.rings[A.next], P = G.player.pos; A.where = r.position; r.rotation.z += dt * 0.6; r.scale.setScalar((G.player.mode === 'car' ? 1.2 : 1) * (1 + Math.sin(G.time * 6) * 0.04));
    if (r.position.distanceTo(_v.copy(P).setY(P.y + 1)) < (G.player.mode === 'car' ? 7 : 5.8)) {
      r.visible = false; G.vfx.shock(r.position, { radius: 6, color: 0xffd24a, life: 0.4 }); G.vfx.emit('glow', r.position, { n: 16, speed: 8, life: 0.5, size: 0.25, color: 0xffd24a }); G.audio.combo && G.audio.combo(2 + A.next % 6);
      G.progress && G.progress.act(60, r.position, `RING ${A.next + 1}/${A.rings.length}`); A.next++;
      if (A.next >= A.rings.length) return this.finish(true); A.rings[A.next].material = ringNext; }
  }
  // ---------- BOOST: steal and deliver ----------
  setup_boost(A) {
    const s = G.ents.cityRoadSpot ? (City.active && City.inside(G.player.pos.x, G.player.pos.z) ? G.ents.cityRoadSpot(120, 260) : G.ents.roadSpot(120, 260)) : null; if (!s) return false;
    const car = G.ents.addCar('sport', [0xd81a2a, 0x1a6ad8, 0xf2c418, 0x18b060][Math.random() * 4 | 0], false, s); car.ai = 'none'; car.occupied = false; car.touched = true; car.mission = A; car.base = 'mission'; A.car = car; A.cars.push(car);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 40, 16, 1, true).translate(0, 20, 0), new THREE.MeshBasicMaterial({ color: 0x5ac8ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); car.m.root.add(beam); A.carBeam = beam;
    // the drop-off: a road spot 600-1000 m away
    let d = null; for (let k = 0; k < 20 && !d; k++) { const a = Math.random() * 6.28, r = 600 + Math.random() * 400, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; if (Geo.height(x, z) > 0.5 && !G.world.insideAny(_v.set(x, G.world.groundAt(x, z) + 1, z))) d = { x, z }; }
    if (!d) return false; const zone = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 30, 32, 1, true).translate(0, 15, 0), new THREE.MeshBasicMaterial({ color: 0x5ac8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    zone.position.set(d.x, G.world.groundAt(d.x, d.z), d.z); G.scene.add(zone); A.parts.push(zone); A.drop = zone.position;
    A.par = 45 + 900 / 24; A.limit = 300; A.goal = 'Steal the marked car'; return true;
  }
  tick_boost(A) {
    const c = A.car; if (c.dead) return this.finish(false, 'The car was destroyed');
    const inIt = G.player.car === c; if (inIt && !A.got) { A.got = true; A.goal = 'Deliver it to the drop-off · keep it in one piece'; G.wanted && G.wanted.crime(3); if (A.carBeam) { c.m.root.remove(A.carBeam); A.carBeam = null; } if (G.nav) G.nav.set(A.drop.x, A.drop.z, 'Drop-off'); }
    A.where = A.got ? A.drop : c.pos;
    if (A.got && Math.hypot(c.pos.x - A.drop.x, c.pos.z - A.drop.z) < 7 && Math.abs(c.vf) < 6) { A.payK = clamp(c.hp / (c.maxHp || 140), 0.35, 1); if (G.nav) G.nav.clear(); this.finish(true); }
  }
  // ---------- HOLDOUT: three waves ----------
  setup_holdout(A) { A.wave = 0; A.waveT = 2; A.centre = G.player.pos.clone(); A.par = 75; A.limit = 400; A.goal = 'Wave 1 incoming'; return true; }
  tick_holdout(A, dt) {
    const live = A.npcs.filter(n => !n.dead); A.where = live[0] ? live[0].pos : A.centre;
    if (!live.length) { if (A.wave >= 3) return this.finish(true); A.waveT -= dt; A.goal = `Wave ${A.wave + 1} in ${Math.ceil(A.waveT)}`; if (A.waveT <= 0) {
      A.wave++; A.waveT = 4; const n = 3 + A.wave * 2; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 35 + Math.random() * 20, x = A.centre.x + Math.sin(a) * r, z = A.centre.z + Math.cos(a) * r; const m = G.ents.addNPC('thug', x, z, A.wave === 3 && i < 2); m.gun = true; G.weapons.armNPC(m); m.alert = true; m.base = 'mission'; m.mission = A; A.npcs.push(m); }
      G.ui.callout(`WAVE ${A.wave}`, 3); A.goal = `Wave ${A.wave} of 3 · take them all down`; } }
    if (G.player.pos.distanceTo(A.centre) > 120) this.finish(false, 'You left the area');
  }
  // ---------- per frame ----------
  update(dt) {
    const P = G.player; if (!P) return; const p = P.pos;
    const A = this.active; if (A) { A.t += dt; this['tick_' + A.kind](A, dt); if (this.active && A.t > A.limit) this.finish(false, 'Out of time'); if (this.active && P.dead) this.finish(false, 'You were knocked out'); }
    for (const q of this.givers) { q.ring.rotation.y += dt; q.icon.position.y = 3.6 + Math.sin(G.time * 2.4) * 0.25; }
    this.t -= dt; if (this.t > 0) return; this.t = 2;
    for (let i = this.givers.length - 1; i >= 0; i--) { const q = this.givers[i]; if (Math.hypot(q.x - p.x, q.z - p.z) > 900) { G.scene.remove(q.g); freeTree(q.g, true); this.givers.splice(i, 1); } }
    const urban = (City.active && City.inside(p.x, p.z)) || Geo.urban(p.x, p.z) > 0.15;
    if (urban && !this.active && P.mode === 'foot' && this.givers.length < 3 && !this.givers.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 160)) {
      const s = this.spot(40, 140); if (s) { const kind = KINDS[Math.random() * KINDS.length | 0]; this.givers.push(this.makeGiver(kind, s.x, s.z)); if (!this.hinted) { this.hinted = true; G.ui.toast('Contract available', `${INFO[kind].title}: ${INFO[kind].brief} · gold beacon on your radar`); } }
    }
  }
  clear() { if (this.active) this.finish(false, 'Contract abandoned'); for (const q of this.givers) { G.scene.remove(q.g); freeTree(q.g, true); } this.givers = []; }
}
export { INFO as CONTRACTS };
