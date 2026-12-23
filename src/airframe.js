// Sculpted airframes. Fuselage, wings with real airfoil sections (NACA four-digit thickness), tailplanes, canted
// fins, engine nacelles with open intakes and fighter intake ducts are one distance field per aircraft type, blended
// with fillets where they meet, meshed once and cached. A livery shader paints the details from the rest shape:
// window rows and the cockpit glazing, cheat lines, a painted tail and belly, two-tone fighter grey with panel lines.
import * as THREE from 'three';
import { smin, smax, cone, mesh } from './sdf.js';

const NS = 48;
function stations(st) {   // [z, rx, ry, yc] -> smooth lookup tables
  const z0 = st[0][0], z1 = st[st.length - 1][0], T = [new Float32Array(NS), new Float32Array(NS), new Float32Array(NS)];
  for (let i = 0; i < NS; i++) { const z = z0 + (z1 - z0) * i / (NS - 1); let k = 0; while (k < st.length - 2 && z > st[k + 1][0]) k++; const a = st[k], b = st[k + 1], t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
    for (let j = 0; j < 3; j++) T[j][i] = a[j + 1] + (b[j + 1] - a[j + 1]) * (j === 2 ? t : (t * 0.4 + s * 0.6)); }
  return { z0, z1, T };
}
const look = (S, j, z) => { const f = Math.max(0, Math.min(NS - 1.001, (z - S.z0) / (S.z1 - S.z0) * (NS - 1))), i = f | 0, t = f - i; return S.T[j][i] * (1 - t) + S.T[j][i + 1] * t; };
const naca = u => u <= 0 ? 0 : 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1015 * u * u * u * u);
// a lifting surface: span along a (x for wings, y for fins), chord along z, thickness along b
function surf(W, hmin) {
  return (a, b, z) => {
    const t = Math.max(0, Math.min(1, (a - W.a0) / (W.a1 - W.a0))), le = W.le0 + (W.le1 - W.le0) * t, te = W.te0 + (W.te1 - W.te0) * t, c = le - te;
    const u = Math.max(0, Math.min(1, (le - z) / c)), ht = Math.max(hmin, W.tc * c * naca(u) * (1 - 0.35 * t)), mid = W.b + (a - W.a0) * (W.dih || 0);
    const dy = Math.abs(b - mid) - ht, dz = Math.max(z - le, te - z), da = Math.max(a - W.a1, W.a0 - a);
    return smax(smax(dy, dz, Math.min(0.3, ht * 1.5)), da, Math.min(0.25, ht * 1.2));
  };
}
const AF = {
  fighter: { h: 0.11, lo: 0.26, mode: 2,
    fus: [[-7.3, 0.62, 0.5, -0.05], [-6.6, 0.95, 0.62, 0.0], [-4, 1.2, 0.72, 0.05], [0, 1.2, 0.75, 0.05], [2.5, 1.05, 0.72, 0.1], [4.6, 0.72, 0.62, 0.12], [6.6, 0.42, 0.42, 0.02], [8.3, 0.1, 0.12, -0.05], [8.7, 0.02, 0.02, -0.05]],
    wings: [{ a0: 0, a1: 6.4, le0: 2.6, te0: -4.4, le1: -2.8, te1: -4.2, b: -0.1, tc: 0.05, dih: -0.02 }, { a0: 0, a1: 2.9, le0: -4.6, te0: -7.0, le1: -6.4, te1: -7.3, b: -0.1, tc: 0.05 }],
    fins: [{ x: 1.0, cant: 0.32, a0: 0.4, a1: 3.4, le0: -4.6, te0: -6.9, le1: -6.6, te1: -7.6, tc: 0.06 }],
    ducts: [{ x: 1.3, y: -0.2, z0: -4.5, z1: 3.0, w: 0.48, h: 0.5 }] },
  jet: { h: 0.1, lo: 0.24, mode: 1, win: [0.3, 3.4, -1.8, 1.0, 0.17], ck: 5.2,
    fus: [[-8.0, 0.05, 0.05, 0.5], [-7.4, 0.45, 0.55, 0.42], [-5.5, 0.95, 1.0, 0.15], [-2, 1.15, 1.15, 0], [3, 1.15, 1.15, 0], [5.2, 1.0, 0.98, -0.05], [6.6, 0.6, 0.55, -0.15], [7.3, 0.05, 0.05, -0.2]],
    wings: [{ a0: 0, a1: 8.0, le0: 2.0, te0: -1.0, le1: -1.4, te1: -2.3, b: -0.55, tc: 0.11, dih: 0.05 }, { a0: 0, a1: 2.6, le0: -6.5, te0: -7.6, le1: -7.5, te1: -8.1, b: 3.45, tc: 0.08 }],
    fins: [{ x: 0, cant: 0, a0: 0.5, a1: 3.5, le0: -5.4, te0: -7.9, le1: -6.9, te1: -7.9, tc: 0.09 }],
    pods: [[1.55, 0.45, -5.9, -3.3, 0.44, 0.36, 'h']] },
  airliner: { h: 0.24, lo: 0.6, mode: 1, win: [0.6, 12.5, -12.5, 0.95, 0.2], ck: 16.9,
    fus: [[-19, 0.05, 0.1, 1.2], [-18.2, 0.9, 0.9, 1.0], [-14, 2.0, 2.0, 0.3], [-9, 2.3, 2.3, 0], [10, 2.3, 2.3, 0], [14, 2.15, 2.1, -0.05], [17.2, 1.4, 1.35, -0.35], [18.6, 0.55, 0.5, -0.55], [19.1, 0.05, 0.05, -0.6]],
    wings: [{ a0: 0, a1: 17, le0: 5.5, te0: -2.8, le1: -4, te1: -6, b: -1.25, tc: 0.12, dih: 0.07 }, { a0: 0, a1: 6.5, le0: -13.5, te0: -18.4, le1: -18, te1: -19.2, b: 0.6, tc: 0.09, dih: 0.08 }],
    fins: [{ x: 0, cant: 0, a0: 1.5, a1: 8.6, le0: -13.4, te0: -18.9, le1: -18.6, te1: -21.0, tc: 0.1 }],
    pods: [[6, -2.4, 0.1, 4.3, 1.25, 1.05, 'v']] },
  prop: { h: 0.08, lo: 0.2, mode: 3, win: [0.6, 1.6, 0.0, 0.0, 0.0], ck: 1.4,
    fus: [[-5.2, 0.06, 0.08, 0.35], [-4.6, 0.22, 0.3, 0.32], [-2.6, 0.45, 0.6, 0.12], [-0.6, 0.7, 0.88, 0], [1.2, 0.72, 0.9, 0], [2.1, 0.6, 0.66, -0.05], [2.5, 0.5, 0.52, -0.08], [2.62, 0.05, 0.05, -0.08]],
    wings: [{ a0: 0, a1: 5.6, le0: 1.1, te0: -0.5, le1: 1.0, te1: -0.35, b: 0.95, tc: 0.13, dih: 0.03 }, { a0: 0, a1: 1.8, le0: -4.15, te0: -5.05, le1: -4.4, te1: -5.0, b: 0.2, tc: 0.09 }],
    fins: [{ x: 0, cant: 0, a0: 0.3, a1: 1.8, le0: -4.0, te0: -5.15, le1: -4.6, te1: -5.25, tc: 0.09 }] },
};

function field(S) {
  const F = stations(S.fus), hm = S.h * 0.75, W = S.wings.map(w => surf(w, hm)), Fi = (S.fins || []).map(f => ({ f: surf({ ...f, b: 0 }, hm), x: f.x, cant: f.cant }));
  const k = S.h * 4;
  return (x, y, z) => {
    const rx = look(F, 0, z), ry = look(F, 1, z), yc = look(F, 2, z), ax = Math.abs(x);
    let d = (Math.hypot(ax / rx, (y - yc) / ry) - 1) * Math.min(rx, ry) * 0.92; d = smax(d, Math.max(F.z0 - z, z - F.z1), 0.1);
    for (const w of W) d = smin(d, w(ax, y, z), k);
    for (const f of Fi) { const xs = f.x + (y - 0.4) * Math.tan(f.cant); d = smin(d, f.f(y, (ax - xs) * Math.cos(f.cant), z), k * 0.8); }
    for (const D of S.ducts || []) { const b = Math.max(Math.abs(ax - D.x) - D.w, Math.abs(y - D.y) - D.h, D.z0 - z, z - D.z1 + (y - D.y + D.h) * 0.5); d = smin(d, b - 0.06, 0.35);
      d = smax(d, -Math.max(Math.abs(ax - D.x) - D.w + 0.1, Math.abs(y - D.y) - D.h + 0.1, D.z1 - 0.9 - z), 0.05); }
    for (const P of S.pods || []) { const [px, py, z0, z1, r0, r1] = P, n = cone(ax, y, z, [px, py, z1], [px, py, z0], r0, r1); d = Math.min(d, n);
      d = smax(d, -Math.max(Math.hypot(ax - px, y - py) - r0 * 0.78, z1 - 0.5 - z), 0.04);
      const zc = (z0 + z1) / 2, zl = (z1 - z0) * 0.32;
      const py2 = P[6] === 'v' ? Math.max(Math.abs(ax - px) - 0.14, y - (py + 1.4), py - y, Math.abs(z - zc - 0.3) - zl) : Math.max(Math.abs(y - py) - 0.13, ax - px, 0.6 - ax, Math.abs(z - zc) - zl);
      d = smin(d, py2, 0.2); }   // pylon
    for (const N of S.noz || []) { const [nx, ny, nz, r] = N, c = Math.hypot(ax - nx, y - ny) - r; d = smax(d, -Math.max(c + 0.08, z - nz - 0.5), 0.04); }
    return d;
  };
}
const CACHE = {};
export function airframeGeo(kind) {
  if (CACHE[kind]) return CACHE[kind]; const S = AF[kind], f = field(S);
  let ext = [0, 0, 0, 0, 0, 0];   // bounds
  const xs = Math.max(...S.wings.map(w => w.a1)) + 0.4, ys0 = Math.min(...S.fus.map(s => s[3] - s[2])) - 0.4, ys1 = Math.max(Math.max(...S.fus.map(s => s[3] + s[2])), ...(S.fins || []).map(fn => fn.a1), ...S.wings.map(w => w.b + 0.6)) + 0.4;
  const zs0 = Math.min(S.fus[0][0], ...(S.fins || []).map(fn => fn.te1)) - 0.3, zs1 = S.fus[S.fus.length - 1][0] + 0.3, pmin = Math.min(ys0, ...(S.pods || []).map(p => p[1] - p[4] - 0.3));
  const lo = [-xs, pmin, zs0], hi = [xs, ys1, zs1];
  const rest = g => { g.setAttribute('aRest', g.attributes.position.clone()); g.setAttribute('aRestN', g.attributes.normal.clone()); return g; };
  return CACHE[kind] = { hi: rest(mesh(f, lo, hi, S.h)), lo: rest(mesh(f, lo, hi, S.lo)), S };
}

export function liveryMat(kind, base, accent) {
  const S = AF[kind], m = new THREE.MeshPhysicalMaterial({ color: base, roughness: S.mode === 2 ? 0.5 : 0.32, metalness: S.mode === 2 ? 0.45 : 0.25, clearcoat: S.mode === 2 ? 0.4 : 1, clearcoatRoughness: 0.15 });
  const fu = S.fus, rmax = Math.max(...fu.map(s => s[2])), w = S.win || [0, 0, 0, 0, 0];
  const U = { uAcc: { value: new THREE.Color(accent) }, uMode: { value: S.mode }, uR: { value: rmax }, uWin: { value: new THREE.Vector4(w[0], w[1], w[2], w[3]) }, uWinS: { value: w[4] }, uCk: { value: S.ck || 0 }, uTailZ: { value: (S.fins && S.fins[0]) ? S.fins[0].le0 : -99 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest; attribute vec3 aRestN; varying vec3 vR; varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aRest; vRN = aRestN;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vR; varying vec3 vRN; uniform vec3 uAcc; uniform float uMode; uniform float uR; uniform vec4 uWin; uniform float uWinS; uniform float uCk; uniform float uTailZ;
float rbx(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 R = vR, N = normalize(vRN); float aw = fwidth(R.y) * 1.5 + 0.004, glass = 0.0, acc = 0.0, line = 0.0;
bool body = abs(R.x) < uR + 0.05 && R.y > -uR * 1.2 && R.y < uR * 1.2;
if (uMode < 1.5 || uMode > 2.5) {
  // airliner / bizjet / light aircraft: painted tail and belly, a cheat line, a row of windows, cockpit glazing
  if (R.z < uTailZ + 0.3 && R.y > uR * 0.9) acc = 1.0;
  if (body && R.y < -uR * 0.45 && R.z > uTailZ) acc = max(acc, 1.0 - smoothstep(-uR * 0.45 - aw, -uR * 0.45, R.y) * 0.0);
  if (body) line = 1.0 - smoothstep(0.03, 0.03 + aw, abs(R.y - (uWin.x - uWinS * 1.6)));
  if (uWinS > 0.0 && body && abs(N.x) > 0.55 && R.z < uWin.y && R.z > uWin.z) { float c = mod(R.z - uWin.z, uWin.w) - uWin.w * 0.5; glass = 1.0 - smoothstep(0.0, aw, rbx(vec2(c, R.y - uWin.x), vec2(uWinS * 0.7, uWinS), uWinS * 0.6)); }
  if (uMode > 2.5 && body && abs(N.x) > 0.3 && R.z < uWin.y && R.z > -0.6) glass = max(glass, 1.0 - smoothstep(0.0, aw, abs(R.y - 0.55) - 0.22));
  if (body && R.z > uCk - 0.2 && R.z < uCk + 1.3 && N.y > 0.05 && N.z > 0.05) glass = max(glass, (1.0 - smoothstep(0.0, aw, abs(R.y - (0.25 + (uR - 1.0) * 0.3)) - 0.14 * max(1.0, uR * 0.45))) * step(abs(R.x), uR * 0.8));
} else {
  // fighter: lighter grey above, darker below, panel lines, a dark anti-glare panel ahead of the canopy
  float up = smoothstep(-0.25, 0.25, N.y); diffuseColor.rgb *= mix(0.78, 1.08, up);
  vec2 pl = abs(fract(vec2(R.z / 1.35, R.x / 1.6)) - 0.5); line = (1.0 - smoothstep(0.485, 0.495, max(pl.x, 0.0))) ;
  line = 1.0 - line; line *= 0.5;
  if (R.z > 4.8 && R.z < 6.4 && N.y > 0.5 && abs(R.x) < 0.5) diffuseColor.rgb *= 0.35;
}
diffuseColor.rgb = mix(diffuseColor.rgb, uAcc, acc);
diffuseColor.rgb = mix(diffuseColor.rgb, uMode > 1.5 && uMode < 2.5 ? diffuseColor.rgb * 0.7 : uAcc, line * 0.9);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.045, 0.06), glass);
float gM = glass;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.05, gM);');
  };
  m.customProgramCacheKey = () => 'livery';
  return m;
}
// one sculpted airframe mesh, with a coarse copy swapped in at a distance
export function airframe(kind, base, accent) {
  const A = airframeGeo(kind), mt = liveryMat(kind, base, accent), m = new THREE.Mesh(A.hi, mt); m.castShadow = true; m.receiveShadow = true;
  let far = false; m.onBeforeRender = (r, s, cam) => { const f = cam.position.distanceToSquared(m.getWorldPosition(_v)) > (A.S.h > 0.1 ? 260 : 140) ** 2; if (f !== far) { far = f; m.geometry = f ? A.lo : A.hi; } };
  return m;
}
const _v = new THREE.Vector3();
