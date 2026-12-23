// Detailed landmarks, modelled from their real architecture: the Colosseum with its three orders of arcades,
// attic and collapsed southern ring; Buckingham Palace's Portland-stone east front, forecourt and guards;
// the Brandenburg Gate's twelve Doric columns and Quadriga. Each replaces a simpler model of the same name.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function detailedLandmarks(L) {
  const { B, canvas } = L;
  const cache = {};
  const mat = (key, make) => cache[key] || (cache[key] = make());
  // textures repeat every 4 m of world space (geometry UVs below are in metres)
  const texMat = (key, w, h, draw, o = {}) => mat(key, () => { const t = canvas(w, h, draw); t.repeat.set(o.rep || 0.25, o.rep || 0.25); t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.9, metalness: 0, color: o.tint ?? 0xffffff }); });
  const plain = (hex, rough = 0.85, metal = 0) => mat(hex + ':' + rough + ':' + metal, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
  // weathered travertine: big ashlar blocks, darker joints, rain streaks and the pockmarks left where the iron clamps were cut out
  const travertine = () => texMat('trav', 512, 512, (x, w, h) => {
    x.fillStyle = '#c4ae86'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const v = Math.random() * 30 - 15 | 0; x.fillStyle = `rgb(${196 + v},${174 + v},${136 + v})`; x.fillRect(k * 128 + (r % 2) * 64 + 2, r * 64 + 2, 124, 60);
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(120,100,70,${Math.random() * 0.25})`; x.fillRect(k * 128 + (r % 2) * 64 + Math.random() * 120, r * 64 + Math.random() * 58, 2 + Math.random() * 7, 1 + Math.random() * 2); } }
    x.fillStyle = 'rgba(90,75,55,0.55)'; for (let r = 0; r <= 8; r++) x.fillRect(0, r * 64, w, 2);
    for (let i = 0; i < 90; i++) { const px = Math.random() * w, py = Math.random() * h, rr = 2 + Math.random() * 5; x.fillStyle = 'rgba(55,45,32,0.75)'; x.beginPath(); x.ellipse(px, py, rr, rr * 1.3, 0, 0, 7); x.fill(); }
    for (let i = 0; i < 70; i++) { const gx = Math.random() * w, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(70,60,45,0)'); g.addColorStop(1, 'rgba(70,60,45,0.22)'); x.fillStyle = g; x.fillRect(gx, Math.random() * h * 0.5, 2 + Math.random() * 10, h); }
  }, { rough: 0.95 });
  const brick = () => texMat('brick', 256, 256, (x, w, h) => { x.fillStyle = '#9a8670'; x.fillRect(0, 0, w, h); for (let r = 0; r < 32; r++) for (let k = -1; k < 9; k++) { const v = Math.random() * 40 - 20 | 0; x.fillStyle = `rgb(${172 + v},${124 + v * 0.7},${90 + v * 0.5})`; x.fillRect(k * 32 + (r % 2) * 16 + 1, r * 8 + 1, 30, 6); } }, { rep: 0.5, rough: 0.95 });
  const tuff = () => texMat('tuff', 256, 256, (x, w, h) => { x.fillStyle = '#8f8270'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '60,52,42' : '170,160,140'},${Math.random() * 0.3})`; x.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 12, 2 + Math.random() * 6); } }, { rough: 1 });
  // Portland stone (Buckingham Palace): pale grey-cream with fine coursing; a rusticated version with deep horizontal joints
  const portland = () => texMat('portland', 256, 256, (x, w, h) => { x.fillStyle = '#e4e0d4'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) { x.fillStyle = 'rgba(120,115,100,0.25)'; x.fillRect(0, r * 32, w, 1); for (let k = 0; k < 4; k++) x.fillRect(k * 64 + (r % 2) * 32, r * 32, 1, 32); }
    for (let i = 0; i < 40; i++) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(90,90,80,0)'); g.addColorStop(1, 'rgba(90,90,80,0.08)'); x.fillStyle = g; x.fillRect(Math.random() * w, 0, 3 + Math.random() * 8, h); } }, { rough: 0.8 });
  const rustic = () => texMat('rustic', 256, 256, (x, w, h) => { x.fillStyle = '#dcd8cb'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) { x.fillStyle = 'rgba(70,66,58,0.75)'; x.fillRect(0, r * 64, w, 7); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, r * 64 + 7, w, 2); } }, { rough: 0.85 });
  const sandstone = () => texMat('bgsand', 256, 256, (x, w, h) => { x.fillStyle = '#d8ccb2'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) { x.fillStyle = 'rgba(110,98,78,0.3)'; x.fillRect(0, r * 32, w, 1); for (let k = 0; k < 4; k++) x.fillRect(k * 64 + (r % 2) * 32, r * 32, 1, 32); } for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(120,105,80,${Math.random() * 0.15})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, { rough: 0.9 });
  const patina = () => plain(0x4f8a76, 0.55, 0.35), gilt = () => plain(0xd8b04a, 0.3, 0.9), ironBlack = () => plain(0x15171a, 0.45, 0.6), glassDark = () => plain(0x1c2428, 0.12, 0.6);

  // gather geometry per material and merge it once at the end
  const kit = () => { const parts = new Map(); return { add(g, m, matrix) { if (matrix) g.applyMatrix4(matrix); g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals();
      // world-space texture mapping in metres, projected along each face's dominant axis
      const P2 = g.attributes.position, N2 = g.attributes.normal, uv = new Float32Array(P2.count * 2);
      for (let i = 0; i < P2.count; i++) { const ax = Math.abs(N2.getX(i)), ay = Math.abs(N2.getY(i)), az = Math.abs(N2.getZ(i)); if (ay >= ax && ay >= az) { uv[i * 2] = P2.getX(i); uv[i * 2 + 1] = P2.getZ(i); } else if (ax >= az) { uv[i * 2] = P2.getZ(i); uv[i * 2 + 1] = P2.getY(i); } else { uv[i * 2] = P2.getX(i); uv[i * 2 + 1] = P2.getY(i); } }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (!parts.has(m)) parts.set(m, []); parts.get(m).push(g); },
    into(b) { for (const [m, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = mesh.receiveShadow = true; b.g.add(mesh); } } }; };
  const M4 = () => new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // a panel w wide, h high, d deep (outer face at z = 0, going back to -d), with a round-headed opening
  function archPanel(w, h, d, ow, oh, y0 = 0) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    if (ow > 0) { const r = ow / 2, hole = new THREE.Path(); hole.moveTo(-r, y0); hole.lineTo(r, y0); hole.lineTo(r, oh - r); hole.absarc(0, oh - r, r, 0, Math.PI, false); hole.lineTo(-r, y0); s.holes.push(hole); }
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d); return g;
  }
  function rectPanel(w, h, d, ow, oh, oy) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath(); if (ow > 0) { const p = new THREE.Path(); p.moveTo(-ow / 2, oy); p.lineTo(ow / 2, oy); p.lineTo(ow / 2, oy + oh); p.lineTo(-ow / 2, oy + oh); p.closePath(); s.holes.push(p); } const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d); return g; }

  // ======================= the Colosseum =======================
  function colosseum() {
    const b = new B(), K = kit(), T = travertine(), BR = brick(), TU = tuff();
    const A = 94, Bm = 78, N = 80;                       // outer half-axes (188 × 156 m), 80 bays
    const P = (a, bb, t) => new THREE.Vector3(a * Math.cos(t), 0, bb * Math.sin(t));
    // place a local-frame piece (x along the wall, z outward) at angle t on the ellipse (a, bb), at height y
    const frame = (a, bb, t0, t1, y, out = 0) => { const p0 = P(a, bb, t0), p1 = P(a, bb, t1), c = p0.clone().add(p1).multiplyScalar(0.5), tan = p1.clone().sub(p0), w = tan.length(); tan.normalize(); const nrm = new THREE.Vector3(tan.z, 0, -tan.x); if (nrm.dot(c) < 0) nrm.negate();
      const xa = new THREE.Vector3(nrm.z, 0, -nrm.x), m = M4().makeBasis(xa, UP, nrm); m.setPosition(c.x + nrm.x * out, y, c.z + nrm.z * out); return { m, w }; };
    // the surviving outer ring runs round the north side (z < 0); the south side lost it in medieval earthquakes
    const intact = t => { const n = ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return n > Math.PI + 0.32 && n < 2 * Math.PI - 0.38; };
    const storeys = [[0, 10.5, 4.2, 7.1, 'tuscan'], [10.5, 11.8, 4.2, 6.6, 'ionic'], [22.3, 11.6, 4.2, 6.4, 'corinth']];
    for (let i = 0; i < N; i++) {
      const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, keep = intact((t0 + t1) / 2);
      // outer ring: three arcaded storeys with engaged half-columns and entablatures, then the attic
      if (keep) {
        for (const [y, h, ow, oh, order] of storeys) {
          const { m, w } = frame(A, Bm, t0, t1, y); K.add(archPanel(w + 0.05, h - 1.6, 2.4, ow, oh), T, m);
          const col = new THREE.CylinderGeometry(0.62, 0.66, h - 2.2, 12, 1, false, -Math.PI / 2, Math.PI); col.rotateY(Math.PI); col.translate(-w / 2, (h - 2.2) / 2 + 0.3, 0.05); K.add(col, T, m.clone());
          K.add(box(1.7, 0.3, 0.9).translate(-w / 2, 0.15, 0.25), T, m.clone());                                                // base
          K.add(box(1.7, order === 'tuscan' ? 0.4 : 0.6, 1.0).translate(-w / 2, h - 1.9, 0.3), T, m.clone());                  // capital
          K.add(box(w + 0.06, 0.7, 0.9).translate(0, h - 1.6 + 0.35, 0.35), T, m.clone());                                     // architrave / frieze
          K.add(box(w + 0.06, 0.35, 1.5).translate(0, h - 0.5, 0.55), T, m.clone());                                           // cornice
          K.add(box(w + 0.06, 0.55, 0.6).translate(0, h - 0.9, 0.2), T, m.clone());
          if (y > 0) K.add(box(ow + 0.4, 0.9, 0.6).translate(0, 0.45, -0.2), T, m.clone());                                     // balustrade plinth in upper arches
        }
        const { m, w } = frame(A, Bm, t0, t1, 33.9); const win = i % 2 === 0;
        K.add(rectPanel(w + 0.05, 13.2, 2.2, win ? 1.3 : 0, 2.0, 4.6), T, m);
        K.add(box(0.9, 12.2, 0.35).translate(-w / 2, 6.6, 0.15), T, m.clone());                                                // pilaster
        for (let k = 0; k < 3; k++) K.add(box(0.5, 0.55, 0.7).translate(-w / 2 + w * (k + 0.5) / 3, 11.1, 0.35), T, m.clone()); // corbels for the awning masts
        K.add(box(w + 0.06, 0.8, 1.2).translate(0, 13.6, 0.4), T, m.clone());                                                  // top cornice
      }
      // second ring (the ambulatory wall): on the south it is the outside of the building now, broken along the top
      const a2 = A - 6, b2 = Bm - 6, top2 = keep ? 34 : 24 + 10 * Math.abs(Math.sin(i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.37));
      for (const [y, h] of [[0, 10.5], [10.5, 11.8], [22.3, 11.6]]) { if (y >= top2) break; const hh = Math.min(h, top2 - y); const { m, w } = frame(a2, b2, t0, t1, y); K.add(archPanel(w + 0.05, hh, 2.0, 3.8, Math.min(hh - 0.6, 6.4)), keep ? TU : T, m);
        if (!keep) K.add(box(w + 0.06, 0.5, 0.5).translate(0, Math.min(hh, h - 1) - 0.25, 0.2), T, m.clone()); }
      // vaults joining the rings: radial walls between the arcades
      { const pa = P(A - 0.6, Bm - 0.6, t0), pb = P(a2 - 1.8, b2 - 1.8, t0), mid = pa.clone().add(pb).multiplyScalar(0.5), len = pa.distanceTo(pb), ry = Math.atan2(pb.x - pa.x, pb.z - pa.z), h = keep ? 33 : 1.5 + 5 * Math.abs(Math.sin(i * 2.3));
        K.add(box(1.4, h, len).rotateY(ry).translate(mid.x, h / 2, mid.z), keep ? BR : T); }
      // radial walls under the seating, stepping down to the arena
      { const pa = P(a2 - 2, b2 - 2, t0), pb = P(50, 34, t0), len = pa.distanceTo(pb), ry = Math.atan2(pb.x - pa.x, pb.z - pa.z), sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0); sh.lineTo(len, 5); sh.lineTo(0, (keep ? 30 : top2 - 2)); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.rotateY(ry); g.translate(pa.x, 0, pa.z); K.add(g, BR); }
    }
    // the cavea as it stands today: the marble seating is long gone, leaving the skeleton that carried it - radial brick
    // walls rising to the outer rings, concentric corridor walls pierced by arches, and fragments of the raking vaults.
    // A short stretch of seating has been reconstructed at the east end.
    const tiers = 14, cav = (f, t) => P(50 + f * 36, 34 + f * 36, t), yAt = (f, i) => 5 + f * ((intact(((i + 0.5) / N) * Math.PI * 2) ? 30 : 24 + 10 * Math.abs(Math.sin(i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.37)) - 2) - 5);
    const hsh = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    // a skewed slab spanning bay i between radial fractions f0..f1, top surface from y0 to y1, thickness th
    const slab = (i, f0, f1, y0, y1, th, m) => { const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, g = box(1, 1, 1), pa = g.attributes.position;
      for (let v = 0; v < pa.count; v++) { const sx = pa.getX(v) > 0, sy = pa.getY(v) > 0, sz = pa.getZ(v) > 0, q = cav(sz ? f1 : f0, sx ? t1 : t0); pa.setXYZ(v, q.x, (sz ? y1 : y0) - (sy ? 0 : th), q.z); }
      g.computeVertexNormals(); K.add(g, m); };
    const RECON = i => { const t = ((i + 0.5) / N) * Math.PI * 2; return t < 0.2 || t > Math.PI * 2 - 0.2; };
    for (let i = 0; i < N; i++) {
      const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, keep = intact((t0 + t1) / 2);
      // two concentric corridor walls with arched passages, broken off along the top where the vaults fell
      for (const f of [0.36, 0.7]) { const top = yAt(f, i) * (keep ? 1 : 0.7 + 0.3 * hsh(i, f * 10)) - 0.4, a = 50 + f * 36, bb = 34 + f * 36;
        const st = [[0, Math.min(top, 10.5), 3.0, 6.0]]; if (top > 12) st.push([10.5, top - 10.5, 2.6, 5.0]);
        for (const [y, h, ow, oh] of st) { if (h < 2) continue; const { m, w } = frame(a, bb, t0, t1, y); K.add(archPanel(w + 0.05, h, 1.3, ow, Math.min(oh, h - 0.8)), y ? BR : TU, m);
          K.add(box(w + 0.06, 0.35, 1.6).translate(0, Math.min(oh, h - 0.8) + 0.4, -0.65), T, m.clone()); } }   // travertine impost band
      // fragments of the raking vaults that carried the seats
      if (!RECON(i)) { if (hsh(i, 1) > (keep ? 0.55 : 0.75)) slab(i, 0.36, 0.7, yAt(0.36, i), yAt(0.7, i), 0.9, BR);
        if (keep && hsh(i, 2) > 0.5) slab(i, 0.7, 1.0, yAt(0.7, i), yAt(1.0, i) - 0.2, 0.9, BR);
        if (hsh(i, 3) > 0.7) slab(i, 0.02, 0.36, 5.6, yAt(0.36, i), 0.8, TU); }
      // the reconstructed sector: marble seat steps over a brick substructure
      else for (let k = 0; k < tiers; k++) { const f0 = k / tiers * 0.7, f1 = (k + 1) / tiers * 0.7, y = 5 + (k + 1) * 0.7 / tiers * 25; slab(i, f0, f1 + 0.004, y, y, 0.45, k < 4 ? plain(0xe8e2d4, 0.6) : TU); }
    }
    // the podium wall round the arena, and the arena: the exposed hypogeum with a reconstructed floor at the east end
    { const sh = new THREE.Shape(); sh.absellipse(0, 0, 50, 34, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absellipse(0, 0, 43.5, 27.5, 0, Math.PI * 2, true); sh.holes.push(hole); const g = new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: false, curveSegments: 72 }); g.rotateX(-Math.PI / 2); K.add(g, T); }
    for (let k = -6; k <= 6; k++) { const z = k * 4, half = 43 * Math.sqrt(Math.max(0, 1 - (z / 27.3) ** 2)); if (half < 4) continue; K.add(box(half * 2 - 2, 4.2 - Math.abs(k) * 0.08, 0.9).translate(0, 2.1, z), k % 2 ? BR : TU); }
    for (let x = -38; x <= 38; x += 5) { const half = 27 * Math.sqrt(Math.max(0, 1 - (x / 43.2) ** 2)); if (half < 3) continue; K.add(box(0.8, 3.6, half * 2 - 2).translate(x, 1.8, 0), BR); }
    { const sh = new THREE.Shape(); sh.absellipse(0, 0, 43.5, 27.5, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(16, 27.5 * Math.sqrt(1 - (16 / 43.5) ** 2)); sh.lineTo(16, -27.5 * Math.sqrt(1 - (16 / 43.5) ** 2)); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: false, curveSegments: 40 }); g.rotateX(-Math.PI / 2); g.translate(0, 4.4, 0); K.add(g, plain(0x9a7a56, 0.85)); }
    K.add(box(190, 0.2, 160).translate(0, -0.05, 0), TU);
    // the 19th-century brick buttresses at the broken ends: Stern's (1807, east) a stepped spur with its arches walled
    // up, Valadier's (1820s, west) the arcade itself continued in brick, stepping down bay by bay
    const BUT = []; for (const [tEnd, dir, open] of [[2 * Math.PI - 0.38, 1, false], [Math.PI + 0.32, -1, true]]) {
      const dt = Math.PI * 2 / N, tops = [47.1, 33.9, 22.3, 10.5];
      for (let k = 0; k < 4; k++) { const ta = tEnd + dir * k * dt, tb = ta + dir * dt, t0 = Math.min(ta, tb), t1 = Math.max(ta, tb), top = tops[k];
        for (const [y, h, ow, oh] of [[0, 10.5, 4.2, 7.1], [10.5, 11.8, 4.2, 6.6], [22.3, 11.6, 4.2, 6.4], [33.9, 13.2, 0, 0]]) { if (y >= top - 0.1) break;
          const { m, w } = frame(A + 0.2 + k * 0.9, Bm + 0.2 + k * 0.9, t0, t1, y); K.add(archPanel(w + 0.05, h, 3.2 + k * 0.9, ow, oh), BR, m);
          if (!open && ow) K.add(box(ow + 0.1, oh, 0.6).translate(0, oh / 2, -1.6), plain(0x6e4c3a, 0.95), m.clone());
          K.add(box(w + 0.3, 0.4, 3.6 + k * 0.9).translate(0, h - 0.2, -1.4 - k * 0.45), T, m.clone()); }
        BUT.push([t0, t1, top, A + 0.2 + k * 0.9, Bm + 0.2 + k * 0.9, 3.2 + k * 0.9]); } }
    K.into(b);
    // collision that matches what is drawn: walls with walk-through ground-floor arches, every seating tier, the podium,
    // the arena floor and the hypogeum walls. A solid is [x, z, width, depth, bottom, top, rotation].
    const seg = (a, bb, t0, t1, depth, y0, y1, along0 = 0, along1 = 1) => { const p0 = P(a, bb, t0), p1 = P(a, bb, t1), q0 = p0.clone().lerp(p1, along0), q1 = p0.clone().lerp(p1, along1), c = q0.clone().add(q1).multiplyScalar(0.5), tx = q1.x - q0.x, tz = q1.z - q0.z, w = Math.hypot(tx, tz);
      b.solids.push([c.x, c.z, w + 0.1, depth, y0, y1, Math.atan2(-tz, tx)]); };
    for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, keep = intact((t0 + t1) / 2), top2 = keep ? 34 : 24 + 10 * Math.abs(Math.sin(i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.37));
      if (keep) { seg(A - 1.2, Bm - 1.2, t0, t1, 2.4, 0, 10.5, 0, 0.17); seg(A - 1.2, Bm - 1.2, t0, t1, 2.4, 0, 10.5, 0.83, 1); seg(A - 1.2, Bm - 1.2, t0, t1, 2.4, 7.1, 47.1); }
      else seg(A - 1.2, Bm - 1.2, t0, t1, 2.4, 0, 1.5 + 5 * Math.abs(Math.sin(i * 2.3)) * 0.4);
      seg(A - 7, Bm - 7, t0, t1, 2.0, 0, 6.6, 0, 0.19); seg(A - 7, Bm - 7, t0, t1, 2.0, 0, 6.6, 0.81, 1); seg(A - 7, Bm - 7, t0, t1, 2.0, 6.4, top2); }
    const T40 = 40;
    for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, keep = intact((t0 + t1) / 2);
      for (const f of [0.36, 0.7]) { const top = yAt(f, i) * (keep ? 1 : 0.7 + 0.3 * hsh(i, f * 10)) - 0.4, a = 50 + f * 36 - 0.65, bb = 34 + f * 36 - 0.65;
        seg(a, bb, t0, t1, 1.3, 0, Math.min(top, 6.3), 0, 0.22); seg(a, bb, t0, t1, 1.3, 0, Math.min(top, 6.3), 0.78, 1); if (top > 6) seg(a, bb, t0, t1, 1.3, 6, top); }
      if (RECON(i)) for (let k = 0; k < tiers; k++) { const f = (k + 0.5) / tiers * 0.7; seg(50 + f * 36, 34 + f * 36, t0, t1, 36 * 0.7 / tiers + 0.1, 0, 5 + (k + 1) * 0.7 / tiers * 25); } }
    for (const [t0, t1, top, a, bb, d] of BUT) seg(a - d / 2, bb - d / 2, t0, t1, d, 0, top);
    for (let i = 0; i < T40; i++) seg(46.75, 30.75, i / T40 * Math.PI * 2, (i + 1) / T40 * Math.PI * 2, 6.6, 0, 5);
    for (let x = 0; x < 43; x += 6) { const xc = x + 3, half = 27.5 * Math.sqrt(Math.max(0, 1 - (Math.min(xc + 3, 43.4) / 43.5) ** 2)); if (half > 1) b.solids.push([xc, 0, 6, half * 2, 0, 4.75, 0]); }
    for (let k = -6; k <= 6; k++) { const z = k * 4, half = 43 * Math.sqrt(Math.max(0, 1 - (z / 27.3) ** 2)); if (half >= 4) b.solids.push([0, z, half * 2 - 2, 0.9, 0, 4.2 - Math.abs(k) * 0.08, 0]); }
    for (let x = -38; x <= 38; x += 5) { const half = 27 * Math.sqrt(Math.max(0, 1 - (x / 43.2) ** 2)); if (half >= 3) b.solids.push([x, 0, 0.8, half * 2 - 2, 0, 3.6, 0]); }
    return b;
  }

  // ======================= Buckingham Palace =======================
  function buckingham() {
    const b = new B(), K = kit(), S = portland(), RU = rustic(), GL = glassDark(), WT = plain(0xf4f2ea, 0.6), ROOF = plain(0x5a6066, 0.7, 0.2);
    const L = 108, D = 100, H1 = 6.2, H2 = 15.5, HT = 24;   // east front length (along z), depth (x), ground floor, upper floors, parapet top
    const fx = D / 2;                                         // the east front faces +x
    // the four wings round the quadrangle
    const wing = (cx, cz, w, d) => { K.add(box(w, H1, d).translate(cx, H1 / 2, cz), RU); K.add(box(w, HT - H1 - 1.4, d).translate(cx, H1 + (HT - H1 - 1.4) / 2, cz), S); K.add(box(w - 2, 3, d - 2).translate(cx, HT + 0.5, cz), ROOF); b.solids.push([cx, cz, w, d, 0, HT - 1.4, 0], [cx, cz, w - 2, d - 2, HT - 1, HT + 2, 0]); };
    wing(fx - 9, 0, 18, L); wing(-fx + 9, 0, 18, L * 0.95); wing(0, -L / 2 + 9, D - 36, 18); wing(0, L / 2 - 9, D - 36, 18);
    // the east front: projecting centre and end pavilions
    const pav = [[0, 26, 2.4], [-L / 2 + 9, 18, 1.6], [L / 2 - 9, 18, 1.6]];
    for (const [z, w, p] of pav) { K.add(box(p, H1, w).translate(fx + p / 2, H1 / 2, z), RU); K.add(box(p, HT - H1 - 1.4, w).translate(fx + p / 2, H1 + (HT - H1 - 1.4) / 2, z), S); }
    // windows: rusticated ground floor with plain openings, principal floor with alternating pediments, smaller second-floor windows
    const bays = 23, bw = L / bays;
    for (let i = 0; i < bays; i++) {
      const z = -L / 2 + bw * (i + 0.5); const inPav = pav.find(([pz, w]) => Math.abs(z - pz) < w / 2), out = fx + (inPav ? inPav[2] : 0) + 0.02;
      if (Math.abs(z) < 4) { const ar = archPanel(3.6, 5.6, 0.5, 3.0, 5.0); ar.rotateY(Math.PI / 2); ar.translate(out + 0.25, 0, z); K.add(ar, RU); K.add(box(0.2, 4.6, 2.8).translate(out - 0.3, 2.3, z), ironBlack()); }
      else { K.add(box(0.12, 2.6, 1.5).translate(out, 2.0, z), GL); K.add(box(0.2, 0.25, 1.9).translate(out + 0.05, 3.45, z), WT); }
      // principal floor
      K.add(box(0.12, 3.5, 1.6).translate(out, H1 + 2.3, z), GL); K.add(box(0.18, 3.9, 0.18).translate(out + 0.05, H1 + 2.3, z - 0.92), WT); K.add(box(0.18, 3.9, 0.18).translate(out + 0.05, H1 + 2.3, z + 0.92), WT);
      K.add(box(0.35, 0.25, 2.4).translate(out + 0.15, H1 + 0.45, z), WT);
      if (i % 2) { const pd = new THREE.Shape(); pd.moveTo(-1.25, 0); pd.lineTo(1.25, 0); pd.lineTo(0, 0.75); pd.closePath(); const g = new THREE.ExtrudeGeometry(pd, { depth: 0.4, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(out - 0.05, H1 + 4.45, z); K.add(g, WT); }
      else { const g = new THREE.CylinderGeometry(1.3, 1.3, 0.4, 14, 1, false, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); g.scale(1, 0.45, 1); g.translate(out + 0.15, H1 + 4.35, z); K.add(g, WT); }
      // second floor
      K.add(box(0.12, 2.4, 1.4).translate(out, H1 + 7.6, z), GL); K.add(box(0.25, 0.2, 1.8).translate(out + 0.1, H1 + 6.3, z), WT);
      // attic
      K.add(box(0.12, 1.3, 1.1).translate(out, H1 + 11.1, z), GL);
      // giant pilasters between bays on the pavilions
      if (inPav) K.add(box(0.5, H2 - 1.2, 0.9).translate(out + 0.2, H1 + (H2 - 1.2) / 2, z - bw / 2), S);
    }
    // cornice, parapet balustrade with urns, pediments on the centre and ends
    K.add(box(1.4, 1.0, L + 4).translate(fx + 1.2, H1 + H2 - 0.5, 0), WT); K.add(box(0.8, 0.5, L + 2).translate(fx + 0.6, H1 - 0.25, 0), WT);
    for (let k = 0; k < 140; k++) { const z = -L / 2 + 0.4 + k * (L - 0.8) / 139; K.add(new THREE.CylinderGeometry(0.14, 0.18, 1.1, 8).translate(fx + 0.6, H1 + H2 + 0.55, z), WT); }
    K.add(box(0.8, 0.3, L + 2).translate(fx + 0.6, H1 + H2 + 1.25, 0), WT);
    for (let k = 0; k <= 12; k++) { const z = -L / 2 + k * L / 12; K.add(box(0.9, 1.4, 0.9).translate(fx + 0.6, H1 + H2 + 0.7, z), WT); K.add(new THREE.SphereGeometry(0.45, 12, 8).scale(1, 1.3, 1).translate(fx + 0.6, H1 + H2 + 1.9, z), WT); }
    for (const [z, w, p] of pav) { const pd = new THREE.Shape(); pd.moveTo(-w / 2, 0); pd.lineTo(w / 2, 0); pd.lineTo(0, w * 0.17); pd.closePath(); const g = new THREE.ExtrudeGeometry(pd, { depth: 1.6, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(fx + p - 1.2, H1 + H2 + 0.1, z); K.add(g, S);
      const rk = pd.clone ? null : null; K.add(box(0.5, 0.4, w + 0.6).translate(fx + p + 0.1, H1 + H2, z), WT); }
    K.add(box(0.4, 2.6, 4.6).translate(fx + 2.8, H1 + H2 + 1.2, 0), gilt());                                               // royal arms in the pediment
    // the balcony over the centre, hung with crimson and gold
    K.add(box(2.6, 0.35, 14).translate(fx + 3.6, H1 + 0.15, 0), S); for (let k = 0; k < 40; k++) K.add(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6).translate(fx + 4.75, H1 + 0.8, -6.8 + k * 0.35), WT); K.add(box(0.3, 0.2, 14).translate(fx + 4.75, H1 + 1.35, 0), WT);
    K.add(box(0.06, 0.9, 13.6).translate(fx + 4.95, H1 + 0.75, 0), plain(0x9a1020, 0.8)); K.add(box(0.07, 0.12, 13.6).translate(fx + 4.96, H1 + 0.3, 0), gilt());
    for (const z of [-5.6, 5.6]) for (const dz of [-1, 1]) K.add(new THREE.CylinderGeometry(0.42, 0.46, H2 - 1.3, 14).translate(fx + 2.9, H1 + (H2 - 1.3) / 2, z + dz * 1.2), S);   // paired columns at the centre
    // forecourt: pale gravel, black railings with gilded tips, three gates, sentry boxes and guardsmen
    K.add(box(44, 0.12, L + 20).translate(fx + 24, 0.06, 0), plain(0xd8cfb8, 1));
    const rx = fx + 45; for (let k = 0; k < 320; k++) { const z = -L / 2 - 10 + k * (L + 20) / 319; if (Math.abs(z) < 5 || Math.abs(Math.abs(z) - 40) < 3) continue; K.add(new THREE.CylinderGeometry(0.03, 0.03, 2.7, 5).translate(rx, 1.35, z), ironBlack()); K.add(new THREE.ConeGeometry(0.06, 0.18, 5).translate(rx, 2.78, z), gilt()); }
    K.add(box(0.08, 0.08, L + 20).translate(rx, 2.4, 0), ironBlack()); K.add(box(0.08, 0.08, L + 20).translate(rx, 0.3, 0), ironBlack()); K.add(box(0.5, 0.6, L + 20).translate(rx, 0.3, 0), S);
    for (const z of [-6, 6, -42, -38, 38, 42]) { K.add(box(1.2, 4.2, 1.2).translate(rx, 2.1, z), S); K.add(new THREE.SphereGeometry(0.3, 12, 8).translate(rx, 4.5, z), gilt()); }
    for (const z of [0, -40, 40]) { const w = z ? 3 : 9; for (let k = 0; k < (z ? 10 : 28); k++) K.add(new THREE.CylinderGeometry(0.035, 0.035, z ? 3 : 4, 5).translate(rx, (z ? 3 : 4) / 2, z - w / 2 + k * w / ((z ? 10 : 28) - 1)), ironBlack()); K.add(box(0.15, 0.2, w).translate(rx, z ? 3 : 4, z), gilt()); if (!z) { K.add(new THREE.SphereGeometry(0.6, 16, 10).scale(0.25, 1, 1).translate(rx, 4.7, 0), gilt()); K.add(box(0.15, 0.5, 2.4).translate(rx, 4.2, 0), gilt()); } }
    for (const z of [-14, -9, 9, 14]) { const x = fx + 8; K.add(box(1.3, 2.8, 1.3).translate(x, 1.4, z), plain(0xe8e4d8, 0.7)); K.add(new THREE.ConeGeometry(1.05, 0.7, 4).rotateY(Math.PI / 4).translate(x, 3.15, z), plain(0x1a1c20, 0.6)); K.add(box(0.06, 2.3, 0.9).translate(x + 0.66, 1.2, z), plain(0x1a1c20, 0.8));
      // the guardsman: scarlet tunic, black trousers, bearskin
      const gx = x + 1.3; K.add(new THREE.CylinderGeometry(0.11, 0.1, 0.85, 8).translate(gx, 0.45, z - 0.12), plain(0x101014, 0.8)); K.add(new THREE.CylinderGeometry(0.11, 0.1, 0.85, 8).translate(gx, 0.45, z + 0.12), plain(0x101014, 0.8));
      K.add(new THREE.CylinderGeometry(0.22, 0.2, 0.7, 10).translate(gx, 1.25, z), plain(0xb01018, 0.7)); K.add(box(0.36, 0.07, 0.46).translate(gx, 0.93, z), WT); K.add(new THREE.SphereGeometry(0.11, 10, 8).translate(gx, 1.72, z), plain(0xd8a888, 0.6)); K.add(new THREE.CylinderGeometry(0.15, 0.17, 0.5, 12).translate(gx, 2.0, z), plain(0x0a0a0c, 1)); }
    K.into(b);
    // the flag on the centre of the roof
    b.cyl(0.12, 0.08, 10, plain(0xf2f0ea, 0.6), fx - 6, HT + 1.5, 0, 6, false); const f = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5, 8, 1), L0.flagMat()); f.position.set(fx - 6 + 2.55, HT + 10, 0); f.rotation.y = Math.PI / 2; b.g.add(f); b.g.userData.flag = f;
    return b;
  }
  const L0 = { flagMat: () => L.MAT().flag };

  // ======================= Brandenburg Gate =======================
  function brandenburg() {
    const b = new B(), K = kit(), S = sandstone(), PT = patina(), W = 62.5, D = 11, CH2 = 13.5;
    // six columns on each face: five passages, the centre one widest
    const xs = [-26.8, -18.95, -11.1, 11.1, 18.95, 26.8].map(x => x * 0.95), centreGap = 11.1 * 0.95;
    const xsAll = [-25.5, -18.0, -10.5, 10.5, 18.0, 25.5];
    for (const zf of [-D / 2 + 0.9, D / 2 - 0.9]) for (const x of xsAll) {
      const shaft = new THREE.CylinderGeometry(0.78, 0.88, CH2, 20); shaft.translate(x, 1.2 + CH2 / 2, zf); K.add(shaft, S);
      for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; K.add(box(0.08, CH2 - 0.4, 0.08).translate(x + Math.cos(a) * 0.82, 1.2 + CH2 / 2, zf + Math.sin(a) * 0.82), plain(0xb8ac94, 0.9)); }   // fluting shadows
      K.add(box(2.0, 1.2, 2.0).translate(x, 0.6, zf), S); K.add(new THREE.CylinderGeometry(1.05, 0.8, 0.5, 20).translate(x, 1.2 + CH2 + 0.25, zf), S); K.add(box(2.1, 0.45, 2.1).translate(x, 1.2 + CH2 + 0.72, zf), S);
    }
    // the passages' side walls joining front and back columns
    for (const x of xsAll) K.add(box(1.4, CH2, D - 3.6).translate(x, 1.2 + CH2 / 2, 0), S);
    // entablature: architrave, triglyph frieze, cornice; then the stepped attic with relief panels
    const ey = 1.2 + CH2 + 0.95; K.add(box(W, 1.4, D).translate(0, ey + 0.7, 0), S);
    for (let k = 0; k < 40; k++) { const x = -W / 2 + 0.8 + k * (W - 1.6) / 39; for (const zf of [-D / 2 - 0.02, D / 2 + 0.02]) K.add(box(0.7, 1.1, 0.12).translate(x, ey + 2.0, zf), plain(0xb8ac94, 0.9)); }
    K.add(box(W, 1.4, D).translate(0, ey + 2.1, 0), S); K.add(box(W + 1.2, 0.6, D + 1.2).translate(0, ey + 3.1, 0), S);
    K.add(box(W * 0.62, 3.2, D * 0.9).translate(0, ey + 5.0, 0), S); for (const zf of [-D * 0.45 - 0.02, D * 0.45 + 0.02]) for (const x of [-12, 0, 12]) K.add(box(9, 2.0, 0.15).translate(x, ey + 5.0, zf), plain(0xc8bca2, 0.9));
    K.add(box(14, 2.2, 6).translate(0, ey + 7.6, 0), S); K.add(box(15, 0.4, 7).translate(0, ey + 8.8, 0), S);
    // the Quadriga: Victoria driving four horses, in green bronze
    const qy = ey + 9.0;
    for (let k = 0; k < 4; k++) { const x = -3.6 + k * 2.4, z = -1.2; const body = new THREE.SphereGeometry(1, 16, 10).scale(0.55, 0.62, 1.25).translate(x, qy + 1.9, z); K.add(body, PT);
      const neck = new THREE.CylinderGeometry(0.28, 0.4, 1.4, 10).rotateX(-0.9).translate(x, qy + 2.7, z - 1.2); K.add(neck, PT); K.add(new THREE.SphereGeometry(1, 10, 8).scale(0.22, 0.3, 0.55).translate(x, qy + 3.25, z - 1.75), PT);
      for (const [lx, lz, ry] of [[-0.25, -0.8, k % 2 ? -0.8 : -0.2], [0.25, -0.8, k % 2 ? -0.2 : -0.8], [-0.25, 0.8, 0.1], [0.25, 0.8, 0.1]]) K.add(new THREE.CylinderGeometry(0.09, 0.07, 1.6, 6).translate(0, -0.8, 0).rotateX(ry).translate(x + lx, qy + 1.75, z + lz), PT);
      K.add(new THREE.ConeGeometry(0.18, 1.0, 6).rotateX(-1.2).translate(x, qy + 1.8, z + 1.45), PT); }
    K.add(box(2.6, 1.2, 1.8).translate(0, qy + 1.4, 1.9), PT); for (const sx of [-1.4, 1.4]) K.add(new THREE.TorusGeometry(0.8, 0.12, 6, 16).rotateY(Math.PI / 2).translate(sx, qy + 0.9, 2.0), PT);
    K.add(new THREE.CylinderGeometry(0.35, 0.5, 2.4, 10).translate(0, qy + 3.2, 2.0), PT); K.add(new THREE.SphereGeometry(0.3, 10, 8).translate(0, qy + 4.6, 2.0), PT);
    for (const s of [-1, 1]) K.add(box(0.12, 1.8, 1.1).rotateZ(s * 0.5).translate(s * 0.7, qy + 4.0, 2.2), PT);
    K.add(new THREE.CylinderGeometry(0.05, 0.05, 4, 6).translate(0.7, qy + 4.6, 1.6), PT); K.add(box(0.9, 0.9, 0.1).translate(0.7, qy + 6.4, 1.6), PT); K.add(box(1.2, 0.3, 0.1).translate(0.7, qy + 7.0, 1.6), gilt());
    // the two guardhouse wings with their own small Doric porticos
    for (const s of [-1, 1]) { const cx = s * (W / 2 + 8); K.add(box(12, 9, 9).translate(cx, 4.5, 0), S); K.add(box(13, 0.9, 10).translate(cx, 9.4, 0), S); for (let k = 0; k < 4; k++) K.add(new THREE.CylinderGeometry(0.42, 0.48, 7, 14).translate(cx - 4.5 + k * 3, 4.3, 5.2), S); K.add(box(12, 0.9, 1.4).translate(cx, 8.2, 5.2), S); }
    K.into(b);
    for (const x of xsAll) b.solids.push([x, 0, 1.8, D, 0, ey + 3, 0]); b.solids.push([0, 0, W, D, 1.2 + CH2, ey + 10, 0]);
    for (const s of [-1, 1]) b.solids.push([s * (W / 2 + 8), 0, 12, 9, 0, 10, 0]);
    return b;
  }

  // ======================= Big Ben (Elizabeth Tower) =======================
  // 96 m: a 12 m square shaft of honey Anston limestone covered in Perpendicular Gothic panelling, the clock stage
  // with its four 7 m dials in gilded frames, an open belfry, then the cast-iron spire with dormers, pinnacles and an orb
  function bigBen() {
    const b = new B(), K = kit(), m = L.MAT();
    const perp = texMat('perp', 256, 512, (x, w, h) => { x.fillStyle = '#b39d74'; x.fillRect(0, 0, w, h);
      for (let c = 0; c < 4; c++) { const cx = 8 + c * 62; for (let r = 0; r < 6; r++) { const y = 8 + r * 84; x.fillStyle = 'rgba(70,52,28,0.55)'; x.fillRect(cx + 4, y + 14, 46, 64); x.beginPath(); x.moveTo(cx + 4, y + 14); x.quadraticCurveTo(cx + 27, y - 6, cx + 50, y + 14); x.fill();
        x.fillStyle = 'rgba(210,192,152,0.9)'; x.fillRect(cx + 25, y, 4, 80); x.fillRect(cx + 4, y + 44, 46, 3); x.fillStyle = 'rgba(30,25,20,0.8)'; if (r % 2) { x.fillRect(cx + 10, y + 22, 12, 20); x.fillRect(cx + 32, y + 22, 12, 20); } }
        x.fillStyle = 'rgba(214,196,158,0.9)'; x.fillRect(cx - 4, 0, 6, h); } }, { rep: 1 / 12, rough: 0.85 });
    perp.map.repeat.set(1 / 12, 1 / 24);
    const stone = plain(0xb39d74, 0.85), iron = plain(0x26303a, 0.5, 0.6), gold = gilt();
    const W = 12, S0 = 3, SH = 52;
    K.add(box(W + 2, S0, W + 2).translate(0, S0 / 2, 0), stone);
    K.add(box(W, SH, W).translate(0, S0 + SH / 2, 0), perp);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.add(box(1.5, SH + 2, 1.5).translate(sx * (W / 2 + 0.1), S0 + (SH + 2) / 2, sz * (W / 2 + 0.1)), stone); K.add(new THREE.ConeGeometry(0.7, 3.5, 4).rotateY(Math.PI / 4).translate(sx * (W / 2 + 0.1), S0 + SH + 3.7, sz * (W / 2 + 0.1)), gold); }
    for (let k = 1; k < 6; k++) K.add(box(W + 0.5, 0.45, W + 0.5).translate(0, S0 + k * SH / 6, 0), stone);   // string courses
    // clock stage
    const cy = S0 + SH, CW = W + 1.6, CHt = 14;
    K.add(box(CW, CHt, CW).translate(0, cy + CHt / 2, 0), perp); K.add(box(CW + 0.8, 0.8, CW + 0.8).translate(0, cy + CHt, 0), stone);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), px = nx * (CW / 2 + 0.2), pz = nz * (CW / 2 + 0.2);
      const face = new THREE.Mesh(new THREE.CircleGeometry(3.5, 48), m.clock); face.position.set(px, cy + CHt / 2, pz); face.rotation.y = a; b.g.add(face);
      const frame = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.28, 8, 48), gold); frame.position.copy(face.position); frame.rotation.y = a; b.g.add(frame);
      const sq = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 0.25), gold); sq.position.set(nx * (CW / 2 - 0.08), cy + CHt / 2, nz * (CW / 2 - 0.08)); sq.rotation.y = a; b.g.add(sq);
      const back = new THREE.Mesh(new THREE.BoxGeometry(8.4, 8.4, 0.3), plain(0x1a2026, 0.5, 0.4)); back.position.set(nx * (CW / 2 - 0.08), cy + CHt / 2, nz * (CW / 2 - 0.08)); back.rotation.y = a; b.g.add(back);
      const txt = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.5, 0.2), gold); txt.position.set(nx * (CW / 2 + 0.1), cy + 1.5, nz * (CW / 2 + 0.1)); txt.rotation.y = a; b.g.add(txt); }
    // belfry: an open arcade of pointed arches on each face
    const by = cy + CHt + 0.8, BH2 = 9;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; for (let k = 0; k < 4; k++) { const off = -4.5 + k * 3; const g = archPanel(3, BH2, 0.9, 2.1, 7.2); g.rotateY(a); g.translate(Math.sin(a) * (W / 2 + 0.2) + Math.cos(a) * off, by, Math.cos(a) * (W / 2 + 0.2) - Math.sin(a) * off); K.add(g, perp); } }
    K.add(box(W - 1, BH2, W - 1).translate(0, by + BH2 / 2, 0), plain(0x1a1c1e, 0.9)); K.add(box(W + 1, 1.0, W + 1).translate(0, by + BH2 + 0.5, 0), stone);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.add(box(1.2, BH2 + 4, 1.2).translate(sx * W / 2, by + (BH2 + 4) / 2, sz * W / 2), stone); K.add(new THREE.ConeGeometry(0.75, 4, 4).rotateY(Math.PI / 4).translate(sx * W / 2, by + BH2 + 6, sz * W / 2), gold); }
    // the iron spire: steep pyramid, dormers on each face, the Ayrton light lantern, a gilded cross and orb
    const sy = by + BH2 + 1; K.add(new THREE.CylinderGeometry(1.2, W * 0.68, 12, 4).rotateY(Math.PI / 4).translate(0, sy + 6, 0), iron);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; for (const [yy, s2] of [[3, 1], [7, 0.7]]) { const dg = box(2.2 * s2, 2.6 * s2, 1.2).translate(0, 0, 0); dg.rotateY(a); dg.translate(Math.sin(a) * (W * 0.42 - yy * 0.4), sy + yy, Math.cos(a) * (W * 0.42 - yy * 0.4)); K.add(dg, iron); const pg = new THREE.ConeGeometry(1.3 * s2, 1.4 * s2, 4).rotateY(Math.PI / 4); pg.rotateY(a); pg.translate(Math.sin(a) * (W * 0.42 - yy * 0.4), sy + yy + 2 * s2, Math.cos(a) * (W * 0.42 - yy * 0.4)); K.add(pg, gold); } }
    K.add(new THREE.CylinderGeometry(1.0, 1.2, 3, 8).translate(0, sy + 13.5, 0), plain(0x2a3440, 0.3, 0.5)); K.add(new THREE.SphereGeometry(0.9, 12, 8).translate(0, sy + 15.5, 0), gold);
    K.add(new THREE.CylinderGeometry(0.12, 0.2, 4, 6).translate(0, sy + 18, 0), gold); K.add(box(1.6, 0.2, 0.2).translate(0, sy + 19, 0), gold); K.add(new THREE.SphereGeometry(0.35, 10, 8).translate(0, sy + 20.2, 0), gold);
    K.into(b); b.g.userData.clock = true;
    b.solids.push([0, 0, W, W, 0, by + BH2, 0], [0, 0, W * 0.8, W * 0.8, by + BH2, sy + 12, 0]);
    return b;
  }

  // ======================= Arc de Triomphe: the sculpture =======================
  // relief texture for a sculptural group: figures in high relief, warrior with raised sword, winged figure above
  const reliefMat = (key, seed) => texMat(key, 256, 512, (x, w, h) => { x.fillStyle = '#d8ccb0'; x.fillRect(0, 0, w, h); let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const fig = (cx, cy, sc, lean) => { x.save(); x.translate(cx, cy); x.rotate(lean); const g = x.createLinearGradient(-30 * sc, 0, 30 * sc, 0); g.addColorStop(0, 'rgba(90,78,58,0.85)'); g.addColorStop(0.5, 'rgba(235,225,200,0.95)'); g.addColorStop(1, 'rgba(110,95,70,0.85)'); x.fillStyle = g;
      x.beginPath(); x.ellipse(0, -110 * sc, 18 * sc, 22 * sc, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-32 * sc, -85 * sc); x.lineTo(32 * sc, -85 * sc); x.lineTo(26 * sc, 10 * sc); x.lineTo(40 * sc, 110 * sc); x.lineTo(10 * sc, 110 * sc); x.lineTo(0, 30 * sc); x.lineTo(-12 * sc, 110 * sc); x.lineTo(-40 * sc, 110 * sc); x.lineTo(-26 * sc, 10 * sc); x.closePath(); x.fill();
      x.fillRect(28 * sc, -85 * sc, 12 * sc, 70 * sc); x.fillRect(-42 * sc, -100 * sc, 12 * sc, 70 * sc); x.restore(); };
    fig(80, 330, 1.0, -0.1); fig(170, 340, 0.95, 0.12); fig(120, 400, 0.8, 0.3); x.fillStyle = 'rgba(80,70,52,0.8)'; x.fillRect(150, 160, 6, 120);
    x.save(); x.translate(128, 120); x.fillStyle = 'rgba(225,215,190,0.95)'; x.beginPath(); x.ellipse(0, 0, 20, 26, 0, 0, 7); x.fill(); for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(0, 10); x.quadraticCurveTo(sd * 110, -60, sd * 120, 40); x.quadraticCurveTo(sd * 60, 20, 0, 40); x.fill(); } x.restore();
    x.strokeStyle = 'rgba(70,60,45,0.6)'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12); }, { rep: 1, rough: 0.9 });
  function arcExtras(b) {
    const K = kit(), W = 45, D = 22, frieze = texMat('arcfrieze', 1024, 64, (x, w, h) => { x.fillStyle = '#d6cbb0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const cx = i * 11.5 + 5, g = x.createLinearGradient(cx - 5, 0, cx + 5, 0); g.addColorStop(0, 'rgba(90,80,60,0.7)'); g.addColorStop(0.5, 'rgba(240,230,205,0.9)'); g.addColorStop(1, 'rgba(90,80,60,0.7)'); x.fillStyle = g; x.beginPath(); x.ellipse(cx, 18, 3.5, 5, 0, 0, 7); x.fill(); x.fillRect(cx - 4, 22, 8, 32); } }, { rep: 1 });
    // the four sculptural groups (Departure of 1792, Triumph of 1810, Resistance, Peace) on the pillar faces
    let seed = 7; for (const zf of [-1, 1]) for (const sx of [-1, 1]) { const g = box(9.5, 11.5, 1.6); const uv = g.attributes.uv; g.translate(sx * 15.2, 1.2 + 5.75 + 4, zf * (D / 2 + 0.8)); K.add(g, reliefMat('relief' + seed, seed++)); K.add(box(10.5, 1.2, 2.4).translate(sx * 15.2, 4.6, zf * (D / 2 + 1.0)), plain(0xd2c6aa, 0.9)); }
    // smaller reliefs above, the frieze band, the attic shields and cornice
    for (const zf of [-1, 1]) for (const sx of [-1, 1]) K.add(box(8, 4.5, 0.4).translate(sx * 15.2, 22.5, zf * (D / 2 + 0.2)), reliefMat('relief' + (sx + 2) * 3, 31 + sx));
    for (const zf of [-1, 1]) { const g = box(W + 0.2, 2.2, 0.3); g.translate(0, 36.2, zf * (D / 2 + 0.15)); K.add(g, frieze); }
    for (const xf of [-1, 1]) { const g = box(0.3, 2.2, D + 0.2); g.translate(xf * (W / 2 + 0.15), 36.2, 0); K.add(g, frieze); }
    for (const zf of [-1, 1]) for (let k = 0; k < 10; k++) { const sh = new THREE.CylinderGeometry(0.85, 0.85, 0.3, 16).rotateX(Math.PI / 2).translate(-W / 2 + 2.6 + k * (W - 5.2) / 9, 44.5, zf * (D / 2 + 0.25)); K.add(sh, plain(0xcfc3a6, 0.85)); }
    for (const xf of [-1, 1]) for (let k = 0; k < 5; k++) { const sh = new THREE.CylinderGeometry(0.85, 0.85, 0.3, 16).rotateZ(Math.PI / 2).translate(xf * (W / 2 + 0.25), 44.5, -D / 2 + 2.6 + k * (D - 5.2) / 4); K.add(sh, plain(0xcfc3a6, 0.85)); }
    K.add(box(W + 1.6, 0.8, D + 1.6).translate(0, 40.4, 0), plain(0xd8ccb2, 0.85)); K.add(box(W + 1.0, 0.5, D + 1.0).translate(0, 49.8, 0), plain(0xd8ccb2, 0.85));
    // coffered vault of the great arch: a grid of rosettes
    for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) { const a = Math.PI * (k + 0.5) / 7, r = 7.0, y = 29.2 - 7.3 + Math.sin(a) * r, xx = Math.cos(a) * r; K.add(new THREE.SphereGeometry(0.32, 8, 6).translate(xx, y - 0.15, -D / 2 + 1.2 + i * 2.45), plain(0xe8dcc0, 0.8)); }
    K.into(b); return b;
  }

  return {
    'Colosseum': { build: colosseum, hide: 105, rot: 0.28 },
    'Buckingham Palace': { build: buckingham, hide: 80, rot: 0, flag: true },
    'Brandenburg Gate': { build: brandenburg, hide: 35, rot: -Math.PI / 2 },
    'Big Ben (Elizabeth Tower)': { build: bigBen, hide: 11 },
    'Arc de Triomphe': { extend: arcExtras },
  };
}
