// Aircraft models and flight characteristics: a light propeller plane, a business jet (air.js), two fighter jets
// (a twin-tail air-superiority fighter and a black stealth fighter) and a military gunship helicopter.
import * as THREE from 'three';
import { makeHeli } from './rig.js';

// fixed-wing handling: thrust (m/s²), drag, stall speed, pitch/roll/turn rates, afterburner multiplier, hit points,
// guns (cannon) and missiles ('dumb' rockets or 'homing'), chase-camera distance and cockpit eye position
export const TYPES = {
  jet: { name: 'Business jet', thrust: 30, drag: 0.0028, stall: 38, pitch: 1.1, roll: 2.2, turn: 0.75, boost: 1.35, hp: 220, cannon: false, missiles: 'dumb', cam: 24, eye: [0, 0.75, 4.6], gear: 1.65 },
  prop: { name: 'Light aircraft', thrust: 17, drag: 0.0062, stall: 21, pitch: 1.4, roll: 2.6, turn: 1.0, boost: 1.3, hp: 140, cannon: false, missiles: 'dumb', cam: 15, eye: [0, 1.15, 0.6], gear: 1.25 },
  fighter: { name: 'Fighter jet', thrust: 50, drag: 0.0016, stall: 42, pitch: 1.9, roll: 3.8, turn: 1.25, boost: 2.3, hp: 420, cannon: true, missiles: 'homing', cam: 20, eye: [0, 1.25, 4.1], gear: 1.55, military: true },
  stealth: { name: 'Stealth fighter', thrust: 54, drag: 0.0015, stall: 45, pitch: 1.7, roll: 3.4, turn: 1.15, boost: 2.5, hp: 360, cannon: true, missiles: 'homing', cam: 21, eye: [0, 1.15, 4.4], gear: 1.5, military: true },
  airliner: { name: 'Airliner', thrust: 20, drag: 0.0019, stall: 58, pitch: 0.65, roll: 1.1, turn: 0.45, boost: 1.25, hp: 700, cannon: false, missiles: 'dumb', cam: 62, eye: [0, 1.3, 17.2], gear: 3.4, span: 17 },
  heli: { name: 'Helicopter', hp: 200, cannon: false, missiles: 'dumb', cam: 17, eye: [0, 0.55, 1.7], heli: true, boost: 1.5 },
  gunship: { name: 'Attack helicopter', hp: 380, cannon: true, missiles: 'homing', cam: 17, eye: [0, 0.55, 1.7], heli: true, military: true, boost: 1.6 },
};

let M = null;
function mats() {
  if (M) return M;
  const P = (col, r, m, cc = 1) => new THREE.MeshPhysicalMaterial({ color: col, roughness: r, metalness: m, clearcoat: cc, clearcoatRoughness: 0.2 });
  M = { grey: P(0x7e8790, 0.45, 0.5, 0.6), greyD: P(0x5c646c, 0.5, 0.5, 0.4), black: P(0x141618, 0.32, 0.55, 0.8), canopy: new THREE.MeshPhysicalMaterial({ color: 0x2a2412, roughness: 0.04, metalness: 0.9, clearcoat: 1, transparent: true, opacity: 0.85 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.35, metalness: 0.9 }), white: P(0xf2f2ee, 0.35, 0.2), red: P(0xc02020, 0.4, 0.2), glassD: new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.08, metalness: 0.6 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    core: new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    navR: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }), navG: new THREE.MeshBasicMaterial({ color: 0x20ff40, toneMapped: false }) };
  return M;
}
const flat = (shape, depth) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: depth * 0.3, bevelSegments: 1 }); g.translate(0, 0, -depth / 2); return g; };
// a wing planform drawn in (span x, chord z) and laid flat
function wing(pts, depth) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); const g = flat(s, depth); g.rotateX(Math.PI / 2); return g; }
// afterburner: an outer orange flame and a blue core, hidden until throttle opens
function burner(body, x, y, z, r) {
  const m = mats(), g = new THREE.Group(); g.position.set(x, y, z);
  const o = new THREE.Mesh(new THREE.ConeGeometry(r, r * 9, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -r * 4.5), m.flame), c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.6, r * 5, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -r * 2.5), m.core);
  g.add(o, c); g.visible = false; body.add(g); return g;
}
function navLights(body, span, y, z) { const m = mats(); for (const [s, mat] of [[-1, m.navR], [1, m.navG]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat); l.position.set(s * span, y, z); body.add(l); } }

// twin-tail air-superiority fighter in two-tone grey
export function makeFighter(scheme = 0) {
  const m = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = scheme === 1 ? m.greyD : m.grey;
  const pts = [[0.01, -7.2], [0.55, -7.0], [0.85, -5.6], [0.95, -2], [0.95, 2.5], [0.75, 4.6], [0.42, 6.6], [0.08, 8.4], [0.01, 8.6]].map(([r, z]) => new THREE.Vector2(r, z));
  const f = new THREE.Mesh(new THREE.LatheGeometry(pts, 20).rotateX(Math.PI / 2), skin); f.scale.set(1.25, 0.8, 1); f.castShadow = true; body.add(f);
  // chines and intakes either side of the cockpit
  for (const s of [-1, 1]) { const it = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 5.5), skin); it.position.set(s * 1.25, -0.2, 0.2); it.castShadow = true; body.add(it); const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.1), m.metal); mouth.position.set(s * 1.25, -0.2, 2.98); body.add(mouth); }
  const w = new THREE.Mesh(wing([[0, 3.2], [6.4, -2.2], [6.4, -3.6], [0, -3.8]], 0.18), skin); const w2 = w.clone(); w2.scale.x = -1; for (const q of [w, w2]) { q.position.set(0, -0.1, -0.6); q.castShadow = true; body.add(q); }
  const st = new THREE.Mesh(wing([[0, -4.6], [2.9, -6.4], [2.9, -7.3], [0, -7.0]], 0.12), skin); const st2 = st.clone(); st2.scale.x = -1; for (const q of [st, st2]) { q.position.y = -0.1; body.add(q); }
  for (const s of [-1, 1]) { const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(2.2, 0); fs.lineTo(3.4, 3.0); fs.lineTo(2.4, 3.0); fs.closePath(); const fg = flat(fs, 0.12); fg.rotateY(-Math.PI / 2); const fin = new THREE.Mesh(fg, skin); fin.position.set(s * 1.0, 0.45, -6.8); fin.rotation.z = -s * 0.32; fin.castShadow = true; body.add(fin); }
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.55, 0.62, 2.1), m.canopy); can.position.set(0, 0.55, 4.0); body.add(can);
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 1.2, 16, 1, true).rotateX(Math.PI / 2), m.metal); n.position.set(s * 0.6, -0.05, -7.4); body.add(n); }
  // missiles under the wings
  for (const s of [-1, 1]) for (const x of [3.2, 5.0]) { const ms = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 8).rotateX(Math.PI / 2), m.white); ms.position.set(s * x, -0.45, -1.4); body.add(ms); }
  const b1 = burner(body, -0.6, -0.05, -7.9, 0.45), b2 = burner(body, 0.6, -0.05, -7.9, 0.45);
  gear(body, [[0, 5.2], [-1.4, -1.6], [1.4, -1.6]], 1.55);
  navLights(body, 6.4, -0.05, -2.6);
  root.userData = { kind: 'fighter', burners: [b1, b2] }; return root;
}
// black stealth fighter: faceted diamond wing, canted tails, no round shapes
export function makeStealth() {
  const m = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const top = new THREE.Mesh(wing([[0, 8.5], [1.4, 5.2], [6.8, -2.8], [6.0, -4.2], [1.8, -3.0], [1.1, -5.6], [0, -5.0]], 0.5), m.black); const top2 = top.clone(); top2.scale.x = -1;
  for (const q of [top, top2]) { q.castShadow = true; body.add(q); }
  const hump = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0).scale(1.3, 0.75, 5.2), m.black); hump.position.set(0, 0.35, 1.2); hump.castShadow = true; body.add(hump);
  const can = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0).scale(0.55, 0.45, 1.8), m.canopy); can.position.set(0, 0.85, 4.2); body.add(can);
  for (const s of [-1, 1]) { const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(2.0, 0); fs.lineTo(2.9, 2.4); fs.lineTo(2.0, 2.4); fs.closePath(); const fg = flat(fs, 0.1); fg.rotateY(-Math.PI / 2); const fin = new THREE.Mesh(fg, m.black); fin.position.set(s * 1.5, 0.4, -5.2); fin.rotation.z = -s * 0.6; body.add(fin); }
  const b1 = burner(body, -0.55, 0.1, -5.6, 0.4), b2 = burner(body, 0.55, 0.1, -5.6, 0.4);
  gear(body, [[0, 5.5], [-1.6, -1], [1.6, -1]], 1.5);
  navLights(body, 6.7, 0.1, -3.2);
  root.userData = { kind: 'stealth', burners: [b1, b2] }; return root;
}
// a high-wing four-seat propeller plane in white with a coloured stripe
export function makeProp(col = 0xc02020) {
  const m = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const stripe = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.4, metalness: 0.2, clearcoat: 1 });
  const pts = [[0.01, -5.2], [0.22, -5.0], [0.45, -2.6], [0.7, -0.6], [0.72, 1.2], [0.6, 2.1], [0.5, 2.5], [0.01, 2.6]].map(([r, z]) => new THREE.Vector2(r, z));
  const f = new THREE.Mesh(new THREE.LatheGeometry(pts, 16).rotateX(Math.PI / 2), m.white); f.scale.set(1, 1.25, 1); f.castShadow = true; body.add(f);
  const band = new THREE.Mesh(new THREE.LatheGeometry(pts, 16).rotateX(Math.PI / 2), stripe); band.scale.set(1.02, 0.3, 1.01); band.position.y = -0.15; body.add(band);
  const w = new THREE.Mesh(new THREE.BoxGeometry(11, 0.16, 1.6), m.white); w.position.set(0, 0.95, 0.3); w.castShadow = true; body.add(w);
  for (const s of [-1, 1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.17, 1.62), stripe); tip.position.set(s * 5.1, 0.95, 0.3); body.add(tip); const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), m.metal); strut.position.set(s * 1.6, 0.25, 0.3); strut.rotation.z = s * 1.0; body.add(strut); }
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.55, 1.6), m.glassD); win.position.set(0, 0.6, 0.9); body.add(win);
  const hs = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 0.9), m.white); hs.position.set(0, 0.2, -4.6); body.add(hs);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(1.4, 0); fs.lineTo(1.9, 1.5); fs.lineTo(1.2, 1.5); fs.closePath(); const fg = flat(fs, 0.08); fg.rotateY(-Math.PI / 2); const fin = new THREE.Mesh(fg, stripe); fin.position.set(0.04, 0.3, -5.1); body.add(fin);
  const spin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 12).rotateX(Math.PI / 2), m.metal); spin.position.z = 2.85; body.add(spin);
  const prop = new THREE.Group(); prop.position.z = 2.75; body.add(prop); for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.05), m.metal); bl.rotation.z = i * Math.PI; bl.position.y = 0; prop.add(bl); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.0, depthWrite: false })); prop.add(disc);
  gear(body, [[0, 1.8], [-1.2, -0.2], [1.2, -0.2]], 1.25, 0.25);
  navLights(body, 5.5, 0.95, 0.3);
  root.userData = { kind: 'prop', prop, disc }; return root;
}
function gear(body, list, h, wr = 0.3) { const m = mats(); for (const [x, z] of list) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h - wr, 6), m.metal); st.position.set(x, -(h - wr) / 2 - 0.15, z); body.add(st); const wh = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.2, 12).rotateZ(Math.PI / 2), m.black); wh.position.set(x, -h + wr, z); body.add(wh); } }
// military gunship: the police helicopter airframe in olive drab with stub wings, rocket pods and a chin gun
export function makeGunship() {
  const h = makeHeli(), olive = new THREE.MeshPhysicalMaterial({ color: 0x3e4630, roughness: 0.55, metalness: 0.3, clearcoat: 0.4 }), m = mats();
  h.root.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x151a22) o.material = olive; }); h.beam.visible = false;
  const sw = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.9), olive); sw.position.set(0, -0.3, 0.2); h.root.add(sw);
  for (const s of [-1, 1]) { const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.6, 10).rotateX(Math.PI / 2), m.metal); pod.position.set(s * 1.9, -0.6, 0.2); h.root.add(pod); }
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8).rotateX(Math.PI / 2), m.metal); gun.position.set(0, -1.1, 2.6); h.root.add(gun);
  h.root.userData = { kind: 'gunship', rotor: h.rotor }; return h.root;
}
// mobile surface-to-air missile launcher: a six-wheel truck with a rotating four-missile rack
export function makeSAM() {
  const m = mats(), olive = new THREE.MeshStandardMaterial({ color: 0x4a5532, roughness: 0.7, metalness: 0.2 }), root = new THREE.Group();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.2), olive); cab.position.set(0, 1.4, 3.2); cab.castShadow = true; root.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.05), m.glassD); win.position.set(0, 1.85, 4.31); root.add(win);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 6.0), olive); bed.position.set(0, 0.9, -0.8); bed.castShadow = true; root.add(bed);
  for (const z of [3.2, -0.6, -2.6]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14).rotateZ(Math.PI / 2), m.black); w.position.set(s * 1.3, 0.15, z); root.add(w); }
  const rack = new THREE.Group(); rack.position.set(0, 1.5, -1.2); root.add(rack); const tilt = new THREE.Group(); tilt.rotation.x = -0.75; rack.add(tilt);
  for (const [x, y] of [[-0.45, 0.2], [0.45, 0.2], [-0.45, 0.85], [0.45, 0.85]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.2, 10).rotateX(Math.PI / 2), olive); t.position.set(x, y, 0.6); t.castShadow = true; tilt.add(t); const cap = new THREE.Mesh(new THREE.CircleGeometry(0.26, 10), m.white); cap.position.set(x, y, 2.71); tilt.add(cap); }
  const radar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 0.12), m.metal); radar.position.set(0, 3.0, 2.2); root.add(radar);
  root.userData = { kind: 'sam', rack }; return root;
}
// a twin-engine airliner in a white livery with a coloured tail
export function makeAirliner(tail = 0x1a4a9a) {
  const m = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: tail, roughness: 0.35, metalness: 0.2, clearcoat: 1 });
  const pts = [[0.01, -19], [0.9, -18.2], [2.0, -14], [2.3, -9], [2.3, 10], [2.1, 14], [1.4, 17.2], [0.5, 18.6], [0.01, 19]].map(([r, z]) => new THREE.Vector2(r, z));
  const f = new THREE.Mesh(new THREE.LatheGeometry(pts, 24).rotateX(Math.PI / 2), m.white); f.castShadow = true; body.add(f);
  const belly = new THREE.Mesh(new THREE.LatheGeometry(pts, 24).rotateX(Math.PI / 2), paint); belly.scale.set(1.01, 0.35, 1.0); belly.position.y = -0.95; body.add(belly);
  for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.4), m.glassD); w.position.set(s * 2.31, 0.6, 12 - i * 0.95); w.rotation.y = s * Math.PI / 2; body.add(w); }
  const ck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.6), m.glassD); ck.position.set(0, 1.1, 17.1); ck.rotation.x = -0.6; body.add(ck);
  const w = new THREE.Mesh(wing([[0, 5], [17, -4], [17, -6], [0, -2.6]], 0.45), m.white); const w2 = w.clone(); w2.scale.x = -1; for (const q of [w, w2]) { q.position.set(0, -1.2, 0); q.castShadow = true; body.add(q); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.05, 4.2, 18).rotateX(Math.PI / 2), m.grey); e.position.set(s * 6, -2.4, 2.2); e.castShadow = true; body.add(e); const fan = new THREE.Mesh(new THREE.CircleGeometry(1.1, 18), m.metal); fan.position.set(s * 6, -2.4, 4.31); body.add(fan); }
  const hs = new THREE.Mesh(wing([[0, -13.5], [6.5, -18], [6.5, -19.2], [0, -18.6]], 0.25), m.white); const hs2 = hs.clone(); hs2.scale.x = -1; for (const q of [hs, hs2]) { q.position.y = 0.6; body.add(q); }
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(5.2, 0); fs.lineTo(7.4, 7); fs.lineTo(4.6, 7); fs.closePath(); const fg = flat(fs, 0.3); fg.rotateY(-Math.PI / 2); const fin = new THREE.Mesh(fg, paint); fin.position.set(0.15, 1.6, -18.8); fin.castShadow = true; body.add(fin);
  gear(body, [[0, 14], [-3, -1], [3, -1]], 3.4, 0.6);
  navLights(body, 17, -1.2, -5);
  root.userData = { kind: 'airliner' }; return root;
}
