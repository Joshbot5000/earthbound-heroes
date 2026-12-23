// A classical architecture kit: the orders (Tuscan, Doric, Ionic, Corinthian) with entasis, fluting, Attic bases and
// carved capitals; entablatures and cornices extruded from real moulding profiles along any line (raking cornices
// too); pediments; balustrades; ribbed domes on colonnaded drums with lanterns; statues; and painted window bays
// (pedimented, arched, rusticated) that light up at night. Used for the Pantheon, St Peter's and St Paul's.
import * as THREE from 'three';

let K = null;
export function classicKit(L) {
  if (K) return K;
  const { canvas } = L, glow = [], cache = {};
  const rng = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const V = THREE.Vector3;
  const STONE = '#e6dfcf', STONE_C = new THREE.Color(0xe6dfcf);

  // ---------- materials ----------
  const flute = canvas(128, 16, (x, w, h) => { for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(i * w / 8, 0, (i + 1) * w / 8, 0); g.addColorStop(0, '#c9c2b2'); g.addColorStop(0.12, '#f6f2ea'); g.addColorStop(0.5, '#d8d1c0'); g.addColorStop(0.88, '#bdb5a4'); g.addColorStop(1, '#fbf8f0'); x.fillStyle = g; x.fillRect(i * w / 8, 0, w / 8, h); } });
  function stoneMat(hex, rough = 0.85) { const k = 's' + hex; return cache[k] || (cache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough })); }
  function fluted(hex) { const k = 'f' + hex; return cache[k] || (cache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, map: flute })); }
  const leafTex = canvas(64, 64, (x, w, h) => { x.fillStyle = '#d8d0bc'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const cx = i * 16 + 8; const g = x.createLinearGradient(cx - 7, 0, cx + 7, 0); g.addColorStop(0, '#9e9584'); g.addColorStop(0.5, '#f2ecdc'); g.addColorStop(1, '#9e9584'); x.fillStyle = g; x.beginPath(); x.moveTo(cx - 7, h); x.quadraticCurveTo(cx - 9, h * 0.3, cx, 2); x.quadraticCurveTo(cx + 9, h * 0.3, cx + 7, h); x.fill(); x.strokeStyle = 'rgba(80,70,55,0.5)'; x.beginPath(); x.moveTo(cx, h); x.lineTo(cx, 6); x.stroke(); } });
  function leafy(hex) { const k = 'l' + hex; return cache[k] || (cache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, map: leafTex })); }

  // painted bays: a window and its surround on ashlar or rusticated stone, tinted to the building's stone
  function ashlar(x, w, h, R, rustic) {
    x.fillStyle = STONE; x.fillRect(0, 0, w, h);
    const ch = rustic ? 16 : 8;
    for (let r = 0; r * ch < h; r++) { const off = (r % 2) * 16; for (let k = -1; k * 32 < w + 32; k++) { const v = R() * 2 - 1; x.fillStyle = v > 0 ? `rgba(255,252,245,${v * 0.08})` : `rgba(40,34,24,${-v * 0.08})`; x.fillRect(k * 32 + off, r * ch, 32, ch); }
      if (rustic) { x.fillStyle = 'rgba(60,52,40,0.55)'; x.fillRect(0, r * ch, w, 3); x.fillStyle = 'rgba(255,252,245,0.4)'; x.fillRect(0, r * ch + 3, w, 1); } else { x.fillStyle = 'rgba(80,70,55,0.16)'; x.fillRect(0, r * ch, w, 1); for (let k = -1; k * 32 < w + 32; k++) x.fillRect(k * 32 + off, r * ch, 1, ch); } }
  }
  function pane(x, l, t, r, b, lit, R, arch) {
    x.beginPath(); if (arch) { const m = (l + r) / 2, rad = (r - l) / 2; x.moveTo(l, b); x.lineTo(l, t + rad); x.arc(m, t + rad, rad, Math.PI, 0); x.lineTo(r, b); x.closePath(); } else x.rect(l, t, r - l, b - t);
    const g = x.createLinearGradient(0, t, 0, b); if (lit) { g.addColorStop(0, '#ffd9a0'); g.addColorStop(1, '#f0a860'); } else { g.addColorStop(0, '#3a4652'); g.addColorStop(1, '#1a2028'); } x.fillStyle = g; x.fill();
    x.save(); x.clip(); if (!lit) { const s = x.createLinearGradient(l, t, r, b); s.addColorStop(0, 'rgba(220,230,240,0.28)'); s.addColorStop(0.5, 'rgba(220,230,240,0)'); x.fillStyle = s; x.fillRect(l, t, r - l, b - t); }
    else { for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(0,0,0,${0.1 + R() * 0.35})`; x.fillRect(l + R() * (r - l), t + R() * (b - t), (r - l) * 0.3, (b - t) * 0.2); } }
    // glazing bars: sash windows
    x.fillStyle = lit ? 'rgba(30,20,10,0.9)' : '#e8e4da'; const cw = (r - l), chh = (b - t); for (let i = 1; i < 3; i++) x.fillRect(l + cw * i / 3 - 1, t, 2, chh); for (let j = 1; j < 4; j++) x.fillRect(l, t + chh * j / 4 - 1, cw, 2); x.restore();
  }
  function surround(x, l, t, r, b, cap, lit) {   // architrave frame, sill and a triangular or segmental pediment
    if (lit) return; x.fillStyle = 'rgba(255,252,244,0.55)'; x.fillRect(l - 6, t - 6, r - l + 12, 4); x.fillRect(l - 6, t - 6, 4, b - t + 8); x.fillRect(r + 2, t - 6, 4, b - t + 8);
    x.fillStyle = 'rgba(60,50,36,0.4)'; x.fillRect(l - 2, t - 2, r - l + 4, 2); x.fillRect(l - 2, t - 2, 2, b - t + 2); x.fillRect(r, t - 2, 2, b - t + 2);
    x.fillStyle = 'rgba(255,252,244,0.6)'; x.fillRect(l - 9, b + 1, r - l + 18, 4); x.fillStyle = 'rgba(50,40,28,0.5)'; x.fillRect(l - 9, b + 5, r - l + 18, 3);
    const m = (l + r) / 2, y = t - 10;
    if (cap === 'tri') { x.fillStyle = 'rgba(50,40,28,0.35)'; x.beginPath(); x.moveTo(l - 10, y + 4); x.lineTo(m, y - 14); x.lineTo(r + 10, y + 4); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,252,244,0.7)'; x.lineWidth = 3; x.beginPath(); x.moveTo(l - 11, y + 2); x.lineTo(m, y - 16); x.lineTo(r + 11, y + 2); x.stroke(); }
    else if (cap === 'seg') { x.strokeStyle = 'rgba(255,252,244,0.7)'; x.lineWidth = 3; x.beginPath(); x.arc(m, y + 26, (r - l) / 2 + 12, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); x.strokeStyle = 'rgba(50,40,28,0.4)'; x.beginPath(); x.arc(m, y + 29, (r - l) / 2 + 10, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); }
    else if (cap === 'key') { x.fillStyle = 'rgba(255,252,244,0.7)'; x.beginPath(); x.moveTo(m - 5, t - 2); x.lineTo(m + 5, t - 2); x.lineTo(m + 7, t - 14); x.lineTo(m - 7, t - 14); x.fill(); }
  }
  const SPEC = {
    // two bays per tile so triangular and segmental pediments alternate
    piano: [256, 128, (x, w, h, lit, R) => { for (let i = 0; i < 2; i++) { const l = i * 128 + 40, r = l + 48; pane(x, l, 34, r, 112, lit, R); surround(x, l, 34, r, 112, i ? 'seg' : 'tri', lit); } }],
    upper: [256, 128, (x, w, h, lit, R) => { for (let i = 0; i < 2; i++) { const l = i * 128 + 42, r = l + 44; pane(x, l, 30, r, 100, lit, R); surround(x, l, 30, r, 100, null, lit); } if (!lit) { x.fillStyle = 'rgba(60,50,36,0.25)'; x.fillRect(0, 118, w, 3); } }],
    attic: [256, 64, (x, w, h, lit, R) => { for (let i = 0; i < 2; i++) { const l = i * 128 + 46, r = l + 36; pane(x, l, 14, r, 50, lit, R); surround(x, l, 14, r, 50, null, lit); } }],
    arched: [128, 128, (x, w, h, lit, R) => { pane(x, 38, 22, 90, 118, lit, R, true); if (!lit) { x.strokeStyle = 'rgba(255,252,244,0.6)'; x.lineWidth = 4; x.beginPath(); x.arc(64, 48, 30, Math.PI, 0); x.stroke(); } surround(x, 38, 22, 90, 118, 'key', lit); }],
    niche: [128, 256, (x, w, h, lit) => { if (lit) { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); return; } x.fillStyle = 'rgba(50,40,28,0.35)'; x.beginPath(); x.moveTo(36, 230); x.lineTo(36, 70); x.arc(64, 70, 28, Math.PI, 0); x.lineTo(92, 230); x.fill(); x.fillStyle = 'rgba(255,252,244,0.5)'; x.fillRect(30, 230, 68, 5); x.fillStyle = 'rgba(40,32,22,0.3)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(64, 70, 26 - i * 0.5, Math.PI + i * 0.5, Math.PI + i * 0.5 + 0.3); x.lineTo(64, 70); x.fill(); } }],
    blank: [128, 128, () => { }],
  };
  const RUSTIC = new Set(['arched']);
  function bay(kind, tintHex) {
    const key = kind + ':' + tintHex; if (cache[key]) return cache[key];
    const [w, h, draw] = SPEC[kind], seed = kind.length * 131 + kind.charCodeAt(0) * 7;
    const map = canvas(w, h, (x, w2, h2) => { ashlar(x, w2, h2, rng(seed), RUSTIC.has(kind)); draw(x, w2, h2, false, rng(seed + 1)); });
    const em = kind === 'blank' || kind === 'niche' ? null : canvas(w, h, (x, w2, h2) => { x.fillStyle = '#000'; x.fillRect(0, 0, w2, h2); draw(x, w2, h2, true, rng(seed + 1)); });
    const t = new THREE.Color(tintHex), m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissiveMap: em, emissive: em ? 0xffc890 : 0, emissiveIntensity: 0 });
    m.color.setRGB(Math.min(1.5, t.r / STONE_C.r), Math.min(1.5, t.g / STONE_C.g), Math.min(1.5, t.b / STONE_C.b)); if (em) glow.push(m);
    return (cache[key] = m);
  }

  // ---------- geometry ----------
  const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)), seg);
  // a whole column standing at (x, y, z): base, shaft with entasis, capital. Returns its total height.
  function column(b, x, y, z, h, r, o = {}) {
    const order = o.order || 'corinthian', sh = o.shaftMat || stoneMat(o.hex || 0xe6dfcf), cm = stoneMat(o.capHex || o.hex || 0xe6dfcf), seg = o.seg || 18;
    const baseH = order === 'doric' ? 0 : r * 1.0, capH = order === 'corinthian' ? r * 2.3 : order === 'ionic' ? r * 1.1 : r * 0.9, shaftH = h - baseH - capH;
    if (baseH) { b.box(r * 2.7, r * 0.32, r * 2.7, cm, x, y, z, false); b.mesh(new THREE.TorusGeometry(r * 1.08, r * 0.17, 6, seg), cm, x, y + r * 0.48, z).rotation.x = Math.PI / 2; b.mesh(new THREE.TorusGeometry(r * 0.98, r * 0.12, 6, seg), cm, x, y + r * 0.82, z).rotation.x = Math.PI / 2; }
    const pts = []; for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push([r * (1 - 0.14 * Math.pow(f, 1.6)) * (1 + 0.012 * Math.sin(f * Math.PI)), f * shaftH]); }
    const g = lathe(pts, seg); if (o.fluted !== false && !o.shaftMat) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3); }
    b.mesh(g, o.fluted !== false && !o.shaftMat ? fluted(o.hex || 0xe6dfcf) : sh, x, y + baseH, z);
    const cy = y + baseH + shaftH, rt = r * 0.86;
    b.mesh(new THREE.TorusGeometry(rt * 1.04, r * 0.07, 5, seg), cm, x, cy + r * 0.05, z).rotation.x = Math.PI / 2;   // astragal
    if (order === 'corinthian') {
      b.mesh(lathe([[rt, 0], [rt * 1.02, capH * 0.5], [rt * 1.25, capH * 0.85], [rt * 1.3, capH * 0.86]], seg), leafy(o.capHex || o.hex || 0xe6dfcf), x, cy, z);
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, s = b.mesh(new THREE.SphereGeometry(r * 0.22, 6, 4), cm, x + Math.cos(a) * rt * 1.32, cy + capH * 0.78, z + Math.sin(a) * rt * 1.32); s.scale.set(1, 1.3, 1); }
      b.box(r * 3.0, capH * 0.14, r * 3.0, cm, x, cy + capH * 0.86, z, false);
    } else if (order === 'ionic') {
      b.mesh(lathe([[rt, 0], [rt * 1.2, capH * 0.4], [rt * 1.2, capH * 0.55]], seg), cm, x, cy, z);
      for (const s of [-1, 1]) { const v = b.mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.36, r * 2.1, 12), cm, x + s * r * 1.05, cy + capH * 0.45, z); v.rotation.x = Math.PI / 2; }
      b.box(r * 2.6, capH * 0.25, r * 2.3, cm, x, cy + capH * 0.7, z, false);
    } else {   // Tuscan / Doric: echinus and square abacus
      b.mesh(lathe([[rt, 0], [rt * 1.05, capH * 0.15], [rt * 1.32, capH * 0.6]], seg), cm, x, cy, z);
      b.box(r * 2.7, capH * 0.4, r * 2.7, cm, x, cy + capH * 0.6, z, false);
    }
    if (o.solid !== false) b.solids.push([x, z, r * 2, r * 2, y, y + h, 0]);
    return h;
  }
  // a moulding profile (u outward, v up, in units of h) extruded along a 3D line A→B, its face towards n
  const PROFILES = {
    // architrave in three fasciae, plain frieze, bed mouldings, corona with its drip, and the crowning cyma
    entab: [[-0.6, 0], [0, 0], [0, 0.1], [0.03, 0.1], [0.03, 0.2], [0.06, 0.2], [0.06, 0.3], [0.02, 0.3], [0.02, 0.6], [0.1, 0.63], [0.12, 0.7], [0.36, 0.72], [0.38, 0.86], [0.42, 0.9], [0.46, 0.96], [0.46, 1], [-0.6, 1]],
    cornice: [[-0.6, 0], [0, 0], [0.1, 0.08], [0.18, 0.2], [0.75, 0.25], [0.78, 0.6], [0.88, 0.75], [0.95, 0.95], [0.95, 1], [-0.6, 1]],
    string: [[-0.3, 0], [0, 0], [0.25, 0.3], [0.3, 0.6], [0.3, 1], [-0.3, 1]],
    plinth: [[-0.3, 0], [0.4, 0], [0.4, 0.55], [0.25, 0.7], [0.15, 1], [-0.3, 1]],
  };
  function profile(b, mat, kind, A, B, n, h) {
    const sh = new THREE.Shape(PROFILES[kind].map(([u, v]) => new THREE.Vector2(u * h, v * h)));
    const d = new V(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L2 = d.length(); if (L2 < 0.01) return; d.normalize();
    const X = new V(n[0], n[1], n[2]).normalize(); let Y = new V().crossVectors(d, X);
    if (Y.y < 0) { d.negate(); Y = new V().crossVectors(d, X); A = B; }   // keep the profile the right way up
    const g = new THREE.ExtrudeGeometry(sh, { depth: L2, bevelEnabled: false, curveSegments: 1 });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, d)); return b.mesh(g, mat, A[0], A[1], A[2]);
  }
  // entablature around a rectangle or along a single run
  function entabLine(b, mat, ax, az, bx, bz, y, h, nx, nz, kind = 'entab') { const ex = (bx - ax), ez = (bz - az), L2 = Math.hypot(ex, ez), o = 0.6 * h; profile(b, mat, kind, [ax - ex / L2 * o, y, az - ez / L2 * o], [bx + ex / L2 * o, y, bz + ez / L2 * o], [nx, 0, nz], h); }
  function entabRect(b, mat, cx, cz, w, d, y, h, kind = 'entab') { const hw = w / 2, hd = d / 2; entabLine(b, mat, cx - hw, cz - hd, cx + hw, cz - hd, y, h, 0, -1, kind); entabLine(b, mat, cx + hw, cz + hd, cx - hw, cz + hd, y, h, 0, 1, kind); entabLine(b, mat, cx - hw, cz + hd, cx - hw, cz - hd, y, h, -1, 0, kind); entabLine(b, mat, cx + hw, cz - hd, cx + hw, cz + hd, y, h, 1, 0, kind); }
  // a pediment on a front of width w facing (nx,nz) at height y: tympanum, horizontal and raking cornices
  function pediment(b, mat, cx, cz, nx, nz, w, ph, y, depth, ch) {
    const tx = -nz, tz = nx, sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, ph)]), g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth); const m = b.mesh(g, mat, cx, y, cz); m.rotation.y = Math.atan2(nx, nz);
    const fx = cx + nx * 0.05, fz = cz + nz * 0.05, lx = fx - tx * w / 2, lz = fz - tz * w / 2, rx = fx + tx * w / 2, rz = fz + tz * w / 2;
    profile(b, mat, 'cornice', [lx - tx * 0.5, y, lz - tz * 0.5], [rx + tx * 0.5, y, rz + tz * 0.5], [nx, 0, nz], ch * 0.7);
    profile(b, mat, 'cornice', [lx - tx * 0.6, y - 0.1, lz - tz * 0.6], [fx, y + ph + ch * 0.2, fz], [nx, 0, nz], ch);
    profile(b, mat, 'cornice', [fx, y + ph + ch * 0.2, fz], [rx + tx * 0.6, y - 0.1, rz + tz * 0.6], [nx, 0, nz], ch);
    // acroteria
    for (const [px, pz, py] of [[lx, lz, y + ch * 0.6], [rx, rz, y + ch * 0.6], [fx, fz, y + ph + ch]]) b.box(ch * 0.9, ch * 1.2, ch * 0.9, mat, px, py, pz, false);
  }
  // a balustrade along a run: plinth, turned balusters, a moulded handrail and pedestals at intervals
  const balGeo = lathe([[0.09, 0], [0.1, 0.05], [0.06, 0.12], [0.13, 0.35], [0.08, 0.55], [0.06, 0.62], [0.1, 0.68], [0.1, 0.72]], 8);
  function balustrade(b, mat, ax, az, bx, bz, y, h = 1.1, step = 0.34) {
    const L2 = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), n = Math.floor(L2 / step);
    b.box(L2, h * 0.14, 0.5, mat, (ax + bx) / 2, y, (az + bz) / 2, false, ry); b.box(L2 + 0.1, h * 0.12, 0.55, mat, (ax + bx) / 2, y + h * 0.88, (az + bz) / 2, false, ry);
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; if (i % 12 === 0) { b.box(0.55, h * 0.8, 0.55, mat, ax + (bx - ax) * f, y + h * 0.1, az + (bz - az) * f, false); continue; } const m = b.mesh(balGeo, mat, ax + (bx - ax) * f, y + h * 0.14, az + (bz - az) * f); m.scale.setScalar(h / 1.0); }
  }
  // a statue on a pedestal: a draped standing figure with a head, roughly carved
  const statueGeo = (() => { const g1 = lathe([[0.32, 0], [0.36, 0.2], [0.3, 1.1], [0.26, 1.5], [0.3, 1.6], [0.2, 1.72], [0.01, 1.74]], 8); const g2 = new THREE.SphereGeometry(0.15, 8, 6); g2.translate(0, 1.88, 0); const g3 = new THREE.CylinderGeometry(0.07, 0.06, 0.8, 5); g3.rotateZ(0.5); g3.translate(0.32, 1.45, 0.05); const g = [g1, g2, g3].map(q => q.toNonIndexed()); for (const q of g) q.deleteAttribute('uv'); return g; })();
  function statue(b, mat, x, y, z, s = 1, ry = 0) { b.box(0.9 * s, 0.6 * s, 0.9 * s, mat, x, y, z, false); for (const g of statueGeo) { const m = b.mesh(g, mat, x, y + 0.6 * s, z, ry); m.scale.setScalar(s * 1.15); } }
  // a gabled roof: a triangular prism of span `span` rising `rise`, its ridge running along x (alongX) or z
  function gable(b, mat, cx, cz, alongX, len, span, y, rise) { const sh = new THREE.Shape([new THREE.Vector2(-span / 2 - 0.4, -0.25), new THREE.Vector2(span / 2 + 0.4, -0.25), new THREE.Vector2(0, rise)]); const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); if (alongX) g.rotateY(Math.PI / 2); return b.mesh(g, mat, cx, y, cz); }
  // a ribbed dome: profile points [[r, y]...] from springing to crown, n ribs, optional lantern
  function dome(b, mat, ribMat, x, y, z, prof, ribs, seg = 48) {
    b.mesh(lathe(prof, seg), mat, x, y, z);
    if (ribs) { const pts = prof.map(([r, yy]) => new V(r + 0.12, yy, 0)); const curve = new THREE.CatmullRomCurve3(pts); for (let i = 0; i < ribs; i++) { const g = new THREE.TubeGeometry(curve, 24, Math.max(0.18, prof[0][0] * 0.012), 5); g.rotateY(i / ribs * Math.PI * 2); b.mesh(g, ribMat, x, y, z); } }
  }
  // a ring of columns (peristyle) round a drum
  function peristyle(b, x, y, z, R, n, h, r, o = {}) { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; column(b, x + Math.cos(a) * R, y, z + Math.sin(a) * R, h, r, { ...o, solid: false }); } }
  // a textured facade plane
  function face(b, kind, tint, cx, cz, ang, width, y0, y1, bays, vr = 1) {
    const g = new THREE.PlaneGeometry(width, y1 - y0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * bays); uv.setY(i, uv.getY(i) * vr); }
    const m = b.mesh(g, bay(kind, tint), cx + Math.sin(ang) * 0.06, (y0 + y1) / 2, cz + Math.cos(ang) * 0.06, ang); m.castShadow = false; return m;
  }
  // a block with painted storeys on all four sides (or those listed), a cornice and optional balustrade
  function block(b, hex, cx, cz, w, d, rows, o = {}) {
    const mat = stoneMat(hex); let y = 0; const H = rows.reduce((s, r) => s + r[1], 0); b.box(w, H, d, mat, cx, 0, cz);
    for (const [kind, h, vr] of rows) { for (const [nx, nz, ang, len, bw] of [[0, -1, Math.PI, w, 9], [0, 1, 0, w, 9], [-1, 0, -Math.PI / 2, d, 9], [1, 0, Math.PI / 2, d, 9]]) { if (o.sides && !o.sides.includes(ang)) continue; const per = kind === 'arched' || kind === 'niche' ? 4.5 : 9; face(b, kind, hex, cx + nx * w / 2, cz + nz * d / 2, ang, len, y, y + h, Math.max(1, Math.round(len / per)), vr || 1); }
      y += h; if (o.courses !== false) entabRect(b, mat, cx, cz, w, d, y - 0.4, 0.4, 'string'); }
    entabRect(b, mat, cx, cz, w, d, H, o.corniceH || 1.6, 'cornice');
    if (o.balustrade) { const hw = w / 2 - 0.4, hd = d / 2 - 0.4; const yb = H + (o.corniceH || 1.6) * 1.0; for (const [ax, az, bx, bz] of [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]]) balustrade(b, mat, cx + ax, cz + az, cx + bx, cz + bz, yb); }
    return H;
  }
  return (K = { gable, glow, stoneMat, fluted, bay, column, profile, entabLine, entabRect, pediment, balustrade, statue, dome, peristyle, face, block, lathe });
}

// ======================= the Pantheon =======================
// Hadrian's rotunda (43.3 m inside, the same height to the oculus), the step-rings round the saucer of the dome, the
// "intermediate block" and the portico of sixteen unfluted granite Corinthian columns under its pediment,
// with Agrippa's inscription on the frieze. Local frame: the portico faces -z (north, onto the Piazza della Rotonda).
export function pantheon(L) {
  const K = classicKit(L), b = new L.B(), C = 0xd2c3a2, brick = new THREE.MeshStandardMaterial({ color: 0xb79a7a, roughness: 0.95 }), stone = K.stoneMat(C), marble = K.stoneMat(0xe8e2d6);
  const lead = new THREE.MeshStandardMaterial({ color: 0x8a8f90, roughness: 0.5, metalness: 0.4 });
  const R = 28;  // outer radius of the drum
  // the rotunda: brick-faced concrete in three zones marked by cornices, with blind arches showing
  b.mesh(new THREE.CylinderGeometry(R, R, 30, 64, 1, true), brick, 0, 15, 0); b.solids.push([0, 0, R * 1.42, R * 1.42, 0, 30, 0]);
  for (const y of [11, 21.5]) b.mesh(new THREE.TorusGeometry(R + 0.25, 0.45, 4, 64), stone, 0, y, 0).rotation.x = Math.PI / 2;
  b.mesh(new THREE.CylinderGeometry(R + 0.9, R + 0.6, 1.4, 64), stone, 0, 30.2, 0);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const g = new THREE.TorusGeometry(3.2, 0.35, 4, 12, Math.PI); const m = b.mesh(g, stone, Math.cos(a) * (R + 0.15), 15.5, Math.sin(a) * (R + 0.15)); m.rotation.y = -a + Math.PI / 2; }
  // the step-rings and the lead-sheathed saucer of the dome, open at the oculus
  for (let k = 0; k < 6; k++) b.mesh(new THREE.CylinderGeometry(R - 1 - k * 1.6, R - k * 1.6 + 0.2, 1.3, 64), stone, 0, 31 + k * 1.3, 0);
  K.dome(b, lead, lead, 0, 38.8, 0, Array.from({ length: 9 }, (_, i) => { const f = i / 8; return [18 - f * 13.4, 6.4 * Math.sin(f * Math.PI / 2)]; }), 0);
  b.mesh(new THREE.TorusGeometry(4.6, 0.35, 6, 32), stone, 0, 45.2, 0).rotation.x = Math.PI / 2;
  // the intermediate block with its own (second) pediment
  b.box(34, 31, 10, brick, 0, 0, -R + 2); K.entabLine(b, stone, -17, -R - 3, 17, -R - 3, 26.5, 2.6, 0, -1);
  K.pediment(b, stone, 0, -R - 3, 0, -1, 34, 7.5, 33.2, 1.5, 0.9);
  // the portico: 8 across the front, then two rows of 4 behind making three aisles; grey and pink granite shafts
  const z0 = -R - 18, gr = new THREE.MeshStandardMaterial({ color: 0x8a8a88, roughness: 0.4 }), pk = new THREE.MeshStandardMaterial({ color: 0xb08a82, roughness: 0.4 });
  b.box(36, 1.6, 22, marble, 0, 0, z0 + 9); for (let k = 0; k < 3; k++) b.box(36, 0.3, 1.2, marble, 0, 1.6 - (k + 1) * 0.5, z0 - 1.6 - k * 1.1 + 1.6);
  const xs = Array.from({ length: 8 }, (_, i) => -14.7 + i * 4.2);
  for (const x of xs) K.column(b, x, 1.6, z0 + 1, 14.2, 0.75, { shaftMat: gr, hex: 0xe8e2d6, fluted: false });
  for (const zz of [z0 + 6.5, z0 + 12]) for (const x of [xs[0], xs[2], xs[5], xs[7]]) K.column(b, x, 1.6, zz, 14.2, 0.75, { shaftMat: pk, hex: 0xe8e2d6, fluted: false });
  b.box(34, 0.6, 16, marble, 0, 15.8, z0 + 7.5, false);
  K.entabRect(b, marble, 0, z0 + 7.5, 33.6, 15.4, 15.8, 3.4);
  // Agrippa's inscription in bronze letters on the frieze
  { const t = L.canvas(1024, 64, (x, w, h) => { x.fillStyle = '#ece6d8'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a3226'; x.font = 'bold 44px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M·AGRIPPA·L·F·COS·TERTIVM·FECIT', w / 2, h / 2 + 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); m.position.set(0, 15.8 + 3.4 * 0.45, z0 + 7.5 - 7.7 - 0.12); m.rotation.y = Math.PI; b.g.add(m); }
  K.pediment(b, marble, 0, z0 + 0.3, 0, -1, 34.4, 7.2, 19.2, 15.6, 1.0);
  K.gable(b, lead, 0, z0 + 8.2, false, 15.4, 33.6, 19.3, 7.0);
  // the bronze doors
  { const d = new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 0.35, metalness: 0.8 }); b.box(6, 12, 0.4, d, 0, 1.6, -R - 2.9, false); }
  // the obelisk fountain in the piazza
  { const z = -R - 52; b.mesh(new THREE.CylinderGeometry(5, 5.3, 0.8, 24), marble, 0, 0.4, z); b.mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0x5a8a9a, roughness: 0.1, metalness: 0.3 }), 0, 0.8, z); b.box(2.2, 3, 2.2, marble, 0, 0.8, z); const o = new THREE.CylinderGeometry(0.35, 0.7, 6.3, 4); o.rotateY(Math.PI / 4); b.mesh(o, K.stoneMat(0xb89a8a), 0, 3.8 + 3.15, z); b.solids.push([0, z, 10, 10, 0, 1.2, 0]); }
  b.g.userData.winGlow = K.glow; return b;
}

// ======================= St Peter's Basilica and Square =======================
// Maderno's façade (115 m, Corinthian columns and pilasters, the attic with Christ, John the Baptist and eleven
// apostles), Michelangelo's dome on its drum of paired columns (136 m to the cross), the two minor domes, the long
// nave behind, and Bernini's square: two embracing colonnades four columns deep, crowned with statues, the obelisk
// and the two fountains. Local frame: the façade faces +z (east, down the square towards the Tiber).
export function stPeters(L) {
  const K = classicKit(L), b = new L.B(), T = 0xe2d6bc, st = K.stoneMat(T), lead = new THREE.MeshStandardMaterial({ color: 0x7e9a96, roughness: 0.45, metalness: 0.45 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xe0b040, roughness: 0.22, metalness: 1 }), cob = K.stoneMat(0x9a958a, 0.95);
  // the body of the church: Latin-cross nave, transepts and apse behind the façade
  K.block(b, T, 0, -70, 60, 70, [['arched', 14], ['piano', 16, 1], ['attic', 14, 1]], { sides: [Math.PI / 2, -Math.PI / 2] });
  K.block(b, T, 0, -125, 140, 52, [['arched', 14], ['piano', 16, 1], ['attic', 14, 1]]);
  K.block(b, T, 0, -175, 64, 50, [['arched', 14], ['piano', 16, 1], ['attic', 14, 1]]);
  b.mesh(new THREE.CylinderGeometry(32, 32, 44, 24, 1, false, Math.PI / 2, Math.PI), st, 0, 22, -200);
  K.gable(b, lead, 0, -70, false, 72, 60, 45.6, 11); K.gable(b, lead, 0, -125, true, 140, 52, 45.6, 10); K.gable(b, lead, 0, -175, false, 50, 64, 45.6, 11);
  // the façade
  const fz = -35, W = 115, H = 45;
  b.box(W, H, 12, st, 0, 0, fz - 6);
  K.face(b, 'arched', T, 0, fz, 0, W, 0, 18, 13); K.face(b, 'piano', T, 0, fz, 0, W, 18, 30, 7); K.face(b, 'attic', T, 0, fz, 0, W, 30, 38, 7);
  const cx = [-46, -38, -26, -18, -9, 9, 18, 26, 38, 46];
  for (const x of cx) K.column(b, x, 0, fz + 1.6, 27.5, 1.35, { hex: T });
  for (const x of [-56, -51, 51, 56]) { b.box(2.6, 27.5, 1.2, st, x, 0, fz + 0.6, false); }
  K.entabLine(b, st, -W / 2, fz + 3.2, W / 2, fz + 3.2, 27.5, 4.6, 0, 1);
  b.box(30, 4.6, 3.2, st, 0, 27.5, fz + 1.6, false);
  K.pediment(b, st, 0, fz + 3.4, 0, 1, 40, 6.5, 32.2, 3.4, 1.2);
  // the attic and the thirteen statues along the balustrade
  b.box(W, 7, 10, st, 0, 32.1, fz - 5); K.face(b, 'attic', T, 0, fz, 0, W, 32.1, 39.1, 9); K.entabLine(b, st, -W / 2, fz + 0.2, W / 2, fz + 0.2, 39.1, 1.4, 0, 1, 'cornice');
  K.balustrade(b, st, -W / 2 + 1, fz - 0.4, W / 2 - 1, fz - 0.4, 40.5, 1.4);
  for (let i = 0; i < 13; i++) K.statue(b, st, -48 + i * 8, 40.5, fz - 0.4, 2.6);
  // the clocks at either end
  for (const s of [-1, 1]) { b.box(14, 10, 10, st, s * 64, 32, fz - 5); const c = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.5 })); c.position.set(s * 64, 37.5, fz + 0.06); b.g.add(c); b.mesh(new THREE.TorusGeometry(2.8, 0.3, 6, 32), gold, s * 64, 37.5, fz + 0.1); b.box(15, 0.8, 11, st, s * 64, 42, fz - 5, false); b.mesh(new THREE.ConeGeometry(4, 6, 4).rotateY(Math.PI / 4), lead, s * 64, 45.6, fz - 5); }
  // steps up to the portico
  for (let k = 0; k < 6; k++) b.box(W - 10 - k * 4, 0.35, 16 - k * 2, st, 0, k * 0.35, fz + 9 - k);
  // Michelangelo's dome: drum with sixteen pairs of columns, attic, ribbed dome, lantern, ball and cross
  const dx = 0, dz = -125, dy = 52, Rd = 21;
  b.mesh(new THREE.CylinderGeometry(Rd + 2, Rd + 2, 24, 48), st, dx, dy + 12, dz); b.solids.push([dx, dz, (Rd + 2) * 1.5, (Rd + 2) * 1.5, dy, dy + 24, 0]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const da of [-0.04, 0.04]) K.column(b, dx + Math.cos(a + da) * (Rd + 4.2), dy, dz + Math.sin(a + da) * (Rd + 4.2), 15, 0.65, { hex: T, solid: false, seg: 10 });
    b.box(2.2, 15, 2.2, st, dx + Math.cos(a) * (Rd + 3), dy, dz + Math.sin(a) * (Rd + 3), false, -a); }
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; K.face(b, 'arched', T, dx + Math.cos(a) * (Rd + 2.05), dz + Math.sin(a) * (Rd + 2.05), Math.PI / 2 - a, 6.5, dy + 1, dy + 14, 1); }
  b.mesh(new THREE.CylinderGeometry(Rd + 5.6, Rd + 5.6, 1.6, 48), st, dx, dy + 15.8, dz);
  b.mesh(new THREE.CylinderGeometry(Rd + 1.5, Rd + 2, 7, 48), st, dx, dy + 20, dz);
  const prof = []; for (let i = 0; i <= 12; i++) { const f = i / 12, a = f * Math.PI / 2; prof.push([Math.max(4.5, (Rd + 1.2) * Math.cos(a)), Math.sin(a) * Rd * 1.32]); }
  K.dome(b, lead, st, dx, dy + 23.5, dz, prof, 16);
  const ly = dy + 23.5 + Rd * 1.32 - 0.5;
  K.peristyle(b, dx, ly, dz, 5.2, 16, 9, 0.35, { hex: T, seg: 8 }); b.mesh(new THREE.CylinderGeometry(4.6, 4.6, 10, 16), st, dx, ly + 5, dz);
  b.mesh(new THREE.CylinderGeometry(6, 6, 0.8, 24), st, dx, ly + 9.4, dz); K.dome(b, lead, st, dx, ly + 9.8, dz, [[5.4, 0], [4.6, 2.6], [3, 4.4], [1, 5.4], [0.6, 5.6]], 16);
  b.mesh(new THREE.CylinderGeometry(0.5, 0.9, 4, 12), st, dx, ly + 17, dz); b.mesh(new THREE.SphereGeometry(1.1, 16, 12), gold, dx, ly + 20, dz);
  b.box(0.35, 4.4, 0.35, gold, dx, ly + 21, dz, false); b.box(2.2, 0.35, 0.35, gold, dx, ly + 24, dz, false);
  // the two minor domes over the side chapels
  for (const s of [-1, 1]) { const mx = s * 40, mz = -75; b.mesh(new THREE.CylinderGeometry(6.5, 6.5, 8, 24), st, mx, 48, mz); K.dome(b, lead, st, mx, 52, mz, [[6.8, 0], [6, 3.5], [3.8, 6.5], [1.2, 7.8], [1, 8]], 12); b.mesh(new THREE.CylinderGeometry(1.2, 1.2, 4, 12), st, mx, 62, mz); b.mesh(new THREE.SphereGeometry(0.6, 10, 8), gold, mx, 64.6, mz); }
  // Bernini's square: the trapezoid piazza retta, then the oval of two colonnades four columns deep
  b.box(260, 0.06, 360, cob, 0, 0, 140, false);
  for (const s of [-1, 1]) { b.box(14, 18, 110, st, s * 50, 0, 40); K.face(b, 'piano', T, s * 43, 40, 0 + (s < 0 ? Math.PI / 2 : -Math.PI / 2), 110, 2, 16, 12); }
  const oz = 155, ax = 98, az = 75;
  for (const s of [-1, 1]) {
    const n = 36; for (let i = 0; i <= n; i++) { const t = (-0.5 + i / n) * Math.PI * 0.82, ca = Math.cos(t), sa = Math.sin(t);
      for (let row = 0; row < 4; row++) { const rr = 1 + row * 0.055, x = s * ax * ca * rr, z = oz + az * sa * rr; K.column(b, x, 0, z, 13, 0.75, { order: 'doric', hex: 0xe8e0cc, seg: 10, solid: row === 0 || row === 3 }); } }
    // the roof and entablature over the colonnade, statues along the top
    for (let i = 0; i < n; i++) { const t0 = (-0.5 + i / n) * Math.PI * 0.82, t1 = (-0.5 + (i + 1) / n) * Math.PI * 0.82;
      const p0 = [s * ax * 1.085 * Math.cos(t0), oz + az * 1.085 * Math.sin(t0)], p1 = [s * ax * 1.085 * Math.cos(t1), oz + az * 1.085 * Math.sin(t1)], len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 0.2, ry = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]);
      b.box(len, 4, 19, st, (p0[0] + p1[0]) / 2, 13, (p0[1] + p1[1]) / 2, true, ry); b.box(len + 0.2, 0.8, 20, st, (p0[0] + p1[0]) / 2, 17, (p0[1] + p1[1]) / 2, false, ry);
      if (i % 2 === 0) { const q0 = [s * ax * 0.99 * Math.cos(t0), oz + az * 0.99 * Math.sin(t0)]; K.statue(b, st, q0[0], 17.8, q0[1], 1.6, -Math.atan2(q0[0], q0[1] - oz) + Math.PI); } }
  }
  // the obelisk (25.5 m) and the two fountains
  b.box(4.5, 4, 4.5, st, 0, 0, oz); b.box(3.4, 1, 3.4, st, 0, 4, oz); { const g = new THREE.CylinderGeometry(0.9, 1.4, 25.5, 4); g.rotateY(Math.PI / 4); b.mesh(g, K.stoneMat(0xc4ae94), 0, 5 + 12.75, oz); b.mesh(new THREE.SphereGeometry(0.4, 10, 8), gold, 0, 31, oz); b.solids.push([0, oz, 4.5, 4.5, 0, 30, 0]); }
  const water = new THREE.MeshStandardMaterial({ color: 0x6a9aaa, roughness: 0.08, metalness: 0.3 });
  for (const s of [-1, 1]) { const x = s * 48; b.mesh(new THREE.CylinderGeometry(6, 6.3, 0.9, 24), st, x, 0.45, oz); b.mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.2, 24), water, x, 0.85, oz); b.mesh(K.lathe([[1, 0], [0.8, 2], [3.2, 3.2], [3.2, 3.5], [0.6, 3.7], [0.5, 5.5], [1.8, 6.2], [1.6, 6.5], [0.2, 7.2]], 20), st, x, 0.9, oz); b.solids.push([x, oz, 12, 12, 0, 1, 0]); }
  for (const c of b.g.children) c.position.z += 125; for (const q of b.solids) q[1] += 125;   // origin at the dome
  b.g.userData.winGlow = K.glow; return b;
}

// ======================= St Paul's Cathedral =======================
// Wren's cathedral: the two-storey west front of paired Corinthian columns under a pediment, the two baroque west
// towers, the long two-storey screen walls with balustrades, and the dome (111 m): drum ringed by a peristyle of
// columns, the Stone Gallery, the lead dome, the Golden Gallery, lantern, golden ball and cross. Faces -x (west).
export function stPauls(L) {
  const K = classicKit(L), b = new L.B(), P = 0xe8e4d8, st = K.stoneMat(P), lead = new THREE.MeshStandardMaterial({ color: 0x6c7276, roughness: 0.45, metalness: 0.45 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xe2b448, roughness: 0.2, metalness: 1, clearcoat: 0.5 });
  // nave and choir (two storeys with screen walls), transepts with semicircular porticoes, apse
  const H = 29; K.block(b, P, 0, 0, 150, 38, [['arched', 13], ['piano', 16]], { balustrade: true });
  K.block(b, P, 0, 0, 36, 76, [['arched', 13], ['piano', 16]], { balustrade: true });
  for (const s of [-1, 1]) { K.pediment(b, st, 0, s * 38, 0, s, 30, 7, H + 1.6, 3, 1.1); for (let i = 0; i < 6; i++) { const a = Math.PI * (0.1 + i * 0.16); K.column(b, Math.cos(a) * 8, 0, s * (38 + Math.sin(a) * 5.5), 12, 0.6, { hex: P }); } b.mesh(new THREE.CylinderGeometry(8.6, 8.6, 1.2, 24, 1, false, 0, Math.PI), st, 0, 12.6, s * 38).rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; }
  b.mesh(new THREE.CylinderGeometry(17, 17, H, 24, 1, false, 0, Math.PI), st, 75, H / 2, 0);
  K.gable(b, lead, 0, 0, true, 146, 32, H + 1.4, 6); K.gable(b, lead, 0, 0, false, 72, 32, H + 1.4, 6);
  // the west front: a lower and an upper portico of paired columns, pediment with the Conversion of St Paul
  const fx = -77; for (const [y, h, r] of [[2, 13, 0.75], [17, 11, 0.62]]) { for (const z of [-11, -9.2, -4.6, -2.8, 2.8, 4.6, 9.2, 11]) K.column(b, fx - 3, y, z, h, r, { hex: P }); K.entabLine(b, st, fx - 4.2, -13, fx - 4.2, 13, y + h, 2, -1, 0); b.box(5, 2, 26, st, fx - 2, y + h, 0, false); }
  for (let k = 0; k < 4; k++) b.box(8 - k * 1.5, 0.5, 34 - k, st, fx - 6 + k * 0.75, k * 0.5, 0);
  K.pediment(b, st, fx - 4.2, 0, -1, 0, 28, 7, 30, 6, 1.1);
  for (const z of [-13, 0, 13]) K.statue(b, st, fx - 4, z ? 30.5 : 37.6, z, 2.3, -Math.PI / 2);
  // the west towers: square bases, then Wren's baroque belfry stage with paired columns, and the pineapple finials
  for (const s of [-1, 1]) { const tz = s * 19, tx = fx + 4;
    K.block(b, P, tx, tz, 14, 14, [['arched', 13], ['piano', 16]], {});
    b.mesh(new THREE.CylinderGeometry(5.6, 6.2, 12, 16), st, tx, H + 7.6, tz); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; K.column(b, tx + Math.cos(a) * 6.6, H + 1.6, tz + Math.sin(a) * 6.6, 11, 0.42, { hex: P, solid: false, seg: 10 }); }
    b.mesh(new THREE.CylinderGeometry(7.4, 7.4, 1.2, 16), st, tx, H + 13.2, tz);
    K.dome(b, lead, st, tx, H + 13.8, tz, [[5.6, 0], [5, 2.6], [3.2, 4.6], [1.5, 5.4]], 8); b.mesh(new THREE.CylinderGeometry(1.4, 2, 5, 12), st, tx, H + 21.5, tz);
    b.mesh(K.lathe([[0.9, 0], [1.2, 0.6], [1, 1.8], [0.5, 2.6], [0.05, 3.2]], 12), gold, tx, H + 24, tz);
    // the clock on the south-west tower
    if (s > 0) { const c = new THREE.Mesh(new THREE.CircleGeometry(2, 32), new THREE.MeshStandardMaterial({ color: 0x1a2040, roughness: 0.4 })); c.position.set(tx - 7.06, 22, tz); c.rotation.y = -Math.PI / 2; b.g.add(c); b.mesh(new THREE.TorusGeometry(2.1, 0.2, 6, 32), gold, tx - 7.08, 22, tz).rotation.y = Math.PI / 2; } }
  // the dome: drum, peristyle of 32 columns, Stone Gallery balustrade, attic, lead dome with ribs, Golden Gallery, lantern
  const dy = H + 1.6, Rd = 16;
  b.mesh(new THREE.CylinderGeometry(Rd, Rd, 22, 48), st, 0, dy + 11, 0); b.solids.push([0, 0, Rd * 1.5, Rd * 1.5, dy, dy + 22, 0]);
  b.mesh(new THREE.CylinderGeometry(Rd + 4, Rd + 4, 1.4, 48), st, 0, dy + 0.7, 0); K.peristyle(b, 0, dy + 1.4, 0, Rd + 3, 32, 13.5, 0.55, { hex: P, seg: 10 });
  b.mesh(new THREE.CylinderGeometry(Rd + 4, Rd + 4, 1.8, 48), st, 0, dy + 15.8, 0);
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; const m = b.mesh(K.lathe([[0.12, 0], [0.18, 0.3], [0.1, 0.7], [0.14, 0.9]], 6), st, Math.cos(a) * (Rd + 3.6), dy + 16.7, Math.sin(a) * (Rd + 3.6)); m.scale.setScalar(1.2); }
  b.mesh(new THREE.CylinderGeometry(Rd - 0.5, Rd, 9, 48), st, 0, dy + 21.5, 0); for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; K.face(b, 'attic', P, Math.cos(a) * (Rd + 0.02), Math.sin(a) * (Rd + 0.02), Math.PI / 2 - a, 5.5, dy + 17.5, dy + 25, 1); }
  const prof = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; prof.push([Math.max(3.6, (Rd - 0.6) * Math.cos(a)), Math.sin(a) * Rd * 1.05]); }
  K.dome(b, lead, lead, 0, dy + 26, 0, prof, 32);
  const gy = dy + 26 + Rd * 1.05 - 0.6;
  b.mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.5, 24), st, 0, gy, 0); K.balustrade(b, gold, -3.5, -3.5, 3.5, -3.5, gy + 0.3, 0.9, 0.5);
  b.mesh(new THREE.CylinderGeometry(3.2, 3.6, 9, 16), st, 0, gy + 4.7, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.column(b, Math.cos(a) * 3.9, gy + 0.3, Math.sin(a) * 3.9, 8, 0.3, { hex: P, solid: false, seg: 8 }); }
  K.dome(b, lead, st, 0, gy + 9.2, 0, [[3.8, 0], [3.2, 1.8], [2, 3], [0.8, 3.6], [0.6, 3.7]], 8);
  b.mesh(K.lathe([[0.7, 0], [1.1, 1.5], [0.4, 3.4], [0.35, 4.2]], 12), st, 0, gy + 12.8, 0);
  b.mesh(new THREE.SphereGeometry(1.15, 18, 14), gold, 0, gy + 18.1, 0); b.box(0.35, 4.4, 0.35, gold, 0, gy + 19.1, 0, false); b.box(2.4, 0.35, 0.35, gold, 0, gy + 22.2, 0, false);
  // the churchyard and Queen Anne's statue
  b.box(30, 0.05, 50, K.stoneMat(0xb0aa9c, 0.95), fx - 22, 0, 0, false); K.statue(b, st, fx - 28, 0, 0, 2.2, -Math.PI / 2);
  b.g.userData.winGlow = K.glow; return b;
}
