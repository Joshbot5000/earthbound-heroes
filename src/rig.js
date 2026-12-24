// People: an articulated body built from lathed, tapered shapes (torso, pelvis, limbs, hands, shoes,
// a face with eyes, nose and ears, hair), dressed per role and region. Hero suits use patterned,
// glowing materials. Shared by heroes, civilians, the Syndicate and police.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, damp } from './util.js';
import { blobTex } from './vehicles.js';
import { bodyGeometry, bodyMaterial, headGeometry, hairGeometry } from './body.js';
import ANIM from './anims.json';
import { hairModel, hairTextures, pickHair, EMPTY } from './hair.js';

// ---------- motion-captured clips (Universal Animation Library, CC0) ----------
// Baked offline into this rig's own joint channels (tools/bakeanim.mjs), so any character can play them with no
// model or mixer at runtime. sampleClip(name, t, mirror) -> pose channels; a mirrored clip swaps left and right.
const MIR = { aLx: 'aRx', aRx: 'aLx', aLy: 'aRy', aRy: 'aLy', aLz: 'aRz', aRz: 'aLz', fL: 'fR', fR: 'fL', lLx: 'lRx', lRx: 'lLx', sL: 'sR', sR: 'sL', ankL: 'ankR', ankR: 'ankL', lLz: 'lRz', lRz: 'lLz' };
const NEG = new Set(['lLz', 'lRz', 'aLy', 'aRy', 'aLz', 'aRz', 'chestY', 'pelY', 'bodyZ', 'roll']);
export const CLIPS = ANIM.clips;
export function clipLen(name) { const c = CLIPS[name]; return c ? c.d : 0; }
export function sampleClip(name, t, out, w = 1, mirror = false, loop = false) {
  const c = CLIPS[name]; if (!c) return out; const f = (loop ? ((t % c.d) + c.d) % c.d : Math.min(Math.max(t, 0), c.d)) * ANIM.fps, i = Math.min(c.n - 1, Math.floor(f)), j = Math.min(c.n - 1, loop && i === c.n - 1 ? 0 : i + 1), u = f - i;
  for (const k in c.ch) { const a = c.ch[k], v = a[i] + (a[j] - a[i]) * u, key = mirror ? (MIR[k] || k) : k, val = mirror && NEG.has(k) ? -v : v;
    out[key] = out[key] === undefined ? val : out[key] + (val - out[key]) * w; }
  return out;
}

const V2 = THREE.Vector2;
function lathe(profile, seg = 14) { if (profile[0][1] > profile[profile.length - 1][1]) profile = profile.slice().reverse(); const g = new THREE.LatheGeometry(profile.map(([r, y]) => new V2(Math.max(0.001, r), y)), seg); g.computeVertexNormals(); return g; }
// tapered limb from y=0 down to -L with rounded ends
function limb(r0, r1, L, bulge = 0, at = 0.4) {
  const pts = [[0.001, r0 * 0.9]];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push([Math.sin(a) * r0, Math.cos(a) * r0 * 0.9]); }
  for (let i = 1; i <= 8; i++) { const t = i / 8, y = -t * L, b = bulge * Math.sin(clamp((t - at + 0.3) / 0.6, 0, 1) * Math.PI); pts.push([lerp(r0, r1, t) + b, y]); }
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push([Math.cos(a) * r1, -L - Math.sin(a) * r1 * 0.9]); }
  return lathe(pts, 14);
}
// smoothstep-shaped bump centred on c with half-width w
const bump = (t, c, w) => { const d = Math.abs(t - c) / w; return d >= 1 ? 0 : (1 - d * d) * (1 - d * d); };
function sculptTorso(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = y / 0.6;
    const sx = 1 + 0.07 * bump(t, 0.8, 0.2) - 0.06 * bump(t, 0.3, 0.2);            // broad shoulders, slimmer waist
    let sz = z > 0 ? 0.66 + 0.1 * bump(t, 0.68, 0.18) + 0.03 * bump(t, 0.15, 0.15) : 0.6 + 0.05 * bump(t, 0.72, 0.2);   // chest forward, flatter back
    if (t > 0.8) { y -= Math.abs(x) * 0.45 * (t - 0.8) / 0.2; sz *= 1 - 0.12 * (t - 0.8) / 0.2; }         // shoulders slope down to the arms
    x *= sx; z *= sz;
    if (z > 0 && t > 0.55 && t < 0.82) z += 0.012 * bump(Math.abs(x), 0.07, 0.07) * bump(t, 0.68, 0.14);   // pectorals
    p.setXYZ(i, x, y, z); }
  g.computeVertexNormals(); return g;
}
// the face as one mesh: skull, jaw and chin, cheekbones, brow ridge, nose with a bridge, ears, a hint of lips
function faceGeo() {
  const parts = [], add = (g, x, y, z) => { g.translate(x, y, z); parts.push(g.index ? g.toNonIndexed() : g); };
  const skull = new THREE.SphereGeometry(0.112, 28, 20); skull.scale(0.86, 1.06, 0.98); add(skull, 0, 0, 0);
  const jaw = new THREE.SphereGeometry(0.08, 20, 12); jaw.scale(0.95, 0.72, 1.02); add(jaw, 0, -0.052, 0.022);
  const chin = new THREE.SphereGeometry(0.03, 12, 8); chin.scale(1.1, 0.8, 0.8); add(chin, 0, -0.098, 0.072);
  for (const s of [-1, 1]) { const ch = new THREE.SphereGeometry(0.03, 12, 8); ch.scale(1, 0.7, 0.8); add(ch, s * 0.048, -0.008, 0.075);
    const ear = new THREE.SphereGeometry(0.025, 10, 8); ear.scale(0.38, 1.05, 0.72); add(ear, s * 0.097, 0.003, -0.006); }
  const brow = new THREE.CapsuleGeometry(0.016, 0.07, 4, 10); brow.rotateZ(Math.PI / 2); brow.scale(1, 0.75, 0.9); add(brow, 0, 0.045, 0.09);
  const bridge = new THREE.CylinderGeometry(0.008, 0.014, 0.05, 8); bridge.rotateX(0.35); add(bridge, 0, 0.012, 0.106);
  const tip = new THREE.SphereGeometry(0.017, 12, 8); tip.scale(1.15, 0.85, 1); add(tip, 0, -0.015, 0.117);
  const lip = new THREE.CapsuleGeometry(0.008, 0.03, 4, 8); lip.rotateZ(Math.PI / 2); add(lip, 0, -0.05, 0.1);
  return mergeGeometries(parts);   // each part keeps its own smooth normals
}
// a hand: palm, four slightly curled fingers and a thumb, as one mesh
function handGeo(side) {
  const parts = [], add = g => parts.push(g.index ? g.toNonIndexed() : g);
  const palm = new THREE.SphereGeometry(0.042, 14, 10); palm.scale(0.82, 1.05, 0.48); palm.translate(0, -0.29, 0.004); add(palm);
  for (let k = 0; k < 4; k++) { const L = [0.036, 0.042, 0.04, 0.032][k], f = new THREE.CapsuleGeometry(0.0085, L, 3, 8); f.translate(0, -L / 2, 0); f.rotateX(-0.35 - k * 0.04); f.translate((k - 1.5) * 0.018, -0.325, 0.006); add(f); }
  const th = new THREE.CapsuleGeometry(0.01, 0.034, 3, 8); th.translate(0, -0.017, 0); th.rotateZ(side * 0.7); th.rotateX(-0.5); th.translate(side * -0.03, -0.275, 0.022); add(th);
  return mergeGeometries(parts);
}
const G0 = {};
function geos() {
  if (G0.torso) return G0;
  // torso: a lathe sculpted afterwards - shoulders broaden into a sloping yoke, the chest is deeper than the back,
  // the waist nips in, the shoulder blades and pectorals read in the lighting
  G0.torso = sculptTorso(lathe([[0.001, 0.0], [0.128, 0.0], [0.134, 0.05], [0.142, 0.13], [0.152, 0.2], [0.168, 0.29], [0.18, 0.37], [0.186, 0.42], [0.184, 0.47], [0.17, 0.52], [0.13, 0.565], [0.075, 0.595], [0.001, 0.6]], 30));
  G0.pelvis = lathe([[0.001, 0.1], [0.135, 0.1], [0.16, 0.03], [0.165, -0.04], [0.15, -0.1], [0.11, -0.14], [0.001, -0.15]], 16); G0.pelvis.scale(1, 1, 0.72);
  G0.upper = limb(0.066, 0.048, 0.27, 0.012, 0.25); G0.fore = limb(0.05, 0.034, 0.25, 0.01, 0.2);
  G0.thigh = limb(0.094, 0.058, 0.39, 0.01, 0.25); G0.shin = limb(0.06, 0.04, 0.39, 0.016, 0.22);
  G0.shoulder = new THREE.SphereGeometry(0.068, 20, 14); G0.shoulder.scale(1, 0.92, 0.95);
  G0.neck = lathe([[0.001, -0.06], [0.058, -0.06], [0.05, -0.02], [0.047, 0.02], [0.05, 0.06], [0.001, 0.06]], 18);
  G0.head = new THREE.SphereGeometry(0.112, 24, 18); G0.head.scale(0.86, 1.06, 0.98);
  G0.face = faceGeo();
  G0.jaw = new THREE.SphereGeometry(0.08, 16, 10); G0.jaw.scale(0.95, 0.75, 1);
  G0.nose = new THREE.ConeGeometry(0.018, 0.045, 8); G0.nose.rotateX(Math.PI / 2 + 0.3);
  G0.ear = new THREE.SphereGeometry(0.025, 8, 6); G0.ear.scale(0.4, 1, 0.7);
  G0.eye = new THREE.SphereGeometry(0.014, 10, 8);
  G0.hand = new THREE.SphereGeometry(0.045, 12, 8); G0.hand.scale(0.75, 1.15, 0.5);
  G0.handL = handGeo(1); G0.handR = handGeo(-1);
  G0.thumb = new THREE.CapsuleGeometry(0.013, 0.03, 3, 6);
  G0.shoe = new THREE.SphereGeometry(0.06, 20, 12); G0.shoe.scale(0.85, 0.62, 2.0); G0.shoe.translate(0, 0, 0.012);
  G0.sole = new THREE.BoxGeometry(0.1, 0.02, 0.26);
  G0.hair = new THREE.SphereGeometry(0.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55); G0.hair.scale(0.9, 1.05, 1.02);
  G0.hairLong = new THREE.SphereGeometry(0.125, 16, 12, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.85); G0.hairLong.scale(0.92, 1.1, 1.05);
  G0.bun = new THREE.SphereGeometry(0.05, 10, 8);
  G0.helmet = new THREE.SphereGeometry(0.128, 24, 16); G0.helmet.scale(0.9, 1.07, 1.02);
  G0.lens = new THREE.SphereGeometry(0.03, 12, 8); G0.lens.scale(1.4, 0.65, 0.4);
  G0.custodian = lathe([[0.001, 0.26], [0.04, 0.255], [0.09, 0.22], [0.115, 0.15], [0.125, 0.06], [0.13, 0.0], [0.001, 0.0]], 18);
  G0.cap = new THREE.CylinderGeometry(0.125, 0.12, 0.07, 18); G0.visor = new THREE.CylinderGeometry(0.13, 0.13, 0.012, 18, 1, false, -Math.PI / 2, Math.PI);
  G0.skirt = lathe([[0.001, 0.08], [0.16, 0.08], [0.2, -0.2], [0.26, -0.55], [0.001, -0.55]], 18); G0.skirt.scale(1, 1, 0.8);
  G0.sari = lathe([[0.001, 0.08], [0.16, 0.08], [0.19, -0.3], [0.21, -0.85], [0.001, -0.85]], 18); G0.sari.scale(1, 1, 0.82);
  G0.vest = sculptTorso(lathe([[0.001, 0.02], [0.14, 0.02], [0.148, 0.13], [0.16, 0.2], [0.176, 0.29], [0.188, 0.37], [0.194, 0.42], [0.19, 0.47], [0.001, 0.48]], 30)); G0.vest.scale(1.03, 1, 1.06);
  G0.hood = new THREE.SphereGeometry(0.135, 18, 12, Math.PI * 0.2, Math.PI * 1.6, 0, Math.PI * 0.75); G0.hood.scale(0.95, 1.08, 1.1);
  G0.shadow = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
  return G0;
}
let shadowMat = null;

// patterned suit textures for the heroes
const suitTex = {};
function suitTexture(kind) {
  if (suitTex[kind]) return suitTex[kind];
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), e = document.createElement('canvas'); e.width = e.height = 256; const y = e.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); y.fillStyle = '#000'; y.fillRect(0, 0, 256, 256);
  if (kind === 'web') { x.strokeStyle = '#666'; y.strokeStyle = '#37f5d6'; for (const z of [x, y]) { z.lineWidth = 2; for (let i = 0; i < 9; i++) { z.beginPath(); z.moveTo(i * 32, 0); z.lineTo(i * 32 + 16, 256); z.stroke(); } for (let j = 0; j < 9; j++) { z.beginPath(); for (let i = 0; i <= 8; i++) z.lineTo(i * 32, j * 32 + Math.sin(i) * 4 + 8); z.stroke(); } } }
  else if (kind === 'magma') { for (let i = 0; i < 60; i++) { let px = Math.random() * 256, py = Math.random() * 256; y.strokeStyle = `rgb(255,${90 + Math.random() * 80 | 0},20)`; x.strokeStyle = '#555'; for (const z of [x, y]) { z.lineWidth = 1 + Math.random() * 2; z.beginPath(); z.moveTo(px, py); } for (let k = 0; k < 6; k++) { px += (Math.random() - 0.5) * 40; py += (Math.random() - 0.5) * 40; x.lineTo(px, py); y.lineTo(px, py); } x.stroke(); y.stroke(); } }
  else if (kind === 'ice') { for (let i = 0; i < 70; i++) { const px = Math.random() * 256, py = Math.random() * 256, s = 10 + Math.random() * 30; x.fillStyle = `rgb(${200 + Math.random() * 55 | 0},${215 + Math.random() * 40 | 0},255)`; x.beginPath(); x.moveTo(px, py - s); x.lineTo(px + s * 0.6, py); x.lineTo(px, py + s); x.lineTo(px - s * 0.6, py); x.fill(); } y.strokeStyle = '#9fe8ff'; y.lineWidth = 1; for (let i = 0; i < 30; i++) { y.beginPath(); y.moveTo(Math.random() * 256, Math.random() * 256); y.lineTo(Math.random() * 256, Math.random() * 256); y.stroke(); } }
  else if (kind === 'circuit') { x.strokeStyle = '#777'; y.strokeStyle = '#7dff3a'; for (let i = 0; i < 40; i++) { let px = Math.floor(Math.random() * 16) * 16, py = Math.floor(Math.random() * 16) * 16; for (const z of [x, y]) { z.lineWidth = 2; z.beginPath(); z.moveTo(px, py); } for (let k = 0; k < 4; k++) { if (Math.random() < 0.5) px += (Math.random() < 0.5 ? -1 : 1) * 32; else py += (Math.random() < 0.5 ? -1 : 1) * 32; x.lineTo(px, py); y.lineTo(px, py); } x.stroke(); y.stroke(); y.fillStyle = '#7dff3a'; y.fillRect(px - 3, py - 3, 6, 6); } }
  const a = new THREE.CanvasTexture(c), b = new THREE.CanvasTexture(e); for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace; }
  return suitTex[kind] = { map: a, emissive: b };
}

// o: { skin, top, bottom, shoes, hair, hairStyle, sleeves, skirt, sari, scale, suit, glow, pattern, accent, helmet, lenses, headwear, vest, hood }
export function makeRig(o) {
  const g = geos(), mats = [];
  const mk = (color, extra = {}) => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: extra.rough ?? 0.75, metalness: extra.metal ?? 0, sheen: extra.sheen ?? 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).multiplyScalar(0.6), ...extra.mat }); mats.push(m); return m; };
  const skin = mk(o.skin ?? 0xc68e62, { rough: 0.55, sheen: 0.2 });
  let top, bottom, shoes;
  if (o.suit !== undefined) {
    const t = o.pattern ? suitTexture(o.pattern) : null;
    top = mk(o.suit, { rough: o.rough ?? 0.42, metal: o.metal ?? 0.15, sheen: 0.8, mat: t ? { map: t.map, emissiveMap: t.emissive, emissive: new THREE.Color(0xffffff), emissiveIntensity: o.glowK ?? 1.4 } : {} });
    bottom = o.second !== undefined ? mk(o.second, { rough: 0.45, metal: o.metal ?? 0.15, sheen: 0.8, mat: t ? { map: t.map, emissiveMap: t.emissive, emissive: new THREE.Color(0xffffff), emissiveIntensity: (o.glowK ?? 1.4) * 0.7 } : {} }) : top;
    shoes = mk(o.boots ?? 0x18191c, { rough: 0.4, metal: 0.3 });
  } else { top = mk(o.top ?? 0x4a5a7a); bottom = mk(o.bottom ?? 0x2a2e38, { rough: 0.8 }); shoes = mk(o.shoes ?? 0x1c1c1e, { rough: 0.45 }); }
  const accent = mk(o.accent ?? 0x222222, { rough: 0.3, mat: { emissive: new THREE.Color(o.accent ?? 0), emissiveIntensity: o.accentGlow ?? 0 } });
  const hairM = mk(o.hair ?? 0x2a1a10, { rough: 0.48, sheen: 1, mat: { sheenRoughness: 0.35, sheenColor: new THREE.Color(o.hair ?? 0x2a1a10).lerp(new THREE.Color(0xffffff), 0.35) } });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 0.94; body.rotation.order = 'YXZ';
  const add = (geo, mat, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; parent.add(m); return m; };
  const piv = (p, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); p.add(q); return q; };
  // the skeleton: the same pivots as always, so every animation drives the sculpted body unchanged
  const chest = piv(body, 0, 0.06, 0); chest.rotation.order = 'YXZ'; const neck = piv(chest, 0, 0.6, 0), head = piv(neck, 0, 0.13, 0.008);
  const shL = piv(chest, 0.188, 0.5, 0), shR = piv(chest, -0.188, 0.5, 0), armL = piv(shL, 0.02, -0.02, 0), armR = piv(shR, -0.02, -0.02, 0), foreL = piv(armL, 0, -0.29, 0), foreR = piv(armR, 0, -0.29, 0);
  armL.rotation.order = armR.rotation.order = 'XZY'; const legL = piv(body, 0.095, -0.05, 0), legR = piv(body, -0.095, -0.05, 0), shinL = piv(legL, 0, -0.41, 0), shinR = piv(legR, 0, -0.41, 0);
  const fem = o.fem ? 1 : 0, suited = o.suit !== undefined;
  const sleeve = suited || o.sleeves === 'long' ? 1 : o.sleeves === 'short' ? 0.1 : 0.27;
  const tex = suited && o.pattern ? suitTexture(o.pattern) : null;
  const bm = bodyMaterial({ skin: o.skin ?? 0xc68e62, top: suited ? o.suit : o.top ?? 0x4a5a7a, bottom: suited ? (o.second ?? o.suit) : o.bottom ?? 0x2a2e38, sleeve, neckTop: suited && o.helmet, suit: suited,
    seam: o.accent ?? 0x000000, seamK: suited ? (o.accentGlow ?? 0) * 0.6 : 0, map: tex && tex.map, emissiveMap: tex && tex.emissive, patK: tex ? (o.glowK ?? 1.4) * 0.6 : 0,
    roughTop: suited ? o.rough ?? 0.42 : 0.8, roughBot: suited ? o.rough ?? 0.45 : 0.85, metal: suited ? (o.metal ?? 0.15) : 0 });
  mats.push(bm);
  // bind: arms in a relaxed A-pose and legs slightly apart, then the skinned body is attached
  armL.rotation.z = 0.32; armR.rotation.z = -0.32; legL.rotation.z = 0.06; legR.rotation.z = -0.06; root.updateMatrixWorld(true);
  const list = [body, chest, neck, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR], B = { body, chest, neck, armL, foreL, armR, foreR, legL, shinL, legR, shinR, list };
  const skel = new THREE.Skeleton(list), meshes = [];
  for (const lo of [false, true]) { const sm = new THREE.SkinnedMesh(bodyGeometry(fem, B, lo), bm); sm.castShadow = true; sm.receiveShadow = false; root.add(sm); sm.updateMatrixWorld(true); sm.bind(skel, sm.matrixWorld); sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.4); sm.visible = !lo; meshes.push(sm); }
  armL.rotation.z = armR.rotation.z = legL.rotation.z = legR.rotation.z = 0;
  // the head: a finer sculpture riding the head joint; heroes get a smooth cowl
  const swaps = []; const hm0 = add(headGeometry(fem, !!o.helmet), bm, head); swaps.push([hm0, headGeometry(fem, !!o.helmet), headGeometry(fem, !!o.helmet, true)]);
  if (o.skirt) add(g.skirt, mk(o.skirtCol ?? o.bottom ?? 0x6a2a4a), body, 0, -0.02, 0);
  if (o.sari) add(g.sari, mk(o.sariCol ?? 0xc0306a, { sheen: 1 }), body, 0, -0.02, 0);
  if (o.vest) add(g.vest, mk(o.vest, { rough: 0.5, mat: { emissive: new THREE.Color(o.vest), emissiveIntensity: 0.15 } }), chest, 0, 0.0, 0.004);
  if (o.emblem) { const e = add(new THREE.CircleGeometry(0.04, 6), accent, chest, 0, 0.385, 0.112); e.rotation.x = -0.12; }
  if (o.helmet) {
    for (const s of [-1, 1]) { const l = add(g.lens, mk(0xffffff, { rough: 0.1, mat: { emissive: new THREE.Color(o.lenses ?? 0xffffff), emissiveIntensity: 2.5 } }), head, s * 0.04, 0.025, 0.1); l.rotation.z = s * 0.25; l.rotation.y = s * 0.35; }
  } else {
    for (const s of [-1, 1]) { const eye = add(g.eye2 || (g.eye2 = new THREE.SphereGeometry(0.0118, 14, 10)), mk(0xd8d0c6, { rough: 0.12 }), head, s * 0.036, 0.025, 0.094, false); add(g.iris || (g.iris = new THREE.SphereGeometry(0.0072, 12, 8).scale(1, 1, 0.5)), mk(o.eyes ?? 0x3a2a1c, { rough: 0.05 }), eye, 0, 0, 0.0095, false); }
    if (o.hood) add(g.hood, top, head, 0, 0.01, -0.01);
    else if (o.hairStyle !== 'bald') { const hs = o.hairStyle === 'long' ? 'long' : o.hairStyle === 'bun' ? 'bun' : 'short', hm2 = hairModel(pickHair(hs, fem, o.hairR ?? Math.random()));
      if (hm2) { Object.assign(hairM, hairTextures(hm2.tex)); hairM.side = THREE.DoubleSide; hairM.color.multiplyScalar(1.25); hairM.needsUpdate = true; swaps.push([add(hm2.geo, hairM, head), hm2.geo, hairGeometry(hs, true)]); }
      else swaps.push([add(hairGeometry(hs), hairM, head), hairGeometry(hs), hairGeometry(hs, true)]); }
    // modelled eyebrows for everyone, and a beard on some of the men
    { const browM = mk(o.hair ?? 0x2a1a10, { rough: 0.6, sheen: 0.6, mat: { side: THREE.DoubleSide, ...hairTextures(1) } }), bw = hairModel(fem ? 'Eyebrows_Female' : 'Eyebrows_Regular'); browM.color.multiplyScalar(1.1);
      if (bw) swaps.push([add(bw.geo, browM, head, 0, 0, 0, false), bw.geo, EMPTY]);
      if (!fem && (o.beard ?? Math.random() < 0.22)) { const bd = hairModel('Hair_Beard'); if (bd) swaps.push([add(bd.geo, browM, head, 0, 0, 0, false), bd.geo, EMPTY]); } }
    if (o.headwear === 'custodian') { add(g.custodian, mk(0x10141c, { rough: 0.4 }), head, 0, 0.06, -0.005); add(new THREE.CircleGeometry(0.03, 8), mk(0xc0c4c8, { metal: 1, rough: 0.2 }), head, 0, 0.17, 0.112); }
    if (o.headwear === 'cap') { add(g.cap, mk(o.capCol ?? 0x14182a, { rough: 0.6 }), head, 0, 0.1, 0); add(g.visor, mk(0x111111, { rough: 0.3 }), head, 0, 0.07, 0.05); }
    if (o.mask) add(new THREE.SphereGeometry(0.115, 16, 8, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.5, Math.PI * 0.22), mk(o.mask, { rough: 0.6 }), head, 0, 0.0, 0.006);
  }
  const hm = o.gloves !== undefined ? mk(o.gloves, { rough: 0.4, metal: 0.2, mat: { emissive: new THREE.Color(o.accent ?? 0), emissiveIntensity: (o.accentGlow ?? 0) * 0.4 } }) : skin;
  add(g.handL, hm, foreL, 0, 0.01, 0); add(g.handR, hm, foreR, 0, 0.01, 0);
  const sole = mk(0xd8d4cc, { rough: 0.9 });
  const ankles = [shinL, shinR].map(b => { const a = piv(b, 0, -0.405, 0.0); add(g.shoe, shoes, a, 0, -0.025, 0.05); add(g.sole, sole, a, 0, -0.06, 0.05, false); return a; });
  if (!shadowMat) shadowMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.7 });
  const shadow = new THREE.Mesh(g.shadow, shadowMat); shadow.position.y = 0.03; shadow.renderOrder = -1; root.add(shadow);
  if (o.scale) root.scale.setScalar(o.scale);
  const setLod = far => { if (meshes[1].visible === far) return; meshes[0].visible = !far; meshes[1].visible = far; for (const [m, hi, lo] of swaps) m.geometry = far ? lo : hi; };
  return { root, body, chest, neck, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, mats, phase: Math.random() * 6, gph: Math.random(), pose: {}, shadow, setLod, skel, ankL: ankles[0], ankR: ankles[1] };
}
export function setRigOpacity(r, a) { for (const m of r.mats) { m.transparent = a < 1; m.opacity = a; m.depthWrite = a > 0.5; } }
export function tintRig(r, color, k) { for (const m of r.mats) { if (!m.userData.base) m.userData.base = m.emissive.clone(), m.userData.bi = m.emissiveIntensity, m.userData.bm = m.emissiveMap; if (k > 0) { m.emissive.set(color); m.emissiveIntensity = k; m.emissiveMap = null; } else { m.emissive.copy(m.userData.base); m.emissiveIntensity = m.userData.bi; m.emissiveMap = m.userData.bm; } m.needsUpdate = true; } }

// civilians dressed for the place
const SKIN = { india: [0x8d5a3a, 0x9a6440, 0x7a4a30, 0xa8724a, 0x6e432a], uk: [0xf1cfae, 0xe8b98f, 0xc68e62, 0x8d5a3a, 0x5a3a26, 0xe0b090], us: [0xf1cfae, 0xe0b090, 0xc68e62, 0x8d5a3a, 0x5a3a26], default: [0xf1cfae, 0xe8b98f, 0xc68e62, 0x8d5a3a, 0xd0a080] };
const pick = a => a[Math.random() * a.length | 0];
export function civilianLook(regKey) {
  const R = Math.random, warm = regKey === 'india' || regKey === 'gulf' || regKey === 'africa' || regKey === 'latam', female = R() < 0.5;
  const tops = regKey === 'uk' ? [0x1c1e24, 0x2a3442, 0x4a3a2c, 0x6a6e74, 0x3a4a3a, 0x7a2a2a, 0x223a5a, 0xc8c2b4] : regKey === 'india' ? [0xf0ece0, 0x6a8ac0, 0xe0c060, 0xc04060, 0x40a080, 0xd87030, 0xf4f4f4, 0x8a4ab0] : [0x2a3442, 0xd8d4cc, 0x6a2a2a, 0x2a5a8a, 0x3a3a3a, 0x8a8a4a, 0xc86a3a, 0x4a6a4a];
  const o = { fem: female, skin: pick(SKIN[regKey] || SKIN.default), top: pick(tops), bottom: pick([0x1e2430, 0x2a2a2e, 0x3a4a6a, 0x5a4a3a, 0x7a7466, 0x1a1a1a]), shoes: pick([0x1a1a1a, 0x3a2a1a, 0xe8e8e8, 0x6a4a2a]),
    hair: regKey === 'india' || regKey === 'eastasia' || regKey === 'japan' ? pick([0x0e0a08, 0x1a120c, 0x24180e]) : pick([0x1a120c, 0x3a2414, 0x6a4a2a, 0xb08a50, 0x8a8a88, 0x24180e]),
    hairStyle: female ? pick(['long', 'long', 'bun', 'short']) : pick(['short', 'short', 'short', 'bald']), sleeves: warm ? pick(['short', 'short', 'long']) : pick(['long', 'long', 'short']), scale: (female ? 0.93 : 1) * (0.95 + R() * 0.1) };
  if (female && regKey === 'india' && R() < 0.55) { o.sari = true; o.sariCol = pick([0xc0306a, 0xe08a20, 0x2a8a6a, 0x8a2ab0, 0xd0b020, 0x2050c0, 0xc02020]); o.top = new THREE.Color(o.sariCol).multiplyScalar(0.8).getHex(); o.sleeves = 'short'; o.hairStyle = 'bun'; }
  else if (female && R() < 0.35) { o.skirt = true; o.skirtCol = pick([0x2a2a3a, 0x6a2a4a, 0x2a4a6a, 0x8a6a4a]); }
  if (!warm && R() < 0.3) o.top = pick([0x1a1a1a, 0x2a2a30, 0x4a3a2a]);
  return o;
}
export function copLook(regKey) {
  if (regKey === 'uk') return { skin: pick(SKIN.uk), top: 0x0c0e14, bottom: 0x0c0e14, shoes: 0x0a0a0a, vest: 0xd8f020, sleeves: 'long', hairStyle: 'short', headwear: Math.random() < 0.6 ? 'custodian' : 'cap', capCol: 0x0c0e14, hair: 0x2a1a10, gloves: 0x0a0a0a };
  if (regKey === 'india') return { skin: pick(SKIN.india), top: 0xb09a68, bottom: 0xa8925e, shoes: 0x2a1a10, sleeves: 'short', hairStyle: 'short', headwear: 'cap', capCol: 0x1a2a6a, hair: 0x0e0a08 };
  if (regKey === 'us') return { skin: pick(SKIN.us), top: 0x141c30, bottom: 0x141c30, shoes: 0x0a0a0a, sleeves: 'short', hairStyle: 'short', headwear: 'cap', capCol: 0x141c30, hair: 0x2a1a10 };
  return { skin: pick(SKIN.default), top: 0x1a2a4a, bottom: 0x1a2030, shoes: 0x0a0a0a, sleeves: 'long', hairStyle: 'short', headwear: 'cap', capCol: 0x1a2030, hair: 0x2a1a10, vest: Math.random() < 0.4 ? 0xd8f020 : undefined };
}
export function soldierLook() { return { skin: pick(SKIN.default), top: 0x4f5a36, bottom: 0x47512f, shoes: 0x1a1612, vest: 0x3c4428, sleeves: 'long', hairStyle: 'short', headwear: 'cap', capCol: 0x3e4a2c, hair: 0x1a120c, gloves: 0x2a2a22, scale: 1.04 }; }
export function thugLook(heavy) {
  return heavy ? { skin: pick(SKIN.default), top: 0x2a0e12, bottom: 0x141418, shoes: 0x0a0a0a, sleeves: 'long', hood: true, mask: 0x111111, accent: 0xff2a3a, accentGlow: 2, emblem: true, scale: 1.25, gloves: 0x111111 }
    : { skin: pick(SKIN.default), top: pick([0x1a1b20, 0x2a2c30, 0x3a1418]), bottom: 0x16171b, shoes: 0x0a0a0a, sleeves: 'long', hood: Math.random() < 0.6, mask: 0x8a1018, accent: 0xff2a3a, accentGlow: 1.6, emblem: true, hairStyle: 'short', hair: 0x1a120c, scale: 1.02 };
}

// ---------- gait ----------
// Joint angles over one stride (left leg; the right runs half a cycle behind), from normative clinical gait data:
// walking (Perry; Winter) has 60% stance and 40% swing, running about 35% stance with two flight phases.
// [percent of cycle, degrees]: hip + = flexion, knee + = flexion, ankle + = dorsiflexion (toes up)
const GAIT = {
  walk: { hip: [[0, 30], [12, 25], [30, 10], [50, -9], [60, -4], [73, 18], [87, 33], [100, 30]],
    knee: [[0, 4], [14, 18], [38, 5], [50, 8], [60, 38], [72, 62], [85, 35], [96, 3], [100, 4]],
    ankle: [[0, 0], [7, -6], [30, 5], [48, 10], [62, -18], [72, -4], [85, 1], [100, 0]] },
  run: { hip: [[0, 36], [16, 14], [34, -14], [46, -8], [62, 22], [80, 52], [92, 44], [100, 36]],
    knee: [[0, 22], [15, 42], [34, 22], [50, 62], [68, 106], [84, 62], [95, 26], [100, 22]],
    ankle: [[0, 6], [15, 20], [34, -26], [50, -14], [70, 2], [100, 6]] },
};
const TABN = 96, D2R = Math.PI / 180;
function table(keys) {   // periodic Catmull-Rom through the keys, sampled once
  const t = new Float32Array(TABN), k = keys.slice(0, -1), n = k.length;
  for (let i = 0; i < TABN; i++) { const x = i / TABN * 100; let j = 0; while (j < n - 1 && k[j + 1][0] <= x) j++;
    const x0 = k[j][0], x1 = j + 1 < n ? k[j + 1][0] : 100, u = (x - x0) / (x1 - x0), P = q => k[((q % n) + n) % n][1];
    const p0 = P(j - 1), p1 = P(j), p2 = P(j + 1), p3 = P(j + 2);
    t[i] = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u) * D2R; }
  return t;
}
for (const g of Object.values(GAIT)) for (const j in g) g[j] = table(g[j]);
const at = (t, ph) => { const x = (ph - Math.floor(ph)) * TABN, i = Math.floor(x), f = x - i; return t[i % TABN] * (1 - f) + t[(i + 1) % TABN] * f; };
function gait(r, sp, dt, T) {
  const run = clamp((sp - 2.3) / 1.6, 0, 1), rs = run * run * (3 - 2 * run), amp = clamp(sp / 1.35, 0, 1) * (1 + Math.min(0.15, sp * 0.01));
  const f = (0.62 + 0.24 * Math.min(sp, 2.6)) * (1 - rs) + (1.28 + 0.035 * Math.min(sp, 14)) * rs;   // strides per second
  r.gph += dt * f * (sp > 0.15 ? 1 : 0); const ph = r.gph;
  const J = (j, p) => at(GAIT.walk[j], p) * (1 - rs) + at(GAIT.run[j], p) * rs;
  const lean = (0.05 + rs * (0.1 + Math.min(sp, 14) * 0.008)) * amp;
  const hL = J('hip', ph) * amp, hR = J('hip', ph + 0.5) * amp;
  T.lLx = hL + lean; T.lRx = hR + lean; T.sL = J('knee', ph) * amp + 0.03; T.sR = J('knee', ph + 0.5) * amp + 0.03;
  T.ankL = J('ankle', ph) * amp; T.ankR = J('ankle', ph + 0.5) * amp;
  // pelvis: lowest at double support when walking, at mid-stance when running; rotates with the leading leg, drops on the swing side, sways over the stance foot
  const c2 = Math.cos(4 * Math.PI * ph), bob = (1 - rs) * (-0.022 * c2) + rs * (-0.038 * Math.cos(4 * Math.PI * (ph - 0.16)) - 0.03);
  T.bodyY = 0.94 + bob * amp - 0.012 * amp; T.bodyX = lean;
  T.pelY = -0.04 * Math.cos(2 * Math.PI * ph) * amp * (1 + rs * 0.3); T.bodyZ = 0.012 * Math.sin(2 * Math.PI * (ph - 0.08)) * amp * (1 - rs * 0.5); T.sway = 0.005 * Math.sin(2 * Math.PI * ph) * amp * (1 - rs * 0.7);
  // shoulders counter-rotate; arms swing against the opposite leg; elbows bend more as you speed up
  T.chestY = -T.pelY * (1.6 + rs * 0.3); T.chestX = -lean * 0.35;
  const ak = 0.55 + rs * 0.25; T.aLx = -hR * ak - lean * 0.25 + rs * 0.18 * amp; T.aRx = -hL * ak - lean * 0.25 + rs * 0.18 * amp;
  T.aLz = 0.08 - rs * 0.05; T.aRz = -0.08 + rs * 0.05;
  T.fL = -(0.22 + rs * 1.05 + Math.max(0, hR) * 0.25) * Math.max(0.4, amp); T.fR = -(0.22 + rs * 1.05 + Math.max(0, hL) * 0.25) * Math.max(0.4, amp);
  T.headX = -lean * 0.55;
}

// s: { speed, air, swing, wall, punch (0..1), punchSide, down, sit, fly, slide, aim, flail, vy }
export function animateRig(r, s, dt) {
  r.cph = (r.cph || 0) + (s.climb ? dt * (3 + Math.max(0, s.vy || 0) * 0.55) : 0);
  const sp = s.speed || 0, run = clamp(sp / 9, 0, 1.25); r.phase += dt * (4 + sp * 1.25) * (sp > 0.3 ? 1 : 0);
  const ph = r.phase, sn = Math.sin(ph), cs = Math.cos(ph), idle = sp < 0.3 ? Math.sin(r.phase * 0.5 + performance.now() * 0.0015) : 0;
  let T = { bodyX: 0, bodyY: 0.94 + idle * 0.004, bodyZ: 0, chestX: -idle * 0.02, chestY: 0, aLx: 0.02 * idle, aRx: -0.02 * idle, aLz: 0.1 + 0.02 * idle, aRz: -0.1 - 0.02 * idle, fL: -0.2, fR: -0.2,
    lLx: 0, lRx: 0, sL: 0.05, sR: 0.05, rootX: 0, headX: 0, pelY: 0, sway: 0.006 * idle, ankL: 0, ankR: 0 };
  if (sp > 0.15) gait(r, sp, dt, T);
  if (s.air) { const up = clamp((s.vy || 0) / 12, -1, 1); Object.assign(T, { bodyX: 0.15 - up * 0.2, aLx: -0.4 + up * 1.2, aRx: -0.4 + up * 1.2, aLz: 0.8, aRz: -0.8, fL: -0.4, fR: -0.4, lLx: 0.5 + up * 0.3, lRx: -0.35, sL: 1.1, sR: 0.5 }); }
  if (s.swing) {
    // Spider-Man style: knees tucked through the bottom of the arc, legs whipping out on the upswing, the free arm
    // thrown out for balance; the holding arm is aimed up the web separately
    const k = s.swingK ?? 0.5, L = (a, b) => a + (b - a) * k, R = (s.hold ?? 1) > 0;
    Object.assign(T, { bodyX: L(0.45, 0.1), lLx: L(-1.35, 0.35), lRx: L(-1.0, -0.55), sL: L(2.0, 0.35), sR: L(1.8, 0.95), chestY: (R ? 0.25 : -0.25) * (1 - k * 0.5), headX: L(-0.2, 0.1),
      aLx: R ? L(-0.5, 0.4) : -2.8, aLz: R ? L(1.3, 0.9) : 0.2, fL: R ? -0.35 : -0.1, aRx: R ? -2.8 : L(-0.5, 0.4), aRz: R ? -0.2 : L(-1.3, -0.9), fR: R ? -0.1 : -0.35 });
  }
  // swing styles: 'kick' (one leg driven forward, the other trailing), 'dive' (streamlined, legs together),
  // 'star' (legs split wide, free arm flung out); 'tuck' is the base pose above
  if (s.swing && s.swingStyle && s.swingStyle !== 'tuck') { const k = s.swingK ?? 0.5, L = (a, b) => a + (b - a) * k, R = (s.hold ?? 1) > 0;
    if (s.swingStyle === 'kick') Object.assign(T, { lLx: L(-1.5, -0.9), sL: L(0.3, 0.1), lRx: L(0.3, 0.6), sR: L(1.6, 1.2), bodyX: L(0.3, 0.05) });
    else if (s.swingStyle === 'dive') Object.assign(T, { lLx: L(0.15, 0.3), lRx: L(0.05, 0.25), sL: 0.1, sR: 0.2, bodyX: L(0.55, 0.25), headX: -0.35, [R ? 'aLx' : 'aRx']: -2.6, [R ? 'aLz' : 'aRz']: R ? 0.1 : -0.1 });
    else if (s.swingStyle === 'star') Object.assign(T, { lLx: L(-0.9, 0.2), lRx: L(0.5, -0.4), sL: L(0.6, 0.2), sR: L(0.8, 0.3), bodyZ: (R ? -0.25 : 0.25) * k, [R ? 'aLz' : 'aRz']: R ? 1.55 : -1.55, [R ? 'aLx' : 'aRx']: 0 }); }
  if (s.flip && s.trick === 'spread') Object.assign(T, { bodyX: 0.1, lLx: -0.3, lRx: 0.4, sL: 0.2, sR: 0.3, aLx: -0.2, aRx: -0.2, aLz: 1.6, aRz: -1.6, fL: 0, fR: 0, headX: -0.2 });
  else if (s.flip) Object.assign(T, { bodyX: 0.6, lLx: -1.55, lRx: -1.45, sL: 2.3, sR: 2.25, aLx: -1.3, aRx: -1.3, aLz: 0.35, aRz: -0.35, fL: -1.7, fR: -1.7, headX: 0.35 });
  if (s.dive) { const d = s.dive; Object.assign(T, { bodyX: 0.15, aLx: 0.35 * d - 0.4 * (1 - d), aRx: 0.35 * d - 0.4 * (1 - d), aLz: 0.3, aRz: -0.3, fL: -0.1, fR: -0.1, lLx: 0.12, lRx: -0.12, sL: 0.15, sR: 0.35, headX: -0.6 * d }); }
  if (s.land) { const l = s.land; Object.assign(T, { bodyY: 0.94 - 0.42 * l, bodyX: 0.65 * l, lLx: -1.25 * l, sL: 2.1 * l, lRx: 0.55 * l, sR: 1.7 * l, aRx: -0.35, fR: -0.15, aRz: -0.25, aLx: 0.5 * l, aLz: 1.1 * l, fL: -0.4, headX: -0.25 * l }); }
  if (s.fly) Object.assign(T, { bodyX: 1.25, aLx: 0.5, aRx: 0.5, aLz: 0.35, aRz: -0.35, fL: -0.1, fR: -0.1, lLx: 0.12, lRx: -0.08, sL: 0.15, sR: 0.25, headX: -0.9 });
  if (s.slide) Object.assign(T, { bodyX: 0.35, bodyY: 0.8, aLx: -0.9, aRx: 0.7, aLz: 1.0, aRz: -0.9, fL: -0.3, fR: -0.3, lLx: 0.75, lRx: -0.55, sL: 0.9, sR: 0.75, chestY: 0.5 });
  if (s.wall) Object.assign(T, { bodyZ: s.wall * 0.35, bodyX: 0.25 });
  // climbing: hand over hand, knees driving up the wall in turn, body pressed flat to the face
  if (s.climb) { const c = Math.sin(r.cph), c2 = Math.cos(r.cph), up = (a) => Math.max(0, a);
    Object.assign(T, { bodyX: -0.12, bodyY: 0.94 + c2 * 0.05, bodyZ: c * 0.06, chestY: c * 0.18, headX: -0.35, rootX: 0,
      aLx: -2.55 + up(c) * 0.9, aLz: 0.45, fL: -0.35 - up(c) * 1.3, aRx: -2.55 + up(-c) * 0.9, aRz: -0.45, fR: -0.35 - up(-c) * 1.3,
      lLx: -0.35 - up(-c) * 1.05, sL: 0.5 + up(-c) * 1.4, lRx: -0.35 - up(c) * 1.05, sR: 0.5 + up(c) * 1.4 }); }
  if (s.chute) Object.assign(T, { bodyX: 0.05, aLx: -2.75, aRx: -2.75, aLz: 0.4, aRz: -0.4, fL: -0.5, fR: -0.5, lLx: 0.15 + Math.sin(performance.now() * 0.002) * 0.1, lRx: -0.1, sL: 0.35, sR: 0.25, headX: 0.15 });
  if (s.mantle) { const m = s.mantle; Object.assign(T, { bodyX: 0.9 * m, aLx: -1.2 + m * 0.4, aRx: -1.2 + m * 0.4, aLz: 0.5, aRz: -0.5, fL: -1.4 * m, fR: -1.4 * m, lLx: -1.5 * m, sL: 2.0 * m, lRx: -0.2, sR: 0.6, headX: -0.3 }); }
  if (s.sit) Object.assign(T, { bodyX: -0.1, bodyY: 0.55, aLx: -1.1, aRx: -1.1, fL: -0.5, fR: -0.5, lLx: -1.4, lRx: -1.4, sL: 1.3, sR: 1.3, aLz: 0.1, aRz: -0.1 });
  if (s.aim) { const pt = clamp(s.aimPitch || 0, -1, 1) * 0.9;
    Object.assign(T, { aRx: -1.5 + pt, fR: -0.05, aRz: 0, chestY: -0.25 });
    if (s.aim2) Object.assign(T, { aLx: -1.3 + pt, aLz: 0.62, fL: -0.6, chestY: -0.38 }); }
  if (s.flail) { T.aLx = -2.4 + Math.sin(ph * 2.2) * 0.8; T.aRx = -2.4 + Math.cos(ph * 2.5) * 0.8; }
  if (s.punch > 0) { const k = Math.sin(clamp(s.punch, 0, 1) * Math.PI), R = s.punchSide > 0;
    if (s.punchSide === 2) Object.assign(T, { lRx: -1.7 * k, sR: 0.2, bodyX: -0.35 * k, chestY: 0.5 * k });
    else Object.assign(T, R ? { aRx: -1.55 * k - 0.2, fR: -1.6 * (1 - k), chestY: -0.6 * k } : { aLx: -1.55 * k - 0.2, fL: -1.6 * (1 - k), chestY: 0.6 * k }); T.bodyX += 0.2 * k; }
  if (s.down) Object.assign(T, { rootX: -1.5, bodyX: 0, bodyY: 0.2, aLx: -2.6, aRx: -0.4, aLz: 0.9, aRz: -0.7, lLx: 0.25, lRx: -0.2, sL: 0.3, sR: 0.1, fL: -0.2, fR: -0.4 });
  T.lift = 0; T.twist = 0; T.roll = 0;
  // shot and killed: a reaction to the hit, then the knees go, the hips fold and the body topples away from the shot,
  // landing with a small bounce, arms trailing; a headshot drops straight away
  if (s.dying) { const D = s.dying, t = D.t, hd = D.part === 'head', fall = D.fall, sd = D.side;
    const react = hd ? 0 : Math.sin(clamp(t / 0.22, 0, 1) * Math.PI) * (t < 0.22 ? 1 : 0);
    const kb = clamp((t - (hd ? 0 : 0.12)) / (hd ? 0.28 : 0.45), 0, 1), kbe = kb * kb * (3 - 2 * kb);
    const t0 = hd ? 0.1 : 0.3, u = clamp((t - t0) / (hd ? 0.55 : 0.65), 0, 1), g = u * u, land = Math.max(0, t - t0 - (hd ? 0.55 : 0.65));
    const ang = 1.5 * g + (u >= 1 ? -0.1 * Math.sin(land * 18) * Math.exp(-land * 6) : 0);
    T.rootX = fall * ang; T.twist = sd * 0.5 * g * (D.part === 'chest' ? 1.4 : 0.8); T.lift = 0.13 * Math.sin(Math.min(ang, 1.5));
    T.bodyY = 0.94 - 0.36 * kbe * (1 - g * 0.7); T.bodyX = (fall > 0 ? 0.55 : -0.25) * kbe * (1 - g * 0.6) + react * -0.25 * D.back;
    T.sL = 1.7 * kbe * (1 - g * 0.75) + 0.15; T.sR = (1.5 * kbe + (D.part === 'leg' && sd < 0 ? 0.4 : 0)) * (1 - g * 0.7) + 0.2;
    T.lLx = 1.0 * kbe * (1 - g * 0.7) + 0.08; T.lRx = 0.85 * kbe * (1 - g * 0.6) - 0.05;
    T.chestY = sd * (0.7 * react + 0.25 * kbe); T.chestX = -0.4 * react * D.back + 0.2 * kbe; T.headX = -0.7 * react * D.back + (hd ? -0.5 * (1 - kbe) : 0) + 0.3 * g * fall; T.roll = sd * 0.35 * kbe;
    const wob = land > 0 ? Math.sin(land * 15) * Math.exp(-land * 4) * 0.35 : 0;
    T.aLx = -1.6 * g * fall * 0.6 - 0.4 * react + wob; T.aRx = -1.2 * g * fall * 0.6 + 0.3 * react - wob; T.aLz = 0.25 + 0.9 * g + react * (sd > 0 ? 0.9 : 0.2); T.aRz = -0.2 - 0.7 * g - react * (sd < 0 ? 0.9 : 0.2);
    T.fL = -0.3 - 0.5 * (1 - g); T.fR = -0.6 * (1 - g) - 0.15; T.pelY = 0; T.sway = 0; T.ankL = T.ankR = -0.3 * g; }
  else if (s.flinch && s.flinch.t < 0.6) { const F = s.flinch, a = Math.exp(-F.t * 8) * Math.sin(Math.min(F.t * 32, Math.PI / 2)), sd = F.side, b = F.back;
    if (F.part === 'head') { T.headX -= 0.65 * a * b; T.roll += sd * 0.35 * a; T.chestX -= 0.15 * a * b; }
    else if (F.part === 'chest') { T.chestY += sd * 0.75 * a; T.chestX -= 0.35 * a * b; T.bodyX -= 0.12 * a * b; if (sd > 0) { T.aLz += 0.7 * a; T.aLx += 0.5 * a; } else { T.aRz -= 0.7 * a; T.aRx += 0.5 * a; } }
    else if (F.part === 'gut') { T.bodyX += 0.45 * a; T.chestX += 0.45 * a; T.fL -= 0.9 * a; T.fR -= 0.9 * a; T.aLx -= 0.5 * a; T.aRx -= 0.5 * a; T.headX += 0.3 * a; }
    else { T.bodyY -= 0.13 * a; if (sd > 0) T.sL += 1.0 * a; else T.sR += 1.0 * a; T.bodyZ += sd * 0.2 * a; }
  }
  if (s.air || s.swing || s.flip || s.dive || s.land || s.fly || s.slide || s.climb || s.chute || s.mantle || s.sit || s.down || s.wall) { T.pelY = 0; T.sway = 0; T.ankL = T.ankR = s.air || s.swing || s.dive || s.fly ? -0.35 : 0; }
  T.aLy = 0; T.aRy = 0; T.lLz = 0; T.lRz = 0;
  // a mocap clip layered over everything above: s.clip = { name, t, w, mirror, loop }
  if (s.clip && s.clip.w > 0.001 && !s.dying) { const C = s.clip; sampleClip(C.name, C.t, T, C.w, C.mirror, C.loop); if (C.w > 0.5) { T.pelY *= 1; T.sway = 0; } }
  const P = r.pose, k = s.snap ? 1 : s.clip && s.clip.w > 0.3 ? 1 - Math.exp(-26 * dt) : 1 - Math.exp(-(s.dying ? 22 : sp > 0.15 && !s.air && !s.swing ? 30 : 14) * dt);
  for (const n in T) P[n] = P[n] === undefined ? T[n] : P[n] + (T[n] - P[n]) * k;
  r.body.rotation.x = P.bodyX; r.body.position.y = P.bodyY; r.body.rotation.z = P.bodyZ; r.body.rotation.y = P.pelY; r.body.position.x = P.sway; if (r.ankL) { r.ankL.rotation.x = -P.ankL; r.ankR.rotation.x = -P.ankR; } r.chest.rotation.y = P.chestY; r.chest.rotation.x = P.chestX; r.neck.rotation.x = P.headX;
  r.armL.rotation.set(P.aLx, P.aLy, P.aLz); r.armR.rotation.set(P.aRx, P.aRy, P.aRz); r.foreL.rotation.x = P.fL; r.foreR.rotation.x = P.fR;
  r.legL.rotation.x = -P.lLx; r.legR.rotation.x = -P.lRx; r.legL.rotation.z = P.lLz; r.legR.rotation.z = P.lRz; r.shinL.rotation.x = P.sL; r.shinR.rotation.x = P.sR;
  r.root.rotation.x = P.rootX; r.root.rotation.y += P.twist; r.root.position.y += P.lift * (r.root.scale.x || 1); r.neck.rotation.z = P.roll; r.shadow.visible = !s.down;
  // foot grounding: whatever the gait does, the lowest sole never dips below the floor - the pelvis rides up instead
  if (r.ankL && !(s.air || s.swing || s.flip || s.dive || s.fly || s.chute || s.climb || s.wall || s.mantle || s.sit || s.down || s.dying || s.slide)) {
    r.root.updateMatrixWorld(true); const sc = r.root.scale.y || 1; let mn = 1e9;
    for (const a of [r.ankL, r.ankR]) for (const z of [-0.08, 0.18]) { _fp.set(0, -0.07, z).applyMatrix4(a.matrixWorld); mn = Math.min(mn, _fp.y); }
    const lift = (r.root.matrixWorld.elements[13] + 0.022 * sc) - mn; if (lift > 0) { r.body.position.y += lift / sc; r.root.updateMatrixWorld(true); }
  }
}
const _fp = new THREE.Vector3();

export function makeHeli() {
  const root = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: 0x151a22, roughness: 0.35, metalness: 0.6, clearcoat: 1 }), stripe = new THREE.MeshStandardMaterial({ color: 0xe8c020, roughness: 0.4 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14).scale(1, 0.95, 2.1), m); b.castShadow = true; root.add(b);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.95, 0.8, 1).rotateX(1.1).translate(0, 0.1, 1.6), new THREE.MeshPhysicalMaterial({ color: 0x0b1218, roughness: 0.05, metalness: 0.3, clearcoat: 1 })); root.add(glass);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 5.2, 10).rotateX(Math.PI / 2), m); tail.position.set(0, 0.45, -4.6); root.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.8), stripe); fin.position.set(0, 1.0, -7); root.add(fin);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.41, 1.41, 0.25, 20).rotateX(Math.PI / 2).scale(1, 0.95, 1), stripe); band.position.z = -0.4; root.add(band);
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6).rotateX(Math.PI / 2), m); sk.position.set(s * 1.0, -1.45, 0.2); root.add(sk); }
  const rotor = new THREE.Group(); rotor.position.y = 1.55; root.add(rotor);
  for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 0.3).translate(2.8, 0, 0), m); bl.rotation.y = i * Math.PI / 2; rotor.add(bl); }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.geometry.translate(0, -30, 0); root.add(beam);
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xff3030 })); nav.position.set(0, -1.3, 0.5); root.add(nav);
  return { root, rotor, beam };
}
