// Driving a tank: the turret slews on its own ring to wherever you look while the hull goes where you steer.
// FIRE shoots the 120 mm main gun (one shell every 3.2 s, out of the muzzle along the barrel) and
// ATK / V the coaxial machine gun. Your hand weapon stays holstered while you are inside.
import * as THREE from 'three';
import { G, clamp, angDiff } from './util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const SHELL = { kind: 'rocket', speed: 170, blast: 9, dmg: 230, shell: true, tank: true }, COAX = { id: 'coax', dmg: 17, knock: 2 };
let hud = null;
function hudEl() {
  if (hud) return hud; hud = document.createElement('div'); hud.id = 'tankHud';
  hud.style.cssText = 'position:fixed;left:50%;bottom:calc(64px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:7px 14px;border-radius:10px;background:rgba(10,14,12,.62);border:1px solid rgba(160,200,140,.35);color:#d8f0c8;font:700 12px ui-monospace,monospace;letter-spacing:.04em;pointer-events:none;z-index:30;display:none;white-space:nowrap;backdrop-filter:blur(4px)';
  document.body.appendChild(hud); return hud;
}
export function tankEnter(c) {
  if (c.shells === undefined) { c.shells = 40; c.coax = 600; } c.gunT = 0; c.coaxT = 0;
  G.ui.toast('Main battle tank', G.ui.touch ? 'FIRE: 120mm cannon · ATK: machine gun · turret follows your view' : 'Click: 120mm cannon · V: machine gun · turret follows your view');
}
export function tankExit() { if (hud) hud.style.display = 'none'; }
// where the crosshair is pointing in the world
function aimPoint(out) { const cam = G.camera; cam.getWorldDirection(_d); const h = G.weapons.trace(cam.position, _d, 900); return out.copy(h.type === 'none' ? _a.copy(cam.position).addScaledVector(_d, 900) : h.p); }
export function tankUpdate(c, dt, I) {
  const m = c.m, t = m.turret, gun = m.gun, P = G.player;
  if (c.dead) { tankExit(); return; }
  // turret yaw (relative to the hull) and gun elevation to put the barrel on the crosshair
  // worked out in the hull's own frame, so the aim holds on slopes and while the hull pitches over bumps
  const aim = aimPoint(_b); m.root.updateMatrixWorld(true);
  const lp = t.parent.worldToLocal(_c.copy(aim)), want = Math.atan2(lp.x - t.position.x, lp.z - t.position.z);
  const da = angDiff(t.rotation.y, want); t.rotation.y += clamp(da, -2.4 * dt, 2.4 * dt); t.updateMatrixWorld(true);
  const gp = t.worldToLocal(_c.copy(aim)).sub(gun.position), elev = Math.atan2(gp.y, Math.max(4, Math.hypot(gp.x, gp.z)));
  gun.rotation.x += (clamp(-elev, -0.35, 0.16) - gun.rotation.x) * Math.min(1, 10 * dt);
  c.gunT -= dt; c.coaxT -= dt;
  gun.updateMatrixWorld(true); const muzzle = gun.localToWorld(_a.set(0, 0, 5.6)).clone(), dir = gun.localToWorld(_d.set(0, 0, 6.6)).sub(muzzle).normalize().clone();
  const W = G.weapons;
  if (I.down.attack && c.gunT <= 0 && c.shells > 0) {
    c.gunT = 3.2; c.shells--; const s = W.rocketMesh(true); s.scale.set(1.4, 1.4, 0.8); s.position.copy(muzzle); s.lookAt(_c.copy(muzzle).add(dir)); G.scene.add(s);
    W.projectiles.push({ w: SHELL, m: s, vel: dir.clone().multiplyScalar(SHELL.speed), life: 5, bounces: 0, age: 0.3, prev: muzzle.clone() });
    // muzzle blast: a fireball, a ring of dust off the ground, the hull rocking back, a big thump
    G.vfx.emit('fire', muzzle, { n: 14, speed: 6, life: 0.22, size: 1.6, dir: _c.copy(dir).multiplyScalar(10) }); G.vfx.emit('smoke', muzzle, { n: 14, speed: 3, life: 3, size: 1.8, dir: _c.copy(dir).multiplyScalar(4) });
    G.vfx.shock(muzzle, { radius: 3.5, color: 0xffd8a0, life: 0.3 }); G.fx.flash(muzzle, 0xffb060, 160, 0.15); G.shake = Math.max(G.shake, 0.55); G.audio.boom && G.audio.boom(muzzle, 0.8); G.audio.gun && G.audio.gun('rocket', c.pos);
    G.vfx.emit('dust', _c.set(c.pos.x, G.world.groundAt(c.pos.x, c.pos.z) + 0.3, c.pos.z), { n: 16, speed: 6, life: 1.2, size: 1.6 }); c.vel.addScaledVector(_c.set(dir.x, 0, dir.z).normalize(), -1.2); m.tilt.rotation.x -= 0.05;
    G.ents.panic(c.pos, 80); if (G.ents.nearest(c.pos, 80, n => n.kind === 'cop')) G.wanted.crime(1);
  }
  if (I.down.melee && c.coaxT <= 0 && c.coax > 0) {
    c.coaxT = 0.09; c.coax--; const o = _c.copy(muzzle).addScaledVector(dir, -4.4).add(_b.set(Math.cos(c.yaw + t.rotation.y) * 0.45, 0.1, -Math.sin(c.yaw + t.rotation.y) * 0.45)).clone();
    const d = dir.clone(); d.x += (Math.random() - 0.5) * 0.02; d.y += (Math.random() - 0.5) * 0.02; d.z += (Math.random() - 0.5) * 0.02; d.normalize();
    const h = W.trace(o, d, 300); W.impact(COAX, h, d, o, true); G.vfx.tracer(o, h.p, 0xffd080, 0.05); G.fx.flash(o, 0xffc070, 12, 0.03); G.audio.gun && G.audio.gun('rifle', c.pos);
    if (Math.random() < 0.1) { G.ents.panic(c.pos, 50); if (G.ents.nearest(c.pos, 60, n => n.kind === 'cop')) G.wanted.crime(0.08); }
  }
  const el = hudEl(); el.style.display = 'block';
  const ready = c.gunT <= 0 ? '<span style="color:#9cff7a">READY</span>' : `<span style="color:#ffcc66">LOADING ${'▮'.repeat(Math.round((1 - c.gunT / 3.2) * 8))}${'▯'.repeat(8 - Math.round((1 - c.gunT / 3.2) * 8))}</span>`;
  el.innerHTML = `120mm ${ready} · ${c.shells} shells &nbsp;|&nbsp; MG ${c.coax} &nbsp;|&nbsp; HULL ${Math.max(0, Math.round(c.hp / (c.maxHp || 700) * 100))}%`;
}
