// Guns and launchers. Pick any five for your arsenal; fire from the hip or aim over the shoulder.
// Hitscan weapons trace from the camera through the crosshair (so what you aim at is what you hit),
// then draw the tracer from the muzzle. Projectiles fly, bounce, home and explode for real.
import * as THREE from 'three';
import { G, clamp, lerp, damp, angDiff } from './util.js';
import { Geo } from './geo.js';

const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), hitW = {};
// stats: dmg per hit, rate per second, mag, reload s, spread (hip, aimed) radians, range m
export const WEAPONS = [
  { id: 'pistol', name: 'Pistol', kind: 'hit', auto: false, dmg: 26, rate: 5, mag: 15, reload: 1.1, spread: [0.022, 0.006], range: 160, recoil: 0.018, knock: 1.5, one: true, sound: 'pistol', blurb: 'Accurate, quick to draw.' },
  { id: 'smg', name: 'SMG', kind: 'hit', auto: true, dmg: 12, rate: 15, mag: 40, reload: 1.5, spread: [0.04, 0.02], range: 120, recoil: 0.008, knock: 0.8, one: true, sound: 'smg', blurb: 'Hoses close range. Works from a car.' },
  { id: 'rifle', name: 'Assault Rifle', kind: 'hit', auto: true, dmg: 21, rate: 10, mag: 30, reload: 1.9, spread: [0.03, 0.007], range: 220, recoil: 0.013, knock: 1.5, sound: 'rifle', blurb: 'All-rounder with real reach.' },
  { id: 'shotgun', name: 'Pump Shotgun', kind: 'hit', auto: false, dmg: 14, pellets: 9, rate: 1.3, mag: 8, reload: 2.6, spread: [0.075, 0.06], range: 55, recoil: 0.06, knock: 9, sound: 'shotgun', blurb: 'Clears a room. Sends people flying.' },
  { id: 'minigun', name: 'Minigun', kind: 'hit', auto: true, dmg: 14, rate: 28, mag: 400, reload: 4, spread: [0.045, 0.03], range: 180, recoil: 0.004, knock: 2.5, spin: 0.55, heavy: 0.62, sound: 'minigun', blurb: 'Spins up, then shreds cars.' },
  { id: 'sniper', price: 4000, name: 'Sniper Rifle', kind: 'hit', auto: false, dmg: 160, rate: 0.9, mag: 5, reload: 2.6, spread: [0.06, 0.0004], range: 1100, recoil: 0.09, knock: 7, pierce: 1, zoom: 8, zooms: [4, 8, 14], ballistic: 880, sound: 'sniper', blurb: 'Aim to scope in. Pierces three targets.' },
  { id: 'rocket', name: 'Rocket Launcher', kind: 'rocket', auto: false, dmg: 170, rate: 1.1, mag: 3, reload: 2.2, spread: [0.01, 0.002], speed: 75, blast: 9, recoil: 0.08, sound: 'rocket', blurb: 'One rocket, one very bad day.' },
  { id: 'swarm', price: 9000, name: 'Swarm Launcher', kind: 'swarm', auto: false, dmg: 95, rate: 0.9, mag: 3, reload: 2.6, spread: [0.2, 0.15], speed: 55, blast: 6, recoil: 0.05, sound: 'rocket', blurb: 'Four homing missiles lock onto cars, enemies and the helicopter.' },
  { id: 'grenade', price: 5000, name: 'Grenade Launcher', kind: 'grenade', auto: false, dmg: 130, rate: 1.8, mag: 6, reload: 2.8, spread: [0.02, 0.01], speed: 34, blast: 7.5, recoil: 0.05, sound: 'thump', blurb: 'Bouncing grenades. Bank them round corners.' },
  { id: 'rail', price: 15000, name: 'Railgun', kind: 'rail', auto: false, dmg: 240, rate: 0.7, mag: 4, reload: 2.4, spread: [0.004, 0.0005], range: 500, recoil: 0.12, charge: 0.45, knock: 14, sound: 'rail', blurb: 'Charges, then punches a line through everything.' },
  { id: 'flame', price: 6000, name: 'Flamethrower', kind: 'flame', auto: true, dmg: 42, rate: 30, mag: 250, reload: 3.2, spread: [0.12, 0.1], range: 15, recoil: 0, sound: 'flame', blurb: 'Sets people and cars alight.' },
  { id: 'arc', price: 8000, name: 'Arc Caster', kind: 'arc', auto: false, dmg: 55, rate: 3, mag: 12, reload: 2.2, spread: [0.03, 0.01], range: 45, recoil: 0.02, chain: 5, sound: 'arc', blurb: 'Lightning that jumps between enemies.' },
];
export const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
WEAPONS.push(
  { id: 'harpoon', price: 7000, name: 'Harpoon Gun', kind: 'hit', pull: true, auto: false, dmg: 45, rate: 1.4, mag: 4, reload: 1.8, spread: [0.01, 0.003], range: 70, recoil: 0.04, knock: 0, sound: 'shotgun', blurb: 'Spears a target and reels it in to you.' },
  { id: 'freeze', price: 10000, name: 'Cryo Blaster', kind: 'hit', freeze: 5, auto: true, dmg: 9, rate: 8, mag: 40, reload: 2, spread: [0.03, 0.01], range: 60, recoil: 0.005, knock: 0, sound: 'arc', blurb: 'Freezes people and cars solid. Shatter them after.' },
  { id: 'vortex', price: 18000, name: 'Singularity Cannon', kind: 'grenade', vortex: true, auto: false, dmg: 220, rate: 0.6, mag: 2, reload: 3.2, spread: [0.02, 0.01], speed: 30, blast: 10, recoil: 0.08, sound: 'thump', blurb: 'Opens a black hole that sucks in people, cars and street furniture, crushes them, then collapses in a huge blast.' },
  { id: 'smart', price: 6500, name: 'Smart Pistol', kind: 'hit', seek: true, auto: false, dmg: 34, rate: 6, mag: 18, reload: 1.2, spread: [0.01, 0.004], range: 130, recoil: 0.012, knock: 2, sound: 'pistol', blurb: 'Every round curves onto the nearest enemy near your crosshair. Headshots, automatically.' },
  { id: 'lift', price: 8500, name: 'Gravity Lifter', kind: 'hit', lift: true, auto: false, dmg: 18, rate: 2.2, mag: 8, reload: 1.8, spread: [0.012, 0.003], range: 140, recoil: 0.03, knock: 0, sound: 'arc', blurb: 'Switches gravity off for whatever it hits: people and cars float sky-high, then come crashing down.' },
  { id: 'shock', price: 9500, name: 'Concussion Cannon', kind: 'wave', auto: false, dmg: 55, rate: 1.1, mag: 6, reload: 2.4, spread: [0, 0], range: 34, recoil: 0.11, knock: 20, sound: 'shotgun', blurb: 'A cone of force that bowls over crowds, flips cars and clears a street in one blast.' },
  { id: 'cluster', price: 11000, name: 'Cluster Mortar', kind: 'grenade', cluster: 9, auto: false, dmg: 95, rate: 0.8, mag: 3, reload: 2.8, spread: [0.02, 0.01], speed: 36, blast: 6, recoil: 0.07, sound: 'thump', blurb: 'The shell bursts over the target into nine bomblets that carpet the whole area.' },
  { id: 'sentry', price: 12000, name: 'Sentry Turret', kind: 'deploy', auto: false, dmg: 16, rate: 1.2, mag: 2, reload: 3, spread: [0, 0], range: 30, recoil: 0.02, knock: 1.5, sound: 'thump', blurb: 'Deploys an auto-turret that guns down cops, gangs and helicopters for 30 seconds. Up to three at once.' },
  { id: 'tornado', price: 16000, name: 'Storm Cannon', kind: 'grenade', storm: true, auto: false, dmg: 0, rate: 0.5, mag: 1, reload: 4, spread: [0.02, 0.01], speed: 32, blast: 4, recoil: 0.1, sound: 'thump', blurb: 'Fires a weather bomb that spins up a tornado. It tears down the street, lifting cars and people into the sky.' },
  { id: 'bomber', price: 22000, name: 'Carpet Bomber', kind: 'beacon', carpet: true, auto: false, dmg: 240, rate: 0.25, mag: 1, reload: 8, spread: [0, 0], range: 500, recoil: 0.02, blast: 10, sound: 'rail', blurb: 'Mark a street: a jet screams in low along your line of sight and lays twelve bombs down it.' },
  { id: 'strike', price: 25000, name: 'Orbital Strike', kind: 'beacon', auto: false, dmg: 400, rate: 0.3, mag: 1, reload: 6, spread: [0, 0], range: 400, recoil: 0.02, blast: 14, sound: 'rail', blurb: 'Paint a target. Three seconds later the sky falls on it.' },
);
for (const w of WEAPONS) BY_ID[w.id] = w;
export const STARTER = ['pistol', 'smg', 'rifle', 'shotgun', 'rocket', 'minigun'];
export const DEFAULT_LOADOUT = ['pistol', 'rifle', 'shotgun', 'rocket', 'minigun'];

// ---------- models ----------
const gunMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.35, metalness: 0.8 }), gunMat2 = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.7, metalness: 0.1 }), gunMat3 = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.6, metalness: 0.3 });
const glowMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x6fd0ff, emissiveIntensity: 2.5 }), flameMat = new THREE.MeshStandardMaterial({ color: 0xff8a20, emissive: 0xff5a10, emissiveIntensity: 1.5 });
function part(g, m, x, y, z, rx = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; return o; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, l, s = 10) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);
// built pointing along +z, grip at the origin; muzzle position in userData
export function gunModel(id) {
  const g = new THREE.Group(); let muzzle = 0.3;
  const add = (...a) => g.add(part(...a));
  if (id === 'pistol') { add(box(0.035, 0.05, 0.2), gunMat, 0, 0.03, 0.06); add(box(0.032, 0.1, 0.045), gunMat2, 0, -0.03, 0, -0.2); muzzle = 0.17; }
  else if (id === 'smg') { add(box(0.05, 0.07, 0.34), gunMat, 0, 0.03, 0.08); add(box(0.035, 0.16, 0.04), gunMat, 0, -0.07, 0.06); add(cyl(0.015, 0.12), gunMat, 0, 0.04, 0.29); muzzle = 0.35; }
  else if (id === 'rifle') { add(box(0.05, 0.08, 0.5), gunMat, 0, 0.03, 0.12); add(box(0.04, 0.14, 0.05), gunMat, 0, -0.07, 0.17, 0.25); add(box(0.04, 0.09, 0.22), gunMat, 0, 0.0, -0.2); add(cyl(0.014, 0.22), gunMat, 0, 0.04, 0.47); add(box(0.03, 0.04, 0.12), gunMat, 0, 0.1, 0.1); muzzle = 0.58; }
  else if (id === 'shotgun') { add(cyl(0.022, 0.62), gunMat, 0, 0.05, 0.25); add(cyl(0.02, 0.3), gunMat2, 0, 0.0, 0.25); add(box(0.04, 0.09, 0.26), gunMat2, 0, -0.01, -0.16); muzzle = 0.56; }
  else if (id === 'minigun') { const sp = new THREE.Group(); sp.position.set(0, 0.04, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; sp.add(part(cyl(0.012, 0.7), gunMat, Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.35)); } g.add(sp); add(cyl(0.07, 0.25), gunMat, 0, 0.04, 0.0); add(box(0.14, 0.14, 0.2), gunMat3, 0.1, -0.05, -0.05); muzzle = 0.72; g.userData.spinner = sp; }
  else if (id === 'sniper') { add(box(0.045, 0.07, 0.6), gunMat2, 0, 0.02, 0.1); add(cyl(0.014, 0.55), gunMat, 0, 0.04, 0.6); add(cyl(0.025, 0.28), gunMat, 0, 0.11, 0.12); add(box(0.04, 0.08, 0.2), gunMat2, 0, -0.01, -0.28); muzzle = 0.88; }
  else if (id === 'rocket') {
    // shoulder-fired tube: flared ends, grip, sight, and a warhead peeking out of the front
    add(cyl(0.075, 1.0, 14), gunMat3, 0, 0, 0.12); add(new THREE.CylinderGeometry(0.1, 0.078, 0.14, 14).rotateX(Math.PI / 2), gunMat, 0, 0, 0.66); add(new THREE.CylinderGeometry(0.078, 0.11, 0.16, 14).rotateX(Math.PI / 2), gunMat, 0, 0, -0.42);
    for (const z of [-0.18, 0.38]) add(new THREE.TorusGeometry(0.078, 0.012, 6, 16), gunMat, 0, 0, z);
    add(box(0.04, 0.14, 0.05), gunMat, 0, -0.12, 0.08, 0.2); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.11, 0.34, 0.2); add(box(0.05, 0.07, 0.14), gunMat, 0.09, 0.07, 0.18); add(cyl(0.018, 0.1), glowMat, 0.09, 0.07, 0.26);
    add(new THREE.ConeGeometry(0.06, 0.16, 12).rotateX(Math.PI / 2), gunMat2, 0, 0, 0.78); muzzle = 0.74; g.userData.shoulder = true; g.userData.warhead = g.children[g.children.length - 1];
  }
  else if (id === 'swarm') {
    const pod = [[-0.055, 0.055], [0.055, 0.055], [-0.055, -0.055], [0.055, -0.055]]; add(box(0.24, 0.24, 0.9), gunMat, 0, 0, 0.1);
    for (const [x, y] of pod) { add(cyl(0.045, 0.06, 12), glowMat, x, y, 0.56); }
    add(box(0.04, 0.14, 0.05), gunMat, 0, -0.17, 0.1, 0.2); add(box(0.06, 0.06, 0.16), gunMat3, 0.15, 0.08, 0.2); muzzle = 0.6; g.userData.shoulder = true;
  }
  else if (id === 'grenade') { add(cyl(0.05, 0.36), gunMat, 0, 0.05, 0.15); add(cyl(0.065, 0.16), gunMat3, 0, 0.05, 0.0); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.04, 0.0); muzzle = 0.34; }
  else if (id === 'rail') { add(box(0.07, 0.09, 0.7), gunMat, 0, 0.04, 0.2); for (let i = 0; i < 4; i++) add(box(0.09, 0.02, 0.05), glowMat, 0, 0.09, 0.0 + i * 0.13); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.05, 0.0); muzzle = 0.56; g.userData.glow = true; }
  else if (id === 'flame') { add(cyl(0.035, 0.55), gunMat, 0, 0.03, 0.2); add(cyl(0.06, 0.3), flameMat, 0.09, -0.05, -0.05); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.05, 0.05); muzzle = 0.48; }
  else if (id === 'arc') { add(box(0.06, 0.08, 0.3), gunMat, 0, 0.03, 0.08); for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.045, 0.008, 6, 14), glowMat, 0, 0.03, 0.17 + i * 0.05); add(box(0.035, 0.12, 0.04), gunMat, 0, -0.05, 0.0); muzzle = 0.32; }
  else if (id === 'harpoon') { add(cyl(0.04, 0.6), gunMat, 0, 0.03, 0.15); add(cyl(0.012, 0.5), gunMat2, 0, 0.03, 0.55); add(new THREE.ConeGeometry(0.035, 0.12, 6).rotateX(Math.PI / 2), glowMat, 0, 0.03, 0.82); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.05, 0.0); muzzle = 0.85; }
  else if (id === 'freeze') { add(box(0.07, 0.09, 0.36), gunMat, 0, 0.03, 0.1); add(cyl(0.05, 0.12), glowMat, 0, 0.03, 0.32); add(new THREE.TorusGeometry(0.06, 0.012, 6, 14), glowMat, 0, 0.03, 0.24); add(cyl(0.045, 0.2), glowMat, 0.07, 0.07, -0.02); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.05, 0.0); muzzle = 0.4; }
  else if (id === 'vortex') { add(cyl(0.09, 0.6, 16), gunMat, 0, 0.02, 0.15); add(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x6a20c0, emissive: 0x9a40ff, emissiveIntensity: 2.5 }), 0, 0.02, 0.48); for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.1, 0.012, 6, 16), glowMat, 0, 0.02, 0.0 + i * 0.12); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.1, 0.0); muzzle = 0.55; }
  else if (id === 'strike') { add(box(0.06, 0.07, 0.3), gunMat, 0, 0.03, 0.08); add(cyl(0.025, 0.1), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 3 }), 0, 0.03, 0.27); add(box(0.08, 0.05, 0.08), gunMat3, 0, 0.1, 0.05); add(box(0.035, 0.12, 0.04), gunMat, 0, -0.05, 0.0); muzzle = 0.32; }
  else if (id === 'smart') { add(box(0.04, 0.055, 0.22), gunMat2, 0, 0.03, 0.06); add(box(0.034, 0.1, 0.045), gunMat, 0, -0.03, 0, -0.2); add(box(0.03, 0.03, 0.07), glowMat, 0, 0.075, 0.04); muzzle = 0.19; g.userData.glow = true; }
  else if (id === 'lift') { add(box(0.06, 0.08, 0.34), gunMat, 0, 0.03, 0.08); for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.05 - i * 0.008, 0.01, 6, 16), glowMat, 0, 0.03, 0.26 + i * 0.06); add(box(0.035, 0.12, 0.04), gunMat, 0, -0.05, 0.0); muzzle = 0.4; g.userData.glow = true; }
  else if (id === 'shock') { add(new THREE.CylinderGeometry(0.13, 0.06, 0.32, 16).rotateX(Math.PI / 2), gunMat, 0, 0.03, 0.38); add(box(0.08, 0.1, 0.36), gunMat2, 0, 0.03, 0.06); add(new THREE.TorusGeometry(0.12, 0.012, 6, 20), glowMat, 0, 0.03, 0.52); add(box(0.04, 0.13, 0.05), gunMat, 0, -0.06, 0.0); muzzle = 0.55; }
  else if (id === 'cluster') { add(cyl(0.07, 0.5, 14), gunMat3, 0, 0.05, 0.15); add(cyl(0.085, 0.12, 14), gunMat, 0, 0.05, 0.38); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.05, 0.0); add(box(0.04, 0.04, 0.16), gunMat2, 0, 0.13, 0.12); muzzle = 0.45; }
  else if (id === 'sentry') { add(box(0.14, 0.12, 0.22), gunMat3, 0, 0.0, 0.08); for (const x of [-0.04, 0.04]) add(cyl(0.012, 0.16), gunMat, x, 0.02, 0.24); add(new THREE.SphereGeometry(0.02, 8, 6), glowMat, 0, 0.07, 0.17); muzzle = 0.3; }
  else if (id === 'tornado') { add(cyl(0.085, 0.62, 16), gunMat, 0, 0.03, 0.18); for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.09, 0.012, 6, 18), new THREE.MeshStandardMaterial({ color: 0x40b0c0, emissive: 0x60e0ff, emissiveIntensity: 1.8 }), 0, 0.03, -0.02 + i * 0.13); add(box(0.04, 0.12, 0.05), gunMat, 0, -0.07, 0.02); muzzle = 0.5; g.userData.shoulder = true; }
  else if (id === 'bomber') { add(box(0.05, 0.1, 0.18), gunMat, 0, 0.02, 0.05); add(cyl(0.02, 0.08), new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xffa020, emissiveIntensity: 3 }), 0, 0.06, 0.16); add(box(0.008, 0.16, 0.008), gunMat2, 0.02, 0.14, 0.0); muzzle = 0.2; }
  g.userData.muzzle = muzzle; return g;
}

// ray tests against the things you can shoot
function rayCapsule(o, d, x, y0, y1, z, r, max) {
  // closest approach between the ray and the vertical segment
  const wx = o.x - x, wz = o.z - z, a = d.x * d.x + d.z * d.z; if (a < 1e-8) return -1;
  const b = wx * d.x + wz * d.z, c = wx * wx + wz * wz - r * r, disc = b * b - a * c; if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a; if (t < 0 || t > max) return -1;
  const y = o.y + d.y * t; return y >= y0 && y <= y1 ? t : -1;
}
function rayCar(o, d, c, max) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), px = o.x - c.pos.x, py = o.y - (c.pos.y + 0.8), pz = o.z - c.pos.z;
  const ol = [px * fz - pz * fx, py, px * fx + pz * fz], dl = [d.x * fz - d.z * fx, d.y, d.x * fx + d.z * fz], h = [c.spec.w / 2, c.spec.bus ? 2.1 : 0.8, c.spec.len / 2];
  let t0 = 0, t1 = max;
  for (let i = 0; i < 3; i++) { if (Math.abs(dl[i]) < 1e-9) { if (Math.abs(ol[i]) > h[i]) return -1; continue; } let a = (-h[i] - ol[i]) / dl[i], b = (h[i] - ol[i]) / dl[i]; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1; }
  return t0;
}

export class Weapons {
  constructor() {
    let lo = null; try { lo = JSON.parse(localStorage.getItem('eh.loadout')); } catch (e) { }
    this.loadout = Array.isArray(lo) && lo.length === 5 && lo.every(x => BY_ID[x]) ? lo : DEFAULT_LOADOUT.slice();
    let own = null; try { own = JSON.parse(localStorage.getItem('eh.owned')); } catch (e) { } this.owned = new Set([...STARTER, ...(Array.isArray(own) ? own : []), ...this.loadout]);
    this.slot = 0; this.ammo = {}; for (const w of WEAPONS) this.ammo[w.id] = w.mag;
    this.cool = 0; this.reloadT = 0; this.spinV = 0; this.chargeT = 0; this.bloom = 0; this.aimK = 0; this.firedT = 9; this.projectiles = []; this.bullets = []; this.breath = 1; this.zoomLvl = 8; this.models = {}; this.held = null; this.npcGuns = new Map();
    this.decals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 8), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 300);
    this.decals.count = 0; this.decals.frustumCulled = false; this.decalI = 0; G.scene.add(this.decals);
    this.flashMesh = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 7).rotateX(Math.PI / 2).translate(0, 0, 0.17), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.flashMesh.visible = false; G.scene.add(this.flashMesh);
    this.rocketGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8).rotateX(Math.PI / 2); this.nadeGeo = new THREE.SphereGeometry(0.09, 10, 8);
  }
  owns(id) { return this.owned.has(id); }
  buy(id) { this.owned.add(id); try { localStorage.setItem('eh.owned', JSON.stringify([...this.owned])); } catch (e) { } this.ammo[id] = BY_ID[id].mag; }
  get current() { return this.slot ? BY_ID[this.loadout[this.slot - 1]] : null; }
  setLoadout(lo) { this.loadout = lo.slice(); try { localStorage.setItem('eh.loadout', JSON.stringify(lo)); } catch (e) { } this.select(this.slot); }
  select(i) {
    this.slot = clamp(i, 0, 5); this.reloadT = 0; if (this.slot === 0 && G.ui && G.ui.mouseAim) G.ui.setAim(false); this.chargeT = 0; this.spinV = 0;
    const w = this.current; this.attachModel(w); G.ui && G.ui.weaponChanged && G.ui.weaponChanged();
    if (w) { G.audio.click && G.audio.click(); if (this.ammo[w.id] <= 0) this.startReload(w); }
  }
  cycle(d) { this.select((this.slot + d + 6) % 6); }
  attachModel(w) {
    if (this.held) { this.held.parent && this.held.parent.remove(this.held); this.held = null; }
    if (!w) return; const p = G.player; if (!p || !p.rig) return;
    const m = this.models[w.id] || (this.models[w.id] = gunModel(w.id));
    if (m.userData.shoulder) { m.rotation.set(0, 0, 0); m.position.set(-0.2, 1.52, 0.02); m.scale.setScalar(1 / (p.rig.root.scale.x || 1)); p.rig.root.add(m); }
    else { m.rotation.set(Math.PI / 2, 0, 0); m.position.set(0, -0.3, 0.035); p.rig.foreR.add(m); }
    this.held = m;
  }
  // a pistol in the hand of a police officer or armed thug
  armNPC(n) { if (!n.gun || n.gunModel) return; const m = gunModel('pistol'); m.rotation.set(Math.PI / 2, 0, 0); m.position.set(0, -0.3, 0.035); m.scale.setScalar(1 / (n.rig.root.scale.x || 1)); n.rig.foreR.add(m); n.gunModel = m; }
  // where the shot leaves from: the real muzzle when the gun is up, else the point in front of the right shoulder
  nominalMuzzle(out) { const p = G.player, cy = p.camYaw, cp = Math.cos(p.camPitch); return out.copy(p.pos).add(_a.set(Math.cos(cy) * 0.3 - Math.sin(cy) * cp * 0.7, 1.5 - Math.sin(p.camPitch) * 0.7, -Math.sin(cy) * 0.3 - Math.cos(cy) * cp * 0.7)); }
  muzzlePos(out) {
    const m = this.held; if (!m || G.player.mode !== 'foot') return out.copy(G.player.pos).setY(G.player.pos.y + 1.4);
    G.player.rig.root.updateMatrixWorld(true); m.localToWorld(out.set(0, m.userData.shoulder ? 0 : 0.04, m.userData.muzzle));
    const n = this.nominalMuzzle(_d); if (out.distanceTo(n) > 0.55) out.copy(n); return out;
  }
  // ---------- per frame ----------
  update(dt) {
    const I = G.input, p = G.player, w = this.current, firing = !!(I.down.attack && w), canFire = !p.dead && G.state === 'play' && p.mode !== 'air' && !(p.mode === 'car' && p.car && p.car.m.tank);
    if (this.held && p.rig && this.held.parent !== (this.held.userData.shoulder ? p.rig.root : p.rig.foreR)) this.attachModel(w);
    if (this.held) { this.held.visible = p.mode === 'foot' && !p.fps; if (this.held.userData.shoulder) { this.held.rotation.x = damp(this.held.rotation.x, clamp(p.camPitch - 0.12, -1, 1.1), 18, dt); if (this.held.userData.warhead) this.held.userData.warhead.visible = this.ammo[w.id] > 0 && this.reloadT <= 0; } }
    // scope: hold Shift to steady your breath (a few seconds, then you have to breathe); the rangefinder reads the distance
    const scoped = p.fps && w && w.zoom;
    if (scoped) { if (I.down.sprint && this.breath > 0.02) { this.steady = true; this.breath = Math.max(0, this.breath - dt / 4.5); } else { this.steady = false; this.breath = Math.min(1, this.breath + dt / (I.down.sprint ? 9 : 3)); }
      this.rangeT = (this.rangeT || 0) - dt; if (this.rangeT <= 0) { this.rangeT = 0.08; const cam = G.camera; cam.getWorldDirection(_d); const h = this.trace(cam.position, _d, 1500); this.scopeRange = h.type === 'none' ? 0 : h.t; this.scopeTarget = h.type === 'npc' && !h.ent.dead ? h.ent : null; } }
    else { this.steady = false; this.breath = Math.min(1, (this.breath ?? 1) + dt / 3); }
    this.updateBullets(dt); this.shotBloom = 0;
    this.cool -= dt; this.firedT += dt; this.bloom = Math.max(0, this.bloom - dt * 3);
    this.aimK = damp(this.aimK, w && I.down.aim ? 1 : 0, 12, dt);
    if (I.hit.reload && w && this.ammo[w.id] < w.mag && this.reloadT <= 0) this.startReload(w);
    // empty: reload by itself as soon as the last shot has left
    if (this.autoReload && w && this.cool <= 0 && this.reloadT <= 0) { this.autoReload = false; if (this.ammo[w.id] < w.mag) this.startReload(w); }
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.ammo[w.id] = w.mag; G.audio.click(); } }
    if (w && w.spin) { this.spinV = damp(this.spinV, firing ? 1 : 0, firing ? 1 / w.spin * 2.5 : 3, dt); if (this.held && this.held.userData.spinner) this.held.userData.spinner.rotation.z += this.spinV * dt * 45; if (firing && this.spinV < 0.85) G.audio.spin && G.audio.spin(); }
    if (w && w.charge) {
      const coils = k => { if (this.held) for (const c of this.held.children) if (c.material === glowMat) c.scale.setScalar(k); };
      if (this.reloadT <= 0 && this.ammo[w.id] <= 0 && canFire) { this.startReload(w); this.chargeT = 0; coils(1); }
      else if (firing && this.ammo[w.id] > 0 && this.reloadT <= 0) { this.chargeT += dt; coils(1 + Math.min(1, this.chargeT / w.charge) * 1.2); if (this.chargeT >= w.charge && Math.random() < dt * 8) G.vfx.emit('electric', this.muzzlePos(_a), { n: 1, speed: 2, life: 0.15, size: 0.25, color: 0x9fe8ff }); }
      else if (this.chargeT >= w.charge && canFire && this.ammo[w.id] > 0 && this.reloadT <= 0) { this.fire(w); this.chargeT = 0; coils(1); }
      else { this.chargeT = 0; coils(1); }
    }
    else if (w && canFire && (w.auto ? firing : I.hit.attack) && this.cool <= 0 && this.reloadT <= 0 && (!w.spin || this.spinV > 0.85)) {
      if (this.ammo[w.id] <= 0) { this.startReload(w); } else this.fire(w);
    }
    this.flashMesh.material.opacity = Math.max(0, this.flashMesh.material.opacity - dt * 30); this.flashMesh.visible = this.flashMesh.material.opacity > 0.01;
    this.updateProjectiles(dt);
  }
  // zoom steps on the mouse wheel while scoped
  // smooth zoom for pinch (and trackpad pinch): multiplies the magnification within the sight's range
  zoomBy(f) { const w = this.current; if (!w || !w.zooms || !(this.aimK > 0.3)) return; const z = w.zooms, lo = z[0], hi = z[z.length - 1], before = this.zoomLvl || w.zoom; this.zoomLvl = Math.max(lo, Math.min(hi, before * Math.pow(f, 1.6))); if (Math.round(before) !== Math.round(this.zoomLvl) && G.audio.click) G.audio.click(); }
  zoomStep(d) { const w = this.current; if (!w || !w.zooms) return; const z = w.zooms, i = z.indexOf(this.zoomLvl || w.zoom); this.zoomLvl = z[Math.max(0, Math.min(z.length - 1, (i < 0 ? 1 : i) + d))]; G.audio.click && G.audio.click(); }
  // bullet drop below the line of sight at distance D (metres), for a rifle zeroed at 100 m
  dropAt(w, D) { const v = w.ballistic, g = 9.8, zero = 0.5 * g * (100 / v) ** 2 / 100; return 0.5 * g * (D / v) ** 2 - zero * D; }
  // a real bullet: muzzle velocity, gravity drop, zeroed at 100 m, flies for real (and in slow motion on a kill shot)
  nadeMat() { return gunMat3; }
  fireBallistic(w) {
    const r = this.aimRay(w), o = r.o.clone(), d = r.d.clone(), g = 9.8, zero = 0.5 * g * (100 / w.ballistic) ** 2 / 100;
    const v = d.clone().multiplyScalar(w.ballistic); v.y += w.ballistic * zero;
    const pts = [o.clone()], times = [0], hits = [], skip = new Set(); let p = o.clone(), t = 0, pierce = w.pierce || 1; const step = 0.008, tMax = w.range / w.ballistic;
    while (t < tMax) {
      const np = p.clone().addScaledVector(v, step); np.y -= 0.5 * g * step * step; const seg = np.clone().sub(p), L = seg.length(); seg.multiplyScalar(1 / L);
      const h = this.trace(p, seg, L, skip);
      if (h.type !== 'none' && h.t <= L) { const th = t + step * h.t / L; hits.push({ h, dir: seg.clone(), t: th, dist: o.distanceTo(h.p) }); pts.push(h.p.clone()); times.push(th); if (h.ent && h.type !== 'prop' && --pierce > 0) { skip.add(h.ent); p = h.p.clone().addScaledVector(seg, 0.05); t = th; continue; } t = th; break; }
      v.y -= g * step; p.copy(np); t += step; pts.push(p.clone()); times.push(t);
    }
    // the round: a white-hot streak with a vapour trail behind it
    const m = new THREE.Mesh(this.slugGeo || (this.slugGeo = new THREE.CylinderGeometry(0.035, 0.012, 3.2, 6).rotateX(Math.PI / 2)), this.slugMat || (this.slugMat = new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    m.position.copy(o); G.scene.add(m);
    const B = { w, pts, times, hits, t: 0, total: t, m, pos: m.position, dir: d.clone(), from: o.clone(), last: o.clone() }; this.bullets.push(B);
    // the shot: flash and blast just under the scope, dust kicked up, a hard kick
    const cam = G.camera, fwd = _a.copy(d), muz = o.clone().addScaledVector(fwd, 1.4).add(_b.set(0, -0.18, 0));
    G.fx.flash(muz, 0xffc070, 120, 0.08); G.vfx.emit('smoke', muz, { n: 8, speed: 2, life: 1.6, size: 0.6, dir: _c.copy(fwd).multiplyScalar(4) }); G.vfx.emit('glow', muz, { n: 4, speed: 1, life: 0.06, size: 1.2, color: 0xffc070 });
    if (G.player.grounded) G.vfx.emit('dust', _c.copy(G.player.pos).addScaledVector(fwd, 1), { n: 6, speed: 3, life: 1.2, size: 0.8 });
    G.shake = Math.max(G.shake, 0.35); this.fovKick = 1;
    // slow-motion bullet camera for long kill shots
    const first = hits[0];
    if (first && first.h.type === 'npc' && first.dist > 70 && !this.bcam) { const n = first.h.ent, head = first.h.p.y > n.pos.y + 1.52 * n.rig.root.scale.x, dmg = w.dmg * (head ? 2.4 : 1);
      if (dmg >= n.hp && (head || Math.random() < 0.6)) { B.cam = true;
        // a proper round for the close-up: brass case and copper tip, spinning, lit so it reads at night
        const r = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.9, roughness: 0.25, emissive: 0x6a4a10, emissiveIntensity: 0.8 }), copper = new THREE.MeshStandardMaterial({ color: 0xc8703a, metalness: 0.9, roughness: 0.2, emissive: 0x5a2a10, emissiveIntensity: 0.8 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 16).rotateX(Math.PI / 2), copper), tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 16).rotateX(Math.PI / 2).translate(0, 0, 0.21), copper), ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 6, 16), brass); ring.position.z = -0.08;
        r.add(body, tip, ring); r.scale.setScalar(1.6); G.scene.add(r); B.round = r; m.visible = false; this.bcam = { B, phase: 'pre', age: 0, target: n, head }; G.timeScale = 0.35; } }
  }
  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const B = this.bullets[i]; B.t += dt; const T = Math.min(B.t, B.total);
      let k = 1; while (k < B.times.length - 1 && B.times[k] < T) k++; const t0 = B.times[k - 1], t1 = B.times[k], f = t1 > t0 ? (T - t0) / (t1 - t0) : 1;
      B.pos.lerpVectors(B.pts[k - 1], B.pts[k], Math.min(1, f)); B.dir.subVectors(B.pts[k], B.pts[k - 1]).normalize(); B.m.lookAt(_a.copy(B.pos).add(B.dir));
      if (B.round) { B.round.position.copy(B.pos); B.round.lookAt(_a.copy(B.pos).add(B.dir)); B.round.rotateZ(B.t * 400); }
      // vapour trail: lingers and drifts, like real long-range shots
      const seg = B.last.distanceTo(B.pos), n = Math.min(30, Math.ceil(seg / (B.cam ? 6 : 2.5))), cp = G.camera.position; for (let j = 0; j < n; j++) { _a.lerpVectors(B.last, B.pos, (j + Math.random()) / n); if (B.cam && _a.distanceToSquared(cp) < 36) continue; G.vfx.emit('steam', _a, { n: 1, speed: 0.15, life: 1.4 + Math.random() * 0.6, size: B.cam ? 0.07 : 0.12, grow: 3 }); } B.last.copy(B.pos);
      while (B.hits.length && B.hits[0].t <= B.t) { const H = B.hits.shift(); this.impact(B.w, H.h, H.dir, B.from, false); this.sniperHit(H); }
      if (B.t >= B.total) { G.scene.remove(B.m); if (B.round) G.scene.remove(B.round); this.bullets.splice(i, 1); if (this.bcam && this.bcam.B === B) { this.bcam.phase = 'after'; this.bcam.age = 0; this.bcam.from = G.camera.position.clone(); G.timeScale = 0.12; } }
    }
    // bullet camera: after the hit, hold on the target in slow motion, then snap back
    const bc = this.bcam; if (bc && bc.phase === 'pre' && bc.age > 0.14) { bc.phase = 'fly'; bc.age = 0; G.timeScale = clamp(bc.B.total / 2.2, 0.03, 0.3); G.ui.flashSoft && G.ui.flashSoft(); }
    if (bc && bc.phase !== 'pre' && G.player.bulletCam) G.player.bulletCam(dt, bc); if (bc) { bc.age += G.rawDt || 0.016; const skip = bc.age > 0.35 && (G.input.hit.attack || G.input.hit.jump);
      if ((bc.phase === 'after' && bc.age > 1.8) || skip || bc.age > 6) { this.bcam = null; G.timeScale = 1; for (const B of this.bullets) B.cam = false; } }
  }
  // the hit: a big impact, a range read-out and a kill confirmation
  sniperHit(H) {
    const h = H.h, p = h.p;
    if (h.type === 'npc') { const n = h.ent, head = p.y > n.pos.y + 1.52 * n.rig.root.scale.x, cam = this.bcam && this.bcam.target === n;
      G.vfx.blood(p, head ? 14 : 8, _a.copy(H.dir).multiplyScalar(-2), 2);                                    // entry
      G.vfx.blood(p, head ? 46 : 28, _a.copy(H.dir).multiplyScalar(7).setY(1.2), 4, cam ? 10 : 4);           // exit spray and mist
      G.vfx.emit('spark', p, { n: 6, speed: 4, life: 0.15, size: 0.06, color: 0xffd0a0 });
      if (!n.dead || cam) { n.vel.addScaledVector(H.dir, cam ? 7 : 4); n.vel.y += cam ? 3 : 1.5; }
      if (cam) G.shake = Math.max(G.shake, 0.4);
      G.ui.snipe && G.ui.snipe((head ? 'HEADSHOT' : n.dead ? 'KILL' : 'HIT') + ' · ' + Math.round(H.dist) + ' m', head || n.dead); }
    else if (h.type === 'world' || h.type === 'car') { G.vfx.emit('dust', p, { n: 10, speed: 4, life: 1.6, size: 1.0 }); G.vfx.emit('spark', p, { n: 14, speed: 9, life: 0.35, size: 0.1 }); G.vfx.shock(p, { radius: 1.2, color: 0xffe0b0, life: 0.2 }); }
    else if (h.type === 'water') G.fx.burst(p, 0xdff0ff, 24, 5, 0.9, 1.2, 14, 0.25, _a.set(0, 9, 0));
  }
  startReload(w) { this.reloadT = w.reload; this.chargeT = 0; G.audio.reload && G.audio.reload(); }
  // the aim ray: from the camera through the crosshair, with spread
  aimRay(w, extra = 0) {
    const cam = G.camera; cam.getWorldDirection(_d);
    const s = lerp(w.spread[0], w.spread[1], this.aimK) + Math.max(0, this.bloom - (this.shotBloom || 0)) * (w.zoom && G.player.fps ? 0.004 : 0.03) + extra;
    if (s > 0) { const u = _a.set(-_d.z, 0, _d.x).normalize(), v = _b.crossVectors(u, _d).normalize(), r = Math.sqrt(Math.random()) * s, t = Math.random() * 6.283; _d.addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r).normalize(); }
    // touch: nudge toward the nearest enemy near the crosshair
    const hh = G.wanted.heli; if (hh && !hh.down && !(G.ui && G.ui.touch)) { _c.copy(hh.pos).sub(cam.position); const l = _c.length(); _c.multiplyScalar(1 / l); const a = Math.acos(clamp(_c.dot(_d), -1, 1)); if (a < 0.16 && l < 300) _d.lerp(_c, 0.6 * (1 - a / 0.16)).normalize(); }
    if (G.ui && G.ui.touch) { const t = this.assistTarget(cam.position, _d, 0.12, w.range || 150); if (t) { _c.copy(t.pos).setY(t.pos.y + 1.2).sub(cam.position).normalize(); _d.lerp(_c, 0.75).normalize(); } }
    return { o: cam.position.clone(), d: _d.clone() };
  }
  assistTarget(o, d, cone, range) { let best = null, bs = cone; const hh = G.wanted.heli; if (hh && !hh.down) { _c.copy(hh.pos).setY(hh.pos.y - 1.2).sub(o); const l = _c.length(); if (l < Math.max(range, 260)) { const a = Math.acos(clamp(_c.dot(d) / l, -1, 1)); if (a < cone * 1.6) { bs = a; best = { pos: hh.pos, heli: true }; } } } for (const n of G.ents.npcs) { if (n.dead || n.kind === 'ped') continue; _c.copy(n.pos).setY(n.pos.y + 1.2).sub(o); const l = _c.length(); if (l > range) continue; const a = Math.acos(clamp(_c.dot(d) / l, -1, 1)); if (a < bs) { bs = a; best = n; } } return best; }
  // what does a ray hit first: building/terrain, a person, a car, the helicopter, a prop, the water
  trace(o, d, max, skip) {
    G.world.raycast(o, d, max, hitW); let best = { t: hitW.hit ? hitW.t : max, type: hitW.hit ? 'world' : 'none', n: { x: hitW.nx, y: hitW.ny, z: hitW.nz } };
    for (const n of G.ents.npcs) { if (n.dead || (skip && skip.has(n))) continue; const s = n.rig.root.scale.x; const t = rayCapsule(o, d, n.pos.x, n.pos.y, n.pos.y + 1.8 * s, n.pos.z, 0.42 * s, best.t); if (t >= 0 && t < best.t) best = { t, type: 'npc', ent: n }; }
    for (const c of G.ents.cars) { if (c === G.player.car || (skip && skip.has(c))) continue; if (c.pos.distanceToSquared(o) > (best.t + 8) ** 2) continue; const t = rayCar(o, d, c, best.t); if (t >= 0 && t < best.t) best = { t, type: 'car', ent: c }; }
    const h = G.wanted.heli; if (h && !h.down) { _c.subVectors(h.pos, o); const tc = _c.dot(d); if (tc > 0 && tc < best.t + 8 && _c.lengthSq() - tc * tc < 6.5 * 6.5) best = { t: Math.max(0, tc - 3), type: 'heli' }; }
    if (G.fauna) for (const hd of G.fauna.herds) for (const a of hd.members) { if (a.dead || a.pos.distanceToSquared(o) > (best.t + 4) ** 2) continue; const t = rayCapsule(o, d, a.pos.x, a.pos.y, a.pos.y + a.h, a.pos.z, a.r, best.t); if (t >= 0 && t < best.t) best = { t, type: 'animal', ent: a }; }
    if (G.air) for (const e of G.air.foes) { if (e.dead) continue; _c.subVectors(e.pos, o); const tc = _c.dot(d); if (tc > 0 && tc < best.t + 8 && _c.lengthSq() - tc * tc < 7 * 7) best = { t: Math.max(0, tc - 3), type: 'foe', ent: e }; }
    // water surface
    if (d.y < -1e-3 && o.y > 0) { const tw = -o.y / d.y; if (tw < best.t && Geo.height(o.x + d.x * tw, o.z + d.z * tw) < -0.3) best = { t: tw, type: 'water' }; }
    // props along the ray (lamps, bins, trees)
    if (G.props) { const L = Math.min(best.t, 80); G.props.forNear(o.x + d.x * L / 2, o.z + d.z * L / 2, L / 2 + 2, q => { const t = rayCapsule(o, d, q.x, q.y, q.y + q.h, q.z, Math.max(0.15, q.rad), best.t); if (t >= 0 && t < best.t) best = { t, type: 'prop', ent: q }; }); }
    best.p = new THREE.Vector3().copy(o).addScaledVector(d, best.t); return best;
  }
  // ---------- firing ----------
  fire(w) {
    const p = G.player, muzzle = this.muzzlePos(V());
    this.cool = 1 / w.rate; this.ammo[w.id] -= 1; if (this.ammo[w.id] <= 0) this.autoReload = true; this.firedT = 0;
    if (w.kind !== 'flame' && !p.fps) { this.flashMesh.position.copy(muzzle); this.flashMesh.quaternion.copy(G.camera.quaternion); this.flashMesh.rotateY(Math.PI); this.flashMesh.material.opacity = 1; this.flashMesh.scale.setScalar(w.kind === 'hit' ? (w.pellets ? 1.8 : 1) : 1.5); G.fx.flash(muzzle, 0xffc070, w.pellets ? 60 : 25, 0.06); }
    G.audio.gun && G.audio.gun(w.sound, p.pos);
    p.recoil = (p.recoil || 0) + w.recoil; this.shotBloom = Math.min(1, this.bloom + w.recoil * 6) - this.bloom; this.bloom += this.shotBloom;
    G.shake = Math.max(G.shake, w.recoil * 3);
    // gunfire is noticed
    if (w.kind !== 'flame' || Math.random() < 0.1) { G.ents.panic(p.pos, 40); if (G.ents.nearest(p.pos, 60, n => n.kind === 'cop')) G.wanted.crime(0.08); }
    if (w.ballistic) { this.fireBallistic(w); }
    else if (w.kind === 'hit') {
      const n = w.pellets || 1;
      for (let i = 0; i < n; i++) {
        const r = this.aimRay(w), skip = new Set(); let pierce = w.pierce || 1, o = r.o; if (w.seek) this.seek(r, muzzle);
        while (pierce-- > 0) {
          const h = this.trace(o, r.d, w.range, skip); this.impact(w, h, r.d, muzzle, i === 0);
          if (!h.ent || h.type === 'prop') break; skip.add(h.ent); o = h.p;
        }
      }
      // shell casings
      if (w.id !== 'shotgun') G.fx.burst(muzzle, 0xd8b050, 1, 2.5, 0.6, 0.35, 18, 0.05, _c.set(Math.cos(p.yaw) * 2, 2, -Math.sin(p.yaw) * 2));
    } else if (w.kind === 'rail') {
      const r = this.aimRay(w), skip = new Set(); let o = r.o, end = null;
      for (let k = 0; k < 12; k++) { const h = this.trace(o, r.d, w.range, skip); this.impact(w, h, r.d, muzzle, false); end = h.p; if (!h.ent || h.type === 'prop') break; skip.add(h.ent); o = h.p; }
      const V0 = G.vfx, L = muzzle.distanceTo(end);
      V0.beam('energy', muzzle.clone(), end.clone(), { width: 0.5, color: 0x3fb8ff, core: 0xffffff, life: 0.55, n: 2 }); V0.beam('energy', muzzle.clone(), end.clone(), { width: 0.14, color: 0xbff4ff, core: 0xffffff, life: 0.3, n: 2 });
      // a helix of energy wrapped round the slug's path, then ionised air drifting away
      const u = _a.set(-r.d.z, 0, r.d.x).normalize(), v = _b.crossVectors(u, r.d).normalize();
      for (let k = 0, N = Math.min(140, L * 2); k < N; k++) { const f = k / N, an = f * L * 2.2, q = _c.lerpVectors(muzzle, end, f).addScaledVector(u, Math.cos(an) * 0.22).addScaledVector(v, Math.sin(an) * 0.22); V0.emit('glow', q, { n: 1, speed: 0.4, life: 0.5 + f * 0.4, size: 0.22, color: 0x7fd8ff }); if (k % 3 === 0) V0.emit('steam', q, { n: 1, speed: 0.3, life: 1.4, size: 0.35, grav: -0.6 }); }
      V0.emit('electric', end, { n: 26, speed: 10, life: 0.35, size: 0.5, color: 0xbff4ff }); V0.shock(end, { radius: 2.2, color: 0x6fd0ff, life: 0.3 }); V0.emit('glow', muzzle, { n: 6, speed: 2, life: 0.2, size: 0.7, color: 0x9fe8ff });
      G.fx.flash(end, 0x6fd0ff, 80, 0.2); p.vel.addScaledVector(r.d, -6);
    } else if (w.kind === 'rocket' || w.kind === 'grenade') {
      const r = this.aimRay(w), tgt = this.trace(r.o, r.d, 400).p, dir = _c.subVectors(tgt, muzzle).normalize();
      if (w.kind === 'grenade') dir.y += 0.12;
      const m = w.kind === 'rocket' ? this.rocketMesh() : new THREE.Mesh(this.nadeGeo, gunMat3); m.position.copy(muzzle); m.castShadow = true; G.scene.add(m); m.lookAt(_a.copy(muzzle).add(dir));
      // rockets leave the tube slowly and the motor kicks in a moment later, like the real thing
      const rk = w.kind === 'rocket';
      this.projectiles.push({ w, m, vel: dir.normalize().clone().multiplyScalar(rk ? w.speed * 0.35 : w.speed).add(rk ? V() : p.vel.clone().multiplyScalar(0.5)), life: rk ? 6 : 2.2, bounces: 0, age: 0, prev: muzzle.clone() });
      if (rk) this.backblast(muzzle, dir); else G.vfx.emit('smoke', muzzle, { n: 4, speed: 1, life: 0.8, size: 0.35, dir: _a.copy(dir).multiplyScalar(2) });
    } else if (w.kind === 'wave') { this.wave(w, muzzle);
    } else if (w.kind === 'deploy') {
      const r = this.aimRay(w), h = this.trace(r.o, r.d, w.range), at = h.type === 'none' ? r.o.clone().addScaledVector(r.d, w.range) : h.p.clone().addScaledVector(r.d, -0.8); G.specials.sentry(at, w);
    } else if (w.kind === 'beacon' && w.carpet) {
      const r = this.aimRay(w), h = this.trace(r.o, r.d, w.range); G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.05, color: 0xffa020, core: 0xffe0a0, life: 0.6 }); G.specials.carpet(h.p.clone(), _a.set(r.d.x, 0, r.d.z).normalize().clone(), w);
    } else if (w.kind === 'beacon') {
      const r = this.aimRay(w), h = this.trace(r.o, r.d, w.range); G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.04, color: 0xff2020, core: 0xffa0a0, life: 0.5 }); G.throwables && G.throwables.strike(h.p.clone(), w);
    } else if (w.kind === 'swarm') {
      const r = this.aimRay(w, 0), targets = [];
      for (const c of G.ents.cars) if (!c.dead && c !== p.car) targets.push(c); for (const n of G.ents.npcs) if (!n.dead && n.kind !== 'ped') targets.push(n); if (G.wanted.heli && !G.wanted.heli.down) targets.push(G.wanted.heli);
      const locked = targets.map(t => { _c.subVectors(t.pos, r.o); const l = _c.length(); return [l < 260 && _c.dot(r.d) / l > 0.82 ? l : 1e9, t]; }).filter(a => a[0] < 1e9).sort((a, b) => a[0] - b[0]).map(a => a[1]);
      for (let i = 0; i < 4; i++) {
        const m = this.rocketMesh(true); m.position.copy(muzzle); G.scene.add(m);
        const spread = _c.set((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.8);
        this.projectiles.push({ w, m, vel: r.d.clone().multiplyScalar(w.speed * 0.5).add(spread.multiplyScalar(12)), life: 6, homing: locked.length ? locked[i % locked.length] : null, delay: i * 0.08, age: 0.3, prev: muzzle.clone() });
      }
      G.ui.toast(locked.length ? `Locked ${Math.min(4, locked.length)} target${locked.length > 1 ? 's' : ''}` : 'No lock: firing straight');
    } else if (w.kind === 'flame') {
      const r = this.aimRay(w), d = r.d;
      // a cone of burning fuel: hot, fast and small at the nozzle, big, slow and sooty at the end of its reach
      G.vfx.emit('fire', muzzle, { n: 3, speed: 1.6, life: 0.6, size: 0.45, grow: 5, drag: 2.2, grav: -3, dir: _c.copy(d).multiplyScalar(24 + Math.random() * 6).add(p.vel), spread: 0.08 });
      G.vfx.emit('glow', muzzle, { n: 1, speed: 0.2, life: 0.08, size: 0.5, color: 0x8ab8ff });
      if (Math.random() < 0.5) G.vfx.emit('smoke', _a.copy(muzzle).addScaledVector(d, 9), { n: 1, speed: 1, life: 1.6, size: 1.2, dir: _b.copy(d).multiplyScalar(5), grav: -2.5 });
      if (Math.random() < 0.4) G.vfx.emit('ember', _a.copy(muzzle).addScaledVector(d, 4), { n: 2, speed: 3, life: 0.9, size: 0.12, dir: _b.copy(d).multiplyScalar(10) });
      if (Math.random() < 0.15) { const h = this.trace(r.o, d, w.range + 4); if (h.type === 'world') G.vfx.emit('fire', h.p, { n: 3, speed: 1, life: 1.2, size: 0.9, grav: -4 }); }
      const tip = _c.copy(muzzle);
      G.ents.inRange(muzzle, w.range, n => { _a.subVectors(n.pos, muzzle).setY(0); const l = _a.length() || 1; if (_a.dot(_b.set(d.x, 0, d.z).normalize()) / l > 0.85) { n.hit(w.dmg / w.rate, null, 0, 'player'); n.burning = Math.max(n.burning, 4); } });
      G.ents.carsIn(muzzle, w.range, c => { if (c === p.car) return; _a.subVectors(c.pos, muzzle).setY(0); const l = _a.length() || 1; if (_a.dot(_b.set(d.x, 0, d.z).normalize()) / l > 0.85) { c.damage(w.dmg / w.rate * 0.8); c.onFire = 3; } });
      G.props.blast(tip.addScaledVector(d, 6), 4, 1);
    } else if (w.kind === 'arc') {
      const r = this.aimRay(w), first = this.trace(r.o, r.d, w.range); let from = muzzle.clone(), cur = first.type === 'npc' || first.type === 'car' ? first.ent : null, hit = new Set(), pts = [];
      if (!cur) { this.bolt(from, first.p); G.vfx.emit('electric', first.p, { n: 18, speed: 7, life: 0.3, size: 0.4 }); }
      for (let k = 0; k < w.chain && cur; k++) {
        hit.add(cur); const to = cur.pos.clone().setY(cur.pos.y + 1.1); this.bolt(from, to); G.vfx.emit('electric', to, { n: 16, speed: 6, life: 0.35, size: 0.4 }); G.vfx.emit('glow', to, { n: 3, speed: 0.5, life: 0.25, size: 1.4, color: 0x7fc8ff });
        if (cur.hit) { cur.hit(w.dmg, _a.subVectors(to, from).normalize(), 3, 'player'); cur.stunT = 1.2; if (cur.state !== 'down') { cur.state = 'stagger'; cur.t = 0.8; } this.marker(cur); } else { cur.damage(w.dmg * 0.6, to.x, to.z); cur.emp = Math.max(cur.emp, 3); }
        from = to; let next = null, bd = 18 * 18; for (const n of G.ents.npcs) { if (n.dead || hit.has(n)) continue; const dd = n.pos.distanceToSquared(to); if (dd < bd) { bd = dd; next = n; } } cur = next;
      }
      G.fx.flash(muzzle, 0x9fd8ff, 60, 0.12);
    }
  }
  // forked lightning: a jittering main bolt that re-strikes, plus a couple of short branches
  bolt(a, b) {
    const L = a.distanceTo(b); a = a.clone(); b = b.clone();
    G.vfx.beam('energy', a, b, { n: 14, jitter: L * 0.09, width: 0.22, color: 0x5ab8ff, core: 0xffffff, life: 0.22 });
    G.vfx.beam('energy', a, b, { n: 10, jitter: L * 0.05, width: 0.06, color: 0xdff6ff, core: 0xffffff, life: 0.16 });
    for (let k = 0; k < 2; k++) { const s = _c.lerpVectors(a, b, 0.3 + Math.random() * 0.4).clone(), e = s.clone().add(_a.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(L * 0.35)); G.vfx.beam('energy', s, e, { n: 6, jitter: L * 0.04, width: 0.07, color: 0x7fc8ff, core: 0xdff6ff, life: 0.12 }); }
  }
  // shells and missiles fired AT the player (tanks, the helicopter): same flight and blast, but they also hit you
  enemyShot(from, to, w) {
    const dir = new THREE.Vector3().subVectors(to, from).normalize(), m = this.rocketMesh(!!w.shell); m.position.copy(from); m.lookAt(_a.copy(from).add(dir)); G.scene.add(m);
    if (w.shell) m.scale.set(1.3, 1.3, 0.8);
    this.projectiles.push({ w: { ...w, enemy: true }, m, vel: dir.multiplyScalar(w.speed), life: 5, bounces: 0, age: 0.3, prev: from.clone(), enemy: true });
  }
  rocketMesh(small) {
    if (!this.rocketParts) {
      const body = new THREE.CylinderGeometry(0.055, 0.055, 0.5, 12).rotateX(Math.PI / 2), nose = new THREE.ConeGeometry(0.055, 0.2, 12).rotateX(Math.PI / 2).translate(0, 0, 0.35), fin = new THREE.BoxGeometry(0.006, 0.16, 0.12).translate(0, 0.09, -0.2);
      const flame = new THREE.ConeGeometry(0.06, 0.6, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.55);
      this.rocketParts = { body, nose, fin, flame, red: new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.5, metalness: 0.3 }), fmat: new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }) };
    }
    const R = this.rocketParts, g = new THREE.Group();
    const b = new THREE.Mesh(R.body, gunMat3), n = new THREE.Mesh(R.nose, small ? gunMat : R.red); b.castShadow = true; g.add(b, n);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(R.fin, gunMat); f.rotation.z = i * Math.PI / 2 + Math.PI / 4; g.add(f); }
    const fl = new THREE.Mesh(R.flame, R.fmat); fl.visible = false; g.add(fl); g.userData.flame = fl;
    if (small) g.scale.setScalar(0.7); return g;
  }
  // the launch: blast out of the back of the tube, a puff at the front
  backblast(muzzle, dir) {
    const tail = _a.copy(muzzle).addScaledVector(dir, -1.25);
    G.vfx.emit('fire', tail, { n: 10, speed: 2, life: 0.25, size: 0.7, dir: _b.copy(dir).multiplyScalar(-14) });
    G.vfx.emit('smoke', tail, { n: 14, speed: 2.5, life: 2.4, size: 0.9, dir: _b.copy(dir).multiplyScalar(-9), grav: -0.8 });
    G.vfx.emit('smoke', muzzle, { n: 6, speed: 1.2, life: 1.6, size: 0.5, dir: _b.copy(dir).multiplyScalar(3) });
    G.vfx.emit('glow', muzzle, { n: 3, speed: 0.5, life: 0.12, size: 1.2, color: 0xffb060 });
    G.fx.flash(tail, 0xffa050, 60, 0.15);
  }
  // what a bullet does when it lands
  impact(w, h, d, muzzle, tracer) {
    this.lastImpact = h.type + ':' + h.t.toFixed(1);
    if (tracer || Math.random() < 0.3) { if (w.id === 'sniper') { G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.05, color: 0xfff0c0, core: 0xffffff, life: 0.3 }); G.vfx.emit('steam', _c.lerpVectors(muzzle, h.p, 0.3), { n: 3, speed: 0.3, life: 1.2, size: 0.3 }); } else if (w.freeze) G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.08, color: 0x7fdcff, core: 0xffffff, life: 0.12 }); else G.vfx.tracer(muzzle, h.p, 0xffc870, 0.045); }
    const dmg = w.dmg;
    if (h.type === 'npc' && w.freeze && h.ent.frozen > 0) { G.fx.burst(h.p, 0xbfefff, 3, 2, 0.6, 0.5, 6, 0.1); return; }
    if (h.type === 'npc') {
      const n = h.ent, head = h.p.y > n.pos.y + 1.52 * n.rig.root.scale.x, k = head ? 2.4 : 1;
      n.lastHead = head; const was = n.dead; if (!w.freeze && !w.pull) G.gore.wound(n, h.p, d, head, n.hp <= dmg * k); n.hit(dmg * k * (1 + 0.08 * (G.progress ? G.progress.perk('fire') : 0)), d, (w.knock || 1) * (n.dead ? 2 : 1), 'player');
      this.marker(n, head);
      if (w.pull && !n.dead) { const p = G.player.pos; n.vel.set(p.x - n.pos.x, 0, p.z - n.pos.z).normalize().multiplyScalar(17); n.vel.y = 6; G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.04, color: 0xd8d8d0, core: 0xffffff, life: 0.45 }); }
      if (w.lift) { n.vel.set((Math.random() - 0.5) * 2, 34, (Math.random() - 0.5) * 2); n.floatT = 1.4; G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.06, color: 0xb070ff, core: 0xffffff, life: 0.3 }); G.vfx.shock(n.pos.clone().setY(n.pos.y + 0.2), { radius: 2.2, color: 0xb070ff, life: 0.4 }); }
      if (w.freeze && !n.dead) { n.freeze(w.freeze); G.fx.burst(h.p, 0xbfefff, 6, 2, 0.6, 0.5, 6, 0.12); }
    } else if (h.type === 'car') {
      const c = h.ent; c.damage(dmg * 0.45, h.p.x, h.p.z); c.vel.addScaledVector(d, (w.knock || 1) * 0.6 * 1400 / c.spec.mass); if (c.ai === 'traffic' || c.ai === 'road') { c.ai = 'none'; c.touched = true; c.vel.set(Math.sin(c.yaw) * c.vf, 0, Math.cos(c.yaw) * c.vf); }
      G.vfx.emit('spark', h.p, { n: 8, speed: 7, life: 0.3, size: 0.07 }); G.audio.ping && G.audio.ping(h.p); if (c.police) G.wanted.crime(0.25);
      if (w.pull) { const p = G.player.pos; c.vel.addScaledVector(_a.set(p.x - c.pos.x, 0, p.z - c.pos.z).normalize(), 14); G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.04, color: 0xd8d8d0, core: 0xffffff, life: 0.45 }); }
      if (w.lift) { const m = Math.min(1, (12000 / c.spec.mass) ** 0.3); c.vy = 30 * m; c.grounded = false; c.launch = (Math.random() - 0.5) * 2.5; c.av += (Math.random() - 0.5) * 2; c.floatT = 1.6; if (c.ai === 'traffic' || c.ai === 'road') c.ai = 'none'; G.vfx.beam('energy', muzzle.clone(), h.p.clone(), { width: 0.06, color: 0xb070ff, core: 0xffffff, life: 0.3 }); G.vfx.shock(c.pos.clone().setY(c.pos.y + 0.3), { radius: 4, color: 0xb070ff, life: 0.45 }); }
      if (w.freeze) { c.frozen = Math.max(c.frozen || 0, w.freeze * 1.5); G.fx.burst(h.p, 0xbfefff, 6, 2, 0.6, 0.5, 6, 0.12); } G.ui.hitmarker(false, false);
    } else if (h.type === 'heli') { G.wanted.hitHeli(dmg * 0.6); G.vfx.emit('spark', h.p, { n: 10, speed: 8, life: 0.35, size: 0.12 }); G.ui.hitmarker(!!(G.wanted.heli && G.wanted.heli.down), false); G.audio.ping && G.audio.ping(h.p); }
    else if (h.type === 'animal') { G.fauna.hit(h.ent, dmg, d); }
    else if (h.type === 'foe') { G.air.hitFoe(h.ent, dmg * 0.7); G.vfx.emit('spark', h.p, { n: 10, speed: 8, life: 0.35, size: 0.12 }); G.ui.hitmarker(h.ent.dead, false); }
    else if (h.type === 'prop') { const q = h.ent; if (q.m < dmg * 4) G.props.knock(q, _c.copy(d).multiplyScalar(dmg * 0.12), h.p); G.fx.burst(h.p, 0xffe0a0, 5, 4, 0.2, 0.5, 10, 0.05); }
    else if (h.type === 'water') G.fx.burst(h.p, 0xdff0ff, 10, 3, 0.6, 0.9, 12, 0.2, _c.set(0, 5, 0));
    else if (h.type === 'world') {
      const nn = _b.set(h.n.x, h.n.y, h.n.z); G.vfx.emit('dust', h.p, { n: 2, speed: 1.5, life: 0.9, size: 0.35, dir: _c.copy(nn).multiplyScalar(1.5) }); G.vfx.emit('spark', h.p, { n: 4, speed: 5, life: 0.25, size: 0.06, dir: _c.copy(nn).multiplyScalar(3) });
      // bullet hole
      const i = this.decalI = (this.decalI + 1) % 300; const nrm = _a.set(h.n.x, h.n.y, h.n.z); if (nrm.lengthSq() < 0.5) nrm.set(0, 1, 0);
      const m = new THREE.Matrix4().lookAt(_b.set(0, 0, 0), nrm, Math.abs(nrm.y) > 0.9 ? _c.set(1, 0, 0) : _c.set(0, 1, 0)); m.setPosition(_d.copy(h.p).addScaledVector(nrm, 0.02));
      const sc = w.pellets ? 0.6 : w.id === 'sniper' || w.id === 'rail' ? 2 : 1; m.scale(_c.set(sc, sc, sc)); this.decals.setMatrixAt(i, m); this.decals.count = Math.max(this.decals.count, i + 1); this.decals.instanceMatrix.needsUpdate = true;
    }
  }
  // smart rounds: bend the shot onto the nearest enemy's head within a cone of the crosshair
  seek(r, muzzle) {
    let best = null, bs = 0.5;
    for (const n of G.ents.npcs) { if (n.dead || !(n.kind !== 'ped' || n.infected > 0 || n.alert)) continue; const s = n.rig.root.scale.x, hp = _a.copy(n.pos).setY(n.pos.y + 1.62 * s), d = _b.subVectors(hp, r.o), l = d.length(); if (l > 130) continue; const ang = Math.acos(clamp(d.dot(r.d) / l, -1, 1)); if (ang < bs && G.world.los(r.o, hp)) { bs = ang; best = hp.clone(); } }
    const h = G.wanted.heli; if (!best && h && !h.down) { const d = _b.subVectors(h.pos, r.o), l = d.length(); if (l < 200 && Math.acos(clamp(d.dot(r.d) / l, -1, 1)) < 0.4) best = h.pos.clone(); }
    if (best) { r.d.subVectors(best, r.o).normalize(); const mid = _c.lerpVectors(muzzle, best, 0.5); mid.y += 0.6; G.vfx.beam('energy', muzzle.clone(), mid.clone(), { width: 0.03, color: 0x60ffb0, core: 0xffffff, life: 0.18 }); G.vfx.beam('energy', mid.clone(), best.clone(), { width: 0.03, color: 0x60ffb0, core: 0xffffff, life: 0.18 }); }
  }
  // the concussion cannon: a cone of force
  wave(w, muzzle) {
    const r = this.aimRay(w), d = r.d, R = w.range, cosA = Math.cos(0.55), P = G.player;
    const inCone = (pos, lift = 1) => { const v = _a.subVectors(pos, muzzle); v.y += lift; const l = v.length(); if (l > R || l < 0.2) return 0; return v.dot(d) / l > cosA ? 1 - l / R * 0.6 : 0; };
    for (const n of G.ents.npcs) { if (n.dead) continue; const k = inCone(n.pos); if (!k) continue; const push = _b.copy(d).setY(0).normalize(); n.hit(w.dmg * k, push, w.knock, 'player'); n.vel.copy(push.multiplyScalar(26 * k)).setY(8 + 6 * k); n.state = n.dead ? n.state : n.state; this.marker(n, false); }
    for (const c of G.ents.cars) { if (c === P.car || c.dead) continue; const k = inCone(c.pos); if (!k) continue; const m = Math.min(1.6, (9000 / c.spec.mass) ** 0.45); c.vel.addScaledVector(_b.copy(d).setY(0).normalize(), 24 * k * m); c.vy = 7 * k * m; c.grounded = false; c.launch = (Math.random() - 0.5) * 5 * m; c.av += (Math.random() - 0.5) * 4 * m; if (c.ai === 'traffic' || c.ai === 'road') c.ai = 'none'; c.damage(w.dmg * 0.8 * k); if (c.police) G.wanted.crime(0.3); }
    if (G.props) G.props.forNear(muzzle.x + d.x * R / 2, muzzle.z + d.z * R / 2, R / 2 + 2, q => { const k = inCone(_c.set(q.x, q.y, q.z), 0.5); if (k) G.props.knock(q, _b.copy(d).multiplyScalar(22 * k).setY(6), muzzle); });
    const h = G.wanted.heli; if (h && !h.down && inCone(h.pos, 0)) G.wanted.hitHeli(w.dmg);
    if (G.fauna) G.fauna.blast(_c.copy(muzzle).addScaledVector(d, R * 0.5), R * 0.5, w.dmg * 0.6);
    // the visible wave: expanding rings rushing down the cone, dust kicked off the ground, a heat ripple
    for (let i = 1; i <= 6; i++) { const q = muzzle.clone().addScaledVector(d, i * R / 7); G.vfx.timed(i * 0.03, () => { }, () => { G.vfx.shock(q, { radius: 1.2 + i * 1.6, color: 0xbfe6ff, life: 0.35, flat: false }); G.vfx.emit('dust', _c.set(q.x, G.world.groundAt(q.x, q.z) + 0.3, q.z), { n: 4, speed: 4, life: 0.9, size: 1.2, dir: _b.copy(d).multiplyScalar(9) }); }); }
    G.fx.flash(muzzle, 0xbfe6ff, 60, 0.08); G.shake = Math.max(G.shake, 0.45); P.vel.addScaledVector(d, -7); G.ents.panic(P.pos, 50);
  }
  marker(n, head) { G.ui.hitmarker(n.dead, head); if (n.dead && !n.counted) { n.counted = true; G.ui.killfeed && G.ui.killfeed(n, head); } }
  explode(p, w) {
    if (w.vortex && G.throwables && !w.burst) { G.throwables.vortex(p, w); return; }
    if (w.storm && G.specials) { G.specials.tornado(p, _a.set(-Math.sin(G.player.camYaw), 0, -Math.cos(G.player.camYaw))); G.vfx.shock(p, { radius: 6, color: 0x9fd8e8, life: 0.5 }); return; }
    if (w.cluster && !w.sub && G.specials) { G.specials.cluster(p, w, this); return; }
    G.fx.explosion(p, w.blast / 8); G.ents.blast(p, w.blast, w.dmg, 13, null);
    const h = G.wanted.heli; if (h && !h.down && !w.enemy && h.pos.distanceTo(p) < w.blast + 7) G.wanted.hitHeli(w.dmg * 1.2);   // only your blasts hurt the police helicopter
    if (G.air && !w.enemy) G.air.blast(p, w); if (G.fauna) G.fauna.blast(p, w.blast * 1.3, w.dmg);
    if (!w.enemy && G.ents.nearest(p, 80, n => n.kind === 'cop')) G.wanted.crime(1);
    const d = G.player.pos.distanceTo(p); if (d < w.blast + 3 && G.player.mode !== 'foot' && w.enemy) G.player.damage(w.dmg * (1 - d / (w.blast + 3)));
    if (d < w.blast && G.player.mode === 'foot') { G.player.damage(w.dmg * (w.enemy ? 0.7 : 0.35) * (1 - d / w.blast)); G.player.vel.addScaledVector(_a.subVectors(G.player.pos, p).normalize(), 12); }
  }
  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const P = this.projectiles[i], m = P.m; P.life -= dt;
      if (P.delay > 0) { P.delay -= dt; m.position.copy(this.muzzlePos(_a)); continue; }
      if (P.homing && P.homing.pos) { const t = P.homing, tp = _a.copy(t.pos).setY(t.pos.y + 1); const want = tp.sub(m.position).normalize().multiplyScalar(P.w.speed); P.vel.lerp(want, 1 - Math.exp(-(P.turn || 3.5) * dt)); if (t.dead || t.down) P.homing = null; }
      P.age = (P.age || 0) + dt; const rk = P.w.kind !== 'grenade';
      if (!rk) P.vel.y -= 18 * dt;
      else if (P.age > 0.12) { // motor burning: accelerate to full speed along the flight line
        const sp = P.vel.length(); if (sp < P.w.speed) P.vel.multiplyScalar(Math.min(P.w.speed, sp + 160 * dt) / sp); }
      const step = P.vel.length() * dt, dir = _b.copy(P.vel).normalize();
      let h = this.trace(m.position, dir, step + 0.3);
      if (P.enemy && (h.type === 'heli' || h.type === 'foe' || (h.type === 'car' && h.ent.ai === 'cop'))) h = { type: 'none', t: step, p: m.position.clone().addScaledVector(dir, step), n: { x: 0, y: 1, z: 0 } };   // enemy rounds never blow up their own side
      if (P.enemy && h.type === 'none') { const pp = G.player.pos, cx = pp.x - m.position.x, cy = pp.y + 1 - m.position.y, cz = pp.z - m.position.z, tt = clamp((cx * dir.x + cy * dir.y + cz * dir.z), 0, step); if ((cx - dir.x * tt) ** 2 + (cy - dir.y * tt) ** 2 + (cz - dir.z * tt) ** 2 < 2.2 * 2.2) h = { type: 'player', t: tt, n: { x: 0, y: 1, z: 0 }, p: new THREE.Vector3().copy(m.position).addScaledVector(dir, tt) }; }
      if (!P.enemy && h.type === 'none' && G.air) { const e = G.air.proximity(m.position, 9); if (e) h = { type: 'foe', t: 0, n: { x: 0, y: 1, z: 0 }, p: m.position.clone() }; }
      // never let a fast projectile tunnel through the ground between frames
      const gy = G.world.groundAt(m.position.x + dir.x * step, m.position.z + dir.z * step);
      if (h.type === 'none' && m.position.y + dir.y * step < gy + 0.08) h = { type: 'world', t: step, n: { x: 0, y: 1, z: 0 }, p: new THREE.Vector3().copy(m.position).addScaledVector(dir, step).setY(gy + 0.08) };
      if (h.type !== 'none' || P.life <= 0) {
        if (P.w.kind === 'grenade' && h.type === 'world' && P.life > 0 && P.bounces < 4) {
          // bounce off walls and ground, losing energy
          const n = _c.set(h.n.x, h.n.y, h.n.z); if (n.lengthSq() < 0.5) n.set(0, 1, 0); P.vel.reflect(n).multiplyScalar(0.45); m.position.copy(h.p).addScaledVector(n, 0.12); P.bounces++; G.audio.ping && G.audio.ping(h.p); continue;
        }
        m.position.copy(h.p); this.explode(m.position.clone(), P.w); G.scene.remove(m); this.projectiles.splice(i, 1); continue;
      }
      m.position.addScaledVector(dir, step); m.lookAt(_c.copy(m.position).add(dir));
      if (rk && P.age > 0.12) {
        // exhaust: flickering flame cone, hot particles and a thick smoke trail laid evenly along the path
        const fl = m.userData.flame; if (fl) { fl.visible = true; fl.scale.set(1, 1, 0.8 + Math.random() * 0.6); }
        const tail = _c.copy(m.position).addScaledVector(dir, -0.4 * m.scale.x), seg = P.prev.distanceTo(tail), k = Math.max(1, Math.min(8, Math.round(seg / 0.6)));
        for (let j = 0; j < k; j++) { const q = _a.lerpVectors(P.prev, tail, (j + Math.random()) / k); G.vfx.emit('smoke', q, { n: 1, speed: 0.5, life: 2.6 + Math.random(), size: 0.45 * m.scale.x, grow: 4.5, grav: -0.5, drag: 1.5 }); }
        G.vfx.emit('fire', tail, { n: 2, speed: 0.6, life: 0.14, size: 0.5 * m.scale.x, grow: 0.5, dir: _a.copy(dir).multiplyScalar(-8) });
        G.vfx.emit('glow', tail, { n: 1, speed: 0, life: 0.05, size: 1.1 * m.scale.x, color: 0xffb060 });
        P.prev.copy(tail);
      } else if (rk) { P.prev.copy(m.position); G.vfx.emit('smoke', m.position, { n: 1, speed: 0.4, life: 1, size: 0.25 }); }
      else if (Math.random() < 0.5) G.vfx.emit('smoke', m.position, { n: 1, speed: 0.2, life: 0.6, size: 0.12, grow: 2 });
    }
  }
}
