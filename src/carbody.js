// Sculpted car bodies. Each type's lower body, glasshouse, fender haunches, wheel arches, shoulder crease and mirrors
// are one distance field built from the type's side profile, meshed once with surface nets and cached. The paint
// shader then draws the details per pixel from the untouched rest shape, so they stay crisp and survive dents:
// tinted glass with black A/B/C pillars, window trim, door shut lines and handles, a slatted grille, headlight and
// tail-light clusters that glow at night, black lower trim and arch liners.
import * as THREE from 'three';
import { smin, smax, ell, mesh } from './sdf.js';

const N = 64;
export const CAR_LIGHTS = { uHead: { value: 0.2 }, uTail: { value: 0.3 } };
const SHELLS = {};

function profile(d) {
  const b = d.body, z0 = b[0][0], z1 = b[b.length - 1][0], hw = new Float32Array(N), bot = new Float32Array(N), top = new Float32Array(N), rise = new Float32Array(N);
  const lin = (st, z, k) => { if (z <= st[0][0]) return st[0][k]; for (let i = 0; i < st.length - 1; i++) if (z <= st[i + 1][0]) { const t = (z - st[i][0]) / (st[i + 1][0] - st[i][0]); return st[i][k] + (st[i + 1][k] - st[i][k]) * t; } return st[st.length - 1][k]; };
  for (let i = 0; i < N; i++) { const z = z0 + (z1 - z0) * i / (N - 1); hw[i] = lin(b, z, 1); bot[i] = lin(b, z, 2); top[i] = lin(b, z, 3); rise[i] = d.cab && z >= d.cab[0][0] && z <= d.cab[d.cab.length - 1][0] ? lin(d.cab, z, 1) : 0; }
  const blur = a => { for (let p = 0; p < 2; p++) { const c = a.slice(); for (let i = 1; i < N - 1; i++) a[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4; } };
  blur(hw); blur(bot); blur(top);
  let rmax = 0; for (let i = 0; i < N; i++) rmax = Math.max(rmax, top[i] + rise[i]);
  return { z0, z1, hw, bot, top, rise, rmax, belt: Array.from(top), roofs: Array.from(rise, (r, i) => r > 0 ? top[i] + r : 0) };
}
const samp = (P, a, z) => { const f = Math.max(0, Math.min(N - 1.001, (z - P.z0) / (P.z1 - P.z0) * (N - 1))), i = f | 0, t = f - i; return a[i] * (1 - t) + a[i + 1] * t; };

function field(d, P) {
  const W = d.w / 2, wy = d.wheel, cab = d.cab, c0 = cab ? cab[0][0] : 0, c1 = cab ? cab[cab.length - 1][0] : 0, [wb, wt] = d.cabW || [0, 0], boxy = !!d.panel || d.armour || (cab && cab[0][1] > 0.5);
  const NN = boxy ? 8 : 6, axles = [d.wb, -d.wb], zA = cab ? cab[1][0] + (cab[2][0] - cab[1][0]) * 0.0 : 0;
  return (x, y, z) => {
    const hw = samp(P, P.hw, z), bo = samp(P, P.bot, z), tp = samp(P, P.top, z), mid = (bo + tp) / 2, hh = (tp - bo) / 2, ax = Math.abs(x);
    const u = ax / hw, v = Math.abs(y - mid) / hh, u2 = u * u, v2 = v * v, sN = NN === 8 ? u2 * u2 * u2 * u2 + v2 * v2 * v2 * v2 : u2 * u2 * u2 + v2 * v2 * v2;
    let dd = (Math.pow(sN, 1 / NN) - 1) * Math.min(hw, hh) * 0.9;
    dd = smax(dd, Math.max(P.z0 - z, z - P.z1), 0.12);
    // shoulder crease along the flanks
    const cy = y - (tp - 0.15); if (cy > -0.06 && cy < 0.06) dd += 0.006 * Math.exp(-(((y - (tp - 0.15)) / 0.018) ** 2)) * Math.min(1, Math.max(0, (ax - hw * 0.75) / (hw * 0.2)));
    if (cab) {
      const r = samp(P, P.rise, z), belt = tp, roof = belt + r, sl = (samp(P, P.rise, z + 0.02) - samp(P, P.rise, z - 0.02)) / 0.04;
      const t = Math.min(1, Math.max(0, (y - belt) / Math.max(0.05, r))), hwc = wb + (wt - wb) * Math.pow(t, 1.3);
      let dc = smax(ax - hwc, (y - roof) / Math.sqrt(1 + sl * sl), boxy ? 0.05 : 0.09);
      dc = smax(dc, Math.max(c0 - z, z - c1), 0.06); dc = Math.max(dc, belt - 0.2 - y);
      dd = smin(dd, dc, 0.04);
      if (Math.abs(z - zA - 0.12) < 0.12 && ax > wb - 0.1) for (const s of [-1, 1]) dd = smin(dd, ell(x, y, z, [s * (wb + 0.1), samp(P, P.top, zA) + 0.07, zA + 0.12], [0.085, 0.05, 0.035]), 0.03);   // mirrors
    }
    for (const az of axles) {
      const th = samp(P, P.top, az) - wy, ry = Math.min(wy + 0.13, th * 0.92);
      if (Math.abs(z - az) < wy + 0.45 && ax > W - 0.4 && y < wy + ry + 0.15) { const s = x < 0 ? -1 : 1; dd = smin(dd, ell(x, y, z, [s * (W - 0.13), wy + 0.02, az], [0.14, ry, wy + 0.3]), 0.1); }   // haunches over the wheels
      const c = Math.hypot(y - wy, z - az) - (wy + 0.075); dd = smax(dd, -smax(c, (W - 0.4) - ax, 0.02), 0.035);           // arches
    }
    return dd;
  };
}

export function carShell(type, d) {
  if (SHELLS[type]) return SHELLS[type];
  const P = profile(d), f = field(d, P), W = d.w / 2, lo = [-W - 0.25, -0.05, P.z0 - 0.15], hi = [W + 0.25, P.rmax + 0.12, P.z1 + 0.15];
  const rest = g => { g.setAttribute('aRest', g.attributes.position.clone()); g.setAttribute('aRestN', g.attributes.normal.clone()); return g; };
  return SHELLS[type] = { P, hi: rest(mesh(f, lo, hi, Math.max(0.055, d.len / 85))), lo: rest(mesh(f, lo, hi, Math.max(0.13, d.len / 34))) };
}

// paint plus every per-pixel detail
export function carPaint(color, d, P, dark) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: dark ? 0.32 : 0.3, metalness: dark ? 0.1 : 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  const cab = d.cab, W = d.w / 2, fy = d.body[d.body.length - 2][3] - 0.12, ty = d.body[1][3] - 0.12;
  const zB = cab ? (cab[1][0] + cab[2][0]) / 2 : 0, zA = cab ? cab[1][0] + (cab[2][0] - cab[1][0]) * 0.0 : 0;
  const U = { uZ: { value: new THREE.Vector2(P.z0, P.z1) }, uBelt: { value: P.belt }, uW: { value: W }, uRmax: { value: P.rmax }, uCab: { value: new THREE.Vector4(cab ? cab[0][0] : 0, cab ? cab[cab.length - 1][0] : 0, zB, cab ? 1 : 0) },
    uLamp: { value: new THREE.Vector4(fy, ty, d.wheel, d.wb) }, uDoors: { value: new THREE.Vector4(cab ? cab[1][0] + 0.12 : 0, zB, cab ? cab[2][0] + 0.05 : 0, d.len < 4.3 || d.max > 60 ? 0 : 1) },
    uSideZ0: { value: d.panel ? 0.6 : -99 }, ...CAR_LIGHTS };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest; attribute vec3 aRestN; varying vec3 vR; varying vec3 vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aRest; vRN = aRestN;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vR; varying vec3 vRN; uniform vec2 uZ; uniform float uBelt[${N}]; uniform float uW; uniform float uRmax; uniform vec4 uCab; uniform vec4 uLamp; uniform vec4 uDoors; uniform float uSideZ0; uniform float uHead; uniform float uTail;
float beltAt(float z) { float f = clamp((z - uZ.x) / (uZ.y - uZ.x), 0.0, 1.0) * ${N - 1}.0; int i = int(min(f, ${N - 2}.0)); return mix(uBelt[i], uBelt[i + 1], f - float(i)); }
float box2(vec2 p, vec2 c, vec2 b, float r) { vec2 q = abs(p - c) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 R = vR, RN = normalize(vRN); float ax = abs(R.x), belt = beltAt(R.z), aw = fwidth(R.y) * 1.5 + 0.002;
// glasshouse: between the belt and the roof edge, minus the pillars
float glass = 0.0, trim = 0.0, lampH = 0.0, lampT = 0.0, chrome = 0.0;
if (uCab.w > 0.5 && R.z > uCab.x - 0.1 && R.z < uCab.y + 0.1) {
  float g = smoothstep(belt + 0.03, belt + 0.03 + aw, R.y) * (1.0 - smoothstep(uRmax - 0.07 - aw, uRmax - 0.07, R.y)) * (1.0 - smoothstep(0.955, 0.985, RN.y));
  float side = abs(RN.x);
  float aP = (RN.z > 0.2 ? smoothstep(0.28, 0.4, side) * (1.0 - smoothstep(0.8, 0.9, side)) : 0.0);
  float cP = (RN.z < -0.2 ? smoothstep(0.22, 0.32, side) * (1.0 - smoothstep(0.86, 0.94, side)) : 0.0);
  float bP = side > 0.55 ? 1.0 - smoothstep(0.045, 0.045 + aw, abs(R.z - uCab.z)) : 0.0;
  float sz = side > 0.5 ? smoothstep(uSideZ0, uSideZ0 + 0.01, R.z) : 1.0;
  glass = g * (1.0 - max(max(aP, cP), bP)) * sz;
  trim = max(trim, g * max(max(aP, cP), bP) * sz);
  trim = max(trim, (1.0 - smoothstep(0.012, 0.012 + aw, abs(R.y - (belt + 0.02)))) * step(0.3, side + abs(RN.z)) * step(R.y, uRmax));
}
// black lower trim, sills and arch liners
trim = max(trim, 1.0 - smoothstep(0.34, 0.36, R.y));
float wa = min(length(vec2(R.y - uLamp.z, R.z - uLamp.w)), length(vec2(R.y - uLamp.z, R.z + uLamp.w)));
trim = max(trim, (1.0 - smoothstep(uLamp.z + 0.095, uLamp.z + 0.11, wa)) * step(uW - 0.45, ax));
// front: grille and headlights; rear: tail-light clusters
if (RN.z > 0.35 && R.z > uZ.y - 0.4) {
  float gr = box2(vec2(R.x, R.y), vec2(0.0, uLamp.x - 0.1), vec2(uW * 0.38, 0.075), 0.03);
  float slat = step(0.5, fract(R.y * 55.0));
  trim = max(trim, (1.0 - smoothstep(0.0, aw, gr)) * (0.75 + 0.25 * slat));
  chrome = max(chrome, (1.0 - smoothstep(0.0, aw, abs(gr) - 0.008)));
  float hl = box2(vec2(ax, R.y), vec2(uW - 0.25, uLamp.x), vec2(0.17, 0.05), 0.04);
  lampH = 1.0 - smoothstep(0.0, aw, hl);
}
if (RN.z < -0.3 && R.z < uZ.x + 0.45) {
  float tl = box2(vec2(ax, R.y), vec2(uW - 0.2, uLamp.y), vec2(0.17, 0.055), 0.03);
  lampT = 1.0 - smoothstep(0.0, aw, tl);
}
// door shut lines and handles on the flanks
if (abs(RN.x) > 0.55 && R.y < belt && R.y > 0.36) {
  float l = 1.0 - smoothstep(0.003, 0.003 + aw, min(abs(R.z - uDoors.x), uDoors.w > 0.5 ? abs(R.z - uDoors.y) : 1.0));
  l = max(l, uDoors.w > 0.5 ? 1.0 - smoothstep(0.003, 0.003 + aw, abs(R.z - uDoors.z + 0.95)) : 0.0);
  diffuseColor.rgb *= 1.0 - 0.75 * l;
  float h1 = box2(vec2(R.z, R.y), vec2(uDoors.y - 0.22, belt - 0.09), vec2(0.07, 0.013), 0.012);
  float h2 = uDoors.w > 0.5 ? box2(vec2(R.z, R.y), vec2(uDoors.z - 1.17, belt - 0.09), vec2(0.07, 0.013), 0.012) : 1.0;
  chrome = max(chrome, 1.0 - smoothstep(0.0, aw, min(h1, h2)));
}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.032, 0.035), trim);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.66), chrome);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.018, 0.024), glass);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.86, 0.85), lampH);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.02, 0.02), lampT);
float gMask = glass, tMask = trim, cMask = chrome, lMask = max(lampH, lampT);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.6, tMask * (1.0 - cMask)); roughnessFactor = mix(roughnessFactor, 0.04, max(gMask, lMask)); roughnessFactor = mix(roughnessFactor, 0.15, cMask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, max(tMask, gMask)); metalnessFactor = mix(metalnessFactor, 1.0, cMask);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * lampH * uHead * 0.6 + vec3(1.0, 0.06, 0.04) * lampT * uTail * 0.9;');
  };
  m.customProgramCacheKey = () => 'carpaint';
  return m;
}
