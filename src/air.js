// Airports at their real locations, each with a runway, terminal, tower and hangars, private jets and
// helicopters parked on the apron. Walk up and press F (CAR on touch) to steal one, then fly it.
// Jet: stick up/down pitches (pull back to climb), left/right banks; JUMP = more throttle, DODGE = less;
// FIRE launches missiles. Helicopter: stick moves, JUMP climbs, DODGE descends. F again to bail out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, clamp, damp, angDiff, freeTree } from './util.js';
import { Geo, CH } from './geo.js';
import { makeHeli } from './rig.js';
import { TYPES, makeFighter, makeStealth, makeProp, makeGunship } from './aircraft.js';
const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3(), _i = new THREE.Vector3(), _z = new THREE.Vector3();

const M = 111320;
// [name, lat, lon, runway heading in degrees]
export const AIRPORTS = [
  ['London Heathrow', 51.4700, -0.4543, 90], ['Paris Charles de Gaulle', 49.0097, 2.5479, 85], ['New York JFK', 40.6413, -73.7781, 130], ['Tokyo Haneda', 35.5494, 139.7798, 160],
  ['Dubai International', 25.2532, 55.3657, 120], ['Sydney Kingsford Smith', -33.9399, 151.1753, 160], ['Mumbai Chhatrapati Shivaji', 19.0896, 72.8656, 90], ['Lagos Murtala Muhammed', 6.5774, 3.3212, 180],
  ['Los Angeles LAX', 33.9416, -118.4085, 90], ['Singapore Changi', 1.3644, 103.9915, 20], ['Hong Kong', 22.3080, 113.9185, 70], ['Frankfurt', 50.0379, 8.5622, 70], ['Amsterdam Schiphol', 52.3105, 4.7683, 0],
  ['Madrid Barajas', 40.4983, -3.5676, 140], ['Rome Fiumicino', 41.8003, 12.2389, 160], ['Istanbul', 41.2753, 28.7519, 170], ['Cairo', 30.1219, 31.4056, 50], ['Johannesburg O. R. Tambo', -26.1367, 28.2411, 30],
  ['Nairobi Jomo Kenyatta', -1.3192, 36.9278, 60], ['São Paulo Guarulhos', -23.4356, -46.4731, 90], ['Rio de Janeiro Galeão', -22.8090, -43.2506, 100], ['Mexico City', 19.4361, -99.0719, 50],
  ['Toronto Pearson', 43.6777, -79.6248, 60], ['Chicago O’Hare', 41.9742, -87.9073, 90], ['San Francisco', 37.6213, -122.3790, 120], ['Beijing Capital', 40.0799, 116.6031, 180], ['Shanghai Pudong', 31.1443, 121.8083, 170],
  ['Delhi Indira Gandhi', 28.5562, 77.1000, 100], ['Bangkok Suvarnabhumi', 13.6900, 100.7501, 10], ['Seoul Incheon', 37.4602, 126.4407, 150], ['Moscow Sheremetyevo', 55.9726, 37.4146, 70],
  ['Buenos Aires Ezeiza', -34.8222, -58.5358, 110], ['Cape Town', -33.9715, 18.6021, 10], ['Accra Kotoka', 5.6052, -0.1668, 30], ['Abuja Nnamdi Azikiwe', 9.0068, 7.2632, 40], ['Miami', 25.7959, -80.2870, 90],
  ['Washington Dulles', 38.9531, -77.4565, 10], ['Berlin Brandenburg', 52.3667, 13.5033, 70], ['Athens', 37.9364, 23.9445, 30], ['Kuala Lumpur', 2.7456, 101.7099, 140],
];
// flatten the ground under every airport (a 1.8 km pad at the local ground height)
for (const a of AIRPORTS) Geo.features.push({ lat: a[1], lon: a[2], r: 1900, pad: 'auto' });

let mats = null;
function MATS() {
  if (mats) return mats;
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#2c2e31'; x.fillRect(0, 0, 64, 512); x.fillStyle = '#e8e8e0';
  for (let y = 0; y < 512; y += 64) x.fillRect(30, y, 4, 34); x.fillRect(2, 0, 3, 512); x.fillRect(59, 0, 3, 512);
  const rw = new THREE.CanvasTexture(c); rw.wrapS = rw.wrapT = THREE.RepeatWrapping; rw.repeat.set(1, 12); rw.anisotropy = 8;
  const S = (col, r = 0.6, m = 0.2) => new THREE.MeshStandardMaterial({ color: col, roughness: r, metalness: m });
  mats = { runway: new THREE.MeshStandardMaterial({ map: rw, roughness: 0.85 }), apron: S(0x8a8c88, 0.9, 0), glass: new THREE.MeshPhysicalMaterial({ color: 0x6a8aa0, roughness: 0.06, metalness: 0.6, clearcoat: 1 }),
    white: S(0xeeeeea, 0.45, 0.1), grey: S(0x9ea2a6, 0.5, 0.4), dark: S(0x24282c, 0.5, 0.4), jet: new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.25, metalness: 0.3, clearcoat: 1 }),
    trim: S(0x1a3a6a, 0.4, 0.3), window: S(0x0c1014, 0.1, 0.6), grass: S(0x5a7a3a, 1, 0) };
  return mats;
}
// a business jet: lathed fuselage, swept wings, T-tail, two rear engines
export function makeJet(trim = 0x1a3a6a) {
  const m = MATS(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const pts = [[0.01, -8], [0.6, -7.4], [1.0, -5.5], [1.15, -2], [1.15, 3], [1.0, 5.2], [0.6, 6.6], [0.01, 7.3]].map(([r, z]) => new THREE.Vector2(r, z));
  const fus = new THREE.LatheGeometry(pts, 20); fus.rotateX(Math.PI / 2); const f = new THREE.Mesh(fus, m.jet); f.castShadow = true; body.add(f);
  const trimM = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.4, metalness: 0.3 });
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.17, 9, 20, 1, true).rotateX(Math.PI / 2), trimM); stripe.scale.set(1, 0.18, 1); stripe.position.set(0, -0.35, 0); body.add(stripe);
  const wing = new THREE.Shape(); wing.moveTo(0, 1.6); wing.lineTo(7.8, -1.4); wing.lineTo(8.1, -2.3); wing.lineTo(0, -1.4); wing.closePath();
  for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(wing, { depth: 0.22, bevelEnabled: false }); g.rotateX(Math.PI / 2); if (s < 0) g.scale(-1, 1, 1); const w = new THREE.Mesh(g, m.jet); w.position.set(0, -0.55, 0.4); w.castShadow = true; body.add(w);
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.6, 14).rotateX(Math.PI / 2), m.grey); eng.position.set(s * 1.55, 0.45, -4.6); body.add(eng); }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(2.2, 0); fin.lineTo(3.2, 2.6); fin.lineTo(2.2, 2.6); fin.closePath();
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.18, bevelEnabled: false }); fg.rotateY(-Math.PI / 2); const fm = new THREE.Mesh(fg, trimM); fm.position.set(0.09, 0.9, -7.8); body.add(fm);
  const hs = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.1), m.jet); hs.position.set(0, 3.45, -7.0); body.add(hs);
  const win = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.45, 1.1).rotateX(1.25), m.window); win.position.set(0, 0.35, 5.6); body.add(win);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), m.window); w.position.set(s * 1.14, 0.3, 3.4 - i * 1.0); w.rotation.y = s * Math.PI / 2; body.add(w); }
  for (const [x, z] of [[0, 4.6], [-1.6, -0.2], [1.6, -0.2]]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10).rotateZ(Math.PI / 2), m.dark); g.position.set(x, -1.5, z); body.add(g); const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), m.grey); st.position.set(x, -1.15, z); body.add(st); }
  root.userData = { body, kind: 'jet' }; return root;
}
function makeCivHeli(col) {
  const h = makeHeli(); const paint = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, metalness: 0.4, clearcoat: 1 });
  h.root.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x151a22) o.material = paint; }); h.beam.visible = false; h.root.userData = { kind: 'heli', rotor: h.rotor }; return h.root;
}

export class Air {
  constructor() { this.live = new Map(); this.t = 0; this.craft = []; this.jets = []; this.missileT = 0; this.pads = []; this.lightMats = []; this.foes = []; this.missiles = []; this.foeT = 4; }
  local(a) { const cosB = Geo.cosB; return { x: a[2] * M * cosB - Geo.ox * CH, z: -a[1] * M - Geo.oz * CH }; }
  build(a) {
    const m = MATS(), { x, z } = this.local(a), g0 = Geo.height(x, z), hd = a[3] * Math.PI / 180, grp = new THREE.Group(), parts = new Map(), solids = [];
    const put = (geo, mat, lx, ly, lz, solid = false) => { geo.translate(lx, ly, lz); if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
      if (solid) { geo.computeBoundingBox(); const b = geo.boundingBox, c = Math.cos(hd), s = Math.sin(hd), cs = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]);
        solids.push({ minx: Math.min(...cs.map(q => q[0])), maxx: Math.max(...cs.map(q => q[0])), minz: Math.min(...cs.map(q => q[1])), maxz: Math.max(...cs.map(q => q[1])), miny: g0 + b.min.y, maxy: g0 + b.max.y, rings: [new Float32Array(cs.flat())], solid: true, until: 1e12, airport: a[0] }); } };
    const box = (w, h, d, mat, lx, ly, lz, solid) => put(new THREE.BoxGeometry(w, h, d), mat, lx, ly + h / 2, lz, solid);
    // runway along local z, a parallel taxiway, the apron, terminal, tower, hangars
    const rw = new THREE.PlaneGeometry(45, 3000); rw.rotateX(-Math.PI / 2); put(rw, m.runway, 0, 0.06, 0);
    box(23, 0.1, 2600, m.apron, -90, 0, 0); box(260, 0.12, 420, m.apron, -260, 0, 0); box(560, 0.05, 3200, m.grass, -150, -0.02, 0);
    for (const zz of [-1100, 0, 1100]) box(70, 0.11, 18, m.apron, -45, 0, zz);
    box(70, 18, 380, m.glass, -430, 0, 0, true); box(74, 1.2, 384, m.white, -430, 18, 0); for (let i = 0; i < 6; i++) box(30, 6, 4, m.grey, -385, 4, -150 + i * 60, false);
    box(9, 52, 9, m.white, -380, 0, 260, true); box(16, 6, 16, m.glass, -380, 52, 260, true); box(17, 1, 17, m.dark, -380, 58, 260);
    for (const zz of [-260, -180]) { const hg = new THREE.CylinderGeometry(24, 24, 60, 20, 1, false, -Math.PI / 2, Math.PI); hg.rotateX(Math.PI / 2); hg.scale(1, 0.75, 1); put(hg, m.grey, -330, 0, zz); solids.push(...[]); }
    // runway edge lights (white), threshold bars (green/red) and blue taxiway lights: they glow at dusk and at night
    { const lg = new THREE.SphereGeometry(0.45, 8, 6), pts = [], add = (lx, lz, col) => pts.push([lx, lz, col]);
      for (let zz = -1480; zz <= 1480; zz += 60) { add(-24, zz, 0xfff4dc); add(24, zz, 0xfff4dc); add(-80, zz, 0x3a7aff); }
      for (let xx = -20; xx <= 20; xx += 5) { add(xx, -1505, 0x30ff60); add(xx, 1505, 0xff3030); }
      for (let i = 1; i <= 8; i++) add(0, -1500 - i * 40, 0xffffff);
      const im = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ toneMapped: false }), pts.length), M4 = new THREE.Matrix4(), C = new THREE.Color();
      pts.forEach(([lx, lz, col], i) => { M4.makeTranslation(lx, 0.5, lz); im.setMatrixAt(i, M4); im.setColorAt(i, C.set(col)); }); im.frustumCulled = false; grp.add(im); this.lightMats.push(im.material); }
    for (const [mat, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.receiveShadow = true; mesh.castShadow = mat !== m.runway && mat !== m.apron && mat !== m.grass; grp.add(mesh); }
    grp.position.set(x, g0, z); grp.rotation.y = hd; G.scene.add(grp); for (const s of solids) G.world.dyn.push(s);
    // aircraft parked on the apron, nose toward the runway
    const craft = [], toW = (lx, lz) => [x + lx * Math.cos(hd) + lz * Math.sin(hd), z - lx * Math.sin(hd) + lz * Math.cos(hd)];
    const trims = [0x1a3a6a, 0x6a1a1a, 0x1a1a1a, 0x8a6a1a];
    for (let i = 0; i < 4; i++) { const [wx, wz] = toW(-230, -150 + i * 50); const k = ['jet', 'prop', 'jet', 'prop'][i]; craft.push(this.spawn(k, wx, wz, hd + Math.PI / 2, g0, k === 'prop' ? [0xc02020, 0x1a4a9a][i >> 1] : trims[i])); }
    for (let i = 0; i < 2; i++) { const [wx, wz] = toW(-250, 120 + i * 40); craft.push(this.spawn('heli', wx, wz, hd + Math.PI / 2, g0, [0xd8301e, 0x2a6ab8][i])); }
    return { a, grp, solids, craft };
  }
  // the closest airport to a point, anywhere on Earth
  nearestAirport(x, z) { let best = null; for (const a of AIRPORTS) { const l = this.local(a), d = Math.hypot(l.x - x, l.z - z); if (!best || d < best.d) best = { a, x: l.x, z: l.z, d, name: a[0] }; } return best; }
  // travel straight to the apron, beside the parked jets, facing them
  goto(a) { const l = this.local(a), hd = a[3] * Math.PI / 180, lx = -200, lz = -75, wx = l.x + lx * Math.cos(hd) + lz * Math.sin(hd), wz = l.z - lx * Math.sin(hd) + lz * Math.cos(hd);
    G.travel(Geo.toLat(wz), Geo.toLon(wx), () => { this.t = 0; this.update(0); G.player.camYaw = hd + Math.PI / 2; G.player.camPitch = 0.1; G.ui.toast(a[0], 'Walk up to a jet or helicopter and press F (FLY on touch)'); }); }
  // a helipad with a helicopter in every neighbourhood, so there is always something to fly nearby
  helipad(min = 35, max = 220) {
    const p = G.player.pos; let spot = null;
    for (let r = min; r < max && !spot; r += 12) for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + r, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, h = Geo.height(x, z); if (h < 1 || this.reservedAt(x, z)) continue;
      let hit = false; G.world.forBoxes(x - 11, z - 11, x + 11, z + 11, b => { if (b.maxy > h + 0.6) hit = true; }); if (hit) continue; if (Math.abs(Geo.height(x + 6, z) - h) > 1.2 || Math.abs(Geo.height(x, z + 6) - h) > 1.2) continue; spot = { x, z, h }; break; }
    if (!spot) return null;
    const grp = new THREE.Group(), c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#3a3d40'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#f2c230'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
    g.fillStyle = '#f4f4f0'; g.fillRect(84, 66, 22, 124); g.fillRect(150, 66, 22, 124); g.fillRect(84, 117, 88, 22);
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; const pad = new THREE.Mesh(new THREE.CircleGeometry(9, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4 }));
    pad.position.y = 0.08; pad.receiveShadow = true; grp.add(pad);
    const lm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40ff70, toneMapped: false }), 12), M4 = new THREE.Matrix4();
    for (let i = 0; i < 12; i++) { M4.makeTranslation(Math.sin(i / 12 * 6.283) * 9.4, 0.2, Math.cos(i / 12 * 6.283) * 9.4); lm.setMatrixAt(i, M4); } grp.add(lm); this.lightMats.push(lm.material);
    grp.position.set(spot.x, spot.h, spot.z); G.scene.add(grp);
    const cols = [0xd8301e, 0x2a6ab8, 0x1a1a1a, 0xf0f0f0, 0x2a8a4a], heli = this.spawn('heli', spot.x, spot.z, Math.random() * 6.28, spot.h, cols[Math.random() * cols.length | 0]);
    const P = { x: spot.x, z: spot.z, grp, craft: heli, lm: lm.material }; this.pads.push(P); return P;
  }
  dropPad(P) { G.scene.remove(P.grp); freeTree(P.grp); if (P.craft && P.craft !== G.player.craft && !P.craft.dead) { G.scene.remove(P.craft.root); freeTree(P.craft.root); P.craft.dead = true; this.craft = this.craft.filter(c => c !== P.craft); } this.lightMats = this.lightMats.filter(m => m !== P.lm); }
  clearPads() { for (const P of this.pads) this.dropPad(P); this.pads.length = 0; }
  padMarkers() { return this.pads.filter(P => P.craft && !P.craft.dead && P.craft.parked !== false && !P.craft.flown).map(P => ({ x: P.craft.pos.x, z: P.craft.pos.z })); }
  spawn(kind, x, z, yaw, g0, col) {
    const root = kind === 'jet' ? makeJet(col) : kind === 'prop' ? makeProp(col) : kind === 'fighter' ? makeFighter(col === 1 ? 1 : 0) : kind === 'stealth' ? makeStealth() : kind === 'gunship' ? makeGunship() : makeCivHeli(col), T = TYPES[kind];
    root.position.set(x, g0 + (T.heli ? 1.5 : T.gear), z); root.rotation.order = 'YXZ'; root.rotation.y = yaw; G.scene.add(root);
    const c = { kind, T, root, pos: root.position, vel: new THREE.Vector3(), yaw, pitch: 0, roll: 0, speed: 0, thr: 0, hp: T.hp, fuel: 1, parked: true, dead: false };
    this.craft.push(c); return c;
  }
  // parked aircraft near the player (for stealing)
  nearest(p, r = 8) { let best = null, bd = r; for (const c of this.craft) { if (c.dead || c.flown === G.player) continue; const d = c.pos.distanceTo(p); if (d < bd) { bd = d; best = c; } } return best; }
  drop(B) { B.grp.traverse(o => { if (o.isInstancedMesh) this.lightMats = this.lightMats.filter(m => m !== o.material); }); G.scene.remove(B.grp); freeTree(B.grp); G.world.dyn = G.world.dyn.filter(d => d.airport !== B.a[0]); for (const c of B.craft) if (c !== G.player.craft) { G.scene.remove(c.root); freeTree(c.root); c.dead = true; } this.craft = this.craft.filter(c => !c.dead); }
  update(dt) {
    const p = G.player ? G.player.pos : null; if (!p) return;
    this.t -= dt;
    if (this.t <= 0) { this.t = 2;
      for (const [k, B] of this.live) { const l = this.local(B.a); if (Math.hypot(l.x - p.x, l.z - p.z) > 4000) { this.drop(B); this.live.delete(k); } }
      for (let i = this.pads.length - 1; i >= 0; i--) { const P = this.pads[i]; if (Math.hypot(P.x - p.x, P.z - p.z) > 2500) { this.dropPad(P); this.pads.splice(i, 1); } }
      if (G.player.mode === 'foot' && !this.pads.some(P => P.craft.parked && !P.craft.dead && Math.hypot(P.x - p.x, P.z - p.z) < 700)) { if (this.pads.length >= 3) { this.dropPad(this.pads[0]); this.pads.shift(); } const P = this.helipad(60, 260); if (P && !this.hinted) { this.hinted = true; G.ui.toast('Helicopter nearby', 'Yellow H on your radar · press F (FLY) to steal it · ✈ Airport on the map for jets'); } }
      { const n = G.sky ? G.sky.night : 0, k = 0.35 + n * 2.2; for (const m of this.lightMats) { if (!m.userData.base) m.userData.base = m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(k); } }
      for (const a of AIRPORTS) { if (this.live.has(a[0])) continue; const l = this.local(a); const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < 3000) { this.live.set(a[0], this.build(a)); if (d < 2600) G.ui.toast(a[0], 'Airport: steal a jet or a helicopter (F / CAR)'); } }
    }
    for (const c of this.craft) if (c.T.heli && c.root.userData.rotor) c.root.userData.rotor.rotation.y += dt * (c.flown ? 32 : 0);
    // abandoned in flight: it glides down and crashes
    for (const c of this.craft.slice()) if (c.loose && !c.dead) { c.vel.y -= 9.8 * dt; c.pos.addScaledVector(c.vel, dt); c.root.rotation.x += dt * 0.3; if (c.pos.y < G.world.groundAt(c.pos.x, c.pos.z) + 1 || G.world.insideAny(c.pos)) this.crash(c); }
    this.updateJets(dt); this.updateFoes(dt);
  }
  // ---------- flying ----------
  fly(c, dt, I) {
    const pl = G.player, T = c.T;
    if (c.dead) return;
    const g = G.world.groundAt(c.pos.x, c.pos.z);
    // turbo: afterburner while the tank lasts, refilling when you ease off
    const boostOn = I.down.sprint && c.fuel > 0.02 && !(T.heli && c.pos.y < g + 3); c.fuel = clamp(c.fuel + (boostOn ? -dt / (T.military ? 7 : 4) : dt / 12), 0, 1); c.boosting = boostOn;
    if (!T.heli) {
      // throttle, pitch, bank; speed buys lift; bank turns
      c.thr = clamp(c.thr + ((I.down.jump ? 1 : 0) - (I.down.dodge ? 1 : 0)) * 0.6 * dt + (c.thr < 0.55 && !I.down.dodge ? 0.25 * dt : 0), 0, 1);
      const pitchIn = -I.my, rollIn = I.mx, onGround = c.pos.y < g + T.gear + 0.15, thrust = T.thrust * c.thr * (boostOn ? T.boost : 1);
      c.speed += (thrust - T.drag * c.speed * c.speed - Math.sin(c.pitch) * 22 - (onGround && I.down.dodge ? 14 : 0)) * dt; c.speed = Math.max(0, c.speed);
      const lift = clamp((c.speed - T.stall) / (T.stall * 0.7), 0, 1);
      c.pitch = clamp(c.pitch + pitchIn * T.pitch * dt * (onGround ? (c.speed > T.stall + 4 ? 1 : 0) : 1), onGround ? 0 : -1.3, T.military ? 1.4 : 0.85);
      if (!onGround) { c.roll = clamp(c.roll + rollIn * T.roll * dt, -1.45, 1.45); if (Math.abs(rollIn) < 0.1) c.roll = damp(c.roll, 0, 1.6, dt); c.yaw -= Math.sin(c.roll) * T.turn * dt * clamp(c.speed / 60, 0.3, 1.5); }
      else { c.roll = damp(c.roll, 0, 6, dt); c.yaw -= rollIn * 0.8 * dt * clamp(c.speed / 20, 0, 1); }
      if (lift < 1 && !onGround) c.pitch = damp(c.pitch, -0.35, (1 - lift) * 1.2, dt);       // stall: the nose drops
      const f = _f.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
      c.vel.copy(f).multiplyScalar(c.speed); c.vel.y -= (1 - lift) * 9; c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < g + T.gear) { if (c.vel.y < -9 || Math.abs(c.roll) > 0.6) return this.crash(c); c.pos.y = g + T.gear; c.pitch = Math.max(c.pitch, 0); }
      c.root.rotation.set(-c.pitch, c.yaw, -c.roll);
      const U = c.root.userData;
      if (U.burners) for (const b of U.burners) { b.visible = c.thr > 0.25 || boostOn; const k = boostOn ? 1.6 + Math.random() * 0.4 : c.thr * (0.7 + Math.random() * 0.2); b.scale.set(boostOn ? 1.2 : 0.8, boostOn ? 1.2 : 0.8, k); }
      if (U.prop) { U.prop.rotation.z += dt * (8 + c.thr * 60); U.disc.material.opacity = 0.12 * c.thr; }
      if (c.kind === 'jet' && Math.random() < dt * 30 * c.thr) G.vfx.emit('glow', _v.set(-1.55, 0.45, -6).applyEuler(c.root.rotation).add(c.pos), { n: 1, speed: 0.2, life: 0.08, size: 0.6, color: 0xffa060 });
      if (boostOn && Math.random() < dt * 40) G.vfx.emit('glow', _v.set(0, 0, T.military ? -8.5 : -6).applyEuler(c.root.rotation).add(c.pos), { n: 1, speed: 0.3, life: 0.12, size: 1.4, color: 0xff9040 });
      if (c.speed > 60 && (Math.abs(c.roll) > 0.6 || c.pitch > 0.6) && Math.random() < dt * 12) G.vfx.emit('steam', _v.set(Math.sign(Math.random() - 0.5) * (T.military ? 6.3 : 8), -0.2, -2.5).applyEuler(c.root.rotation).add(c.pos), { n: 1, speed: 0, life: 0.5, size: 0.35 });
    } else {
      // helicopter: move where the stick points (relative to the camera), climb and descend on buttons
      const fx = -Math.sin(pl.camYaw), fz = -Math.cos(pl.camYaw), wx = fx * I.my + -fz * I.mx, wz = fz * I.my + fx * I.mx, top = 38 * (boostOn ? T.boost : 1);
      const vy = (I.down.jump ? 9 : 0) - (I.down.dodge ? 9 : 0);
      c.vel.x = damp(c.vel.x, wx * top, 1.2, dt); c.vel.z = damp(c.vel.z, wz * top, 1.2, dt); c.vel.y = damp(c.vel.y, vy, 2.5, dt);
      c.pos.addScaledVector(c.vel, dt); if (c.pos.y < g + 1.5) { if (c.vel.y < -12) return this.crash(c); c.pos.y = g + 1.5; c.vel.y = Math.max(0, c.vel.y); }
      const hs = Math.hypot(c.vel.x, c.vel.z); if (hs > 2) c.yaw += angDiff(c.yaw, Math.atan2(c.vel.x, c.vel.z)) * Math.min(1, 1.8 * dt);
      const lx = c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw), lz = c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw);
      c.pitch = damp(c.pitch, lz * 0.012, 4, dt); c.roll = damp(c.roll, -lx * 0.015, 4, dt); c.root.rotation.set(c.pitch, c.yaw, c.roll); c.speed = hs;
      if (c.pos.y < g + 12 && Math.random() < dt * 20) G.vfx.emit('dust', _v.set(c.pos.x + (Math.random() - 0.5) * 10, g + 0.3, c.pos.z + (Math.random() - 0.5) * 10), { n: 1, speed: 4, life: 1, size: 2 });
    }
    // damaged: trailing smoke, then fire
    if (c.hp < c.T.hp * 0.45 && Math.random() < dt * 14) G.vfx.emit(c.hp < c.T.hp * 0.2 ? 'fire' : 'smoke', _v.copy(c.pos), { n: 1, speed: 1, life: 1.6, size: 1.2 });
    // hitting a building ends the flight
    if (G.world.insideAny(c.pos)) return this.crash(c);
    this.weapons(c, dt, I);
    pl.pos.copy(c.pos); pl.vel.copy(c.vel);
  }
  // the nose direction (fixed wing) or the camera direction (helicopters aim where you look)
  forward(c, out) { if (c.T.heli) { G.camera.getWorldDirection(out); return out; } return out.set(0, 0, 1).applyEuler(c.root.rotation); }
  // what the missiles would lock on to: the enemy aircraft most nearly ahead
  lockTarget(c) {
    const f = this.forward(c, _g); let best = null, bd = 0.93;
    const cand = this.foes.filter(e => !e.dead); const h = G.wanted.heli; if (h && !h.down) cand.push(h);
    for (const e of cand) { _h.subVectors(e.pos, c.pos); const d = _h.length(); if (d > 2200 || d < 30) continue; const dot = _h.dot(f) / d; if (dot > bd) { bd = dot; best = e; } }
    return best;
  }
  weapons(c, dt, I) {
    const T = c.T, W = G.weapons; c.fireT = (c.fireT || 0) - dt; c.mslT = (c.mslT || 0) - dt; c.flareT = (c.flareT || 0) - dt;
    c.lock = T.missiles === 'homing' ? this.lockTarget(c) : null;
    const f = this.forward(c, _g);
    // cannon: hold FIRE
    if (T.cannon && I.down.attack && c.fireT <= 0) {
      c.fireT = 0.065; const side = (c.side = -(c.side || 1)), muzzle = _v.set(side * (T.heli ? 0 : 1.1), T.heli ? -1.1 : 0.2, T.heli ? 2.8 : 5.5).applyEuler(c.root.rotation).add(c.pos);
      // a little help: bullets bend toward an enemy close to the gunsight
      const dir = _h.copy(f); if (c.lock) { _i.subVectors(c.lock.pos, muzzle); const d = _i.length(); _i.addScaledVector(c.lock.vel || _z, d / 900).normalize(); if (_i.dot(f) > 0.985) dir.lerp(_i, 0.85).normalize(); }
      dir.x += (Math.random() - 0.5) * 0.008; dir.y += (Math.random() - 0.5) * 0.008; dir.normalize();
      let h = W.trace(muzzle, dir, 900); const foe = this.rayFoe(muzzle, dir, h.t); if (foe) { this.hitFoe(foe.e, 22); h = { type: 'air', t: foe.t, p: muzzle.clone().addScaledVector(dir, foe.t) }; G.vfx.emit('spark', h.p, { n: 10, speed: 10, life: 0.3, size: 0.15 }); G.ui.hitmarker(foe.e.dead, false); }
      else if (h.type !== 'none') W.impact({ id: 'cannon', dmg: 60, knock: 3 }, h, dir, muzzle, false);
      if (h.type === 'world' && Math.random() < 0.4) G.ents.blast(h.p, 2.5, 30, 4);
      G.vfx.tracer(muzzle, h.type === 'none' ? muzzle.clone().addScaledVector(dir, 600) : h.p, 0xffd27a, 0.09); G.vfx.emit('glow', muzzle, { n: 1, speed: 0, life: 0.05, size: 0.9, color: 0xffc060 });
      if (Math.random() < 0.5) G.audio.gun && G.audio.gun('rifle', c.pos); G.wanted.crime(0.02);
    }
    // missiles: FIRE on unarmed aircraft, Q / MSL on armed ones; homing when locked
    const msl = T.cannon ? I.hit.p1 : (I.hit.attack || I.hit.p1 || (I.down.attack && c.mslT <= -0.4));
    if (msl && c.mslT <= 0) { c.mslT = T.cannon ? 0.8 : 0.45; const s = (c.side = -(c.side || 1));
      const from = _v.set(s * (T.heli ? 1.9 : T.military ? 3.5 : 2.5), T.heli ? -0.6 : -0.6, T.heli ? 1.5 : 0).applyEuler(c.root.rotation).add(c.pos).clone();
      const m = W.rocketMesh(!T.military); if (T.military) m.scale.setScalar(2.2); m.position.copy(from); m.lookAt(_h.copy(from).add(f)); G.scene.add(m);
      W.projectiles.push({ w: { kind: 'rocket', speed: T.military ? 340 : 120, blast: T.military ? 10 : 8, dmg: T.military ? 220 : 150, id: 'airmissile' }, m, vel: f.clone().multiplyScalar(T.military ? 150 : 110).add(c.vel), life: 9, bounces: 0, age: 0.3, prev: from.clone(), homing: c.lock || null });
      G.audio.gun && G.audio.gun('rocket', c.pos); }
    // flares: R / FLARE throws every incoming missile off your tail
    if (I.hit.p2 && c.flareT <= 0) { c.flareT = 7; for (let k = 0; k < 8; k++) G.vfx.emit('glow', _v.copy(c.pos).add(_h.set((Math.random() - 0.5) * 3, -1, (Math.random() - 0.5) * 3)), { n: 1, speed: 6, life: 2.5, size: 1.2, color: 0xfff0b0, grav: 4 });
      let n = 0; for (const s of this.missiles) if (s.pos.distanceTo(c.pos) < 900) { s.decoy = c.pos.clone().addScaledVector(c.vel, -0.6); n++; } G.ui.toast('Flares', n ? `${n} missile${n > 1 ? 's' : ''} decoyed` : 'Countermeasures out'); G.audio.whoosh && G.audio.whoosh(); }
  }
  // the first enemy aircraft along a ray (sphere test), for cannon fire
  rayFoe(o, d, max) { let best = null; for (const e of this.foes) { if (e.dead) continue; _i.subVectors(e.pos, o); const t = _i.dot(d); if (t < 0 || t > max) continue; if (_i.lengthSq() - t * t < 7 * 7 && (!best || t < best.t)) best = { e, t }; } return best; }
  // anything that blows up near an enemy aircraft hurts it
  blast(p, w) { for (const e of this.foes) if (!e.dead && e.pos.distanceTo(p) < (w.blast || 6) + 8) this.hitFoe(e, (w.dmg || 100) * (w.enemy ? 0 : 1.1)); }
  proximity(p, r) { for (const e of this.foes) if (!e.dead && e.pos.distanceTo(p) < r) return e; return null; }
  hitFoe(e, d) {
    if (e.dead || !d) return; e.hp -= d; e.hitT = 0.2;
    if (e.hp <= 0) { e.dead = true; e.fall = e.vel ? e.vel.clone() : _f.set(0, 0, 0).clone(); G.fx.explosion(e.pos.clone(), 2); G.audio.boom && G.audio.boom(e.pos); G.ui.hitmarker(true, false); if (G.events) G.events.pay(e.kind === 'stealth' ? 2500 : 1500, e.kind === 'heli' ? 'Gunship downed' : 'Enemy fighter shot down'); if (G.stats) G.stats.defeated++; }
  }
  // the player's own aircraft taking fire: the airframe soaks it up, not you
  hitCraft(c, d) {
    if (c.dead) return; c.hp -= d; G.ui.hurt && G.ui.hurt(); G.shake = Math.max(G.shake || 0, Math.min(0.5, d * 0.01));
    if (c.hp <= 0) this.crash(c, true);
  }
  crash(c, shotDown) {
    if (c.dead) return; c.dead = true; G.fx.explosion(c.pos.clone(), 2); G.ents.blast(c.pos, 14, 120, 14); G.scene.remove(c.root); this.craft = this.craft.filter(q => q !== c);
    const pl = G.player; if (pl.craft === c) { const agl = c.pos.y - G.world.groundAt(c.pos.x, c.pos.z); pl.exitCraft(true); if (agl > 14) { pl.pos.y = Math.max(pl.pos.y, c.pos.y + 3); pl.vel.y = 9; pl.deployChute(0.5); G.ui.toast(shotDown ? 'Shot down!' : 'Crashed!', 'Ejected · parachute deploying'); } else { pl.iframes = 1.5; G.ui.toast('Crashed!', 'You crawl out of the wreck'); } }
  }
  // ---------- enemy aircraft: interceptors that hunt you while you fly ----------
  updateFoes(dt) {
    const pl = G.player, W = G.wanted, flying = pl.mode === 'air' && pl.craft, tgt = flying ? pl.craft : null;
    const agl = flying ? tgt.pos.y - G.world.groundAt(tgt.pos.x, tgt.pos.z) : 0, lvl = W ? W.level : 0;
    const want = flying && agl > 20 ? (lvl >= 5 ? 3 : lvl >= 3 ? 2 : lvl >= 1 ? 1 : 0) : 0;
    this.foeT -= dt;
    if (this.foes.filter(e => !e.dead && !e.leave).length < want && this.foeT <= 0) { this.foeT = 9 + Math.random() * 6; this.spawnFoe(tgt, lvl); }
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const e = this.foes[i]; e.hitT = Math.max(0, (e.hitT || 0) - dt);
      if (e.dead) { // tumbling wreck trailing fire and smoke, then a fireball on the ground
        e.fall.y -= 14 * dt; e.pos.addScaledVector(e.fall, dt); e.m.rotation.z += dt * 3; e.m.rotation.x += dt * 0.8; e.m.position.copy(e.pos);
        if (Math.random() < dt * 40) G.vfx.emit(Math.random() < 0.5 ? 'fire' : 'smoke', e.pos, { n: 1, speed: 1, life: 1.8, size: 2 });
        if (e.pos.y < G.world.groundAt(e.pos.x, e.pos.z) + 1 || G.world.insideAny(e.pos)) { G.fx.explosion(e.pos.clone(), 2.5); G.ents.blast(e.pos, 14, 100, 12); G.scene.remove(e.m); freeTree(e.m); this.foes.splice(i, 1); }
        continue; }
      if (!flying || want === 0) e.leave = true;
      // pursuit with lead; overshoot, extend away, then come round again
      const T = tgt ? tgt.pos : pl.pos, d = e.pos.distanceTo(T), lead = _v.copy(T); if (tgt) lead.addScaledVector(tgt.vel, clamp(d / 700, 0, 2));
      e.extendT = Math.max(0, (e.extendT || 0) - dt); if (d < 140 && !e.extendT) e.extendT = 3 + Math.random() * 2;
      const des = _h.subVectors(lead, e.pos); if (e.leave) des.set(Math.sin(e.yaw), 0.3, Math.cos(e.yaw)); else if (e.extendT) des.set(Math.sin(e.yaw), 0.15, Math.cos(e.yaw));
      const g = G.world.groundAt(e.pos.x, e.pos.z); if (e.pos.y < g + 80) des.y = Math.abs(des.length()) * 0.6;
      const dyaw = angDiff(e.yaw, Math.atan2(des.x, des.z)), dpitch = clamp(Math.atan2(des.y, Math.hypot(des.x, des.z)), -0.8, 0.8) - e.pitch, rate = e.turn * dt;
      const yr = clamp(dyaw, -rate, rate); e.yaw += yr; e.pitch += clamp(dpitch, -rate * 0.8, rate * 0.8); e.roll = damp(e.roll, clamp(-yr / dt * 0.9, -1.2, 1.2), 4, dt);
      e.speed = damp(e.speed, e.leave ? 200 : d > 900 ? e.top * 1.25 : e.top, 0.8, dt);
      const fw = _f.set(Math.sin(e.yaw) * Math.cos(e.pitch), Math.sin(e.pitch), Math.cos(e.yaw) * Math.cos(e.pitch)); e.vel.copy(fw).multiplyScalar(e.speed); e.pos.addScaledVector(e.vel, dt);
      e.m.position.copy(e.pos); e.m.rotation.set(-e.pitch, e.yaw, -e.roll); for (const b of e.m.userData.burners || []) { b.visible = true; b.scale.set(1, 1, 0.9 + Math.random() * 0.3); }
      if (e.hp < e.max * 0.4 && Math.random() < dt * 14) G.vfx.emit('smoke', e.pos, { n: 1, speed: 1, life: 1.4, size: 1.4 });
      if (G.world.insideAny(e.pos)) { this.hitFoe(e, 1e4); continue; }
      if (e.leave && d > 3000) { G.scene.remove(e.m); freeTree(e.m); this.foes.splice(i, 1); continue; }
      if (!tgt || e.leave || e.extendT) continue;
      const dot = _i.subVectors(T, e.pos).normalize().dot(fw);
      // guns: short bursts when the target is in front
      e.gunT -= dt; if (d < 700 && dot > 0.975 && e.gunT <= 0) { e.gunT = 0.09; e.burst = (e.burst || 0) + 1; if (e.burst > 14) { e.burst = 0; e.gunT = 1.4; }
        const hitP = clamp(0.4 * (1 - d / 750) * (tgt.boosting ? 0.5 : 1) * (dot - 0.975) / 0.025, 0, 0.4), hitIt = Math.random() < hitP;
        const end = _v.copy(T).add(hitIt ? _z : _g.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14)), mz = _h.copy(fw).multiplyScalar(6).add(e.pos);
        G.vfx.tracer(mz.clone(), end.clone(), 0xff8a5a, 0.09); if (hitIt) { pl.damage(5, e.pos); G.vfx.emit('spark', T, { n: 6, speed: 8, life: 0.3, size: 0.12 }); } if (Math.random() < 0.3) G.audio.gun && G.audio.gun('rifle', e.pos); }
      // missiles when locked
      e.mslT -= dt; if (d < 1500 && d > 200 && dot > 0.85 && e.mslT <= 0) { e.mslT = e.mslEvery + Math.random() * 3; this.fireMissile(e, tgt); }
    }
    this.updateMissiles(dt);
  }
  spawnFoe(tgt, lvl) {
    if (!tgt) return; const a = Math.random() * Math.PI * 2, kind = lvl >= 6 && Math.random() < 0.5 ? 'stealth' : 'fighter', m = kind === 'stealth' ? makeStealth() : makeFighter(1);
    const pos = tgt.pos.clone().add(_v.set(Math.sin(a) * 2400, 120 + Math.random() * 150, Math.cos(a) * 2400)); m.rotation.order = 'YXZ'; G.scene.add(m);
    const e = { kind, m, pos, vel: new THREE.Vector3(), yaw: Math.atan2(tgt.pos.x - pos.x, tgt.pos.z - pos.z), pitch: 0, roll: 0, speed: 150, top: lvl >= 5 ? 150 : 128, turn: lvl >= 5 ? 0.95 : 0.8, hp: kind === 'stealth' ? 260 : 200, max: kind === 'stealth' ? 260 : 200, gunT: 2, mslT: 6, mslEvery: lvl >= 5 ? 7 : 11 };
    this.foes.push(e); G.ui.toast(kind === 'stealth' ? 'Stealth fighter inbound!' : 'Enemy fighter inbound!', 'Shoot it down · flares (R) dodge missiles'); G.audio.siren && G.audio.siren(true);
  }
  fireMissile(e, tgt) {
    const fw = _f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), m = G.weapons.rocketMesh(false); m.scale.setScalar(2.2); const pos = e.pos.clone().addScaledVector(fw, 4).add(_v.set(0, -1.2, 0)); m.position.copy(pos); G.scene.add(m);
    this.missiles.push({ m, pos, vel: e.vel.clone(), tgt, life: 9, decoy: null }); this.warnT = 2.5; G.audio.ping && G.audio.ping(G.player.pos);
  }
  updateMissiles(dt) {
    this.warnT = Math.max(0, (this.warnT || 0) - dt);
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const s = this.missiles[i]; s.life -= dt; const aim = s.decoy || (s.tgt && !s.tgt.dead && G.player.craft === s.tgt ? s.tgt.pos : null);
      if (aim) { const want = _h.subVectors(aim, s.pos).normalize(), cur = _i.copy(s.vel).normalize(), ang = Math.acos(clamp(cur.dot(want), -1, 1)), turn = Math.min(1, 1.25 * dt / Math.max(ang, 1e-3)); cur.lerp(want, turn).normalize(); s.vel.copy(cur).multiplyScalar(Math.min(260, s.vel.length() + 120 * dt)); if (!s.decoy) this.warnT = Math.max(this.warnT, 0.3); }
      s.pos.addScaledVector(s.vel, dt); s.m.position.copy(s.pos); s.m.lookAt(_v.copy(s.pos).add(s.vel)); const fl = s.m.userData.flame; if (fl) fl.visible = true;
      if (Math.random() < 0.8) G.vfx.emit('smoke', s.pos, { n: 1, speed: 0.4, life: 2.4, size: 0.9, grow: 4 });
      const hitT = aim && !s.decoy && s.pos.distanceTo(aim) < 8, ground = s.pos.y < G.world.groundAt(s.pos.x, s.pos.z) + 0.5;
      if (hitT || ground || s.life <= 0 || (s.decoy && s.pos.distanceTo(s.decoy) < 10)) { G.fx.explosion(s.pos.clone(), 1.5); if (hitT) G.player.damage(70, s.pos); G.scene.remove(s.m); this.missiles.splice(i, 1); }
    }
  }
  clearFoes() { for (const e of this.foes) { G.scene.remove(e.m); freeTree(e.m); } for (const s of this.missiles) G.scene.remove(s.m); this.foes.length = 0; this.missiles.length = 0; }
  // six stars on foot or in a car: attack jets make strafing runs and fire missiles
  updateJets(dt) {
    const W = G.wanted, pl = G.player; if (!W || W.level < 6 || pl.mode === 'air') { for (const j of this.jets) { G.scene.remove(j.m); } this.jets.length = 0; return; }
    this.missileT -= dt; if (this.missileT <= 0 && this.jets.length < 2) { this.missileT = 22 + Math.random() * 10; const a = Math.random() * Math.PI * 2, m = makeFighter(1); G.scene.add(m);
      const from = pl.pos.clone().add(new THREE.Vector3(Math.sin(a) * 1400, 140, Math.cos(a) * 1400)); m.position.copy(from); const dir = pl.pos.clone().setY(pl.pos.y + 90).sub(from).normalize(); m.lookAt(from.clone().add(dir)); for (const b of m.userData.burners) b.visible = true; this.jets.push({ m, dir, fired: 0 }); G.ui.toast('Attack jets inbound!', 'Get under cover'); }
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i]; j.m.position.addScaledVector(j.dir, 130 * dt); const d = Math.hypot(j.m.position.x - pl.pos.x, j.m.position.z - pl.pos.z);
      if (d < 420 && j.fired < 4 && Math.random() < dt * 6) { j.fired++; G.weapons.enemyShot(j.m.position.clone(), pl.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14)), { kind: 'rocket', speed: 120, blast: 9, dmg: 70 }); }
      if (j.m.position.distanceTo(pl.pos) > 1700) { G.scene.remove(j.m); freeTree(j.m); this.jets.splice(i, 1); } }
  }
  // keep trees and houses off the runways and aprons
  reservedAt(x, z) { for (const a of AIRPORTS) { const l = this.local(a), dx = x - l.x, dz = z - l.z; if (Math.abs(dx) > 2000 || Math.abs(dz) > 2000) continue; const hd = a[3] * Math.PI / 180, c = Math.cos(hd), s = Math.sin(hd), lx = dx * c - dz * s, lz = dx * s + dz * c; if (lx > -500 && lx < 60 && Math.abs(lz) < 1620) return true; } return false; }
  // for the radar and the local map
  markers(x, z, r) { const out = []; for (const a of AIRPORTS) { const l = this.local(a); if (Math.abs(l.x - x) < r && Math.abs(l.z - z) < r) out.push({ x: l.x, z: l.z, name: a[0] }); } return out; }
}
