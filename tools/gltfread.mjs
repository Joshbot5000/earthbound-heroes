// Minimal reader for the uploaded .gltf + .bin pairs: every primitive's attributes with node transforms baked in.
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export function readGltf(file) {
  const j = JSON.parse(fs.readFileSync(file)), dir = path.dirname(file), bufs = j.buffers.map(b => fs.readFileSync(path.join(dir, b.uri)));
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPES[a.componentType], n = NC[a.type], b = bufs[v.buffer], off = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || 0, es = T.BYTES_PER_ELEMENT * n;
    const out = new Float32Array(a.count * n); const dv = new DataView(b.buffer, b.byteOffset); const get = { 5126: (o) => dv.getFloat32(o, true), 5123: o => dv.getUint16(o, true), 5125: o => dv.getUint32(o, true), 5121: o => dv.getUint8(o), 5122: o => dv.getInt16(o, true), 5120: o => dv.getInt8(o) }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = get(off + k * (stride || es) + c * T.BYTES_PER_ELEMENT);
    if (a.normalized) { const d = { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType]; for (let k = 0; k < out.length; k++) out[k] /= d; }
    return out; };
  const prims = [];
  const walk = (ni, parent) => { const n = j.nodes[ni], m = new THREE.Matrix4();
    if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
    const w = parent.clone().multiply(m), nm = new THREE.Matrix3().getNormalMatrix(w);
    if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
      const pos = acc(p.attributes.POSITION), nor = p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null, uv = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null;
      const v = new THREE.Vector3(); for (let k = 0; k < pos.length; k += 3) { v.fromArray(pos, k).applyMatrix4(w); v.toArray(pos, k); if (nor) { v.fromArray(nor, k).applyMatrix3(nm).normalize(); v.toArray(nor, k); } }
      let idx = p.indices !== undefined ? acc(p.indices) : Float32Array.from({ length: pos.length / 3 }, (_, i) => i);
      if (w.determinant() < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      const mat = p.material !== undefined ? j.materials[p.material] : {};
      prims.push({ pos, nor, uv, idx: Uint32Array.from(idx), mat: mat.name || 'none', matDef: mat, node: n.name }); }
    for (const c of n.children || []) walk(c, w); };
  for (const r of j.scenes[j.scene || 0].nodes) walk(r, new THREE.Matrix4());
  return { prims, json: j };
}
// pack float arrays: positions as int16 over a box, normals int8, uvs as int16 over their range
export function pack(prims) {
  const enc = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), out = [];
  for (const p of prims) { let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let k = 0; k < p.pos.length; k++) { mn[k % 3] = Math.min(mn[k % 3], p.pos[k]); mx[k % 3] = Math.max(mx[k % 3], p.pos[k]); }
    const sc = mx.map((x, c) => (x - mn[c]) / 65535 || 1e-9), q = new Uint16Array(p.pos.length); for (let k = 0; k < p.pos.length; k++) q[k] = Math.round((p.pos[k] - mn[k % 3]) / sc[k % 3]);
    const nn = new Int8Array(p.pos.length); if (p.nor) for (let k = 0; k < nn.length; k++) nn[k] = Math.round(p.nor[k] * 127);
    let uvo = null; if (p.uv) { let u0 = [1e9, 1e9], u1 = [-1e9, -1e9]; for (let k = 0; k < p.uv.length; k++) { u0[k % 2] = Math.min(u0[k % 2], p.uv[k]); u1[k % 2] = Math.max(u1[k % 2], p.uv[k]); } const us = u1.map((x, c) => (x - u0[c]) / 65535 || 1e-9), uq = new Uint16Array(p.uv.length); for (let k = 0; k < p.uv.length; k++) uq[k] = Math.round((p.uv[k] - u0[k % 2]) / us[k % 2]); uvo = { d: enc(uq), o: u0, s: us }; }
    const vc = p.pos.length / 3, idx = vc < 65536 ? Uint16Array.from(p.idx) : p.idx;
    out.push({ mat: p.mat, p: enc(q), po: mn, ps: sc, n: p.nor ? enc(nn) : null, uv: uvo, i: enc(idx), i32: vc >= 65536 }); }
  return out;
}
