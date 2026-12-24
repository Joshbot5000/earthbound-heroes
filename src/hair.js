// Hair, eyebrows and beards from the Universal Base Characters pack (CC0), refitted to this game's heads.
// The source heads are smaller and proportioned differently, so each piece gets its own anchor and scale.
import * as THREE from 'three';
import DATA from './gen/hair.json';
import T1 from './gen/hair1.jpg';
import T1N from './gen/hair1n.jpg';
import T2 from './gen/hair2.jpg';
import T2N from './gen/hair2n.jpg';

const b64 = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
// skull caps of the source heads (from the buzzed cuts) mapped onto ours: [top, back, width, depth]
const SKULL = { m: [1.814, -0.108, 0.154, 0.191], f: [1.771, -0.115, 0.158, 0.198] }, OURS = { top: 0.133, back: -0.126, w: 0.206, d: 0.224 };
const FIT = {
  Hair_SimpleParted: 'm', Hair_Buzzed: 'm', Hair_BuzzedFemale: 'f', Hair_Long: 'f', Hair_Buns: 'f',
  Hair_Beard: { s: [1.02, 0.95, 1.06], from: [0, 1.55, 0.097], to: [0, -0.128, 0.108] },
  Eyebrows_Regular: { s: [0.88, 1, 1], from: [0, 1.71, 0.094], to: [0, 0.047, 0.104] },
  Eyebrows_Female: { s: [0.88, 1, 1], from: [0, 1.668, 0.092], to: [0, 0.047, 0.104] },
};
const cache = {};
export function hairModel(name) {
  if (cache[name]) return cache[name]; const d = DATA[name]; if (!d) return null; const p = d.prims[0];
  const q = b64(p.p, Uint16Array), n = p.n ? b64(p.n, Int8Array) : null, pos = new Float32Array(q.length), nor = new Float32Array(q.length);
  const f = FIT[name]; let s, from, to;
  if (typeof f === 'string') { const K = SKULL[f], sx = OURS.w / K[2], sz = OURS.d / K[3]; s = [sx, (sx + sz) / 2, sz]; from = [0, K[0], K[1]]; to = [0, OURS.top, OURS.back]; } else ({ s, from, to } = f);
  for (let k = 0; k < q.length; k++) { const c = k % 3, v = p.po[c] + q[k] * p.ps[c]; pos[k] = (v - from[c]) * s[c] + to[c]; if (n) nor[k] = n[k] / 127 / s[c]; }
  for (let k = 0; k < nor.length; k += 3) { const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1; nor[k] /= l; nor[k + 1] /= l; nor[k + 2] /= l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (p.uv) { const u = b64(p.uv.d, Uint16Array), uv = new Float32Array(u.length); for (let k = 0; k < u.length; k++) uv[k] = p.uv.o[k % 2] + u[k] * p.uv.s[k % 2]; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  g.setIndex(new THREE.BufferAttribute(p.i32 ? b64(p.i, Uint32Array) : b64(p.i, Uint16Array), 1)); g.computeBoundingSphere();
  return cache[name] = { geo: g, tex: d.tex };
}
const TX = {};
export function hairTextures(k) {
  if (TX[k]) return TX[k]; const L = new THREE.TextureLoader(), mk = (url, srgb) => { const t = L.load(url); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return TX[k] = k === 1 ? { map: mk(T1, true), normalMap: mk(T1N) } : { map: mk(T2, true), normalMap: mk(T2N) };
}
// which modelled cut suits a style; deterministic per character so it doesn't change between frames
export function pickHair(style, fem, r) {
  if (style === 'long') return 'Hair_Long'; if (style === 'bun') return 'Hair_Buns';
  if (fem) return 'Hair_BuzzedFemale'; return r < 0.68 ? 'Hair_SimpleParted' : 'Hair_Buzzed';
}
export const EMPTY = new THREE.BufferGeometry();
