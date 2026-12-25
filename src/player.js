// Player controller: running, double-jump, wall-running and climbing, rope swinging on a real
// pendulum constraint, melee, dodging, driving, and the chase camera.
import { tankEnter, tankUpdate, tankExit } from './tank.js';
import * as THREE from 'three';
import { G, clamp, lerp, damp, angDiff } from './util.js';
import { Geo } from './geo.js';
import { makeRig, animateRig, setRigOpacity } from './rig.js';
import { nearestWall } from './solid.js';
import { Beam } from './vfx.js';
import { outfitRig } from './shop.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), out = {}, hit = {}, _w = {};
const GRAV = 26;
const grounded0 = p => p.grounded;

export class Player {
  constructor(heroes) {
    this.pos = V(); this.vel = V(); this.yaw = 0; this.camYaw = 0; this.camPitch = 0.25; this.mode = 'foot'; this.car = null;
    this.grounded = true; this.jumps = 0; this.coyote = 0; this.hp = 100; this.energy = 100; this.iframes = 0; this.invisible = false; this.dead = false;
    this.swing = null; this.zip = null; this.wall = null; this.wallT = 0; this.climbed = false; this.attackT = 0; this.combo = 0; this.comboT = 0; this.pending = null;
    this.dodgeT = 0; this.hurtT = 9; this.lookIdle = 0; this.fov = 62; this.anim = {}; this.punch = 0; this.side = 1; this.override = null; this.camT = V(); this.speed = 0; this.swims = false;
    this.outfits = {}; this.ownedOutfits = new Set(); try { this.outfits = JSON.parse(localStorage.getItem('eh.outfits')) || {}; this.ownedOutfits = new Set(JSON.parse(localStorage.getItem('eh.ownedOutfits')) || []); } catch (e) { }
    this.armor = 0;
    this.heroes = heroes; this.rigs = heroes.map(h => { const r = this.outfits[h.id] && this.outfits[h.id] !== 'classic' ? outfitRig(h, this.outfits[h.id]) : makeRig(h.look); r.root.rotation.order = 'YXZ'; r.root.visible = false; G.scene.add(r.root); return r; });
    // the web line: a thin bright strand with a softer halo, drawn as a camera-facing ribbon so it stays crisp at any distance
    this.rope = { visible: false }; this.web = new Beam(G.scene, 'web', 16, 0.05, 0xcfd8d8, 0xffffff); this.web.visible = false; this.webHalo = new Beam(G.scene, 'web', 16, 0.16, 0x4a5050, 0x9aa4a4); this.webHalo.visible = false;
    this.hand = 1; this.webShoot = 1; this.lean = new THREE.Vector2(); this.ropePts = Array.from({ length: 16 }, () => V());
    this.setHero(0);
  }
  setHero(i) {
    if (this.rig) this.rig.root.visible = false; this.heroIndex = i; this.hero = this.heroes[i]; this.rig = this.rigs[i]; this.rig.root.visible = this.mode === 'foot';
    this.web.mat.uniforms.uCol.value.set(this.hero.rope).multiplyScalar(0.8); this.endSwing(false); this.override = null; G.powers && G.powers.reset();
  }
  // outfits bought at the clothes shop
  outfitId() { return this.outfits[this.hero.id] || 'classic'; }
  ownsOutfit(id) { return id === 'classic' || this.ownedOutfits.has(id); }
  buyOutfit(id) { this.ownedOutfits.add(id); try { localStorage.setItem('eh.ownedOutfits', JSON.stringify([...this.ownedOutfits])); } catch (e) { } }
  wearOutfit(id) {
    this.outfits[this.hero.id] = id; try { localStorage.setItem('eh.outfits', JSON.stringify(this.outfits)); } catch (e) { }
    const i = this.heroIndex, old = this.rigs[i], r = outfitRig(this.hero, id); r.root.rotation.order = 'YXZ'; r.root.position.copy(old.root.position); r.root.rotation.y = old.root.rotation.y; G.scene.add(r.root);
    G.scene.remove(old.root); for (const m of old.mats || []) m.dispose(); this.rigs[i] = r; this.rig = r; r.root.visible = this.mode === 'foot'; G.weapons.attachModel(G.weapons.current);
  }
  get eye() { return _d.copy(this.pos).setY(this.pos.y + 1.5); }
  teleport(x, z, y) { this.removeChute && this.canopy && this.removeChute(); this.pos.set(x, y ?? Math.max(Geo.height(x, z), 0) + 0.2, z); this.vel.set(0, 0, 0); this.endSwing(false); this.zip = null; if (this.car) this.exitCar(true); this.wall = null; this.wallT = 0; this.mantleT = 0; this.landT = 0; this.fallV = 0; this.chutePending = false; this.chuteOn = false; this.grounded = true; this.camT.copy(this.pos); }
  aim(max = 160) {                       // where the centre of the screen is pointing
    const c = G.camera; c.getWorldDirection(_a); G.world.raycast(c.position, _a, max + 8, hit);
    return { point: new THREE.Vector3(hit.x, hit.y, hit.z), dir: _a.clone(), hit: hit.hit, nx: hit.nx, ny: hit.ny, nz: hit.nz, box: hit.box };
  }
  damage(d, from) {
    // in a vehicle the vehicle takes the hit, not you
    if (this.mode === 'car' && this.car && !this.car.dead) { this.car.damage(d * 1.1); G.ui.hurt(); return; }
    if (this.mode === 'air' && this.craft && !this.craft.dead) { G.air.hitCraft(this.craft, d); return; }
    if (this.iframes > 0 || this.dead) return;
    if (this.armor > 0) { const a = Math.min(this.armor, d * 0.75); this.armor -= a; d -= a; } this.hp -= d * (this.hero.armor || 1) * (1 - 0.07 * (G.progress ? G.progress.perk('vital') : 0)); this.hurtT = 0; G.ui.hurt(); G.audio.hit(this.pos);
    if (this.hp <= 0) { this.dead = true; this.respawnT = 3.5; this.endSwing(false); if (this.car) this.exitCar(true); G.ui.toast('Knocked out', 'Getting back up…'); }
  }
  // ---------- parachute ----------
  deployChute(delay = 0) { this.chuteT = delay; this.chuteOn = delay <= 0; if (this.chuteOn) this.openChute(); else this.chutePending = true; }
  openChute() {
    if (!this.canopy) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); const cols = ['#e8452a', '#f4f0e6', '#e8452a', '#2a5ab8', '#f4f0e6', '#2a5ab8']; for (let i = 0; i < 12; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(i * 256 / 12, 0, 256 / 12 + 1, 32); }
      const g = new THREE.Group(), cm = new THREE.Mesh(new THREE.SphereGeometry(4.6, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2.6).scale(1, 0.42, 0.62), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide, roughness: 0.8 }));
      cm.position.y = 6.2; cm.castShadow = true; g.add(cm); const pts = [];
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, ex = Math.sin(a) * 4.6 * Math.sin(Math.PI / 2.6), ez = Math.cos(a) * 4.6 * Math.sin(Math.PI / 2.6) * 0.62, ey = 6.2 + 4.6 * Math.cos(Math.PI / 2.6) * 0.42; pts.push(ex, ey, ez, ex > 0 ? 0.25 : -0.25, 1.75, 0); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x333333 })));
      this.canopy = g; G.scene.add(g);
    }
    this.canopy.visible = true; this.canopy.scale.set(0.2, 0.2, 0.2); this.chuteOn = true; this.chutePending = false; this.endSwing(false); G.audio.whoosh && G.audio.whoosh(1);
  }
  removeChute() { this.chuteOn = false; this.chutePending = false; if (this.canopy) this.canopy.visible = false; }
  // ---------- swinging ----------
  // Pick a web anchor the way Spider-Man does: ahead of and above you in the direction you want to go,
  // on the nearest building face, tree or lamp. With nothing nearby over a city, the web still catches.
  findAnchor(dir, exclude) {
    const p = this.pos, v = this.vel, sp = Math.hypot(v.x, v.z);
    const ahead = clamp(16 + sp * 0.55, 16, 46), up = clamp(24 + sp * 0.18, 22, 40);
    const T = _b.set(p.x + dir.x * ahead, p.y + up, p.z + dir.z * ahead);
    let best = null, bs = 1e9;
    G.world.forBoxes(p.x - 95, p.z - 95, p.x + 95, p.z + 95, b => {
      if (b.maxy < p.y + 7 || b.bridge || b === exclude) return;
      const dw = nearestWall(b, T.x, T.z, _w); let nx = T.x - _w.x, nz = T.z - _w.z; if (dw < 0.01) { nx = p.x - _w.x; nz = p.z - _w.z; } const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const x = _w.x + nx * 0.6, z = _w.z + nz * 0.6, y = clamp(T.y, Math.max(b.miny + 2, p.y + 8), b.maxy - 0.3);
      const dx = x - p.x, dy = y - p.y, dz = z - p.z, dh = Math.hypot(dx, dz), d = Math.hypot(dh, dy); if (d < 11 || d > 95) return;
      const along = (dx * dir.x + dz * dir.z) / (dh || 1), facing = nx * dir.x + nz * dir.z;
      // the wall would be across your path (a face looking back at you, close below the anchor): you'd swing into it
      const across = facing < -0.65 && dh < ahead + 12 ? 22 : 0;
      const s = Math.hypot(x - T.x, (y - T.y) * 0.7, z - T.z) + (along < 0.2 ? 45 : along < 0.5 ? 12 : 0) + (dy < 10 ? 18 : 0) + across - (Math.abs(facing) < 0.4 ? 6 : 0);
      if (s < bs) { bs = s; best = [x, y, z, b]; }
    });
    if (!best && G.props) G.props.forNear(T.x, T.z, 40, q => { if (q.h < 6) return; const y = q.y + q.h * 0.9, d = Math.hypot(q.x - p.x, y - p.y, q.z - p.z), along = ((q.x - p.x) * dir.x + (q.z - p.z) * dir.z); if (y < p.y + 4 || d < 9 || along < 0) return; const sc = Math.hypot(q.x - T.x, q.z - T.z) + 30; if (sc < bs) { bs = sc; best = [q.x, y, q.z]; } });
    // open ground with nothing to grab (a park, a wide square): the web still catches, but never above
    // rooftop height, so you cannot climb into the sky - you fall back to the buildings or glide
    const g0 = Math.max(0, Geo.height(p.x, p.z));
    if (!best) G.world.forBoxes(p.x - 150, p.z - 150, p.x + 150, p.z + 150, b => { if (b.maxy < p.y + 3 || b.bridge || b === exclude) return; nearestWall(b, T.x, T.z, _w); const y = Math.min(b.maxy - 0.5, Math.max(p.y + 6, T.y - 10)), d = Math.hypot(_w.x - p.x, y - p.y, _w.z - p.z); if (d < 12 || d > 150) return; const s2 = d + (((_w.x - p.x) * dir.x + (_w.z - p.z) * dir.z) < 0 ? 60 : 0); if (s2 < bs) { bs = s2; best = [_w.x, y, _w.z, b]; } });
    return best;
  }
  startSwing(wish) {
    const dir = _a.copy(wish); dir.y = 0; if (dir.lengthSq() < 0.05) { dir.set(this.vel.x, 0, this.vel.z); if (dir.lengthSq() < 4) dir.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)); } dir.normalize();
    const a = this.findAnchor(dir, this.lastBox); if (!a) return false; this.lastBox = a[3] || null; this.webUsed = true;
    if (this.grounded) { this.vel.y = 10; this.pos.y += 0.3; this.grounded = false; }
    const anchor = new THREE.Vector3(a[0], a[1], a[2]);
    // never swing into the pavement: cap the rope so the bottom of the arc clears the ground
    const g = Math.max(0, Geo.height(this.pos.x, this.pos.z));
    this.swing = { anchor, len: Math.max(8, this.pos.distanceTo(anchor)), clear: g, dir: dir.clone(), age: 0, sky: false, style: this.pickStyle() };
    if (this.vel.x * dir.x + this.vel.z * dir.z < 14) this.vel.addScaledVector(dir, 8);
    // alternate hands each web, and fire the strand: it takes a moment to reach the anchor
    this.hand = -this.hand; this.webShoot = 0; this.webFrom = null;
    this.rope.visible = true; G.audio.thwip();
    { const n = _c.set(this.pos.x - anchor.x, 0, this.pos.z - anchor.z).normalize(); const pt = anchor.clone(); G.vfx.timed(0.08, () => { }, () => { G.vfx.mark('web', pt, 2.0, 9, n.y > 0.7 ? null : n.clone()); G.vfx.emit('web', pt, { n: 3, speed: 2.5, life: 0.35, size: 0.45 }); G.vfx.emit('dust', pt, { n: 2, speed: 1, life: 0.8, size: 0.6 }); }); }
    return true;
  }
  // a different way of swinging on each web, never the same twice in a row
  pickStyle() { const list = ['tuck', 'kick', 'dive', 'star', 'tuck', 'kick']; let s; do s = list[Math.random() * list.length | 0]; while (s === this.lastStyle); return this.lastStyle = s; }
  endSwing(boost) {
    if (!this.swing) return; const S = this.swing; this.swing = null; this.rope.visible = false; this.jumps = 1;
    if (boost) {
      // release near the top of the arc to be flung up and forward
      const h = Math.hypot(this.vel.x, this.vel.z), rising = this.vel.y > -2;
      if (rising) this.vel.y += 7; if (h < 40) { this.vel.x *= 1.1; this.vel.z *= 1.1; }
      G.audio.whoosh();
      this.swingCD = 0.32;   // a beat of free flight before the next web fires
      if (Math.hypot(this.vel.x, this.vel.z) > 14 && this.vel.y > -3 && Math.random() < 0.8) { const k = ['front', 'twist', 'back', 'side', 'double', 'spread', 'front', 'twist'].filter(x => x !== this.lastTrick); this.lastTrick = k[Math.random() * k.length | 0]; G.progress && G.progress.trick(this.lastTrick); this.trick = { t: 0, kind: this.lastTrick, dur: this.lastTrick === 'double' ? 1.05 : this.lastTrick === 'spread' ? 0.9 : 0.8 }; }
    }
    this.lastSwingDir = S.dir;
  }
  // turn hard mid-swing: fire a new web the way you want to go and carry the momentum round with you
  redirect(wish) {
    const v = this.vel, sp = Math.hypot(v.x, v.z), dir = _c.copy(wish).setY(0).normalize();
    if (sp > 1) { const cur = _d.set(v.x / sp, 0, v.z / sp), nd = cur.lerp(dir, 0.8).normalize(), keep = clamp(sp * 0.94, 16, 42); v.x = nd.x * keep; v.z = nd.z * keep; }
    v.y = Math.max(v.y, 3); this.swing = null; this.rope.visible = false; this.swingCD = 0;
    if (this.startSwing(dir)) { this.swing.age = 0; this.redirectT = 1.0; G.vfx.emit('web', _c.copy(this.pos).setY(this.pos.y + 1.2), { n: 2, speed: 3, life: 0.3, size: 0.4 }); this.redirectT = 0.5; return true; }
    return false;
  }
  // ---------- cars ----------
  nearestCar() { let best = null, bd = 5.5; for (const c of G.ents.cars) { if (c.dead) continue; const d = c.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = c; } } return best; }
  enterCar(c) {
    this.endSwing(false); if (G.ui.mouseAim) G.ui.setAim(false); this.mode = 'car'; this.car = c; this.rig.root.visible = false; this.override = null; if (c.m.tank) tankEnter(c);
    if (c.ai === 'traffic' || c.ai === 'leave') { const n = G.ents.addNPC('ped', c.pos.x + Math.cos(c.yaw) * 2.2, c.pos.z - Math.sin(c.yaw) * 2.2); n.state = 'flee'; n.t = 8; n.fx = c.pos.x; n.fz = c.pos.z; G.wanted.crime(G.ents.nearest(c.pos, 70, n => n.kind === 'cop') ? 1.5 : 0.5); }
    if (c.police) G.wanted.crime(2.5);
    c.ai = 'player'; c.occupied = true; c.touched = true; c.vel.y = 0; this.lookIdle = 9; G.audio.door();
  }
  // ---------- aircraft ----------
  enterCraft(c) {
    this.endSwing(false); if (G.ui.mouseAim) G.ui.setAim(false); this.mode = 'air'; this.craft = c; c.flown = this; c.parked = false; c.ai = null; c.q = null; c.gp = 0; this.rig.root.visible = false; this.override = null; this.lookIdle = 9;
    const T = c.T; G.wanted.crime(T.military ? 9 : 2.5); G.audio.door && G.audio.door(); this.removeChute();
    if (T.military && c.base && G.bases) G.bases.alarm(c.base);
    const keys = this.touchUI ? '' : T.heli ? 'Space climb · C descend · Shift boost · ' : 'Space throttle · C slow · Shift boost · ';
    G.ui.toast(T.name + ' stolen', keys + (T.cannon ? 'FIRE = cannon · Q / MSL = missiles · R / FLARE' : 'FIRE = missiles') + ' · V / VIEW = cockpit · F = bail out');
  }
  exitCraft(crashed) {
    const c = this.craft; if (!c) return; this.mode = 'foot'; this.craft = null; c.flown = null; this.rig.root.visible = true;
    const g = G.world.groundAt(c.pos.x, c.pos.z), airborne = c.pos.y > g + 4 && !crashed;
    this.pos.set(c.pos.x + Math.cos(c.yaw) * 3, c.pos.y + (airborne ? -2 : 0.5), c.pos.z - Math.sin(c.yaw) * 3); this.vel.copy(c.vel).multiplyScalar(airborne ? 0.4 : 0); this.vel.y = airborne ? 4 : 0; this.grounded = false;
    if (airborne && !c.dead) { c.loose = true; if (g + 4 < c.pos.y - 22) { this.deployChute(0.9); G.ui.toast('Bailed out', 'Parachute opens in a moment · JUMP cuts it away'); } else G.ui.toast('Bailed out', 'Brace for landing'); }
    this.cockpit = false;
  }
  updateAir(dt, I) {
    const c = this.craft; if (!c || c.dead) { this.exitCraft(true); return; }
    G.air.fly(c, dt, I); this.speed = c.speed; this.grounded = false;
    if (I.hit.interact) { this.exitCraft(false); return; }
    if (I.hit.melee) { this.cockpit = !this.cockpit; G.ui.toast(this.cockpit ? 'Cockpit view' : 'Chase view'); }
    if (this.lookIdle > 0.8 || this.cockpit) { const k = this.cockpit ? 6 : 3; if (this.cockpit && this.lookIdle > 0.8) { this.cockYaw = damp(this.cockYaw || 0, 0, 3, dt); this.cockPitch = damp(this.cockPitch || 0, 0, 3, dt); }
      if (!this.cockpit) { this.camYaw += angDiff(this.camYaw, c.yaw + Math.PI) * Math.min(1, k * dt); this.camPitch = damp(this.camPitch, !c.T.heli ? 0.15 - c.pitch * 0.6 : 0.3, 2.5, dt); } }
    if (this.cockpit) this.camYaw = c.yaw + Math.PI + (this.cockYaw || 0);
  }
  exitCar(force) {
    const c = this.car; if (!c) return; tankExit(); this.mode = 'foot'; this.car = null; c.ai = 'none'; c.occupied = false; this.rig.root.visible = true;
    { const off = c.spec.w / 2 + 0.9; this.pos.set(c.pos.x - Math.cos(c.yaw) * off, c.pos.y + 0.3, c.pos.z + Math.sin(c.yaw) * off); } this.vel.set(c.vel.x, force ? 9 : 0, c.vel.z); this.yaw = c.yaw; this.grounded = false; G.audio.door();
  }
  // ---------- melee ----------
  attack() {
    if (this.attackT > 0.12) return; const E = G.ents, f = _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), cf = _b.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    let tgt = null, bs = 1e9;
    E.inRange(this.pos, 8, n => { if (n.state === 'down' && !n.frozen) return; const d = _c.subVectors(n.pos, this.pos), l = d.length(); d.multiplyScalar(1 / (l || 1)); const s = l - (d.dot(cf) + d.dot(f)) * 2.5 - (n.kind !== 'ped' ? 5 : 0) + (Math.abs(d.y * l) > 3 ? 50 : 0); if (s < bs) { bs = s; tgt = n; } });
    this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0; this.comboT = 0.9; this.attackT = 0.36; this.punch = 0.001; this.side = this.combo === 2 ? 2 : this.combo ? -1 : 1;
    if (tgt) { this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z); const d = this.pos.distanceTo(tgt.pos); if (d > 1.5) { _c.subVectors(tgt.pos, this.pos).setY(0).normalize(); this.vel.x = _c.x * Math.min(34, (d - 1.2) / 0.13); this.vel.z = _c.z * Math.min(34, (d - 1.2) / 0.13); this.lungeT = 0.13; } }
    this.pending = { tgt, t: 0.14 }; G.audio.whoosh(0.5);
  }
  resolveHit() {
    const { tgt } = this.pending; this.pending = null; const f = _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), last = this.combo === 2;
    let dmg = (last ? 42 : 24) * (this.hero.melee || 1); if (this.invisible) { dmg *= 3; G.powers.uncloak(); }
    if (tgt && !tgt.dead && tgt.pos.distanceTo(this.pos) < 2.9) { tgt.hit(dmg, f, last ? 10 : 0, 'player'); G.audio.hit(this.pos, 1); G.shake = Math.max(G.shake, last ? 0.35 : 0.15); if (last) { G.vfx.shock(_c.copy(tgt.pos).setY(tgt.pos.y + 1), { radius: 3, color: this.hero.rope, life: 0.25 }); G.vfx.emit('glow', _c, { n: 12, speed: 6, life: 0.3, size: 0.12, color: this.hero.rope }); } }
    else if (G.props.punch(this.pos, _c.copy(f).multiplyScalar(1.4), last ? 14 : 8)) G.shake = Math.max(G.shake, 0.2);
    else for (const c of G.ents.cars) { _c.subVectors(c.pos, this.pos); if (_c.length() < 3.4 && _c.dot(f) > 0) { c.vel.addScaledVector(f, last ? 9 : 4); c.damage(last ? 22 : 12); if (c.ai === 'traffic') { c.ai = 'none'; c.touched = true; } G.audio.crash(c.pos, 8); G.wanted.crime(0.4); break; } }
  }
  // ---------- per-frame ----------
  update(dt) {
    const I = G.input, P = G.powers;
    this.camYaw -= I.lookX; this.camPitch = clamp(this.camPitch + I.lookY, -1.25, 1.35); this.lookIdle = (I.lookX || I.lookY) ? 0 : this.lookIdle + dt;
    this.iframes -= dt; this.hurtT += dt; this.comboT -= dt; this.attackT -= dt;
    if (this.hurtT > 4 && this.hp < 100) this.hp = Math.min(100, this.hp + 14 * dt);
    this.energy = Math.min(100, this.energy + (this.hero.regen || 9) * dt);
    if (this.dead) { this.respawnT -= dt; this.anim.down = true; this.vel.x *= 0.9; this.vel.z *= 0.9; if (this.respawnT <= 0) { this.dead = false; this.hp = 100; this.iframes = 3; G.wanted.clearAll(false); } }
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), wish = _a.set(fx * I.my + -fz * I.mx, 0, fz * I.my + fx * I.mx), wl = Math.min(1, wish.length());
    if (wl > 1e-3) wish.normalize(); const wishC = wish.clone();
    if (this.mode === 'car') this.updateCar(dt, I); else if (this.mode === 'air') this.updateAir(dt, I); else this.updateFoot(dt, I, P, wishC, this.dead ? 0 : wl);
    const n = G.world.collectOrbs(this.pos); if (n) G.onOrb(n);
    this.updateCamera(dt);
  }
  updateCar(dt, I) {
    const c = this.car; c.drive(dt, I.my, I.mx, I.down.jump); this.pos.copy(c.pos); this.vel.copy(c.vel); this.speed = Math.abs(c.vf); this.grounded = c.grounded;
    if (c.pos.y < -0.9 && Geo.height(c.pos.x, c.pos.z) < -1.2) { G.ui.toast('Car flooded'); this.exitCar(true); return; }
    if (I.hit.interact) this.exitCar(false); else if (I.hit.traverse) { this.exitCar(true); this.vel.y = 13; }
    if (c.m.tank) tankUpdate(c, dt, I);
    if (this.lookIdle > 1.2 && !c.m.tank) this.camYaw += angDiff(this.camYaw, c.yaw + Math.PI) * Math.min(1, 3.5 * dt), this.camPitch = damp(this.camPitch, 0.2, 2, dt);
    G.audio.engine(c.vf, I.my);
  }
  updateFoot(dt, I, P, wish, wl) {
    const p = this.pos, v = this.vel, A = this.anim; for (const k in A) A[k] = false; A.punch = 0;
    if (this.punch > 0) { this.punch += dt * 3.4; if (this.punch >= 1) this.punch = 0; A.punch = this.punch; A.punchSide = this.side; }
    if (this.pending) { this.pending.t -= dt; if (this.pending.t <= 0) this.resolveHit(); }
    if (!this.dead) {
      if (I.hit.melee || (I.hit.attack && !G.weapons.current)) this.attack();
      if (I.hit.throw) G.throwables.throw(); if (I.hit.tcycle) G.throwables.cycle();
      if (I.hit.interact) { const jb = G.missions && !G.missions.active && G.missions.near(this.pos); if (jb) { G.missions.start(jb); return; } const sh = G.shop && G.shop.near(this.pos); if (sh) { G.shop.open(sh); return; } const ac = G.air && G.air.nearest(this.pos, 9); if (ac) { this.enterCraft(ac); return; } const c = this.nearestCar(); if (c) { this.enterCar(c); return; } }
      if (I.hit.dodge && this.dodgeT <= 0 && !this.swing) { const d = wl > 0.1 ? wish : _b.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.dodgeT = 0.3; this.iframes = Math.max(this.iframes, 0.42); v.x = d.x * 19; v.z = d.z * 19; if (this.grounded) v.y = 2.5; G.audio.whoosh(0.7); }
      for (let i = 0; i < 3; i++) if (I.hit['p' + (i + 1)]) P.cast(i);
    }
    this.dodgeT -= dt; this.lungeT = (this.lungeT || 0) - dt; this.swingCD = (this.swingCD || 0) - dt; if (this.grounded) this.lastBox = null;
    // hero-specific traversal (swing / jets / ice slide / blink) may take over this frame
    const took = !this.dead && P.traverse(dt, I, wish, wl);
    let gravity = GRAV;
    if (this.zip) {
      const z = this.zip, d = _b.subVectors(z.to, p), l = d.length(); z.t += dt;
      if (l < 3 || z.t > 3) {
        if (z.perch) { const f = _c.set(d.x, 0, d.z).normalize(); v.set(f.x * 17, 17, f.z * 17); G.vfx.shock(_c.copy(p).setY(p.y + 0.8), { radius: 3, color: this.hero.rope, life: 0.3 }); G.audio.whoosh(); }   // point launch over the edge
        else { v.copy(d.normalize()).multiplyScalar(24); v.y = Math.max(v.y, 4) + 9; }
        this.zip = null; this.rope.visible = false; this.jumps = 1; }
      else { v.copy(d.multiplyScalar(1 / l)).multiplyScalar(Math.min(78, 30 + z.t * 160)); gravity = 0; this.yaw = Math.atan2(d.x, d.z); A.swing = true; }
    } else if (took) { gravity = this.override && this.override.gravity !== undefined ? this.override.gravity : GRAV; }
    else if (this.swing) {
      const S = this.swing, r = _b.subVectors(p, S.anchor), L = r.length() || 1; r.multiplyScalar(1 / L); S.age += dt; A.swing = true; A.hold = this.hand; A.swingStyle = S.style; A.swingK = clamp((1 + r.y) * 1.3 + v.y * 0.03, 0, 1);
      // steering: push sideways against the rope to bend the arc; gentle forward drive otherwise
      const steer = wl > 0.1 ? wish : S.dir; _c.copy(steer).addScaledVector(r, -steer.dot(r)); v.addScaledVector(_c, (wl > 0.1 ? 26 : 8) * dt);
      // keep the swing in its plane: damp sideways drift you are not asking for (no endless circling)
      const side = _d.set(S.dir.z, 0, -S.dir.x), lat = v.dot(side), want = wl > 0.1 ? wish.dot(side) : 0; if (Math.abs(want) < 0.35) v.addScaledVector(side, -lat * Math.min(1, 3 * dt));
      // speed gain through the bottom of the arc
      const low = clamp(-r.y, 0, 1), vs = v.length(); if (vs > 1 && vs < 44) v.multiplyScalar(1 + low * low * 0.3 * dt); if (vs > 48) v.multiplyScalar(1 - 0.6 * dt);
      // reel in so the arc never scrapes the street
      const g = Math.max(0, G.world.groundAt(p.x, p.z)), cap = Math.max(8, S.anchor.y - g - 2.5); S.len -= 2.5 * dt; if (S.len > cap) S.len -= Math.min(S.len - cap, (10 + v.length() * 0.5) * dt); if (S.len < 8) S.len = 8;   // reeled in smoothly, never snapped
      // air drag grows with speed, so the top speed feels natural rather than a hard cap
      v.multiplyScalar(1 - 0.0016 * vs * dt);
      // a hard turn (or a second tap) fires a new web that way at once
      this.redirectT = (this.redirectT || 0) - dt;
      const hv = Math.hypot(v.x, v.z), turn = wl > 0.6 && hv > 4 ? (v.x * wish.x + v.z * wish.z) / hv : 1;
      // the web stays on the anchor it caught for as long as you hold the button; let go to release and fly
      if (!I.down.traverse) this.endSwing(true);
    } else if (this.grounded) {
      if (this.dodgeT <= 0 && this.lungeT <= 0) { const W = G.weapons, cw = W.current, sp = (I.down.sprint && !(cw && W.aimK > 0.5) ? 13 : 7.5) * (this.swims ? 0.45 : 1) * (this.hero.speed || 1) * (1 + 0.06 * (G.progress ? G.progress.perk('swing') : 0)) * (cw && cw.heavy && W.firedT < 0.5 ? cw.heavy : 1) * (cw && W.aimK > 0.5 ? 0.6 : 1), k = 1 - Math.exp(-(wl > 0.05 ? 11 : 14) * dt); v.x += (wish.x * sp * wl - v.x) * k; v.z += (wish.z * sp * wl - v.z) * k; }
    } else if (wl > 0.05 && this.dodgeT <= 0) {
      const along = v.x * wish.x + v.z * wish.z; if (along < 15) v.addScaledVector(wish, 26 * dt);
    }
    // wall running and climbing
    A.wall = 0;
    if (this.wall && !this.grounded && !this.swing && !this.zip && !took && !this.dead) {
      const n = this.wall, into = -(wish.x * n.x + wish.z * n.z);
      const top = n.box ? n.box.maxy : 1e9, nearTop = p.y > top - 2.2;
      // reaching the top of a climb: haul yourself over the ledge onto the roof
      if (into > 0.55 && nearTop && wl > 0.2) { v.y = Math.max(v.y, 7.5); v.x = -n.x * 5; v.z = -n.z * 5; this.mantleT = 0.35; }
      else if (wl > 0.2 && (into > 0.55 || (this.wallT < 2.6 && p.y < top - 1.4))) {
        this.wallT += dt; this.jumps = 1;
        if (into > 0.55) { v.y = damp(v.y, 11, 8, dt); v.x = -n.x * 2; v.z = -n.z * 2; gravity = 0; this.climbed = true; A.climb = true; A.vy = v.y; this.yaw = Math.atan2(-n.x, -n.z); }
        else { const tx = wish.x + n.x * into, tz = wish.z + n.z * into, tl = Math.hypot(tx, tz) || 1; v.x = tx / tl * 14 - n.x * 2; v.z = tz / tl * 14 - n.z * 2; v.y = Math.max(v.y, 2.2 - this.wallT * 2); gravity = 6; A.wall = (tx * n.z - tz * n.x) > 0 ? 1 : -1; A.wallRun = true; this.yaw = Math.atan2(tx, tz); }
        if (Math.random() < dt * 16) G.vfx.emit('dust', _c.copy(p).setY(p.y + 0.1), { n: 1, speed: 0.6, life: 0.7, size: 0.35 });
        if (I.hit.jump) { v.x = n.x * 10 + wish.x * 5; v.z = n.z * 10 + wish.z * 5; v.y = 13; this.wall = null; I.hit.jump = false; G.audio.jump(); }
      }
    } else if (this.climbed && !this.wall && !this.grounded && this.lastWall && wl > 0.2) { v.y = Math.max(v.y, 8); v.x -= this.lastWall.x * 5; v.z -= this.lastWall.z * 5; this.climbed = false; }   // vault over the ledge
    if (this.grounded) { this.wallT = 0; this.climbed = false; }
    // jumping
    this.coyote = this.grounded ? 0.12 : this.coyote - dt;
    if (I.hit.jump && !this.dead && !this.zip) {
      if (this.swing) { const d = this.swing.dir; this.endSwing(true); v.y = Math.max(v.y, 0) + 13; v.x += d.x * 6; v.z += d.z * 6; G.vfx.shock(_c.copy(p).setY(p.y + 0.9), { radius: 3, color: this.hero.rope, life: 0.3 }); G.vfx.emit('glow', _c, { n: 10, speed: 4, life: 0.4, size: 0.12, color: this.hero.rope }); }
      else if (this.coyote > 0) { v.y = 13.5 * (this.hero.jump || 1); this.jumps = 1; this.coyote = 0; this.grounded = false; G.audio.jump(); }
      else if (this.jumps < 2) { v.y = Math.max(v.y, 0) * 0.3 + 12.5; this.jumps = 2; G.vfx.shock(_c.copy(p).setY(p.y + 0.2), { radius: 2.2, color: this.hero.rope, life: 0.3, flat: true }); G.audio.jump(); if (wl > 0.1) { v.x += wish.x * 5; v.z += wish.z * 5; } }
    }
    if (!I.down.jump && v.y > 4 && !this.swing && !took && !this.zip && gravity > 10) v.y -= 22 * dt;
    this.gliding = false;
    if (this.hero.id === 'vesper' && I.down.jump && !this.grounded && !this.swing && !this.zip && v.y < -4 && this.jumps >= 1 && !this.wall) {
      this.gliding = true; v.y = damp(v.y, -4.5, 6, dt); gravity = 4; const f = wl > 0.1 ? wish : _c.set(v.x, 0, v.z).normalize(), hs = Math.hypot(v.x, v.z), tgt = Math.max(hs, 22);
      v.x = damp(v.x, f.x * tgt, 1.6, dt); v.z = damp(v.z, f.z * tgt, 1.6, dt); A.fly = true; if (Math.random() < dt * 14) { const sd = Math.random() < 0.5 ? 1 : -1; G.vfx.emit('glow', _c.set(p.x + Math.cos(this.yaw) * 0.8 * sd, p.y + 1.3, p.z - Math.sin(this.yaw) * 0.8 * sd), { n: 1, speed: 0.2, life: 0.5, size: 0.1, color: this.hero.rope }); }
    }
    if (this.chutePending) { this.chuteT -= dt; if (this.chuteT <= 0 && !grounded0(this)) this.openChute(); }
    if (this.chuteOn) {
      if (this.grounded || this.swing || this.zip || this.swims || (I.hit.jump && this.canopy.scale.x > 0.9)) this.removeChute();
      else { gravity = 0; v.y = damp(v.y, -5.5, 2.2, dt); const tx = wl > 0.1 ? wish.x * 12 : v.x * 0.98, tz = wl > 0.1 ? wish.z * 12 : v.z * 0.98; v.x = damp(v.x, tx, 1.3, dt); v.z = damp(v.z, tz, 1.3, dt); A.chute = true;
        const k = Math.min(1, this.canopy.scale.x + dt * 2.5); this.canopy.scale.set(k, k, k); this.canopy.position.copy(p); this.canopy.rotation.y = this.yaw; this.canopy.rotation.z = damp(this.canopy.rotation.z, -I.mx * 0.25, 3, dt); this.jumps = 2; } }
    v.y = Math.max(v.y - gravity * dt, -85);
    // integrate in small steps so fast movement cannot tunnel through walls
    const sp3 = v.length(), steps = Math.min(8, Math.ceil(sp3 * dt / 0.45)) || 1, h = dt / steps; let wall = null, grounded = false;
    for (let s = 0; s < steps; s++) {
      _w.px = p.x; _w.py = p.y; _w.pz = p.z;
      p.addScaledVector(v, h);
      if (this.swing) { const a = this.swing.anchor, d = _b.subVectors(p, a), L = d.length(); if (L > this.swing.len) { d.multiplyScalar(1 / L); p.copy(a).addScaledVector(d, this.swing.len); const vr = v.dot(d); if (vr > 0) v.addScaledVector(d, -vr); } }
      G.world.collide(p, 0.38, 1.8, v, out); if (out.wall) wall = out.wall; grounded = grounded || out.grounded;
      // safety net: never end a step inside a building
      if (G.world.insideAny(p)) { p.set(_w.px, _w.py, _w.pz); v.x *= -0.1; v.z *= -0.1; if (!wall) wall = { x: 0, z: 0, box: null }; }
    }
    // brushing a wall mid-swing slides along it on the same web; only pinned against one for a moment do you let go and cling
    if (this.swing) { this.swing.wallT = wall ? (this.swing.wallT || 0) + dt : Math.max(0, (this.swing.wallT || 0) - dt * 2); }
    if (this.swing && this.swing.wallT > 0.45 && Math.hypot(v.x, v.z) < 6) { this.endSwing(false); v.y = Math.max(v.y, 2.5); this.wallT = 0; }
    else if (this.swing && grounded && this.swing.age > 0.25) this.endSwing(false);
    if (this.zip && wall) { this.zip = null; this.rope.visible = false; }
    // water: swim at the surface (Rime freezes it instead)
    this.swims = false;
    if (out.ground < -0.5 && p.y <= (this.hero.freezesWater ? 0.02 : -0.75)) { if (this.hero.freezesWater) { p.y = 0.02; if (Math.hypot(v.x, v.z) > 1 && Math.random() < dt * 30) G.fx.burst(p, 0xbfeaff, 1, 0.5, 1.2, 2.2); } else { p.y = -0.75; this.swims = true; if (Math.random() < dt * 10) G.fx.burst(_c.copy(p).setY(0), 0xffffff, 2, 2, 0.5, 1, 5); } if (v.y < 0) v.y = 0; grounded = true; }
    if (grounded && !this.grounded && this.fallV < -24) { this.landT = 0.5; G.vfx.shock(_c.copy(p).setY(p.y + 0.1), { radius: 4, color: 0xdddddd, life: 0.35, flat: true }); G.vfx.emit('dust', _c, { n: 10, speed: 5, life: 1, size: 1, spread: 1 }); G.shake = Math.max(G.shake, 0.3); G.audio.land(); }
    this.landT = Math.max(0, (this.landT || 0) - dt); if (this.landT > 0) A.land = this.landT / 0.5;
    if (this.trick) { this.trick.t += dt / (this.trick.dur || 0.8); if (grounded || this.swing || this.zip || this.trick.t >= 1) this.trick = null; else { A.flip = Math.sin(this.trick.t * Math.PI); A.trick = this.trick.kind; } }
    if (!grounded && !this.swing && !this.zip && !this.trick && !this.gliding && !took && v.y < -11) A.dive = clamp((-v.y - 11) / 14, 0, 1);
    this.fallV = v.y; this.grounded = grounded; if (grounded) this.jumps = 0; if (wall) this.lastWall = wall; this.wall = wall;
    this.speed = Math.hypot(v.x, v.z);
    // facing and animation
    const Wp = G.weapons, armed = Wp.current && (Wp.aimK > 0.2 || Wp.firedT < 0.8 || I.down.attack);
    if (!this.dead && !A.wall && !A.climb) { if (took && this.override && this.override.yaw !== undefined) this.yaw = this.override.yaw; else if (armed && !this.swing) this.yaw += angDiff(this.yaw, this.camYaw + Math.PI) * Math.min(1, 20 * dt); else if (this.speed > 1.5 && !this.pending && this.attackT < 0.1) this.yaw += angDiff(this.yaw, Math.atan2(v.x, v.z)) * Math.min(1, 14 * dt); }
    this.mantleT = Math.max(0, (this.mantleT || 0) - dt); if (this.mantleT > 0 && !grounded) A.mantle = this.mantleT / 0.35;
    A.speed = grounded ? this.speed : A.wallRun ? 12 : 0; A.air = !grounded && !A.climb && !A.wallRun && !A.mantle && !A.chute; A.vy = A.climb ? A.vy : v.y; A.down = this.dead; if (took && this.override) Object.assign(A, this.override.anim);
    if (armed && !A.swing && !this.dead) { A.aim = true; A.aim2 = !Wp.current.one; A.aimPitch = this.camPitch; }
    // motion-captured moves layered on top: throws, hard landings, ledge climb-ups and a bored idle
    { const C = this.clipS || (this.clipS = { name: '', t: 0, w: 0 }); C.w = 0; C.loop = false; C.mirror = false;
      const still = grounded && this.speed < 0.25 && !armed && !this.punch && !this.dead && !this.swims && !took; this.stillT = still ? (this.stillT || 0) + dt : 0;
      if (this.throwT > 0) { const u = (this.throwT += dt); if (u > 0.74) this.throwT = 0; else { C.name = 'throw'; C.t = 0.2 + u * 1.3; C.w = Math.min(1, u / 0.05, (0.74 - u) / 0.22); } }
      else if (A.mantle) { C.name = 'climbUp'; C.t = (1 - A.mantle) * 0.6; C.w = 1; }
      else if (this.landT > 0 && !this.dead) { C.name = 'land'; C.t = 0.04 + (1 - this.landT / 0.5) * 0.62; C.w = Math.min(1, this.landT / 0.12); }
      else if (this.stillT > 7) { C.name = this.idleClip || (this.idleClip = ['fold', 'phone', 'yes'][Math.random() * 3 | 0]); C.t = this.stillT - 7; C.loop = true; C.w = Math.min(1, (this.stillT - 7) / 0.8); }
      if (!still) this.idleClip = null;
      A.clip = C.w > 0 ? C : false; }
    const r = this.rig; r.root.position.copy(p); r.root.rotation.y = this.yaw; if (this.swims) r.root.position.y -= 0.35;
    r.root.rotation.z = damp(r.root.rotation.z, this.swing ? clamp(-(v.x * Math.cos(this.yaw) - v.z * Math.sin(this.yaw)) * 0.02, -0.5, 0.5) : 0, 8, dt);
    animateRig(r, A, dt);
    this.drawWeb(dt, r, A);
    G.audio.wind(v.length(), grounded);
  }
  // the web strand from the hand to the anchor: it shoots out, then hangs taut (or sags when slack); the hero hangs
  // from it - body leaning along the line, the holding arm reaching straight up the web
  drawWeb(dt, r, A) {
    const to = this.rope.visible ? (this.swing ? this.swing.anchor : this.zip ? this.zip.to : null) : null;
    const hanging = !!(to && this.swing), p = this.pos;
    // body lean toward the anchor (pitch and roll in the hero's own frame), smoothed
    let lx = 0, lz = 0;
    if (hanging) { const u = _a.subVectors(to, p).normalize(), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), uf = u.x * sy + u.z * cy, ux = u.x * cy - u.z * sy; lx = clamp(Math.atan2(uf, Math.max(0.2, u.y)) * 0.85, -1.1, 1.1); lz = clamp(-Math.atan2(ux, Math.max(0.2, u.y)) * 0.8, -1, 1); }
    if (!hanging && A.dive) lx = A.dive * 1.15;
    this.lean.x = damp(this.lean.x, lx, 10, dt); this.lean.y = damp(this.lean.y, lz, 10, dt);
    if (hanging || Math.abs(this.lean.x) + Math.abs(this.lean.y) > 0.01) { r.root.rotation.x = this.lean.x; r.root.rotation.z = this.lean.y; }
    if (this.trick) { const t = this.trick.t, e = t * t * (3 - 2 * t), th = e * Math.PI * 2, hip = 0.95, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      if (this.trick.kind === 'spread') { r.root.rotation.y = this.yaw + th * 0.5; }
      else if (this.trick.kind === 'double') { r.root.rotation.y = this.yaw + th * 2; r.root.rotation.x = Math.sin(e * Math.PI) * 0.5; }
      else if (this.trick.kind === 'back') { r.root.rotation.x = -th; r.root.position.x += fx * hip * Math.sin(th); r.root.position.z += fz * hip * Math.sin(th); r.root.position.y += hip * (1 - Math.cos(th)); }
      else if (this.trick.kind === 'twist') r.root.rotation.y = this.yaw + th;
      else if (this.trick.kind === 'side') { r.root.rotation.z = th; r.root.position.x += Math.cos(this.yaw) * hip * Math.sin(th); r.root.position.z -= Math.sin(this.yaw) * hip * Math.sin(th); r.root.position.y += hip * (1 - Math.cos(th)); }
      else { r.root.rotation.x = th; r.root.position.x -= fx * hip * Math.sin(th); r.root.position.z -= fz * hip * Math.sin(th); r.root.position.y += hip * (1 - Math.cos(th)); } }
    if (!to) { this.web.visible = this.webHalo.visible = false; return; }
    const arm = this.hand > 0 ? r.armR : r.armL, fore = this.hand > 0 ? r.foreR : r.foreL;
    r.root.updateMatrixWorld(true);
    // aim the holding arm straight at the anchor: rotate the arm so its hanging axis (-y) points along the web
    const par = arm.parent, q = new THREE.Quaternion(); par.getWorldQuaternion(q); const dirL = _b.subVectors(to, arm.getWorldPosition(_c)).normalize().applyQuaternion(q.invert());
    arm.quaternion.setFromUnitVectors(_d.set(0, -1, 0), dirL); fore.rotation.set(-0.08, 0, 0); arm.updateMatrixWorld(true);
    const hand = fore.localToWorld(_c.set(0, -0.3, 0));
    this.webShoot = Math.min(1, this.webShoot + dt / Math.max(0.06, hand.distanceTo(to) / 450));
    const k = this.webShoot, end = _d.lerpVectors(hand, to, k), L = hand.distanceTo(end), slack = this.swing ? clamp(this.swing.len - p.distanceTo(to), 0, 4) : 0;
    for (let i = 0; i < 16; i++) { const f = i / 15, pt = this.ropePts[i].lerpVectors(hand, end, f); pt.y -= Math.sin(f * Math.PI) * ((1 - k) * L * 0.04 + slack * 0.35); }
    // a slight wobble travels down the strand just after it attaches
    if (k >= 1 && this.swing && this.swing.age < 0.4) { const w = (0.4 - this.swing.age) * 0.5; for (let i = 1; i < 15; i++) { const f = i / 15; this.ropePts[i].x += Math.sin(f * 20 - this.swing.age * 40) * w * Math.sin(f * Math.PI); } }
    this.web.visible = this.webHalo.visible = true; this.web.setPoints(this.ropePts, 0.06); this.webHalo.setPoints(this.ropePts, 0.18); this.webHalo.alpha(0.4);
    // speed: wind-blown motes streaming past while swinging fast
    const sp = this.vel.length(); if (sp > 22 && Math.random() < dt * (sp - 18) * 1.5) { const f = _a.copy(this.vel).normalize(); G.vfx.emit('glow', _b.copy(p).addScaledVector(f, 8 + Math.random() * 6).add(_c.set((Math.random() - 0.5) * 8, Math.random() * 4 - 1, (Math.random() - 0.5) * 8)), { n: 1, speed: 0, life: 0.35, size: 0.05, color: 0xffffff, dir: _c.copy(f).multiplyScalar(-sp * 0.6) }); }
  }
  // first person from the pilot's seat: the view follows the aircraft, the mouse / right side looks around the canopy
  cockpitCam(dt) {
    const c = this.craft, cam = G.camera, T = c.T, I = G.input; this.cockYaw = clamp((this.cockYaw || 0) - I.lookX, -2.4, 2.4); this.cockPitch = clamp((this.cockPitch || 0) + I.lookY, -1, 1);
    c.root.updateMatrixWorld(true); cam.position.copy(_a.set(...T.eye)).applyMatrix4(c.root.matrixWorld);
    cam.up.set(0, 1, 0); c.root.getWorldQuaternion(cam.quaternion); cam.quaternion.multiply(_q.setFromEuler(_e.set(-this.cockPitch, Math.PI + this.cockYaw, 0, 'YXZ')));
    if (T.heli) { cam.quaternion.multiply(_q.setFromEuler(_e.set(c.pitch * 0.5, 0, 0))); }
    G.shake = Math.max(0, (G.shake || 0) - dt * 2.2); if (G.shake > 0) cam.position.add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(G.shake * 0.15));
    const fov = clamp(70 + c.speed * 0.06 + (c.boosting ? 8 : 0), 70, 92); this.fov = damp(this.fov, fov, 4, dt); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  // chase camera for planes: sits behind and above along the plane's own axes, so it follows through loops and rolls
  planeCam(dt) {
    const c = this.craft, cam = G.camera, fw = _b.set(0, 0, 1).applyQuaternion(c.root.quaternion), up = _c.set(0, 1, 0).applyQuaternion(c.root.quaternion), dist = c.T.cam + Math.min(8, c.speed * 0.04);
    const want = _a.copy(c.pos).addScaledVector(fw, -dist).addScaledVector(up, dist * 0.24);
    if (!this.acam) { this.acam = want.clone(); this.aup = up.clone(); }
    this.acam.lerp(want, 1 - Math.exp(-6 * dt)); this.aup.lerp(up, 1 - Math.exp(-4 * dt)).normalize();
    const g = G.world.groundAt(this.acam.x, this.acam.z) + 1.5; if (this.acam.y < g) this.acam.y = g;
    cam.position.copy(this.acam); cam.up.copy(this.aup); cam.lookAt(_d.copy(c.pos).addScaledVector(fw, 30));
    G.shake = Math.max(0, (G.shake || 0) - dt * 2.2); if (G.shake > 0) cam.position.add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(G.shake * 0.7));
    this.camYaw = c.yaw + Math.PI; this.camPitch = 0.15;
    const fov = clamp(64 + c.speed * 0.08 + (c.boosting ? 10 : 0), 64, 96); this.fov = damp(this.fov, fov, 4, dt); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  fpsCam(dt, w) {
    const cam = G.camera, W = G.weapons, cp = Math.cos(this.camPitch), fwd = _b.set(-Math.sin(this.camYaw) * cp, -Math.sin(this.camPitch), -Math.cos(this.camYaw) * cp);
    const eye = _a.copy(this.pos).setY(this.pos.y + 1.62 * (this.rig.root.scale.x || 1) - (this.landT > 0 ? 0.3 : 0)); eye.x += fwd.x * 0.2; eye.z += fwd.z * 0.2;
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(_c.copy(eye).add(fwd)); this.camT.copy(this.pos).setY(this.pos.y + 1.6); this.camDist = 0.7;
    // scope sway: a slow figure of eight, much steadier while holding your breath, worse on the move
    if (w.zoom) { const t = G.realTime || 0, mv = Math.min(1, this.speed / 4), amp = (W.steady ? 0.00012 : 0.0009) * (1 + mv * 3) * (8 / (W.zoomLvl || 8)) ** 0.3;
      cam.rotateY(Math.sin(t * 0.7) * amp); cam.rotateX(Math.sin(t * 1.4) * amp * 0.6); }
    G.shake = Math.max(0, (G.shake || 0) - dt * 3); if (G.shake > 0) cam.rotateX(-G.shake * 0.04 * Math.random());
    W.fovKick = Math.max(0, (W.fovKick || 0) - dt * 6);
    const fov = (w.zoom ? 62 / (W.zoomLvl || w.zoom) : 50) * (1 + (W.fovKick || 0) * 0.08); this.fov = damp(this.fov, fov, 18, dt); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  // follow the round downrange in slow motion, then watch it land
  bulletCam(dt, bc) {
    const cam = G.camera; this.rig.root.visible = true; this.fps = false; cam.up.set(0, 1, 0);
    if (bc.phase === 'fly') { const B = bc.B, side = _a.set(B.dir.z, 0, -B.dir.x).normalize(); cam.position.copy(B.pos).addScaledVector(B.dir, -1.0).addScaledVector(side, 1.15).add(_b.set(0, 0.22, 0)); cam.lookAt(_c.copy(B.pos).addScaledVector(B.dir, 0.9)); }
    else { // after the hit: drift from the bullet's last view into a slow, low orbit that follows the falling body
      const n = bc.target, c = _c.copy(n.pos).setY(n.pos.y + 0.8), k = Math.min(1, bc.age / 0.45), e = k * k * (3 - 2 * k);
      if (bc.a0 === undefined) { bc.a0 = Math.atan2(bc.from.x - c.x, bc.from.z - c.z); }
      const a = bc.a0 + bc.age * 0.55, want = _a.set(c.x + Math.sin(a) * 3.2, c.y + 0.6, c.z + Math.cos(a) * 3.2);
      cam.position.lerpVectors(bc.from, want, e); cam.lookAt(c); }
    const bf = bc.phase === 'fly' ? 42 : 48; if (Math.abs(cam.fov - bf) > 0.05) { cam.fov = bf; this.fov = bf; cam.updateProjectionMatrix(); }
  }
  updateCamera(dt) {
    if (G.debugCam) { const c = G.debugCam; G.camera.position.set(c[0], c[1], c[2]); G.camera.lookAt(c[3], c[4], c[5]); return; }
    const cam = G.camera, air = this.mode === 'air', car = this.mode === 'car' || air, sp = this.vel.length(), W = G.weapons, w = this.mode === 'foot' && W && W.current, aim = w ? W.aimK : 0;
    // recoil kicks the view up, then settles
    if (this.recoil) { this.camPitch = clamp(this.camPitch - this.recoil * 0.6, -1.25, 1.35); this.recoil = 0; }
    // swinging or running fast with no camera input: swing the camera round behind your direction of travel
    if (!car && this.lookIdle > 0.6 && Math.hypot(this.vel.x, this.vel.z) > 12 && !aim) { const h = Math.atan2(this.vel.x, this.vel.z) + Math.PI; this.camYaw += angDiff(this.camYaw, h) * Math.min(1, 2.2 * dt); this.camPitch = damp(this.camPitch, 0.18, 1.5, dt); }
    _a.copy(this.pos).setY(this.pos.y + (car ? (this.car && this.car.m.tank ? 3.4 : this.car && this.car.spec.bus ? 3 : 1.5) : 1.6)); this.camT.lerp(_a, 1 - Math.exp(-(car ? 14 : 22) * dt)); if (this.camT.distanceTo(_a) > 12) this.camT.copy(_a);
    const cp = Math.cos(this.camPitch), dir = _b.set(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    // bullet camera on a sniper kill
    if (W && W.bcam && W.bcam.phase !== 'pre') return this.bulletCam(dt, W.bcam);
    // aiming a gun: true first person from your eyes; your hero and the gun are hidden, so nothing blocks the view
    const fps = !!w && aim > 0.55 && !this.dead && this.mode === 'foot'; this.fps = fps;
    if (this.mode === 'foot') this.rig.root.visible = !fps;
    if (fps) return this.fpsCam(dt, w);
    // armed: look past the right shoulder so the crosshair is clear of your hero
    this.shoulder = damp(this.shoulder || 0, w && !car ? 0.75 : 0, 8, dt);
    const right = _d.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)), pivot = _c.copy(this.camT).addScaledVector(right, this.shoulder);
    if (air && this.cockpit && this.craft && !this.craft.dead) return this.cockpitCam(dt);
    if (this.craft) this.craft.root.visible = true;
    if (air && this.craft && !this.craft.T.heli && this.lookIdle > 0.8 && !this.craft.dead) return this.planeCam(dt);
    cam.up.set(0, 1, 0); this.acam = null;
    let dist = air ? (this.craft ? this.craft.T.cam : 17) + Math.min(10, sp * 0.06) : car ? (this.car && this.car.spec.len > 7 ? 6 + this.car.spec.len * 0.85 : 8.2) + Math.min(5, sp * 0.07) : lerp(5 + Math.min(5, sp * 0.07), w && w.zoom ? 0.6 : 2.4, aim);
    const r0 = pivot.clone(); G.world.raycast(r0, dir, dist + 0.4, hit); if (hit.hit) dist = Math.max(0.7, hit.t - 0.4);
    this.camDist = damp(this.camDist || dist, dist, dist < (this.camDist || 99) ? 30 : 6, dt);
    cam.position.copy(r0).addScaledVector(dir, this.camDist);
    const g = G.world.groundAt(cam.position.x, cam.position.z) + 0.35; if (cam.position.y < g) cam.position.y = g; if (cam.position.y < 0.3) cam.position.y = 0.3;
    G.shake = Math.max(0, (G.shake || 0) - dt * 2.2); if (G.shake > 0) cam.position.add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(G.shake * 0.7));
    if (this.shoulder > 0.05) cam.lookAt(_a.copy(r0).addScaledVector(dir, -30)); else cam.lookAt(_a.copy(this.camT).setY(this.camT.y + 0.35));
    const fov = lerp(clamp(62 + sp * 0.5, 62, 96), w && w.zoom ? w.zoom : 48, aim); this.fov = damp(this.fov, fov, aim > 0.5 ? 14 : 4, dt); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
export { setRigOpacity };
