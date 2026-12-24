// Shopfronts from the Downtown City Megakit (CC0): glazed shop windows with lit interiors behind the glass,
// door frames with doors, fascia cornices, dressed along the street-facing ground floors of shop buildings
// near the player. Purely visual and flush with the walls, so collisions, roads and traffic are untouched.
import * as THREE from 'three';
import KIT from './gen/kit.json';
import INT1 from './gen/int1.jpg';
import INT2 from './gen/int2.jpg';
import CONCN from './gen/concn.jpg';

const b64 = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
const TINTED = new Set(['MI_Trim_MetalConcrete', 'MI_Trim_Green']);
// one geometry per piece and material family (tinted frames vs everything else), material groups kept
function pieceGeos(name) {
  const out = { tint: [], plain: [] };
  for (const p of KIT[name]) { if (p.mat === 'MI_InteriorWall') continue;
    const q = b64(p.p, Uint16Array), pos = new Float32Array(q.length); for (let k = 0; k < q.length; k++) pos[k] = p.po[k % 3] + q[k] * p.ps[k % 3];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (p.n) { const n = b64(p.n, Int8Array), nor = new Float32Array(n.length); for (let k = 0; k < n.length; k++) nor[k] = n[k] / 127; g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); }
    if (p.uv) { const u = b64(p.uv.d, Uint16Array), uv = new Float32Array(u.length); for (let k = 0; k < u.length; k++) uv[k] = p.uv.o[k % 2] + u[k] * p.uv.s[k % 2]; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    g.setIndex(new THREE.BufferAttribute(p.i32 ? b64(p.i, Uint32Array) : b64(p.i, Uint16Array), 1)); if (!p.n) g.computeVertexNormals();
    (TINTED.has(p.mat) ? out.tint : out.plain).push([g, p.mat]); }
  const merge = list => { if (!list.length) return null; let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), G = new THREE.BufferGeometry(), mats = []; let v = 0, i = 0;
    for (const [g, m] of list) { P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, v * 2);
      const ix = g.index.array; for (let k = 0; k < ix.length; k++) I[i + k] = ix[k] + v; G.addGroup(i, ix.length, mats.length); mats.push(m); v += g.attributes.position.count; i += ix.length; }
    G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setIndex(new THREE.BufferAttribute(I, 1)); G.computeBoundingSphere();
    return { geo: G, mats }; };
  return { tint: merge(out.tint), plain: merge(out.plain) };
}
let M = null;
function materials() {
  if (M) return M; const L = new THREE.TextureLoader(), tx = (u, srgb) => { const t = L.load(u); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const nrm = tx(CONCN); nrm.repeat.set(3, 3);
  const frame = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.55, normalMap: nrm, normalScale: new THREE.Vector2(0.25, 0.25) });
  const ints = [INT1, INT2, INT1].map((u, k) => { const t = tx(u, true); const m = new THREE.MeshBasicMaterial({ map: t, color: 0x8a8a8a }); m.userData.k = k; return m; });   // photographed lit rooms: self-lit
  M = { frame, ints,
    MI_Trim_Dark: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.55, metalness: 0.3 }),
    MI_Glass: new THREE.MeshPhysicalMaterial({ color: 0x9ab0bc, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, clearcoat: 1, envMapIntensity: 1.4 }),
    MI_Trim: new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.6, normalMap: nrm, normalScale: new THREE.Vector2(0.3, 0.3) }),
    MI_Ornaments: new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.5, metalness: 0.6 }),
    MI_Dirt: new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }) };
  return M;
}
const matFor = (name, variant) => { const m = materials(); if (name.startsWith('MI_FakeInterior')) return m.ints[variant % 3]; if (TINTED.has(name)) return m.frame; return m[name] || m.MI_Trim; };

// slots: each wall is split into 2 m bays; a door every few bays, windows between, a fascia band above
const CAP = 900, SHOP_COLS = [0x18191b, 0x1d3b2b, 0x1b2944, 0x4b1b1f, 0xd9d4ca, 0x55595e, 0x2a2a2a, 0x6a4a2a];
export class Storefronts {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'storefronts'; scene.add(this.group); this.cx = 1e9; this.cz = 1e9; this.ver = -1; this.R = /Mobi|iPhone|iPad|Android/.test(navigator.userAgent) ? 72 : 90; this.kinds = {};
    const add = (key, piece, variant = 0) => { const P = pieceGeos(piece), K = { list: [] };
      for (const part of ['tint', 'plain']) { const d = P[part]; if (!d) continue; const im = new THREE.InstancedMesh(d.geo, d.mats.map(n => matFor(n, variant)), CAP); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
        if (part === 'tint') im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); this.group.add(im); K[part] = im; }
      this.kinds[key] = K; };
    for (let v = 0; v < 3; v++) { add('win' + v, 'Metal_FirstFloor_Window', v); add('full' + v, 'Metal_FullWindow', v); }
    { const g = new THREE.PlaneGeometry(1.5, 2.7); g.translate(0, 1.35, -0.2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));   // the room seen through a glazed door
      const im = new THREE.InstancedMesh(g, materials().ints[1], CAP); im.count = 0; im.frustumCulled = false; this.group.add(im); this.kinds.back = { list: [], plain: im }; }
    add('frame', 'DoorFrame_Metal_Single'); add('door', 'Door_2'); add('door3', 'Door_3'); add('classic', 'DoorFrame_Trim'); add('fascia', 'Cornice_Metal_Center'); add('cornice', 'Cornice_Trim_Center'); add('riser', 'Metal_FirstFloor_Wall');
  }
  // walls: [{ ax, az, bx, bz, nx, nz, y, classic, seed }] gathered per chunk by the world
  update(px, pz, chunks, ver) {
    if (ver === this.ver && Math.hypot(px - this.cx, pz - this.cz) < 22) return; this.ver = ver; this.cx = px; this.cz = pz;
    for (const k in this.kinds) this.kinds[k].list.length = 0;
    const R2 = this.R * this.R, put = (key, m, col) => { const K = this.kinds[key]; if (K.list.length < CAP) K.list.push(m.clone(), col); };
    const m = new THREE.Matrix4(), bx = new THREE.Vector3(), by = new THREE.Vector3(0, 1, 0), bz = new THREE.Vector3(), c = new THREE.Color();
    for (const ch of chunks.values()) { if (!ch.shopWalls) continue;
      for (const w of ch.shopWalls) {
        const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, d2 = (mx - px) ** 2 + (mz - pz) ** 2; if (d2 > R2) continue; const near = d2 < 52 * 52, mid = d2 < 70 * 70;
        let ax = w.ax, az = w.az, ex = w.bx, ez = w.bz; const L = Math.hypot(ex - ax, ez - az); let ux = (ex - ax) / L, uz = (ez - az) / L;
        if (-uz * w.nx + ux * w.nz < 0) { [ax, ex] = [ex, ax]; [az, ez] = [ez, az]; ux = -ux; uz = -uz; }
        const n = Math.max(1, Math.round(L / 2)), sx = L / (2 * n), s = w.seed; c.setHex(SHOP_COLS[Math.floor(s * 997) % SHOP_COLS.length]);
        bx.set(ux, 0, uz); bz.set(-uz, 0, ux);
        const doorEvery = (w.classic ? 6 : 4) + Math.floor(s * 7) % 3, full = (s * 13) % 1 < 0.35, iv = Math.floor(s * 31) % 3;
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, x = ax + (ex - ax) * t + w.nx * 0.25, z = az + (ez - az) * t + w.nz * 0.25;
          m.makeBasis(bx, by, bz).scale(new THREE.Vector3(sx, 1, 1)).setPosition(x, w.y, z);
          const door = near && n >= 3 && k % doorEvery === Math.floor(doorEvery / 2);
          if (door) put('back', m, c);
          if (door && w.classic) { put('classic', m, c); put('door', m.clone().multiply(new THREE.Matrix4().makeTranslation(0.675, 0, -0.12).scale(new THREE.Vector3(1.35, 1.05, 1))), c); }
          else if (door) { put('frame', m, c); const dm = m.clone().multiply(new THREE.Matrix4().makeTranslation(0.5, 0, -0.02)); put((s * 7) % 1 < 0.5 ? 'door' : 'door3', dm, c); }
          else put((full && !w.classic ? 'full' : 'win') + iv, m, c);
          if (mid || !w.classic) { const top = m.clone(); top.elements[13] = w.y + 3; put(w.classic ? 'cornice' : 'fascia', top, c); }
        }
      } }
    for (const k in this.kinds) { const K = this.kinds[k], n = K.list.length / 2;
      for (const part of ['tint', 'plain']) { const im = K[part]; if (!im) continue; for (let i = 0; i < n; i++) { im.setMatrixAt(i, K.list[i * 2]); if (part === 'tint') im.setColorAt(i, K.list[i * 2 + 1]); } im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  }
  setLighting(night, blackout) { const m = materials(), v = blackout ? 0.05 : 1.7 - night * 0.45; for (const x of m.ints) x.color.setScalar(x.userData.k === 2 ? v * 1.1 : v); }   // the game's exposure runs low by day
  clear() { this.ver = -2; for (const k in this.kinds) for (const part of ['tint', 'plain']) if (this.kinds[k][part]) this.kinds[k][part].count = 0; }
}
