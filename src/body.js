// Sculpted bodies. Instead of a mannequin of separate spheres and tubes, every person is one continuous skinned surface:
// a signed-distance sculpture (ribcage, pecs, abdomen, pelvis and glutes, trapezius, deltoids, biceps and triceps,
// forearms, quads, knees and calves, smoothly blended) meshed with surface nets, with normals from the field's gradient,
// and skinned to the rig's own joints so every existing animation drives it. The head is a separate, finer sculpture
// (skull, brow ridge, cheekbones, eye sockets with lids, nose, lips, jaw, chin, ears) - or a smooth cowl for heroes.
// One material per person colours the regions (skin, top, bottom), wraps suit patterns triplanar with no seams, and for
// heroes draws designed panel lines that glow in the suit's accent colour.
import * as THREE from 'three';

// ---------- distance-field kit ----------
import { smin, smax, ell, cone, L, off, mesh } from './sdf.js';
function bodyField(J, fem, trunkOnly) {
  // proportions from adult anthropometric norms (circumferences, male / female): chest 100 / 92 cm, waist 85 / 74,
  // hips 98 / 102, neck 38 / 32, upper arm 29 / 26, forearm 26 / 23, wrist 17 / 15, thigh 55 / 56, calf 37 / 35, ankle 22 / 21
  const m = 1 - fem, S = J.sc;
  return (x, y, z) => {
    let d = ell(x, y, z, [0, 1.35, -0.005], [0.152 * S, 0.21, 0.105 - 0.005 * fem]);                                  // ribcage
    d = smin(d, ell(x, y, z, [0, 1.13, 0.006], [0.128 - 0.018 * fem, 0.15, 0.092 - 0.006 * fem]), 0.06);             // waist
    d = smin(d, ell(x, y, z, [0, 0.95, -0.006], [0.158 + 0.022 * fem, 0.115, 0.1 + 0.006 * fem]), 0.06);              // pelvis
    for (const s of [-1, 1]) {
      d = smin(d, ell(x, y, z, [s * 0.068, 0.885, -0.052], [0.068 + 0.008 * fem, 0.075, 0.058 + 0.01 * fem]), 0.03);     // glutes
      d = smin(d, ell(x, y, z, [s * 0.098 * S, 1.31, -0.035], [0.06 * m + 0.04 * fem, 0.12, 0.055]), 0.04);              // lats
      d = smin(d, ell(x, y, z, [s * 0.064 * S, 1.39 - 0.03 * fem, 0.052 + 0.008 * fem], [0.066, 0.052 + 0.006 * fem, 0.04 + 0.022 * fem]), 0.03);   // pecs / bust
      d = smin(d, cone(x, y, z, [0, 1.54, -0.03], [s * 0.17 * S, 1.495, -0.02], 0.034, 0.03), 0.04);                 // trapezius
      d = smin(d, ell(x, y, z, [s * 0.19 * S, 1.462, 0.0], [0.046 + 0.006 * m, 0.058, 0.05]), 0.035);                // deltoid
    }
    if (m > 0.5 && z > 0.05 && y > 1.06 && y < 1.28) { const ax = Math.abs(x); d -= 0.0018 * (Math.cos((y - 1.06) / 0.065 * Math.PI * 2) * 0.5 + 0.5) * Math.max(0, 1 - ax / 0.06); d += 0.0012 * Math.max(0, 1 - ax / 0.007); }
    d = smin(d, cone(x, y, z, [0, 1.5, -0.015], [0, 1.78, 0.008], 0.056 - 0.006 * fem, 0.05 - 0.006 * fem), 0.04);   // neck
    if (trunkOnly) return d;
    for (const s of [0, 1]) {
      const A = J.arm[s], E = J.elb[s], W = J.wri[s], H = J.hip[s], K = J.knee[s], N = J.ank[s], af = 1 - 0.1 * fem;
      let a = cone(x, y, z, A, E, 0.043 * af, 0.034 * af);
      a = smin(a, ell(x, y, z, off(L(A, E, 0.45), 0, 0, 0.008), [0.03 * af, 0.06, 0.03 * af]), 0.02);                 // biceps
      let f = cone(x, y, z, E, W, 0.035 * af, 0.025 * af);
      f = smin(f, ell(x, y, z, off(L(E, W, 0.22), 0, 0, 0.004), [0.036 * af, 0.065, 0.031 * af]), 0.02);              // forearm
      a = smin(a, f, 0.02);
      let l = cone(x, y, z, H, K, 0.082 + 0.006 * fem, 0.05);
      l = smin(l, ell(x, y, z, off(L(H, K, 0.42), 0, 0, 0.014), [0.056, 0.14, 0.05]), 0.03);                          // quads
      let n = cone(x, y, z, K, N, 0.049, 0.032);
      n = smin(n, ell(x, y, z, off(L(K, N, 0.3), 0, 0, -0.016), [0.044 - 0.003 * fem, 0.1, 0.044 - 0.003 * fem]), 0.03);   // calf
      n = smin(n, ell(x, y, z, off(K, 0, 0.01, 0.034), [0.03, 0.03, 0.02]), 0.015);                                    // kneecap
      l = smin(l, n, 0.025);
      d = smin(d, a, 0.03); d = smin(d, l, 0.04);
    }
    return d;
  };
}
// ---------- the head (head-pivot space: front is +z) ----------
function headField(fem, cowl) {
  const m = 1 - fem;
  return (x, y, z) => {
    let d = ell(x, y, z, [0, 0.0, -0.004], [0.094, 0.116, 0.108]);                                                   // cranium
    d = smin(d, ell(x, y, z, [0, -0.052, 0.024], [0.074 + 0.006 * m, 0.058, 0.08]), 0.04);                            // jaw
    d = smin(d, ell(x, y, z, [0, -0.096, 0.07], [0.028 + 0.006 * m, 0.022, 0.024]), 0.03);                            // chin
    d = smin(d, cone(x, y, z, [0, -0.07, -0.02], [0, -0.17, -0.03], 0.05, 0.055), 0.05);                              // neck stub
    if (cowl) {   // hero cowl: smooth mask planes, a brow ridge and a subtle nose
      d = smin(d, ell(x, y, z, [0, 0.03, 0.078], [0.075, 0.03, 0.035]), 0.03);
      d = smin(d, cone(x, y, z, [0, 0.03, 0.102], [0, -0.02, 0.112], 0.01, 0.013), 0.03);
      for (const s of [-1, 1]) d = smax(d, -ell(x, y, z, [s * 0.04, 0.024, 0.11], [0.032, 0.018, 0.02]), 0.012);   // lens recesses
      return d;
    }
    for (const s of [-1, 1]) {
      d = smin(d, ell(x, y, z, [s * 0.05, -0.012, 0.072], [0.03, 0.022, 0.026]), 0.03);                              // cheekbones
      d = smin(d, ell(x, y, z, [s * 0.096, 0.004, -0.006], [0.012, 0.03, 0.02]), 0.012);                             // ears
      d = smax(d, -ell(x, y, z, [s * 0.036, 0.026, 0.108], [0.02, 0.013, 0.013]), 0.012);                            // eye sockets
      d = smin(d, ell(x, y, z, [s * 0.036, 0.034, 0.1], [0.018, 0.007, 0.012]), 0.008);                               // upper lids
      d = smin(d, ell(x, y, z, [s * 0.014, -0.05, 0.1], [0.012, 0.008, 0.01]), 0.01);                                 // mouth corners
    }
    d = smin(d, cone(x, y, z, [-0.045, 0.047, 0.09], [0.045, 0.047, 0.09], 0.009 + 0.003 * m, 0.009 + 0.003 * m), 0.03);   // brow ridge
    d = smin(d, cone(x, y, z, [0, 0.03, 0.106], [0, -0.012, 0.124], 0.008, 0.012), 0.016);                           // nose bridge
    d = smin(d, ell(x, y, z, [0, -0.016, 0.122], [0.016, 0.012, 0.012]), 0.012);                                      // nose tip
    for (const s of [-1, 1]) d = smin(d, ell(x, y, z, [s * 0.011, -0.02, 0.113], [0.009, 0.007, 0.008]), 0.008);    // nostrils
    d = smin(d, cone(x, y, z, [-0.016, -0.043, 0.108], [0.016, -0.043, 0.108], 0.006 + 0.002 * fem, 0.006 + 0.002 * fem), 0.01);   // upper lip
    d = smin(d, cone(x, y, z, [-0.014, -0.055, 0.104], [0.014, -0.055, 0.104], 0.007 + 0.002 * fem, 0.007 + 0.002 * fem), 0.01);   // lower lip
    d = smax(d, -cone(x, y, z, [-0.017, -0.049, 0.118], [0.017, -0.049, 0.118], 0.0025, 0.0025), 0.004);               // lip line
    return d;
  };
}
// hair: a shell over the cranium cut at a hairline, with fine strand grooves; long hair drapes down the back, a bun sits high
function hairField(style) {
  return (x, y, z) => {
    let d = ell(x, y, z, [0, 0.006, -0.008], [0.102, 0.126, 0.117]);
    const yl = -0.08 + 0.135 * Math.min(1, Math.max(0, (z + 0.07) / 0.16)) + 0.035 * Math.max(0, Math.min(1, (Math.abs(x) - 0.06) / 0.03)) * (z > -0.03 ? 1 : 0);
    d = smax(d, yl - y, 0.012);
    if (style === 'long') { let dr = ell(x, y, z, [0, -0.07, -0.05], [0.104, 0.17, 0.075]); for (const s of [-1, 1]) dr = smin(dr, cone(x, y, z, [s * 0.085, 0.0, -0.01], [s * 0.09, -0.19, -0.04], 0.025, 0.03), 0.03); dr = smax(dr, z - 0.03, 0.02); d = smin(d, dr, 0.025); }
    if (style === 'bun') d = smin(d, ell(x, y, z, [0, 0.075, -0.112], [0.045, 0.042, 0.04]), 0.02);
    d += 0.0016 * Math.sin(Math.atan2(x, z) * 46 + y * 30) + 0.0008 * Math.sin(Math.atan2(x, y + 0.2) * 90);
    return d;
  };
}
const HAIRS = {};
export function hairGeometry(style, lo) { const k = style + (lo ? 'l' : ''); return HAIRS[k] || (HAIRS[k] = mesh(hairField(style), [-0.13, -0.3, -0.17], [0.13, 0.15, 0.15], lo ? 0.016 : 0.0078)); }
const HEADS = {};
export function headGeometry(fem, cowl, lo) { const k = (fem ? 'f' : 'm') + (cowl ? 'c' : '') + (lo ? 'l' : ''); if (HEADS[k]) return HEADS[k];
  const g = mesh(headField(fem, cowl), [-0.12, -0.18, -0.14], [0.12, 0.14, 0.15], lo ? 0.016 : 0.0078), P = g.attributes.position, R = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { R[i * 3] = P.getX(i); R[i * 3 + 1] = P.getY(i) + 1.73; R[i * 3 + 2] = P.getZ(i) + 0.008; }
  g.setAttribute('aRest', new THREE.BufferAttribute(R, 3)); g.setAttribute('aRestN', g.attributes.normal); g.setAttribute('aSeg', new THREE.BufferAttribute(new Float32Array(P.count).fill(2), 1)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(P.count), 1));
  return HEADS[k] = g; }

// ---------- skinning ----------
// segs: [{ bone, a, b }] in bind space. Each vertex is weighted to its nearest bones with a soft falloff, so joints bend smoothly.
function skin(g, segs, trunk) {
  const p = g.attributes.position, n = p.count, SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), seg = new Float32Array(n), tt = new Float32Array(n), d = new Float32Array(segs.length), tv = new Float32Array(segs.length);
  for (let v = 0; v < n; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
    for (let s = 0; s < segs.length; s++) { const { a, b } = segs[s], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
      d[s] = Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) * (segs[s].k || 1); tv[s] = t; }
    let mn = 1e9, mi = 0; for (let s = 0; s < segs.length; s++) if (d[s] < mn) { mn = d[s]; mi = s; }
    const w = []; for (let s = 0; s < segs.length; s++) { const q = Math.exp(-(d[s] - mn) / 0.022); if (q > 0.02) w.push([segs[s].bone, q]); }
    const acc = new Map(); for (const [b, q] of w) acc.set(b, (acc.get(b) || 0) + q);
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0);
    top.forEach(([b, q], i) => { SI[v * 4 + i] = b; SW[v * 4 + i] = q / sum; }); seg[v] = (segs[mi].id === 3 || segs[mi].id === 4) && trunk && trunk(x, y, z) < 0.006 ? 1 : segs[mi].id; tt[v] = segs[mi].id === 3 ? tv[mi] * 0.29 : segs[mi].id === 4 ? 0.29 + tv[mi] * 0.255 : 0;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  g.setAttribute('aSeg', new THREE.BufferAttribute(seg, 1)); g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
  g.setAttribute('aRest', g.attributes.position.clone()); g.setAttribute('aRestN', g.attributes.normal.clone());
  g.computeBoundingSphere(); return g;
}
const BODIES = {};
// rig: the pivot groups (already posed in the bind pose, world matrices updated, root at the origin with scale 1)
export function bodyGeometry(fem, bones, lo) {
  const key = (fem ? 'f' : 'm') + (lo ? 'l' : 'h'); if (BODIES[key]) return BODIES[key];
  const w = o => { const v = new THREE.Vector3(); o.getWorldPosition(v); return [v.x, v.y, v.z]; };
  const dn = (o, Lm) => { const v = new THREE.Vector3(0, -Lm, 0); o.localToWorld(v); return [v.x, v.y, v.z]; };
  const B = bones, J = { sc: fem ? 0.95 : 1, arm: [w(B.armL), w(B.armR)], elb: [w(B.foreL), w(B.foreR)], wri: [dn(B.foreL, 0.255), dn(B.foreR, 0.255)], hip: [w(B.legL), w(B.legR)], knee: [w(B.shinL), w(B.shinR)], ank: [dn(B.shinL, 0.4), dn(B.shinR, 0.4)] };
  const g = mesh(bodyField(J, fem), [-0.5, 0.03, -0.2], [0.5, 1.8, 0.2], lo ? 0.034 : 0.017);
  const I = B.list.indexOf.bind(B.list), segs = [
    { id: 0, bone: I(B.body), a: [0, 0.82, 0], b: [0, 1.0, 0] }, { id: 1, bone: I(B.chest), a: [0, 1.02, 0], b: [0, 1.56, 0] }, { id: 2, bone: I(B.neck), a: [0, 1.6, 0], b: [0, 1.8, 0] },
    { id: 3, bone: I(B.armL), a: J.arm[0], b: J.elb[0], k: 0.92 }, { id: 4, bone: I(B.foreL), a: J.elb[0], b: J.wri[0] }, { id: 3, bone: I(B.armR), a: J.arm[1], b: J.elb[1], k: 0.92 }, { id: 4, bone: I(B.foreR), a: J.elb[1], b: J.wri[1] },
    { id: 5, bone: I(B.legL), a: J.hip[0], b: J.knee[0] }, { id: 6, bone: I(B.shinL), a: J.knee[0], b: J.ank[0] }, { id: 5, bone: I(B.legR), a: J.hip[1], b: J.knee[1] }, { id: 6, bone: I(B.shinR), a: J.knee[1], b: J.ank[1] }];
  return BODIES[key] = skin(g, segs, bodyField(J, fem, true));
}

// ---------- the material ----------
// u: { skin, top, bottom, sleeve (0 none .. 1 full), neckTop, suit, seam colour, map, emissiveMap }
export function bodyMaterial(o) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x404040) });
  const U = m.userData.u = { uSkin: { value: new THREE.Color(o.skin) }, uTop: { value: new THREE.Color(o.top) }, uBot: { value: new THREE.Color(o.bottom) }, uSleeve: { value: o.sleeve }, uNeckTop: { value: o.neckTop ? 1 : 0 },
    uSuit: { value: o.suit ? 1 : 0 }, uSeam: { value: new THREE.Color(o.seam ?? 0x000000) }, uSeamK: { value: o.seamK ?? 0 }, uPat: { value: o.map || null }, uPatE: { value: o.emissiveMap || null }, uPatK: { value: o.patK ?? 0 }, uRough: { value: new THREE.Vector3(0.55, o.roughTop ?? 0.78, o.roughBot ?? 0.82) }, uMetal: { value: o.metal ?? 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute float aSeg; attribute float aT; attribute vec3 aRest; attribute vec3 aRestN; varying vec3 vRest; varying vec3 vRestN; varying float vSeg; varying float vArm; varying float vArmD;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = aRest; vRestN = aRestN; vSeg = aSeg; vArm = (aSeg > 2.5 && aSeg < 4.5) ? 1.0 : 0.0; vArmD = aT;`);
    s.fragmentShader = `uniform vec3 uSkin, uTop, uBot, uSeam, uRough; uniform float uSuit, uSeamK, uPatK, uMetal, uSleeve, uNeckTop; uniform sampler2D uPat, uPatE; varying vec3 vRest; varying vec3 vRestN; varying float vSeg; varying float vArm; varying float vArmD;
      vec4 tri(sampler2D t, vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z); return texture2D(t, p.yz * 3.0) * w.x + texture2D(t, p.xz * 3.0) * w.y + texture2D(t, p.xy * 3.0) * w.z; }
      float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      // bump from a height field via screen derivatives: real folds and creases without any extra geometry
      vec3 clothBump(vec3 sp, vec3 sn, float h){ vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * sn - g); }
      \n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        // clothing regions worked out per pixel so hems, cuffs and collars are crisp lines
        float aw = 0.004, top, bot, skn = 0.0;
        if (vArm > 0.5) { top = 1.0 - smoothstep(uSleeve - aw, uSleeve + aw, vArmD); bot = 0.0; }
        else { bot = 1.0 - smoothstep(0.962 - aw, 0.962 + aw, vRest.y); float collar = 1.572 - 0.03 * clamp(vRest.z / 0.06, -1.0, 1.0) + 0.04 * smoothstep(0.03, 0.09, abs(vRest.x)); skn = smoothstep(collar - aw, collar + aw, vRest.y) * (1.0 - uNeckTop); top = 1.0 - bot - skn; }
        vec3 reg = clamp(vec3(1.0 - top - bot, top, bot), 0.0, 1.0); float cloth = reg.y + reg.z; vec3 vReg = reg;
        vec3 base = uSkin * reg.x + uTop * reg.y + uBot * reg.z;
        vec4 pat = vec4(1.0), patE = vec4(0.0);
        if (uPatK > 0.0) { pat = tri(uPat, vRest, normalize(vRestN)); patE = tri(uPatE, vRest, normalize(vRestN)); base *= mix(vec3(1.0), pat.rgb, cloth); }
        // woven fabric: a fine cross-hatch that catches the light on clothes, never on skin
        float weave = (sin(vRest.x * 1400.0 + vRest.y * 900.0) * sin(vRest.y * 1400.0 - vRest.z * 900.0)) * 0.035 * (1.0 - uSuit);
        base *= 1.0 + weave * cloth;
        if (vArm < 0.5 && uSuit < 0.5) base *= 1.0 - 0.45 * smoothstep(0.004, 0.0, abs(vRest.y - 0.948) - 0.011) * cloth;   // belt
        // skin: a warm flush on cheeks, knuckles and the ends of things, cooler in the hollows
        base = mix(base, base * vec3(1.06, 0.97, 0.95), reg.x * 0.6);
        // hero suits: designed panel lines - side seams, a yoke across the shoulders, a belt line, knee and elbow panels
        float seam = 0.0;
        if (uSuit > 0.5) {
          float ax = abs(vRest.x);
          if (vSeg < 1.5) { seam = max(seam, smoothstep(0.005, 0.0, abs(vRest.y - 1.5 + ax * 0.55 * step(0.0, vRest.z)) - 0.002));
            seam = max(seam, smoothstep(0.005, 0.0, abs(vRest.y - 0.985) - 0.003));
            seam = max(seam, smoothstep(0.005, 0.0, abs(ax - (0.06 + (1.45 - vRest.y) * 0.18)) - 0.0015) * step(0.0, vRest.z) * step(1.04, vRest.y) * step(vRest.y, 1.47)); }
          if (vSeg > 4.5) seam = max(seam, smoothstep(0.006, 0.0, abs(vRest.y - (vSeg < 5.5 ? 0.6 : 0.42)) - 0.002));
          if (vSeg > 2.5 && vSeg < 4.5) seam = max(seam, smoothstep(0.006, 0.0, abs(vRest.y - 1.2) - 0.002));
          base = mix(base, base * 0.35, seam * 0.8);
        }
        // fabric relief: folds bunch inside the elbow and behind the knee, trousers stack at the ankle, a shirt gathers
        // at the waist, and everything has a soft drape; a hero suit gets only a faint stretch
        float hc = 0.0, ang = atan(vRest.x, vRest.z);
        if (vArm > 0.5) { float el = exp(-pow((vArmD - 0.29) / 0.045, 2.0)); hc += el * sin(vArmD * 520.0 + ang * 3.0) * 0.0016; hc += sin(vArmD * 140.0 + vRest.x * 40.0) * 0.0005; }
        else if (vSeg > 4.5) { float kn = exp(-pow((vRest.y - 0.5) / 0.05, 2.0)); hc += kn * sin(vRest.y * 380.0 + vRest.x * 70.0) * 0.0015;
          float an = smoothstep(0.24, 0.1, vRest.y); hc += an * sin(vRest.y * 300.0 + sin(ang * 4.0) * 1.5) * 0.002; hc += sin(vRest.y * 70.0 + vRest.x * 30.0) * 0.0007; }
        else { float wa = exp(-pow((vRest.y - 1.0) / 0.035, 2.0)); hc += wa * sin(ang * 22.0 + vRest.y * 60.0) * 0.0014; hc += sin(vRest.y * 48.0 + sin(vRest.x * 26.0) * 2.0) * 0.0009 * step(vRest.y, 1.5);
          hc -= 0.0012 * smoothstep(0.0035, 0.0, abs(vRest.x) - 0.0015) * step(0.0, vRest.z) * step(1.0, vRest.y) * step(vRest.y, 1.5) * (1.0 - uNeckTop * 0.0); }
        hc *= cloth * (1.0 - 0.8 * uSuit);
        diffuseColor.rgb = base * (1.0 + clamp(hc * 120.0, -0.12, 0.1));
        float vSeamGlow = seam * uSeamK;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = clothBump(-vViewPosition, normal, hc);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = dot(reg, uRough) * (1.0 - 0.15 * pat.r * uPatK);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = uMetal * cloth;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += patE.rgb * uPatK * cloth + uSeam * vSeamGlow;`);
  };
  return m;
}
