// Per-triangle solidity for hand-built structures (landmarks, military bases, airport buildings): every drawn part
// is a wall or a floor, not just the rough boxes laid over it. Each mesh gets a bounding-volume tree the first time
// someone comes near it, and a body (a vertical capsule) is pushed out of any triangle it overlaps.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { G } from './util.js';

const _seg = new THREE.Line3(), _box = new THREE.Box3(), _tp = new THREE.Vector3(), _cp = new THREE.Vector3(), _d = new THREE.Vector3();
const _inv = new THREE.Matrix4(), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _w = new THREE.Box3(), _s = new THREE.Vector3();

function eligible(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noCollide) return false;
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!m || m.visible === false || (m.transparent && (m.opacity < 0.6 || m.depthWrite === false)) || m.blending === THREE.AdditiveBlending) return false;
  const g = o.geometry; if (!g || !g.attributes.position || g.attributes.position.count < 3) return false;
  if (!g.boundingBox) g.computeBoundingBox(); const s = g.boundingBox.getSize(_s);
  return Math.max(s.x, s.y, s.z) > 0.35;
}

export class MeshSolids {
  constructor() { this.roots = new Map(); this.frame = 0; this.sweepT = 0; }
  add(root) {
    if (!root || this.roots.has(root)) return;
    root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root).expandByScalar(2), items = [];
    root.traverse(o => { if (eligible(o)) items.push({ mesh: o, box: new THREE.Box3(), f: -1 }); });
    if (items.length) this.roots.set(root, { box, items });
  }
  update(dt) {
    this.frame++; this.sweepT -= dt;
    // structures built before this existed (the first chunks around the spawn)
    if (!this.scanned && G.world) { this.scanned = true; for (const ch of G.world.chunks.values()) for (const L of ch.marks) if (L.group && L.group.parent) this.add(L.group); }
    if (this.sweepT <= 0) { this.sweepT = 3; for (const [r] of this.roots) if (!r.parent) this.roots.delete(r); }
  }
  // p = feet, r = radius, h = height; mutates p and v like World.collide
  collide(p, r, h, v, out) {
    if (!this.roots.size) return;
    _w.min.set(p.x - r, p.y, p.z - r); _w.max.set(p.x + r, p.y + h, p.z + r);
    for (const [root, R] of this.roots) {
      if (!root.parent || !R.box.intersectsBox(_w)) continue;
      for (const it of R.items) {
        const m = it.mesh; if (!m.visible) continue;
        if (it.f !== this.frame) { it.f = this.frame; const g = m.geometry; it.box.copy(g.boundingBox).applyMatrix4(m.matrixWorld); }
        if (!it.box.intersectsBox(_w)) continue;
        this.push(m, p, r, h, v, out);
      }
    }
  }
  push(m, p, r, h, v, out) {
    const g = m.geometry; if (!g.boundsTree) g.boundsTree = new MeshBVH(g);
    // into the mesh's own frame (structures are only ever moved, turned and uniformly scaled)
    _inv.copy(m.matrixWorld).invert(); const sc = m.matrixWorld.getMaxScaleOnAxis() || 1, rl = r / sc;
    const lo = Math.min(r, h * 0.5);
    _seg.start.set(p.x, p.y + lo, p.z).applyMatrix4(_inv); _seg.end.set(p.x, p.y + Math.max(lo, h - r), p.z).applyMatrix4(_inv);
    _p0.copy(_seg.start);
    _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-rl - 0.1); _box.max.addScalar(rl + 0.1);
    let ground = false;
    for (let it = 0; it < 2; it++) g.boundsTree.shapecast({
      intersectsBounds: b => b.intersectsBox(_box),
      intersectsTriangle: tri => {
        const d = tri.closestPointToSegment(_seg, _tp, _cp);
        if (d < rl + 0.06) { _d.subVectors(_cp, _tp); if (d > 1e-5) _d.divideScalar(d); else tri.getNormal(_d);
          if (_d.y > 0.6 && _cp.y < _seg.start.y + 1e-3) ground = true;
          if (d < rl) { const depth = rl - d; _seg.start.addScaledVector(_d, depth); _seg.end.addScaledVector(_d, depth); } }
      },
    });
    _p1.copy(_seg.start).applyMatrix4(m.matrixWorld); _p0.applyMatrix4(m.matrixWorld);
    const dx = _p1.x - _p0.x, dy = _p1.y - _p0.y, dz = _p1.z - _p0.z, hl = Math.hypot(dx, dz);
    if (hl < 1e-6 && Math.abs(dy) < 1e-6) { if (ground && v.y <= 0.5) { out.grounded = true; if (v.y < 0) v.y = 0; } return; }
    // mostly upward: a floor, a step or a ledge you stand on; otherwise a wall
    if (dy > hl * 0.8) { p.y += dy; p.x += dx * 0.3; p.z += dz * 0.3; if (v.y < 0) v.y = 0; out.grounded = true; return; }
    p.x += dx; p.z += dz; if (dy < 0) { p.y += dy; if (v.y > 0) v.y = 0; }
    if (hl > 1e-6) { const nx = dx / hl, nz = dz / hl, vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; } out.wall = out.wall || { x: nx, z: nz, box: null, mesh: true }; }
    if (ground && v.y <= 0.5) { out.grounded = true; if (v.y < 0) v.y = 0; }
  }
  // is a point inside a structure's triangles? (cheap vertical test used to undo tunnelling)
}
