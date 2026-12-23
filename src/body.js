// Sculpted bodies. Instead of a mannequin of separate spheres and tubes, every person is one continuous skinned surface:
// a signed-distance sculpture (ribcage, pecs, abdomen, pelvis and glutes, trapezius, deltoids, biceps and triceps,
// forearms, quads, knees and calves, smoothly blended) meshed with surface nets, with normals from the field's gradient,
// and skinned to the rig's own joints so every existing animation drives it. The head is a separate, finer sculpture
// (skull, brow ridge, cheekbones, eye sockets with lids, nose, lips, jaw, chin, ears) - or a smooth cowl for heroes.
// One material per person colours the regions (skin, top, bottom), wraps suit patterns triplanar with no seams, and for
// heroes draws designed panel lines that glow in the suit's accent colour.
import * as THREE from 'three';

// ---------- distance-field kit ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
function ell(px, py, pz, c, r) {   // ellipsoid (approximate distance)
  const x = (px - c[0]) / r[0], y = (py - c[1]) / r[1], z = (pz - c[2]) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
}
function cone(px, py, pz, a, b, r1, r2) {   // round cone between a and b (Inigo Quilez)
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2], y = pax * bax + pay * bay + paz * baz, z = y - l2;
  const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y, x2 = qx * qx + qy * qy + qz * qz, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const off = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];

// ---------- surface nets ----------
// samples f on a grid over [lo, hi] with cell size h; returns positions, normals (from the field gradient) and indices
function mesh(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const V = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i, pos = [];
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const e of E) { const a = F[id(i + e[0], j + e[1], k + e[2])], b = F[id(i + e[3], j + e[4], k + e[5])]; if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b); sx += e[0] + (e[3] - e[0]) * t; sy += e[1] + (e[4] - e[1]) * t; sz += e[2] + (e[5] - e[2]) * t; n++; }
    if (!n) continue; V[cid(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const idx = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = F[id(i, j, k)] < 0, b = F[id(i + 1, j, k)] < 0; if (a !== b) quad(V[cid(i, j - 1, k - 1)], V[cid(i, j, k - 1)], V[cid(i, j, k)], V[cid(i, j - 1, k)], b); }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[id(i, j, k)] < 0, b = F[id(i, j + 1, k)] < 0; if (a !== b) quad(V[cid(i - 1, j, k - 1)], V[cid(i - 1, j, k)], V[cid(i, j, k)], V[cid(i, j, k - 1)], b); }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[id(i, j, k)] < 0, b = F[id(i, j, k + 1)] < 0; if (a !== b) quad(V[cid(i - 1, j - 1, k)], V[cid(i, j - 1, k)], V[cid(i, j, k)], V[cid(i - 1, j, k)], b); }
  // pull each vertex onto the true surface and take its normal from the gradient: smooth shading without facets
  const nrm = new Float32Array(pos.length), e = h * 0.25;
  for (let v = 0; v < pos.length; v += 3) { let x = pos[v], y = pos[v + 1], z = pos[v + 2], gx = 0, gy = 0, gz = 0;
    for (let it = 0; it < 3; it++) { const d = f(x, y, z); gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl; if (it < 2) { const s = Math.max(-h * 0.5, Math.min(h * 0.5, d)); x -= gx * s; y -= gy * s; z -= gz * s; } }
    pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; nrm[v] = gx; nrm[v + 1] = gy; nrm[v + 2] = gz; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx); return g;
}

// ---------- the body ----------
// J: joint positions in the rig's bind pose (root space). fem: 0 or 1 blends the build.
function bodyField(J, fem, trunkOnly) {
  const m = 1 - fem, S = J.sc;   // S: shoulder width scale
  return (x, y, z) => {
    // torso
    let d = ell(x, y, z, [0, 1.36, 0.0], [0.148 * S - 0.01 * fem, 0.2, 0.104]);                                  // ribcage
    d = smin(d, ell(x, y, z, [0, 1.15, 0.012], [0.128 - 0.012 * fem, 0.16, 0.092]), 0.07);                     // abdomen, waist nipping in
    d = smin(d, ell(x, y, z, [0, 0.95, -0.004], [0.152 + 0.018 * fem, 0.12, 0.108]), 0.07);                    // pelvis
    for (const s of [-1, 1]) {
      d = smin(d, ell(x, y, z, [s * 0.064, 0.885, -0.05], [0.074 + 0.01 * fem, 0.08, 0.066 + 0.008 * fem]), 0.04);   // glutes
      d = smin(d, ell(x, y, z, [s * 0.066 * S, 1.405 - 0.02 * fem, 0.062], [0.076, 0.058 + 0.01 * fem, 0.046 + 0.02 * fem]), 0.035);   // pecs / bust
      d = smin(d, cone(x, y, z, [0, 1.565, -0.025], [s * 0.19 * S, 1.5, -0.015], 0.046 * (0.85 + 0.15 * m), 0.046), 0.05);   // trapezius into the shoulder
      d = smin(d, ell(x, y, z, [s * 0.215 * S, 1.462, 0.0], [0.062 + 0.012 * m, 0.072, 0.066]), 0.04);           // deltoid cap
      d = smin(d, cone(x, y, z, [s * 0.03, 1.56, 0.075], [s * 0.16 * S, 1.535, 0.035], 0.008, 0.007), 0.04);         // collarbone
      d = smin(d, ell(x, y, z, [s * 0.11, 1.18, 0.03], [0.05, 0.12, 0.07]), 0.05);                                    // obliques
    }
    // a hint of abdominal definition on men, a softer front on women
    if (m > 0.5 && z > 0.05 && y > 1.05 && y < 1.3) { const ax = Math.abs(x); d -= 0.0024 * (Math.cos((y - 1.05) / 0.065 * Math.PI * 2) * 0.5 + 0.5) * Math.max(0, 1 - ax / 0.07); d += 0.0016 * Math.max(0, 1 - ax / 0.007); }
    d = smin(d, cone(x, y, z, [0, 1.5, -0.012], [0, 1.78, 0.008], 0.058 - 0.008 * fem, 0.047 - 0.006 * fem), 0.05);   // neck
    if (trunkOnly) return d;
    // arms and legs, each blended into the trunk but not into each other
    for (const s of [0, 1]) {
      const A = J.arm[s], E = J.elb[s], W = J.wri[s], H = J.hip[s], K = J.knee[s], N = J.ank[s];
      let a = cone(x, y, z, A, E, 0.056 + 0.006 * m, 0.043);
      a = smin(a, ell(x, y, z, off(L(A, E, 0.45), 0, 0, 0.022), [0.04 + 0.008 * m, 0.075, 0.036 + 0.008 * m]), 0.03);   // biceps
      a = smin(a, ell(x, y, z, off(L(A, E, 0.38), 0, 0, -0.024), [0.042, 0.085, 0.036]), 0.03);                         // triceps
      let f = cone(x, y, z, E, W, 0.044, 0.03);
      f = smin(f, ell(x, y, z, off(L(E, W, 0.25), 0, 0, 0.006), [0.046 + 0.004 * m, 0.08, 0.04]), 0.03);                 // forearm
      a = smin(a, f, 0.025);
      let l = cone(x, y, z, H, K, 0.086 + 0.008 * fem, 0.054);
      l = smin(l, ell(x, y, z, off(L(H, K, 0.42), 0, 0, 0.03), [0.066, 0.15, 0.056]), 0.05);                            // quads
      l = smin(l, ell(x, y, z, off(L(H, K, 0.3), (s ? -1 : 1) * 0.0, 0, -0.03), [0.07, 0.15, 0.055]), 0.05);           // hamstrings
      let n = cone(x, y, z, K, N, 0.052, 0.034);
      n = smin(n, ell(x, y, z, off(L(K, N, 0.3), 0, 0, -0.024), [0.046, 0.1, 0.046]), 0.04);                              // calf
      n = smin(n, ell(x, y, z, off(K, 0, 0.01, 0.038), [0.034, 0.032, 0.022]), 0.02);                                      // kneecap
      l = smin(l, n, 0.03);
      d = smin(d, a, 0.035); d = smin(d, l, 0.045);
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
  const B = bones, J = { sc: fem ? 0.93 : 1, arm: [w(B.armL), w(B.armR)], elb: [w(B.foreL), w(B.foreR)], wri: [dn(B.foreL, 0.255), dn(B.foreR, 0.255)], hip: [w(B.legL), w(B.legR)], knee: [w(B.shinL), w(B.shinR)], ank: [dn(B.shinL, 0.4), dn(B.shinR, 0.4)] };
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
        diffuseColor.rgb = base;
        float vSeamGlow = seam * uSeamK;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = dot(reg, uRough) * (1.0 - 0.15 * pat.r * uPatK);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = uMetal * cloth;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += patE.rgb * uPatK * cloth + uSeam * vSeamGlow;`);
  };
  return m;
}
