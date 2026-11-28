// GPS: tap the map to set a destination; the route follows real streets (A* over the road graph) inside a real
// city, a straight line elsewhere. Drawn on the minimap and full-screen map, and as glowing chevrons on the road
// ahead of you, with a light pillar marking the destination.
import * as THREE from 'three';
import { G } from './util.js';
import { City } from './city.js';
import { Landmarks } from './landmarks.js';

export class Nav {
  constructor(scene) {
    this.target = null; this.route = null; this.t = 0; this.scene = scene;
    const g = new THREE.PlaneGeometry(2.4, 2.4); g.rotateX(-Math.PI / 2);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(12, 46); x.lineTo(32, 20); x.lineTo(52, 46); x.stroke();
    const tex = new THREE.CanvasTexture(c);
    this.chev = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, color: 0xffc83a, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -8 }), 60);
    this.chev.count = 0; this.chev.frustumCulled = false; this.chev.renderOrder = 4; scene.add(this.chev);
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 140, 16, 1, true).translate(0, 70, 0), new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.pillar.visible = false; scene.add(this.pillar); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion();
  }
  set(x, z, name) {
    this.target = { x, z, name: name || this.nameAt(x, z) }; this.route = null; this.t = 0; this.plan();
    G.ui.toast('Route set', `${this.target.name} · ${(this.distance() / 1000).toFixed(1)} km`);
  }
  clear() { this.target = null; this.route = null; this.chev.count = 0; this.pillar.visible = false; }
  nameAt(x, z) { return Landmarks.nearest(x, z, 120) || (City.active && City.inside(x, z) ? City.roadName(x, z) : '') || 'Destination'; }
  distance() { if (!this.route) return 0; let d = 0; const r = this.route; for (let i = 1; i < r.length; i++) d += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return d; }
  // shortest drivable path between the road nodes nearest the player and the destination
  plan() {
    const p = G.player.pos, t = this.target; if (!t) return;
    const C = City.active;
    if (!C || !City.inside(p.x, p.z) || !City.inside(t.x, t.z)) { this.route = [[p.x, p.z], [t.x, t.z]]; return; }
    const R = C.r, N = R.nodes;
    if (!R.nodeXZ) { R.nodeXZ = new Float32Array(N * 2).fill(NaN); for (let e = 0; e < R.E; e++) { const a = R.ps[e], b = R.ps[e + 1] - 1; R.nodeXZ[R.na[e] * 2] = R.v[a * 2]; R.nodeXZ[R.na[e] * 2 + 1] = R.v[a * 2 + 1]; R.nodeXZ[R.nb[e] * 2] = R.v[b * 2]; R.nodeXZ[R.nb[e] * 2 + 1] = R.v[b * 2 + 1]; } }
    const near = (x, z) => { let best = -1, bd = 1e18; for (let n = 0; n < N; n++) { if (!R.adj[n].length) continue; const d = (R.nodeXZ[n * 2] - x) ** 2 + (R.nodeXZ[n * 2 + 1] - z) ** 2; if (d < bd) { bd = d; best = n; } } return best; };
    const s = near(p.x, p.z), g = near(t.x, t.z); if (s < 0 || g < 0) { this.route = [[p.x, p.z], [t.x, t.z]]; return; }
    const gx = R.nodeXZ[g * 2], gz = R.nodeXZ[g * 2 + 1], dist = new Float64Array(N).fill(Infinity), via = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const heap = [[0, s]]; dist[s] = 0; const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const pi = (i - 1) >> 1; if (heap[pi][0] <= heap[i][0]) break; [heap[pi], heap[i]] = [heap[i], heap[pi]]; i = pi; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    let steps = 0;
    while (heap.length && steps++ < 400000) { const [, n] = pop(); if (done[n]) continue; done[n] = 1; if (n === g) break;
      for (const e of R.adj[n]) { const m = R.na[e] === n ? R.nb[e] : R.na[e]; if (done[m]) continue; const nd = dist[n] + R.len[e] * (R.cls[e] <= 3 ? 0.85 : 1); if (nd < dist[m]) { dist[m] = nd; via[m] = e; push(nd + Math.hypot(R.nodeXZ[m * 2] - gx, R.nodeXZ[m * 2 + 1] - gz), m); } } }
    if (via[g] < 0 && g !== s) { this.route = [[p.x, p.z], [t.x, t.z]]; return; }
    const pts = [[t.x, t.z]]; let n = g;
    while (n !== s) { const e = via[n]; const fwd = R.nb[e] === n, a = R.ps[e], b = R.ps[e + 1]; if (fwd) for (let k = b - 1; k >= a; k--) pts.push([R.v[k * 2], R.v[k * 2 + 1]]); else for (let k = a; k < b; k++) pts.push([R.v[k * 2], R.v[k * 2 + 1]]); n = fwd ? R.na[e] : R.nb[e]; }
    pts.push([p.x, p.z]); pts.reverse(); this.route = pts;
  }
  update(dt) {
    if (!this.target) return; const p = G.player.pos, t = this.target;
    if (Math.hypot(p.x - t.x, p.z - t.z) < 25) { G.ui.toast('You have arrived', t.name); G.audio.ping && G.audio.ping(p); this.clear(); return; }
    // re-plan when you wander off the line, and every few seconds
    this.t -= dt; if (this.t <= 0) { this.t = 3; const r = this.route; let off = 1e9; if (r) for (let i = 0; i < r.length; i++) off = Math.min(off, Math.hypot(r[i][0] - p.x, r[i][1] - p.z)); if (off > 35 || !r) this.plan(); }
    // chevrons on the ground along the next stretch of route, pointing the way
    const r = this.route; let n = 0; if (r) {
      let k = 0, bd = 1e18; for (let i = 0; i < r.length; i++) { const d = (r[i][0] - p.x) ** 2 + (r[i][1] - p.z) ** 2; if (d < bd) { bd = d; k = i; } }
      let acc = 0; const up = new THREE.Vector3(0, 1, 0), P3 = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
      for (let i = k; i < r.length - 1 && n < 60; i++) { const [x0, z0] = r[i], [x1, z1] = r[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) continue; const a = Math.atan2(x1 - x0, z1 - z0);
        for (let s2 = 6 - acc; s2 < L && n < 60; s2 += 6) { const x = x0 + (x1 - x0) * s2 / L, z = z0 + (z1 - z0) * s2 / L; this.Q.setFromAxisAngle(up, a + Math.PI); this.M.compose(P3.set(x, G.world.groundAt(x, z) + 0.12, z), this.Q, S1); this.chev.setMatrixAt(n++, this.M); }
        acc = (acc + L) % 6; }
    }
    this.chev.count = n; this.chev.instanceMatrix.needsUpdate = true; this.chev.material.opacity = 0.65 + Math.sin(G.time * 5) * 0.25;
    this.pillar.visible = true; this.pillar.position.set(t.x, G.world.groundAt(t.x, t.z), t.z);
  }
  // for the radar and the full-screen map
  draw(x, T, k, round) {
    if (!this.route) return; x.save(); x.strokeStyle = '#ffc83a'; x.lineWidth = round ? 5 : 6; x.lineCap = 'round'; x.lineJoin = 'round'; x.globalAlpha = 0.9; x.beginPath();
    this.route.forEach(([wx, wz], i) => { const [a, b] = T(wx, wz); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke();
    const [a, b] = T(this.target.x, this.target.z); x.fillStyle = '#ffc83a'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); x.stroke(); x.restore();
  }
}
