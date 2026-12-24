// The London Eye as engineered: a 120 m bicycle wheel whose rim is a triangular-section tube truss, braced in a
// zigzag; 64 tensioned spoke cables fan from the two ends of the hub to the rim; the spindle is held by a single
// raked A-frame on the land side, tied back by backstay cables; 32 egg-shaped glass capsules ride outside the
// rim on mounting rings and turn so their floors stay level; the boarding pier sits in the river below.
// At night the rim and A-frame are washed in colour and the capsules glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = THREE.Vector3;
// a thin tube between two points (n sides), as non-indexed geometry for merging
function rod(a, b, r, n = 5, r2 = r) {
  const d = new V().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(r2, r, L, n, 1, true);
  g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
  g.deleteAttribute('uv'); return g.toNonIndexed();
}
const ring = (R, r, x, seg = 128, sides = 8) => { const g = new THREE.TorusGeometry(R, r, sides, seg); g.rotateY(Math.PI / 2); g.translate(x, 0, 0); g.deleteAttribute('uv'); return g.toNonIndexed(); };

export function londonEye({ B }) {
  const b = new B(), R = 60, hubY = 68, N = 32, Rp = R + 3.3;
  const steel = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.32, metalness: 0.35, emissive: 0x8a1450, emissiveIntensity: 0 });
  const steel2 = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.4, metalness: 0.4, emissive: 0x1a3a9a, emissiveIntensity: 0 });
  const cable = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.35, metalness: 0.7 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xc6cbd0, roughness: 0.22, metalness: 0.9 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa9c8d8, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.38, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, emissive: 0x8a6a40, emissiveIntensity: 0 });
  const deck = new THREE.MeshStandardMaterial({ color: 0x8a8e92, roughness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6 });
  const wheel = new THREE.Group(); wheel.position.set(0, hubY, 0); b.g.add(wheel);
  // ---- rim: outer chord tube, two inner chord tubes, zigzag web, cross ties ----
  const xo = 0, xi = 2.7, Ri = R - 4.4, M = 192, P = (rr, x, a) => new V(x, Math.cos(a) * rr, Math.sin(a) * rr);
  const rimG = [ring(R, 0.62, xo, 192, 10), ring(Ri, 0.46, xi, 192, 8), ring(Ri, 0.46, -xi, 192, 8)], web = [];
  for (let i = 0; i < M; i++) { const a0 = i / M * Math.PI * 2, a1 = (i + 1) / M * Math.PI * 2, am = (a0 + a1) / 2;
    for (const s of [-1, 1]) { web.push(rod(P(R, xo, a0), P(Ri, s * xi, am), 0.13, 4)); web.push(rod(P(Ri, s * xi, am), P(R, xo, a1), 0.13, 4)); }
    if (i % 2 === 0) web.push(rod(P(Ri, -xi, a0), P(Ri, xi, a0), 0.15, 4)); }
  wheel.add(new THREE.Mesh(mergeGeometries(rimG), steel)); wheel.add(new THREE.Mesh(mergeGeometries(web), steel2));
  // ---- hub, flanges and the 64 spoke cables in two planes ----
  const hubG = [new THREE.CylinderGeometry(3.4, 3.4, 13, 24).rotateZ(Math.PI / 2).toNonIndexed()];
  for (const s of [-1, 1]) { hubG.push(new THREE.CylinderGeometry(5.2, 5.2, 0.9, 32).rotateZ(Math.PI / 2).translate(s * 6.5, 0, 0).toNonIndexed()); hubG.push(new THREE.CylinderGeometry(2.2, 3.4, 2.2, 20).rotateZ(Math.PI / 2 * s).translate(s * 7.9, 0, 0).toNonIndexed()); }
  for (const g of hubG) g.deleteAttribute('uv');
  wheel.add(new THREE.Mesh(mergeGeometries(hubG), silver));
  const sp = []; for (let i = 0; i < 64; i++) { const a = (i + 0.5) / 64 * Math.PI * 2, s = i % 2 ? 1 : -1; sp.push(rod(P(5, s * 6.5, a), P(Ri - 0.3, s * xi, a), 0.085, 4)); }
  wheel.add(new THREE.Mesh(mergeGeometries(sp), cable));
  // capsule mounting arms on the rim (they turn with the wheel; the capsules themselves stay level)
  const arms = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; for (const s of [-1, 1]) { arms.push(rod(P(R + 0.3, 0, a), P(Rp, s * 3.1, a), 0.22, 6)); arms.push(rod(P(Ri, s * xi, a), P(Rp, s * 3.1, a), 0.18, 6)); } }
  wheel.add(new THREE.Mesh(mergeGeometries(arms), steel));
  // ---- the A-frame, spindle and backstays (land side, +x) ----
  const ax = 15, top = new V(ax, hubY, 0), legs = [], fixed = [];
  for (const s of [-1, 1]) { const foot = new V(ax + 30, 0, s * 21); legs.push(rod(foot, top.clone().add(new V(0, 0, s * 1.2)), 1.75, 14, 1.15)); legs.push(new THREE.CylinderGeometry(3, 3.4, 1.6, 16).translate(foot.x, 0.8, foot.z).toNonIndexed());
    for (const f of [0.35, 0.62]) { const p = foot.clone().lerp(top, f); fixed.push(p); } }
  legs.push(rod(fixed[0], fixed[2], 0.7, 10)); legs.push(rod(fixed[1], fixed[3], 0.6, 10));
  legs.push(new THREE.CylinderGeometry(1.7, 1.7, ax + 9, 20).rotateZ(Math.PI / 2).translate((ax - 9) / 2 + 2, hubY, 0).toNonIndexed());   // spindle
  legs.push(new THREE.CylinderGeometry(3.2, 3.2, 4, 20).rotateZ(Math.PI / 2).translate(ax, hubY, 0).toNonIndexed());   // bearing housing
  for (const g of legs) g.deleteAttribute('uv');
  b.g.add(new THREE.Mesh(mergeGeometries(legs), steel));
  const stays = []; for (const z of [-7, -3.5, 0, 3.5, 7]) stays.push(rod(new V(ax + 1, hubY - 1, z * 0.2), new V(ax + 82, 0.5, z), 0.12, 4));
  for (const z of [-7, 7]) stays.push(new THREE.BoxGeometry(4, 1.6, 3).translate(ax + 82, 0.8, z).toNonIndexed()); for (const g of stays) g.deleteAttribute('uv');
  b.g.add(new THREE.Mesh(mergeGeometries(stays), cable));
  // ---- capsules: egg-shaped glass shells along the axle direction, silver ribs, end rings, a floor and bench ----
  const shell = new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => { const t = i / 16, x = -4 + t * 8; return new THREE.Vector2(Math.max(0.05, 2.05 * Math.pow(Math.sin(Math.PI * t), 0.62)), x); }), 28); shell.rotateZ(-Math.PI / 2);
  const fr = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, rr = 2.08 * Math.pow(Math.sin(Math.PI * t), 0.62); pts.push(new V(-4 + t * 8, Math.cos(a) * rr, Math.sin(a) * rr)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 4); g.deleteAttribute('uv'); fr.push(g.toNonIndexed()); }
  for (const s of [-1, 1]) fr.push(ring(1.95, 0.16, s * 3.1, 32, 6));
  { const g = new THREE.BoxGeometry(7, 0.14, 2.9).translate(0, -1.25, 0); g.deleteAttribute('uv'); fr.push(g.toNonIndexed()); const g2 = new THREE.BoxGeometry(2.6, 0.45, 0.9).translate(0, -0.95, 0); g2.deleteAttribute('uv'); fr.push(g2.toNonIndexed()); }
  const frame = mergeGeometries(fr);
  const podG = new THREE.InstancedMesh(shell, glass, N), podF = new THREE.InstancedMesh(frame, silver, N); podG.frustumCulled = podF.frustumCulled = false; podG.renderOrder = 2;
  const pods = new THREE.Group(); pods.add(podF); pods.add(podG); b.g.add(pods); b.g.userData.podGroup = pods;
  const _m = new THREE.Matrix4();
  const tick = () => { const th = wheel.rotation.x; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 + th; _m.makeTranslation(0, hubY + Math.cos(a) * Rp - 1.2, Math.sin(a) * Rp); podG.setMatrixAt(i, _m); podF.setMatrixAt(i, _m); } podG.instanceMatrix.needsUpdate = podF.instanceMatrix.needsUpdate = true; };
  tick();
  // ---- the boarding pier in the river, with railings and piles ----
  b.box(16, 1.6, 120, deck, 0, -0.6, 0); b.box(16.4, 0.3, 120.4, dark, 0, 1.0, 0, false);
  for (const s of [-1, 1]) { b.box(0.12, 1.1, 120, silver, s * 8, 1.3, 0, false); b.box(0.1, 0.1, 120, silver, s * 8, 2.35, 0, false); }
  for (let z = -56; z <= 56; z += 8) for (const s of [-1, 1]) b.cyl(0.6, 0.6, 5, dark, s * 6, -5, z, 8, false);
  b.box(10, 1.6, 12, deck, 11, -0.6, -40); b.box(10, 1.6, 12, deck, 11, -0.6, 40);   // gangways to the bank
  // boarding canopy
  b.box(12, 0.25, 34, new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, roughness: 0.1, transparent: true, opacity: 0.55 }), 0, 4.6, 0, false); for (const z of [-16, 0, 16]) for (const s of [-1, 1]) b.cyl(0.18, 0.18, 3.6, silver, s * 5.6, 1.0, z, 8, false);
  // collision: pier, rim segments, hub, A-frame legs
  b.solids.push([0, 0, 16, 120, -2, 1.0, 0]);
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; b.solids.push([0, Math.sin(a) * R, 6, 7, hubY + Math.cos(a) * R - 2.5, hubY + Math.cos(a) * R + 2.5, 0]); }
  b.solids.push([2, 0, 20, 10, hubY - 5, hubY + 5, 0]);
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const f = (k + 0.5) / 8, x = ax + 30 * (1 - f), y = hubY * f, z = s * 21 * (1 - f); b.solids.push([x, z, 3.4, 3.4, y - hubY / 16, y + hubY / 16, 0]); }
  // at night: the wheel washed in magenta and blue, capsules lit warm
  b.g.userData.wheel = wheel; b.g.userData.pods = []; b.g.userData.tick = tick; b.g.userData.winGlow = [steel, steel2, glass];
  return b;
}
