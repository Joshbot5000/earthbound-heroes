// Military bases out in open country: a fenced compound with watchtowers, barracks, a hangar, sandbag posts,
// parked armour and patrolling soldiers. Walk in uninvited and the base goes on alert; clear it for renown.
// Placement is deterministic on a 4 km world grid, so a base is always in the same place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, hash2, freeTree } from './util.js';
import { Geo, CH } from './geo.js';
import { City } from './city.js';
import { makeFighter } from './aircraft.js';

const CELL = 16000, CAMP = 9000, BH = 135, M = 111320, _v = new THREE.Vector3();
let mats = null;
function MATS() {
  if (mats) return mats;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = '#9aa0a4'; x.lineWidth = 2; for (let i = -64; i < 128; i += 10) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 64, 64); x.moveTo(i + 64, 0); x.lineTo(i, 64); x.stroke(); }
  const wire = new THREE.CanvasTexture(c); wire.wrapS = wire.wrapT = THREE.RepeatWrapping;
  const S = (col, r = 0.85, m = 0.1) => new THREE.MeshStandardMaterial({ color: col, roughness: r, metalness: m });
  mats = { olive: S(0x5a6340), concrete: S(0x9a9a94, 0.9), tin: S(0x7f8a7a, 0.5, 0.5), sand: S(0xb8a67e, 1), dark: S(0x2a2c28, 0.8), post: S(0x55595c, 0.5, 0.6), white: S(0xe8e8e0, 0.6),
    asphalt: S(0x3a3c3e, 0.9), glass: S(0x2a3a44, 0.15, 0.6), red: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }), yellow: S(0xe8c020, 0.6), wood: S(0x7a5a3a, 0.9),
    lampHead: new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false }), stripe: (() => { const c2 = document.createElement('canvas'); c2.width = 64; c2.height = 8; const y = c2.getContext('2d'); for (let i = 0; i < 8; i++) { y.fillStyle = i % 2 ? '#e8e8e0' : '#c81818'; y.fillRect(i * 8, 0, 8, 8); } const t = new THREE.CanvasTexture(c2); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); })(),
    fence: new THREE.MeshStandardMaterial({ map: wire, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6, color: 0xb8bcc0 }), wire };
  return mats;
}

export class Bases {
  constructor() { this.live = new Map(); this.t = 0; this.cleared = new Set(); try { this.cleared = new Set(JSON.parse(localStorage.getItem('eh.bases') || '[]')); } catch (e) { } this.near = null; }
  // the base (if any) in a 4 km world cell: lat/lon-anchored, so it does not move when the local origin does
  // cached per origin: placement checks are called for every generated tree
  site(i, j, camp) { const k = Geo.ox + ',' + Geo.oz + ':' + (camp ? 'c' : 'b') + i + ',' + j; if (!this._sc || this._sco !== Geo.ox + ',' + Geo.oz) { this._sc = new Map(); this._sco = Geo.ox + ',' + Geo.oz; } if (this._sc.has(k)) return this._sc.get(k); const r = this.site0(i, j, camp); this._sc.set(k, r); return r; }
  reservedAt(x, z) { for (const s of this.sitesNear(x, z, 800)) { if (s.camp ? Math.hypot(x - s.x, z - s.z) < 22 : Math.abs(x - s.x) < BH + 30 && Math.abs(z - s.z) < BH + 30) return true; if (!s.camp && Math.abs(x - s.x) < 22 && z > s.z + BH && z < s.z + BH + 700) return true; } return false; }
  site0(i, j, camp) {
    const cell = camp ? CAMP : CELL, h = hash2(i, j, camp ? 457 : 991); if (h > (camp ? 0.45 : 0.6)) return null;
    const lat = -(j + 0.2 + hash2(i, j, camp ? 23 : 17) * 0.6) * cell / M, lon = (i + 0.2 + hash2(i, j, camp ? 41 : 31) * 0.6) * cell / (M * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
    const x = lon * M * Geo.cosB - Geo.ox * CH, z = -lat * M - Geo.oz * CH;
    if (Math.abs(x) > 40000 || Math.abs(z) > 40000) return null;
    if (camp && G.air && G.air.markers(x, z, 2200).length) return null;
    if (!camp && G.air && G.air.markers(x, z, 2500).length) return null;
    if (City.active && City.inside(x, z, camp ? 2500 : 3500)) return null;
    const g = Geo.height(x, z); if (g < 2 || Geo.urban(x, z) > 0.02 || Geo.urban(x + 1500, z) > 0.05 || Geo.urban(x - 1500, z) > 0.05 || Geo.urban(x, z + 1500) > 0.05 || Geo.urban(x, z - 1500) > 0.05) return null;
    // flat enough for a compound
    for (const [dx, dz] of (camp ? [[30, 0], [-30, 0], [0, 30], [0, -30]] : [[BH, 0], [-BH, 0], [0, BH], [0, -BH], [BH, BH], [-BH, -BH]])) if (Math.abs(Geo.height(x + dx, z + dz) - g) > (camp ? 9 : 14)) return null;
    return { key: (camp ? 'c' : '') + i + ',' + j, x, z, g, camp };
  }
  // every base within r metres of (x, z)
  sitesNear(x, z, r) {
    const out = [], lat = Geo.toLat(z), lon = Geo.toLon(x);
    for (const camp of [false, true]) { const cell = camp ? CAMP : CELL, ci = Math.floor(lon * M * Math.max(0.2, Math.cos(lat * Math.PI / 180)) / cell), cj = Math.floor(-lat * M / cell), n = Math.ceil(r / cell) + 1;
      for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const s = this.site(i, j, camp); if (s && Math.hypot(s.x - x, s.z - z) < r) out.push(s); } }
    return out;
  }
  build(s) {
    if (s.camp) return this.buildCamp(s);
    const m = MATS(), g = new THREE.Group(), parts = new Map(), solids = [], H = BH;
    const put = (geo, mat, x, y, z, ry = 0, solid = true) => { geo.rotateY(ry); geo.translate(x, y, z); if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
      if (solid) { geo.computeBoundingBox(); const b = geo.boundingBox; solids.push({ minx: s.x + b.min.x, maxx: s.x + b.max.x, minz: s.z + b.min.z, maxz: s.z + b.max.z, miny: s.g + b.min.y, maxy: s.g + b.max.y, solid: true, until: 1e12, base: s.key }); } };
    const box = (w, h, d, mat, x, y, z, ry, solid) => put(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry, solid);
    const cyl = (r, h, mat, x, y, z, seg = 16, solid = true) => put(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y + h / 2, z, 0, solid);
    // the compound: concrete apron, inner roads, perimeter fence with posts, a gated checkpoint
    box(2 * H + 30, 0.3, 2 * H + 30, m.concrete, 0, -0.25, 0, 0, false);
    for (const [w, d, x, z] of [[2 * H - 20, 10, 0, H - 22], [2 * H - 20, 10, 0, -H + 22], [10, 2 * H - 20, H - 22, 0], [10, 2 * H - 20, -H + 22, 0], [10, 2 * H - 20, 0, 0]]) box(w, 0.12, d, m.asphalt, x, 0.05, z, 0, false);
    for (const [ax, az, bx, bz] of [[-H, -H, H, -H], [H, -H, H, H], [H, H, 14, H], [-14, H, -H, H], [-H, H, -H, -H]]) { const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
      const f = new THREE.PlaneGeometry(len, 3.4); f.rotateY(ry + Math.PI / 2); f.translate((ax + bx) / 2, 1.7, (az + bz) / 2); const uv = f.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * len / 2.5, uv.getY(k) * 1.3); parts.has(m.fence) || parts.set(m.fence, []); parts.get(m.fence).push(f.toNonIndexed());
      for (let k = 0; k <= len; k += 4) box(0.12, 3.9, 0.12, m.post, ax + (bx - ax) * k / len, 0, az + (bz - az) * k / len, 0, false);
      for (const yy of [3.6, 3.85]) box(Math.abs(bx - ax) + 0.1 || 0.05, 0.03, Math.abs(bz - az) + 0.1 || 0.05, m.post, (ax + bx) / 2, yy, (az + bz) / 2, 0, false);   // razor wire runs
      solids.push({ minx: s.x + Math.min(ax, bx) - 0.3, maxx: s.x + Math.max(ax, bx) + 0.3, minz: s.z + Math.min(az, bz) - 0.3, maxz: s.z + Math.max(az, bz) + 0.3, miny: s.g - 1, maxy: s.g + 3.4, solid: true, until: 1e12, base: s.key }); }
    box(3.4, 2.8, 3.4, m.white, 18, 0, H + 2); box(3.8, 0.3, 3.8, m.olive, 18, 2.8, H + 2, 0, false); for (const sd of [-1, 1]) box(1.2, 1.2, 1.2, m.white, sd * 14, 0, H + 1, 0, false);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(26, 0.22, 0.22), m.stripe); boom.position.set(0, 1.05, H + 1); g.add(boom);
    // eight watchtowers, each with a searchlight
    const lights = [];
    for (const [x, z] of [[-H + 4, -H + 4], [H - 4, -H + 4], [H - 4, H - 4], [-H + 4, H - 4], [0, -H + 4], [H - 4, 0], [-H + 4, 0], [-40, H - 4]]) {
      for (const [a, b] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) box(0.3, 10, 0.3, m.post, x + a, 0, z + b, 0, false);
      box(4.6, 0.3, 4.6, m.olive, x, 10, z); for (const [dx, dz, w2, d2] of [[0, -2.2, 4.6, 0.2], [0, 2.2, 4.6, 0.2], [-2.2, 0, 0.2, 4.6], [2.2, 0, 0.2, 4.6]]) box(w2, 1.1, d2, m.olive, x + dx, 10.3, z + dz, 0, false);
      box(4.8, 0.25, 4.8, m.tin, x, 12.9, z, 0, false); for (let k = 0; k < 4; k++) box(0.15, 2.6, 0.15, m.post, x + (k % 2 ? 2 : -2), 10.3, z + (k > 1 ? 2 : -2), 0, false);
      solids.push({ minx: s.x + x - 2, maxx: s.x + x + 2, minz: s.z + z - 2, maxz: s.z + z + 2, miny: s.g, maxy: s.g + 10.3, solid: true, until: 1e12, base: s.key });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(7, 70, 20, 1, true).translate(0, -35, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const lamp = new THREE.Group(); lamp.position.set(x, 12.4, z); lamp.add(beam); beam.position.z = 0; const head = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.7, 12).rotateX(Math.PI / 2), m.lampHead); lamp.add(head); g.add(lamp); lights.push({ lamp, beam, ph: Math.random() * 6 }); }
    // barracks: two rows of three long huts with curved tin roofs
    for (let i = 0; i < 6; i++) { const x = -H + 45 + (i % 2) * 36, z = -H + 50 + Math.floor(i / 2) * 26; box(30, 4.5, 11, m.olive, x, 0, z); const r = new THREE.CylinderGeometry(5.8, 5.8, 30, 14, 1, false, -Math.PI / 2, Math.PI); r.rotateZ(Math.PI / 2); r.scale(1, 0.36, 1); put(r, m.tin, x, 4.5, z, 0, false);
      for (let k = 0; k < 6; k++) box(1.4, 1.2, 0.1, m.dark, x - 12 + k * 4.8, 1.8, z + 5.55, 0, false); box(1.6, 2.4, 0.1, m.dark, x + 13.6, 0, z + 5.55, 0, false); }
    // command headquarters: concrete block, a comms mast and a radar dish that turns
    box(30, 10, 20, m.concrete, 40, 0, -H + 40); box(12, 5, 10, m.concrete, 40, 10, -H + 40); for (let k = 0; k < 7; k++) box(2.4, 1.4, 0.1, m.glass, 28 + k * 4, 5, -H + 50.05, 0, false);
    for (let k = 0; k < 6; k++) box(0.3, 4.4, 0.3, m.post, 44, 15 + k * 4.4, -H + 38, 0, false); box(0.8, 0.8, 0.8, m.red, 44, 41.4, -H + 38, 0, false);
    const radar = new THREE.Group(); radar.position.set(36, 15.5, -H + 42); const dish = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.32).rotateX(-Math.PI / 2 + 0.25), m.white); dish.position.y = 1.6; radar.add(dish, new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 1.6, 8).translate(0, 0.8, 0), m.post)); g.add(radar);
    // two hangars with curved roofs opening onto the central road
    for (const z of [-30, 30]) { const hg = new THREE.CylinderGeometry(15, 15, 34, 22, 1, true, -Math.PI / 2, Math.PI); hg.rotateZ(Math.PI / 2); hg.scale(1, 0.9, 1); put(hg, m.tin, 45, 0, z, 0, false); box(0.4, 13.5, 30, m.tin, 62, 0, z, 0, false);
      solids.push({ minx: s.x + 28, maxx: s.x + 62, minz: s.z + z - 15, maxz: s.z + z + 15, miny: s.g + 12.5, maxy: s.g + 14, solid: true, until: 1e12, base: s.key }); }
    // fuel depot, sandbag emplacements, crates, a helipad pair, the shooting range
    for (const x of [-H + 20, -H + 30, -H + 40]) cyl(4, 7, m.white, x, 0, H - 30); box(36, 0.6, 14, m.concrete, -H + 30, 0, H - 30, 0, false);
    for (const [x, z] of [[-24, H - 14], [24, H - 14], [0, -20], [-60, 10], [70, 70]]) for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 1.5; for (const yy of [0, 0.5, 1.0]) box(1.4, 0.5, 0.7, m.sand, x + Math.cos(a) * 3.2, yy, z + Math.sin(a) * 3.2, -a, false); }
    for (let i = 0; i < 14; i++) box(1.6, 1.6, 1.6, i % 3 ? m.olive : m.wood, 10 + (i % 5) * 1.8, Math.floor(i / 5) * 1.6, -H + 18, 0, false);
    for (const [x, z] of [[-20, 40], [-20, 80]]) { cyl(10, 0.2, m.concrete, x, 0.05, z, 32, false); const hm = new THREE.RingGeometry(6, 7, 32).rotateX(-Math.PI / 2); put(hm, m.yellow, x, 0.3, z, 0, false); box(1.2, 0.05, 7, m.white, x - 2.2, 0.3, z, 0, false); box(1.2, 0.05, 7, m.white, x + 2.2, 0.3, z, 0, false); box(3.2, 0.05, 1.2, m.white, x, 0.3, z, 0, false); }
    box(8, 3, 70, m.sand, H - 12, 0, 40, 0); const targets = []; for (let i = 0; i < 6; i++) { box(1.2, 1.8, 0.1, m.white, H - 18, 0.4, 14 + i * 10, 0, false); box(0.6, 0.6, 0.12, m.red, H - 18, 1.4, 14 + i * 10, 0, false); targets.push([s.x + H - 18, s.g + 1.4, s.z + 14 + i * 10]); }
    box(0.15, 14, 0.15, m.post, 0, 0, H - 10, 0, false);
    for (const [mat, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = mesh.receiveShadow = mat !== m.fence; g.add(mesh); }
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0, 8, 1), new THREE.MeshStandardMaterial({ color: 0x4a5a3a, side: THREE.DoubleSide })); flag.position.set(1.75, 13, H - 10); g.add(flag);
    g.position.set(s.x, s.g, s.z); G.scene.add(g); G.meshSolids && G.meshSolids.add(g); for (const b of solids) G.world.dyn.push(b);
    // the garrison: guards, tower lookouts, a squad on the range; armour and trucks in the motor pool; a patrol jeep
    const units = [], cars = [], range = [];
    if (!this.cleared.has(s.key)) {
      const post = (x, z) => { const n = G.ents.addNPC('cop', s.x + x, s.z + z, 'soldier'); n.state = 'idle'; n.base = s.key; n.home = { x: n.pos.x, z: n.pos.z }; units.push(n); return n; };
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; post(Math.cos(a) * 55, Math.sin(a) * 55); }
      post(-8, H + 6); post(8, H + 6); post(26, H - 6);
      for (let i = 0; i < 4; i++) { const n = post(H - 30, 14 + i * 12); n.yaw = Math.PI / 2; range.push(n); }
      for (const [x, z, t, ry] of [[-30, -H + 30, 'tank', 0], [-18, -H + 30, 'tank', 0], [-6, -H + 30, 'army_truck', 0], [6, -H + 30, 'army_truck', 0], [18, -H + 30, 'army_truck', 0], [-30, -H + 48, 'suv', 0], [-18, -H + 48, 'suv', 0], [48, 30, 'tank', Math.PI / 2]]) {
        const c = G.ents.addCar(t, 0x4a5532, false, { x: s.x + x, z: s.z + z, dir: 0 }); c.ai = 'none'; c.yaw = ry; c.occupied = false; c.base = s.key; c.hp = c.maxHp = t === 'tank' ? 700 : 400; c.parked = true; cars.push(c); }
      const j = G.ents.addCar('suv', 0x4a5532, false, { x: s.x - H + 22, z: s.z - H + 22, dir: 0 }); j.ai = 'patrol'; j.base = s.key; j.hp = 400; j.occupied = true; j.route = [[-H + 22, -H + 22], [H - 22, -H + 22], [H - 22, H - 22], [-H + 22, H - 22]].map(([x, z]) => ({ x: s.x + x, z: s.z + z })); j.leg = 1; cars.push(j);
    }
    // the flight line: a strip outside the gate with fighters, a stealth fighter in a hangar, gunships on the helipads
    const craft = [];
    if (G.air) { const strip = [], N = 26; for (let i = 0; i <= N; i++) { const zz = H + 8 + i * 25, gh = Geo.height(s.x, s.z + zz) - s.g + 0.08; strip.push(zz, gh); }
      const sg = new THREE.BufferGeometry(), pos = [], idx = []; for (let i = 0; i <= N; i++) { pos.push(-14, strip[i * 2 + 1], strip[i * 2], 14, strip[i * 2 + 1], strip[i * 2]); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals(); const sm = new THREE.Mesh(sg, m.concrete); sm.receiveShadow = true; g.add(sm);
      const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8e8e0 }), N); const M4 = new THREE.Matrix4(); for (let i = 0; i < N; i++) { M4.makeTranslation(0, strip[i * 2 + 1] + 0.05, strip[i * 2] + 12); dash.setMatrixAt(i, M4); } g.add(dash);
      for (const [x, z, k, col] of [[-6, H + 22, 'fighter', 0], [6, H + 40, 'fighter', 1], [45, 30, 'stealth', 0], [45, -30, 'fighter', 1]]) craft.push(G.air.spawn(k, s.x + x, s.z + z, k === 'stealth' || z < 0 ? Math.PI / 2 : 0, Geo.height(s.x + x, s.z + z), col));
      for (const [x, z] of [[-20, 40], [-20, 80]]) craft.push(G.air.spawn('gunship', s.x + x, s.z + z, Math.PI / 2, s.g + 0.2)); for (const c of craft) c.base = s.key; }
    const heli = craft.find(c => c.kind === 'gunship');
    return { s, g, solids, units, cars, craft, alerted: false, radar, lights, boom, flag, range, targets, heli: heli ? { c: heli, home: heli.pos.clone(), state: 'parked', t: 20 + Math.random() * 20 } : null, jetT: 25 + Math.random() * 30, jets: [] };
  }
  // life on the base: radar turning, searchlights sweeping at night, the range firing, a gunship flying circuits, jets taking off
  animate(B, dt) {
    const s = B.s, p = G.player.pos, near = Math.hypot(p.x - s.x, p.z - s.z) < 600, night = G.sky ? G.sky.night : 0;
    B.radar.rotation.y += dt * 1.2; if (B.flag) B.flag.rotation.y = Math.sin(G.time * 1.4) * 0.25;
    for (const L of B.lights) { L.beam.visible = night > 0.3; L.lamp.rotation.y = L.ph + Math.sin(G.time * 0.35 + L.ph) * 1.4; L.lamp.rotation.x = 0.45 + Math.sin(G.time * 0.5 + L.ph) * 0.15; }
    B.boom.rotation.z = B.alerted ? 0 : 0;
    if (!B.alerted && near) for (const n of B.range) { if (n.dead || Math.random() > dt * 3) continue; const t = B.targets[Math.random() * B.targets.length | 0], from = _v.copy(n.pos).setY(n.pos.y + 1.4); n.aimT = 0.6; n.yaw = Math.atan2(t[0] - from.x, t[2] - from.z);
      G.vfx.tracer(from.clone(), new THREE.Vector3(t[0], t[1] + (Math.random() - 0.5) * 0.4, t[2] + (Math.random() - 0.5) * 0.4), 0xffd080, 0.03); if (Math.random() < 0.4) G.audio.gun && G.audio.gun('rifle', from); }
    // a gunship lifts off, flies a circuit round the base and lands again
    const h = B.heli; if (h && !h.c.dead && !h.c.flown) { const c = h.c; h.t -= dt;
      if (h.state === 'parked' && h.t <= 0 && !B.alerted) { h.state = 'lift'; c.parked = false; }
      else if (h.state === 'lift') { c.pos.y += 6 * dt; if (c.pos.y > h.home.y + 60) { h.state = 'orbit'; h.a = Math.atan2(c.pos.x - s.x, c.pos.z - s.z); h.t = 40; } }
      else if (h.state === 'orbit') { h.a += dt * 0.12; const tx = s.x + Math.sin(h.a) * 260, tz = s.z + Math.cos(h.a) * 260; c.pos.x += (tx - c.pos.x) * Math.min(1, dt * 0.8); c.pos.z += (tz - c.pos.z) * Math.min(1, dt * 0.8); c.yaw = h.a + Math.PI / 2; c.root.rotation.set(0.15, c.yaw, -0.2); if (h.t <= 0) h.state = 'return'; }
      else if (h.state === 'return') { const dx = h.home.x - c.pos.x, dz = h.home.z - c.pos.z, d = Math.hypot(dx, dz); if (d > 2) { c.pos.x += dx / d * Math.min(d, 25 * dt); c.pos.z += dz / d * Math.min(d, 25 * dt); c.yaw = Math.atan2(dx, dz); c.root.rotation.set(0.12, c.yaw, 0); } else h.state = 'land'; }
      else if (h.state === 'land') { c.pos.y = Math.max(h.home.y, c.pos.y - 5 * dt); c.root.rotation.set(0, c.yaw, 0); if (c.pos.y <= h.home.y + 0.01) { h.state = 'parked'; c.parked = true; h.t = 50 + Math.random() * 40; } }
      if (c.root.userData.rotor) c.root.userData.rotor.rotation.y += dt * (h.state === 'parked' ? 0 : 30);
      if (h.state !== 'parked' && c.pos.y < h.home.y + 15 && Math.random() < dt * 20) G.vfx.emit('dust', _v.set(c.pos.x + (Math.random() - 0.5) * 10, h.home.y, c.pos.z + (Math.random() - 0.5) * 10), { n: 1, speed: 4, life: 1, size: 2 }); }
    // fighters take off from the strip every minute or so
    B.jetT -= dt; if (B.jetT <= 0 && near && G.air) { B.jetT = 60 + Math.random() * 40; const m2 = makeFighter(Math.random() < 0.5 ? 0 : 1); m2.rotation.order = 'YXZ'; m2.position.set(s.x, s.g + 1.8, s.z + BH + 30); G.scene.add(m2); for (const b of m2.userData.burners) b.visible = true; B.jets.push({ m: m2, v: 0, t: 0 }); }
    for (let i = B.jets.length - 1; i >= 0; i--) { const J = B.jets[i]; J.t += dt; J.v = Math.min(140, J.v + 22 * dt); const climb = J.v > 55 ? Math.min(0.35, (J.v - 55) * 0.01) : 0; J.m.rotation.set(-climb, 0, 0); J.m.position.z += J.v * Math.cos(climb) * dt; J.m.position.y += J.v * Math.sin(climb) * dt;
      for (const b of J.m.userData.burners) b.scale.set(1.2, 1.2, 1.5 + Math.random() * 0.5); if (J.t > 30) { G.scene.remove(J.m); freeTree(J.m); B.jets.splice(i, 1); } }
  }
  // a bandit camp: tents round a fire, crates, a pickup, five armed bandits
  buildCamp(s) {
    const m = MATS(), g = new THREE.Group(), parts = new Map(), put = (geo, mat, x, y, z, ry = 0) => { geo.rotateY(ry); geo.translate(x, y, z); if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
    const canvasM = mats.tent || (mats.tent = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1, side: THREE.DoubleSide })), wood = mats.wood || (mats.wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 }));
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, t = new THREE.ConeGeometry(2.8, 3, 4, 1, true); put(t, canvasM, Math.cos(a) * 9, 1.5, Math.sin(a) * 9, a); }
    for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(1.1, 1.1, 1.1), wood, -6 + (i % 3) * 1.2, 0.55 + (i > 2 ? 1.1 : 0), 6);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; put(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 6).rotateZ(Math.PI / 2), wood, Math.cos(a) * 0.6, 0.15, Math.sin(a) * 0.6, a); }
    for (const [mat, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); }
    g.position.set(s.x, s.g, s.z); G.scene.add(g); G.meshSolids && G.meshSolids.add(g);
    const units = [], cars = [];
    if (!this.cleared.has(s.key)) {
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, n = G.ents.addNPC('thug', s.x + Math.cos(a) * 4, s.z + Math.sin(a) * 4, i === 0); n.gun = true; G.weapons.armNPC(n); n.state = 'idle'; n.base = s.key; units.push(n); }
      const c = G.ents.addCar('suv', 0x5a4a3a, false, { x: s.x + 10, z: s.z - 8, dir: 0 }); c.ai = 'none'; c.occupied = false; c.base = s.key; c.touched = true; cars.push(c);
    }
    return { s, g, solids: [], units, cars, alerted: false, camp: true };
  }
  drop(B) {
    G.scene.remove(B.g); freeTree(B.g); G.world.dyn = G.world.dyn.filter(d => d.base !== B.s.key); for (const J of B.jets || []) { G.scene.remove(J.m); freeTree(J.m); }
    if (B.craft && G.air) for (const c of B.craft) if (c !== G.player.craft && !c.dead && !c.flown) { G.scene.remove(c.root); freeTree(c.root); c.dead = true; G.air.craft = G.air.craft.filter(q => q !== c); }
    for (const n of B.units) if (!n.dead) { const i = G.ents.npcs.indexOf(n); if (i >= 0) { G.ents.npcs.splice(i, 1); n.remove(); } }
    for (const c of B.cars) { const i = G.ents.cars.indexOf(c); if (i >= 0 && c !== G.player.car) { G.ents.cars.splice(i, 1); c.remove(); } }
  }
  update(dt) {
    if (!G.player) return; const p = G.player.pos; this.t -= dt;
    if (this.t <= 0) {
      this.t = 1.5; const near = this.sitesNear(p.x, p.z, 1300), keys = new Set(near.map(s => s.key));
      for (const [k, B] of this.live) if (!keys.has(k) || Math.hypot(B.s.x - p.x, B.s.z - p.z) > 1500) { this.drop(B); this.live.delete(k); }
      // flatten the land under each compound (and the flight line outside the gate) before it is built
      for (const s of near) { let ch = false; if (s.camp) ch = Geo.addPad(s.key, s.x - 32, s.z - 32, s.x + 32, s.z + 32, s.g, 40); else { ch = Geo.addPad(s.key, s.x - BH - 20, s.z - BH - 20, s.x + BH + 20, s.z + BH + 20, s.g, 70); ch = Geo.addPad(s.key + 'r', s.x - 34, s.z + BH, s.x + 34, s.z + BH + 720, s.g, 50) || ch; }
        if (ch) G.world.reground(s.x - BH - 100, s.z - BH - 100, s.x + BH + 100, s.z + BH + 800); }
      for (const s of near) if (!this.live.has(s.key) && Math.hypot(s.x - p.x, s.z - p.z) < 900) this.live.set(s.key, this.build(s));
      const closest = near.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (closest && closest.key !== this.near && !this.cleared.has(closest.key) && Math.hypot(closest.x - p.x, closest.z - p.z) < 500) { this.near = closest.key; G.ui.toast(closest.camp ? 'Bandit camp nearby' : 'Military base nearby', closest.camp ? 'Armed and hostile' : 'Restricted area · fighter jets on the flight line'); }
    }
    for (const B of this.live.values()) {
      if (B.camp) { if (Math.random() < dt * 20) G.vfx.emit('fire', _v.set(B.s.x, B.s.g + 0.4, B.s.z), { n: 1, speed: 0.6, life: 0.7, size: 0.9, spread: 0.6 }); if (Math.random() < dt * 4) G.vfx.emit('smoke', _v.set(B.s.x, B.s.g + 1.5, B.s.z), { n: 1, speed: 0.5, life: 3, size: 1.2 }); }
      const inside = B.camp ? Math.hypot(p.x - B.s.x, p.z - B.s.z) < 40 : Math.abs(p.x - B.s.x) < BH + 2 && Math.abs(p.z - B.s.z) < BH + 2;
      if (inside && !B.alerted && !this.cleared.has(B.s.key) && B.camp) { B.alerted = true; for (const n of B.units) n.alert = true; G.ui.toast('Bandit camp!', 'They have seen you'); }
      else if (inside && !B.alerted && !this.cleared.has(B.s.key)) { B.alerted = true; G.ui.toast('Intruder alert!', 'The base is on alert'); G.wanted.crime(7.5); G.audio.siren && G.audio.siren(true); for (const c of B.cars) if ((c.m.tank || c.ai === 'patrol') && !c.dead) { c.ai = 'cop'; c.occupied = true; } }
      if (B.alerted && !this.cleared.has(B.s.key) && B.units.every(n => n.dead)) { this.cleared.add(B.s.key); try { localStorage.setItem('eh.bases', JSON.stringify([...this.cleared])); } catch (e) { } if (G.events) G.events.pay(B.camp ? 2000 : 10000, B.camp ? 'Bandit camp cleared' : 'Military base neutralised'); if (G.stats) { G.stats.renown = (G.stats.renown || 0) + (B.camp ? 150 : 500); G.stats.crews++; } }
      if (!B.camp && B.radar) this.animate(B, dt);
    }
  }
  // stealing a jet from the base sets it off
  alarm(key) { const B = this.live.get(key); if (!B || B.alerted || this.cleared.has(key)) return; B.alerted = true; G.ui.toast('Intruder alert!', 'The base is scrambling'); G.audio.siren && G.audio.siren(true); for (const c of B.cars) if (c.m.tank && !c.dead) { c.ai = 'cop'; c.occupied = true; } }
  // for the radar and local map
  markers(x, z, r) { const out = []; for (const s of this.sitesNear(x, z, r)) out.push({ x: s.x, z: s.z, cleared: this.cleared.has(s.key), camp: s.camp }); return out; }
}
