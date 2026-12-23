// A Gothic architecture kit: real tracery windows (painted per bay, glowing at night), stepped buttresses with
// pinnacles, flying buttresses, battlemented parapets, lead roofs with standing seams, polygonal apses and
// turrets. Landmarks are composed from these the way a mason would set them out: bay by bay.
import * as THREE from 'three';

let K0 = null; const cur = { roof: null, tint: null };
export function gothicKit(L) {
  if (K0) return K0;
  const { canvas } = L, glow = [];
  // a seeded random so a window's day and night paintings line up exactly
  const rng = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---------- painting ----------
  function ashlar(x, w, h, col, R, course = 8) {
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    for (let r = 0; r * course < h; r++) { const off = (r % 2) * 11;
      for (let k = -1; k * 22 < w + 22; k++) { const v = R() * 2 - 1; x.fillStyle = v > 0 ? `rgba(255,250,236,${v * 0.09})` : `rgba(40,32,20,${-v * 0.1})`; x.fillRect(k * 22 + off, r * course, 22, course); }
      x.fillStyle = 'rgba(70,58,40,0.2)'; x.fillRect(0, r * course, w, 1); for (let k = -1; k * 22 < w + 22; k++) x.fillRect(k * 22 + off, r * course, 1, course); }
  }
  const archP = (x, l, r, yb, ys, ya, close = true) => { const m = (l + r) / 2, k = (ys - ya) * 0.56; x.beginPath(); if (close) { x.moveTo(l, yb); x.lineTo(l, ys); } else x.moveTo(l, ys); x.quadraticCurveTo(l, ys - k, m, ya); x.quadraticCurveTo(r, ys - k, r, ys); if (close) { x.lineTo(r, yb); x.closePath(); } };
  function glass(x, l, r, yt, yb, lit, R, dark) {
    const g = x.createLinearGradient(0, yt, 0, yb);
    if (lit) { if (dark) { x.fillStyle = '#000'; x.fill(); return; } g.addColorStop(0, '#ffd59a'); g.addColorStop(1, '#e0904a'); }
    else if (dark) { g.addColorStop(0, '#2a2620'); g.addColorStop(1, '#14120e'); } else { g.addColorStop(0, '#2c3546'); g.addColorStop(1, '#151a24'); }
    x.fillStyle = g; x.fill(); x.save(); x.clip();
    if (!dark) { const cols = lit ? ['rgba(255,110,60,0.55)', 'rgba(110,130,255,0.5)', 'rgba(255,235,150,0.5)', 'rgba(210,50,60,0.5)'] : ['rgba(60,80,175,0.4)', 'rgba(160,40,50,0.35)', 'rgba(200,155,60,0.3)', 'rgba(40,115,90,0.3)', 'rgba(205,215,235,0.14)'];
      for (let i = 0; i < (r - l) * (yb - yt) / 14; i++) { x.fillStyle = cols[R() * cols.length | 0]; x.fillRect(l + R() * (r - l), yt + R() * (yb - yt), 1.5 + R() * 3, 2 + R() * 4); }
      x.fillStyle = 'rgba(8,8,12,0.45)'; for (let y = yt; y < yb; y += 5) x.fillRect(l, y, r - l, 1);
      if (!lit) { const s = x.createLinearGradient(l, yt, r, yb); s.addColorStop(0, 'rgba(205,220,240,0.2)'); s.addColorStop(0.45, 'rgba(205,220,240,0)'); s.addColorStop(0.8, 'rgba(205,220,240,0.08)'); x.fillStyle = s; x.fillRect(l, yt, r - l, yb - yt); } }
    else if (!lit) { x.fillStyle = 'rgba(120,110,90,0.25)'; for (let y = yt; y < yb; y += 5) x.fillRect(l, y, r - l, 2); }   // louvre boards
    x.restore();
  }
  // geometric tracery: the head splits into two sub-arches with a foiled circle above, recursively
  function head(x, l, r, ys, ya, n, mw) {
    if (n < 2) return; const m = (l + r) / 2, hw = (r - l) / 2, sa = ys - hw * 0.95;
    archP(x, l, m, 0, ys, sa, false); x.stroke(); archP(x, m, r, 0, ys, sa, false); x.stroke();
    const cy = (sa + ya) / 2 + (ys - ya) * 0.02, rad = Math.max(2, Math.min(hw * 0.62, (sa - ya) * 0.42));
    x.beginPath(); x.arc(m, cy, rad, 0, 7); x.stroke();
    const f = n >= 4 ? 6 : 4; x.lineWidth = Math.max(1, mw * 0.5); for (let k = 0; k < f; k++) { const a = k / f * Math.PI * 2 - Math.PI / 2; x.beginPath(); x.arc(m + Math.cos(a) * rad * 0.5, cy + Math.sin(a) * rad * 0.5, rad * 0.45, 0, 7); x.stroke(); } x.lineWidth = mw;
    head(x, l, m, ys, sa, n / 2, mw * 0.8); head(x, m, r, ys, sa, n / 2, mw * 0.8);
  }
  function win(x, o, lit, R) {
    const { l, r, yb, ys, ya } = o, n = o.lights || 2, W = r - l, sc = lit ? '#000' : o.stone, mw = Math.max(2, W * 0.045);
    if (!lit) { // the reveal: moulded orders stepping in, a hood mould, a sill
      for (let d = 10; d > 0; d -= 3.5) { archP(x, l - d, r + d, yb + 1, ys, ya - d * 1.05); x.fillStyle = `rgba(60,48,32,${0.1 + (10 - d) * 0.025})`; x.fill(); }
      archP(x, l - 12, r + 12, 0, ys, ya - 13, false); x.strokeStyle = 'rgba(255,248,230,0.5)'; x.lineWidth = 1.5; x.stroke(); archP(x, l - 11, r + 11, 0, ys + 1, ya - 11.5, false); x.strokeStyle = 'rgba(50,40,26,0.45)'; x.stroke();
      x.fillStyle = 'rgba(255,248,232,0.5)'; x.fillRect(l - 7, yb, W + 14, 2); x.fillStyle = 'rgba(40,32,20,0.4)'; x.fillRect(l - 7, yb + 2, W + 14, 2);
    }
    archP(x, l, r, yb, ys, ya); glass(x, l, r, ya, yb, lit, R, o.dark);
    x.fillStyle = sc; x.strokeStyle = sc; x.lineWidth = mw;
    x.save(); archP(x, l, r, yb, ys, ya); x.clip();
    const perp = o.perp, top = perp ? ya : ys;
    for (let i = 1; i < n; i++) { const mx = l + W * i / n; x.fillRect(mx - mw / 2, top, mw, yb - top); }
    if (perp) { for (const t of o.transoms || []) { const ty = ya + (yb - ya) * t; x.fillRect(l, ty - mw / 2, W, mw); for (let i = 0; i < n; i++) { const a = l + W * i / n, c = a + W / n; archP(x, a, c, 0, ty + (c - a) * 0.5, ty + mw, false); x.lineWidth = mw * 0.6; x.stroke(); } }
      for (let i = 0; i < n; i++) { const a = l + W * i / n, c = a + W / n; archP(x, a, c, 0, ys + (c - a) * 0.3, ys - (c - a) * 0.5, false); x.lineWidth = mw * 0.7; x.stroke(); } }
    else head(x, l, r, ys, ya, n, mw);
    x.restore();
    archP(x, l, r, yb, ys, ya); x.lineWidth = mw * 0.9; x.strokeStyle = sc; x.stroke();
  }
  const band = (x, w, y, lit) => { if (lit) return; x.fillStyle = 'rgba(255,248,232,0.55)'; x.fillRect(0, y, w, 2); x.fillStyle = 'rgba(40,30,18,0.4)'; x.fillRect(0, y + 2, w, 3); };
  // blind arcading / Perpendicular panelling carved into the wall face
  function panels(x, x0, x1, y0, y1, n, lit) { if (lit) return; const pw = (x1 - x0) / n; for (let i = 0; i < n; i++) { const a = x0 + i * pw + 1.5, c = a + pw - 3; archP(x, a, c, y1, y0 + pw * 0.6, y0, true); x.fillStyle = 'rgba(55,44,28,0.16)'; x.fill(); x.strokeStyle = 'rgba(55,44,28,0.35)'; x.lineWidth = 1; x.stroke(); } }

  const STONE = '#d3c8ac';
  const SPEC = {
    clere: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.22, r: w * 0.78, yb: h * 0.93, ys: h * 0.45, ya: h * 0.07, lights: 2, stone: STONE }, lit, R); band(x, w, h * 0.955, lit); }],
    aisle: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.23, r: w * 0.77, yb: h * 0.8, ys: h * 0.46, ya: h * 0.15, lights: 2, stone: STONE }, lit, R); band(x, w, h * 0.84, lit); panels(x, w * 0.1, w * 0.9, h * 0.865, h * 0.95, 4, lit); band(x, w, h * 0.95, lit); }],
    chapter: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.12, r: w * 0.88, yb: h * 0.84, ys: h * 0.42, ya: h * 0.05, lights: 4, stone: STONE }, lit, R); band(x, w, h * 0.88, lit); panels(x, w * 0.06, w * 0.94, h * 0.9, h * 0.985, 5, lit); }],
    belfry: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.2, r: w * 0.8, yb: h * 0.92, ys: h * 0.36, ya: h * 0.07, lights: 2, stone: STONE, perp: true, transoms: [0.55], dark: true }, lit, R); panels(x, 2, w * 0.15, h * 0.2, h * 0.9, 1, lit); panels(x, w * 0.85, w - 2, h * 0.2, h * 0.9, 1, lit); }],
    tower: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.2, r: w * 0.8, yb: h * 0.9, ys: h * 0.42, ya: h * 0.12, lights: 3, stone: STONE, perp: true, transoms: [0.6] }, lit, R); panels(x, 2, w * 0.14, h * 0.15, h * 0.92, 1, lit); panels(x, w * 0.86, w - 2, h * 0.15, h * 0.92, 1, lit); }],
    blind: [128, 64, (x, w, h, lit) => { if (lit) { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); return; } panels(x, w * 0.05, w * 0.95, h * 0.12, h * 0.9, 5, lit); band(x, w, h * 0.92, lit); }],
    lady: [128, 256, (x, w, h, lit, R) => { panels(x, 2, w - 2, h * 0.02, h * 0.12, 6, lit); win(x, { l: w * 0.1, r: w * 0.9, yb: h * 0.86, ys: h * 0.3, ya: h * 0.15, lights: 4, stone: STONE, perp: true, transoms: [0.5, 0.72] }, lit, R); panels(x, 2, w - 2, h * 0.89, h * 0.99, 6, lit); }],
    west: [256, 512, (x, w, h, lit, R) => { win(x, { l: w * 0.12, r: w * 0.88, yb: h * 0.97, ys: h * 0.42, ya: h * 0.03, lights: 7, stone: STONE, perp: true, transoms: [0.58, 0.77] }, lit, R); }],
    cloister: [128, 128, (x, w, h, lit, R) => { win(x, { l: w * 0.1, r: w * 0.9, yb: h * 0.86, ys: h * 0.46, ya: h * 0.1, lights: 4, stone: STONE, dark: true }, lit, R); band(x, w, h * 0.88, lit); }],
    // Barry and Pugin's Perpendicular: one storey of a bay, a two-light window under a flattened arch, carved panels
    perp: [128, 128, (x, w, h, lit, R) => { panels(x, 4, w - 4, h * 0.02, h * 0.17, 4, lit); win(x, { l: w * 0.2, r: w * 0.8, yb: h * 0.8, ys: h * 0.34, ya: h * 0.22, lights: 2, stone: STONE, perp: true, transoms: [0.5] }, lit, R);
      if (!lit) { for (let i = 0; i < 3; i++) { const cx = w * (0.28 + i * 0.22); x.fillStyle = 'rgba(60,46,28,0.28)'; x.beginPath(); x.moveTo(cx - 5, h * 0.85); x.lineTo(cx + 5, h * 0.85); x.lineTo(cx + 5, h * 0.9); x.lineTo(cx, h * 0.95); x.lineTo(cx - 5, h * 0.9); x.fill(); } } band(x, w, h * 0.965, lit); x.fillStyle = lit ? '#000' : 'rgba(60,46,28,0.3)'; if (!lit) { x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h); } }],
    perpTall: [128, 256, (x, w, h, lit, R) => { win(x, { l: w * 0.16, r: w * 0.84, yb: h * 0.92, ys: h * 0.26, ya: h * 0.12, lights: 3, stone: STONE, perp: true, transoms: [0.35, 0.65] }, lit, R); panels(x, 3, w - 3, h * 0.935, h * 0.995, 4, lit); }],
    lancets: [128, 128, (x, w, h, lit, R) => { for (let i = 0; i < 3; i++) { const a = w * (0.08 + i * 0.3); win(x, { l: a + 4, r: a + w * 0.26 - 4, yb: h * 0.9, ys: h * 0.42, ya: h * 0.1, lights: 1, stone: STONE }, lit, R); } }],
    portal: [128, 128, (x, w, h, lit) => {
      if (lit) { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); archP(x, w * 0.36, w * 0.64, h, h * 0.66, h * 0.5); x.fillStyle = '#5a3c20'; x.fill(); return; }
      for (let d = 30; d >= 0; d -= 5) { archP(x, w * 0.36 - d, w * 0.64 + d, h, h * 0.66, h * 0.5 - d * 1.1); x.fillStyle = d % 10 ? '#b5aa8e' : '#9d927a'; x.fill(); x.strokeStyle = 'rgba(40,30,18,0.4)'; x.lineWidth = 1; x.stroke(); }
      archP(x, w * 0.36, w * 0.64, h, h * 0.66, h * 0.5); x.fillStyle = '#3a2614'; x.fill(); x.fillStyle = 'rgba(0,0,0,0.4)'; for (let i = 0; i < 7; i++) x.fillRect(w * 0.37 + i * w * 0.04, h * 0.55, 1, h * 0.45);
      x.fillStyle = '#1a120a'; x.fillRect(w * 0.497, h * 0.6, 2, h * 0.4); x.fillStyle = '#c8a040'; x.fillRect(w * 0.47, h * 0.82, 3, 3); x.fillRect(w * 0.52, h * 0.82, 3, 3);
      for (let i = 0; i < 5; i++) { const cx = w * (0.2 + i * 0.15); archP(x, cx - 5, cx + 5, h * 0.4, h * 0.3, h * 0.24); x.fillStyle = 'rgba(50,40,26,0.35)'; x.fill(); } }],
  };
  const texCache = {};
  const STONE_C = new THREE.Color(0xd3c8ac);
  function bay(kind) {
    if (cur.tint) { const k = kind + ':' + cur.tint.getHexString(); if (texCache[k]) return texCache[k]; const base = bay0(kind), mm = base.clone(); const t = cur.tint;
      mm.color.setRGB(Math.min(1.6, t.r / STONE_C.r), Math.min(1.6, t.g / STONE_C.g), Math.min(1.6, t.b / STONE_C.b)); if (base.emissiveMap) glow.push(mm); return (texCache[k] = mm); }
    return bay0(kind);
  }
  function bay0(kind) {
    if (texCache[kind]) return texCache[kind];
    const [w, h, draw] = SPEC[kind], seed = kind.length * 7919 + kind.charCodeAt(0);
    const map = canvas(w, h, (x, w2, h2) => { const R = rng(seed); ashlar(x, w2, h2, STONE, R, h2 > 200 ? 8 : 6); draw(x, w2, h2, false, rng(seed + 1)); });
    let em = null; if (kind !== 'blind') em = canvas(w, h, (x, w2, h2) => { x.fillStyle = '#000'; x.fillRect(0, 0, w2, h2); draw(x, w2, h2, true, rng(seed + 1)); });
    if (kind !== 'perp') { map.wrapT = THREE.ClampToEdgeWrapping; if (em) em.wrapT = THREE.ClampToEdgeWrapping; }
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.86, emissiveMap: em, emissive: em ? 0xffc27a : 0x000000, emissiveIntensity: 0 });
    if (em) glow.push(m); return (texCache[kind] = m);
  }
  // a rose window: sixteen radiating lights, an inner ring of foiled petals and a central oculus
  function roseMat() {
    if (texCache.rose) return texCache.rose;
    const draw = (lit) => (x, w, h) => { const R = rng(77), c = w / 2; x.fillStyle = lit ? '#000' : STONE; x.fillRect(0, 0, w, h); x.translate(c, c);
      x.beginPath(); x.arc(0, 0, c * 0.96, 0, 7); x.fillStyle = lit ? '#000' : '#a89c80'; x.fill();
      x.beginPath(); x.arc(0, 0, c * 0.9, 0, 7); const g = x.createRadialGradient(0, 0, 0, 0, 0, c); if (lit) { g.addColorStop(0, '#ffe0a0'); g.addColorStop(1, '#e88a50'); } else { g.addColorStop(0, '#3a3050'); g.addColorStop(1, '#1a1c2c'); } x.fillStyle = g; x.fill();
      x.save(); x.clip(); const cols = lit ? ['rgba(255,90,60,0.6)', 'rgba(90,120,255,0.6)', 'rgba(255,230,120,0.5)'] : ['rgba(50,70,190,0.55)', 'rgba(170,30,45,0.5)', 'rgba(210,160,50,0.4)', 'rgba(30,120,90,0.35)'];
      for (let i = 0; i < 900; i++) { const a = R() * 7, d = R() * c; x.fillStyle = cols[R() * cols.length | 0]; x.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2 + R() * 3, 2 + R() * 3); } x.restore();
      x.strokeStyle = lit ? '#000' : '#cdc2a6'; x.lineCap = 'round';
      x.lineWidth = 5; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * c * 0.3, Math.sin(a) * c * 0.3); x.lineTo(Math.cos(a) * c * 0.9, Math.sin(a) * c * 0.9); x.stroke(); }
      x.lineWidth = 3; for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, rr = c * 0.11; x.beginPath(); x.arc(Math.cos(a) * c * 0.76, Math.sin(a) * c * 0.76, rr, 0, 7); x.stroke(); x.beginPath(); x.arc(Math.cos(a) * c * 0.52, Math.sin(a) * c * 0.52, rr * 0.7, 0, 7); x.stroke(); }
      x.lineWidth = 6; x.beginPath(); x.arc(0, 0, c * 0.3, 0, 7); x.stroke(); x.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * c * 0.17, Math.sin(a) * c * 0.17, c * 0.08, 0, 7); x.stroke(); }
      x.beginPath(); x.arc(0, 0, c * 0.065, 0, 7); x.fillStyle = lit ? '#fff0c0' : '#c8a040'; x.fill(); x.lineWidth = 7; x.beginPath(); x.arc(0, 0, c * 0.92, 0, 7); x.stroke(); };
    const map = canvas(256, 256, draw(false)), em = canvas(256, 256, draw(true));
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffc27a, emissiveIntensity: 0, roughness: 0.5 }); glow.push(m); return (texCache.rose = m);
  }
  // lead sheet roofing: rolled standing seams every ~0.7 m and a soft patina
  let leadM = null;
  function lead() { if (leadM) return leadM; const t = canvas(64, 64, (x, w, h) => { x.fillStyle = '#7d8488'; x.fillRect(0, 0, w, h); const R = rng(5); for (let i = 0; i < 300; i++) { x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; x.fillRect(R() * w, R() * h, 3, 2); } x.fillStyle = 'rgba(30,34,38,0.55)'; x.fillRect(0, 0, 3, h); x.fillStyle = 'rgba(220,226,230,0.35)'; x.fillRect(3, 0, 2, h); x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 0, w, 1); });
    return (leadM = new THREE.MeshStandardMaterial({ map: t, color: 0xb4bcc0, roughness: 0.5, metalness: 0.35 })); }
  const roofM = () => cur.roof || lead();

  // ---------- building ----------
  const V = THREE.Vector3, _a = new V(), _b = new V();
  // a flat quad (or triangle) with world-scaled UVs, wound to face `out`
  function poly(b, mat, pts, out, uS = 0.7, vS = 4) {
    const P = pts.map(p => new V(...p)); _a.subVectors(P[1], P[0]); _b.subVectors(P[P.length - 1], P[0]); const n = new V().crossVectors(_a, _b);
    if (n.dot(new V(...out)) < 0) P.reverse();
    const e1 = new V().subVectors(P[1], P[0]).normalize(), nn = new V().crossVectors(new V().subVectors(P[1], P[0]), new V().subVectors(P[2], P[0])).normalize(), e2 = new V().crossVectors(nn, e1);
    const pos = [], uv = []; for (const p of P) { pos.push(p.x, p.y, p.z); const d = new V().subVectors(p, P[0]); uv.push(d.dot(e1) / uS, d.dot(e2) / vS); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(P.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]); g.computeVertexNormals(); return b.mesh(g, mat);
  }
  // a textured facade plane: `bays` repeats of a bay painting across `width`, normal at angle `ang`
  function face(b, kind, cx, cz, ang, width, y0, y1, bays, vr = 1) {
    const g = new THREE.PlaneGeometry(width, y1 - y0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * bays); uv.setY(i, uv.getY(i) * vr); }
    const m = b.mesh(g, typeof kind === 'string' ? bay(kind) : kind, cx + Math.sin(ang) * 0.06, (y0 + y1) / 2, cz + Math.cos(ang) * 0.06, ang); m.castShadow = false; return m;
  }
  // a pitched roof along a→b with gable ends, half-span `half`, rising `rise` above `y`
  function roof(b, ax, az, bx, bz, half, y, rise, gableMat, ends = [true, true]) {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, o = 0.35, h2 = half + o;
    const A = [ax - dx * o, az - dz * o], Bp = [bx + dx * o, bz + dz * o], yl = y - o * rise / half;
    for (const s of [-1, 1]) poly(b, roofM(), [[A[0] + nx * h2 * s, yl, A[1] + nz * h2 * s], [Bp[0] + nx * h2 * s, yl, Bp[1] + nz * h2 * s], [Bp[0], y + rise, Bp[1]], [A[0], y + rise, A[1]]], [nx * s, 1, nz * s]);
    if (gableMat) for (const [e, sg] of [[0, -1], [1, 1]]) if (ends[e]) { const [px, pz] = e ? [bx, bz] : [ax, az]; poly(b, gableMat, [[px + nx * half, y, pz + nz * half], [px - nx * half, y, pz - nz * half], [px, y + rise, pz]], [dx * sg, 0, dz * sg]); }
    b.box(0.5, 0.35, L + 0.7, roofM(), (ax + bx) / 2, y + rise - 0.1, (az + bz) / 2, false, Math.atan2(dx, dz));   // ridge roll
  }
  function leanTo(b, ax, az, bx, bz, nx, nz, w, yHi, yLo) { poly(b, roofM(), [[ax, yHi, az], [bx, yHi, bz], [bx + nx * (w + 0.3), yLo - 0.15, bz + nz * (w + 0.3)], [ax + nx * (w + 0.3), yLo - 0.15, az + nz * (w + 0.3)]], [nx, 1, nz]); }
  // battlements along a wall top
  function battle(b, mat, ax, az, bx, bz, y, t = 0.55) {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.round(L / 1.25));
    b.box(L, 0.7, t, mat, (ax + bx) / 2, y, (az + bz) / 2, false, ry);
    for (let i = 0; i < n; i += 2) { const f = (i + 0.5) / n; b.box(L / n, 0.6, t, mat, ax + (bx - ax) * f, y + 0.7, az + (bz - az) * f, false, ry); }
    b.box(L, 0.16, t + 0.25, mat, (ax + bx) / 2, y - 0.16, (az + bz) / 2, false, ry);
  }
  const octa = new THREE.OctahedronGeometry(1, 0);
  function pinnacle(b, mat, x, y, z, s, h, oct = false) {
    if (oct) { b.mesh(new THREE.CylinderGeometry(s * 0.5, s * 0.5, h * 0.3, 8), mat, x, y + h * 0.15, z); b.mesh(new THREE.ConeGeometry(s * 0.52, h * 0.7, 8), mat, x, y + h * 0.65, z); }
    else { b.box(s, h * 0.3, s, mat, x, y, z, false); const c = new THREE.ConeGeometry(s * 0.7, h * 0.7, 4); c.rotateY(Math.PI / 4); b.mesh(c, mat, x, y + h * 0.65, z);
      // crocketed gablets on each face at the base of the spirelet
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, g = new THREE.ConeGeometry(s * 0.32, s * 0.7, 4); g.rotateY(Math.PI / 4); b.mesh(g, mat, x + Math.sin(a) * s * 0.42, y + h * 0.3 + s * 0.3, z + Math.cos(a) * s * 0.42); } }
    const f = b.mesh(octa, mat, x, y + h + s * 0.12, z); f.scale.set(s * 0.16, s * 0.3, s * 0.16);
  }
  // a stepped buttress pier standing out from a wall along (nx,nz), topped by a pinnacle
  function buttress(b, mat, x, z, nx, nz, w, steps, pin) {
    const ry = Math.atan2(nx, nz); let y = 0;
    for (const [d, h] of steps) { b.box(w, h - y, d, mat, x + nx * d / 2, y, z + nz * d / 2, true, ry); b.box(w + 0.15, 0.25, d + 0.25, mat, x + nx * d / 2, h - 0.2, z + nz * d / 2, false, ry); y = h; }
    if (pin) pinnacle(b, mat, x + nx * steps[steps.length - 1][0] * 0.55, y, z + nz * steps[steps.length - 1][0] * 0.55, w * 0.78, pin);
  }
  // a flying buttress: a straight-backed strut on a quarter arch, from the pier (yPier) inward to the wall (yWall)
  function flyer(b, mat, px, pz, ix, iz, d, yPier, yWall, t = 0.65) {
    const s = new THREE.Shape(); s.moveTo(0, yPier); s.lineTo(d, yWall); s.lineTo(d, yWall - 1.3); s.quadraticCurveTo(d * 0.18, yWall - 1.6, 0, yPier - 3.2); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2);
    const X = new V(ix, 0, iz), Y = new V(0, 1, 0), Z = new V().crossVectors(X, Y); g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z));
    const m = b.mesh(g, mat, px, 0, pz); m.castShadow = true;
    // a coping ridge along its back
    const cg = new THREE.BoxGeometry(Math.hypot(d, yWall - yPier), 0.2, t + 0.15); cg.rotateZ(Math.atan2(yWall - yPier, d)); cg.translate(d / 2, (yPier + yWall) / 2 + 0.1, 0); cg.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z)); b.mesh(cg, mat, px, 0, pz);
  }
  // a regular prism (polygonal apse, chapter house, turret), optionally only half of it, facing +x for half
  function prism(b, mat, cx, cz, r, n, y0, h, half = false, a0 = 0) {
    const g = new THREE.CylinderGeometry(r, r, h, half ? n / 2 : n, 1, false, half ? 0 : a0, half ? Math.PI : Math.PI * 2); b.mesh(g, mat, cx, y0 + h / 2, cz); return g;
  }
  // facade planes on a prism's facets i0..i1 (vertex angles as three's cylinder: x = r sin θ, z = r cos θ)
  function facets(b, kind, cx, cz, r, n, i0, i1, y0, y1, a0 = 0) {
    for (let i = i0; i <= i1; i++) { const ph = a0 + (i + 0.5) * Math.PI * 2 / n, ap = r * Math.cos(Math.PI / n) + 0.02; face(b, kind, cx + Math.sin(ph) * ap, cz + Math.cos(ph) * ap, ph, 2 * r * Math.sin(Math.PI / n) * 0.96, y0, y1, 1); }
  }
  function halfCone(b, mat, cx, cz, r, n, y, h) { const g = new THREE.ConeGeometry(r + 0.3, h, n / 2, 1, true, 0, Math.PI); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.PI * r / 0.7); b.mesh(g, mat, cx, y + h / 2, cz); }
  // a steep four-sided roof (pavilion, tower cap) over a w x d plan
  function pyramidRoof(b, mat, x, z, w, d, y, h) { const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4, 1); g.rotateY(Math.PI / 4); g.scale(w + 0.6, 1, d + 0.6); b.mesh(g, mat, x, y + h / 2, z); const f = b.mesh(octa, mat, x, y + h + 0.3, z); f.scale.set(0.25, 0.6, 0.25); }
  function onionCap(b, mat, x, y, z, r) { b.lathe([[r * 0.95, 0], [r * 1.15, r * 0.45], [r * 1.0, r * 1.05], [r * 0.55, r * 1.6], [r * 0.18, r * 2.05], [r * 0.08, r * 2.9], [0.01, r * 3.1]], mat, x, y, z, 8); }

  // an aisled vessel (nave, choir, transept arm): clerestory walls, aisles with lean-to roofs, stepped buttresses,
  // two tiers of flyers, battlements and pinnacles, along axis 'x' or 'z' from s0 to s1 at cross-position c
  function vessel(b, o) {
    const { axis, s0, s1, n, a, H, Ha, Hl, st, st2 } = o, bays = o.bays, bl = (s1 - s0) / bays, sides = o.sides || [-1, 1], c = o.c || 0;
    const P = (s, q) => axis === 'x' ? [s, c + q] : [c + q, s], len = s1 - s0, mid = (s0 + s1) / 2;
    const bx = (sl, h, ql, mat, sm, y, qm, solid = true) => { const [x, z] = P(sm, qm); axis === 'x' ? b.box(sl, h, ql, mat, x, y, z, solid) : b.box(ql, h, sl, mat, x, y, z, solid); };
    const ang = (side) => axis === 'x' ? (side < 0 ? Math.PI : 0) : (side < 0 ? -Math.PI / 2 : Math.PI / 2);
    bx(len, H, n * 2, st, mid, 0, 0);
    if (o.roof !== false) { const [ax, az] = P(s0, 0), [ex, ez] = P(s1, 0); roof(b, ax, az, ex, ez, n, H, o.rise || n * 1.45, st, o.gables || [false, false]); }
    for (const side of sides) {
      const q = side * n, qa = side * a, [nx, nz] = axis === 'x' ? [0, side] : [side, 0];
      bx(len, Ha, a - n, st, mid, 0, side * (n + a) / 2);
      { const [p0x, p0z] = P(s0, q), [p1x, p1z] = P(s1, q); leanTo(b, p0x, p0z, p1x, p1z, nx, nz, a - n, Hl, Ha); }
      { const [fx, fz] = P(mid, qa); face(b, o.aisleTex || 'aisle', fx, fz, ang(side), len, 0, Ha, bays); }
      { const [fx, fz] = P(mid, q); face(b, o.clereTex || 'clere', fx, fz, ang(side), len, Hl + 0.2, H, bays); }
      { const [p0x, p0z] = P(s0, qa + side * 0.1), [p1x, p1z] = P(s1, qa + side * 0.1); battle(b, st, p0x, p0z, p1x, p1z, Ha); }
      { const [p0x, p0z] = P(s0, q + side * 0.1), [p1x, p1z] = P(s1, q + side * 0.1); battle(b, st, p0x, p0z, p1x, p1z, H); }
      for (let k = o.skip0 ? 1 : 0; k <= bays - (o.skip1 ? 1 : 0); k++) {
        const s = s0 + k * bl, [x, z] = P(s, qa), [wx, wz] = P(s, q);
        buttress(b, st2, x, z, nx, nz, 1.35, [[2.8, Ha * 0.45], [2.2, Ha * 0.85], [1.6, Ha + 5]], o.pinB || 6.5);
        if (o.flyers !== false) { flyer(b, st2, x + nx * 0.8, z + nz * 0.8, -nx, -nz, a - n + 0.8, Ha + 4.6, Hl + 4.2, 0.6); flyer(b, st2, x + nx * 0.8, z + nz * 0.8, -nx, -nz, a - n + 0.8, Ha + 8.8, H - 1.6, 0.6); }
        axis === 'x' ? b.box(0.9, H - Hl, 0.5, st2, wx, Hl, wz + side * 0.25, false) : b.box(0.5, H - Hl, 0.9, st2, wx + side * 0.25, Hl, wz, false);
        pinnacle(b, st2, wx + nx * 0.2, H + 0.7, wz + nz * 0.2, o.pinW ? 0.9 : 0.7, o.pinW || 3.4);
      }
    }
  }
  // a square tower with octagonal corner turrets rising into spirelets, stage by stage
  function tower(b, o) {
    const { x, z, w, st, st2 } = o, hw = w / 2, T = o.top, tr = Math.max(1.2, w * 0.085);
    b.box(w, T, w, st, x, 0, z);
    const sides = [[0, -1, Math.PI], [0, 1, 0], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2]];
    for (const [sx, sz, a] of sides) { if (o.skipFace && o.skipFace(sx, sz)) continue; for (const [kind, y0, y1] of o.stages) if (kind) face(b, kind, x + sx * hw, z + sz * hw, a, w - 2 * tr - 0.4, y0, y1, Math.max(1, Math.round((w - 2 * tr) / 9))); }
    for (const y of o.courses) b.box(w + 0.5, 0.45, w + 0.5, st2, x, y, z, false);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const tx = x + sx * hw, tz = z + sz * hw; b.mesh(new THREE.CylinderGeometry(tr, tr * 1.08, T + 1.6, 8), st2, tx, (T + 1.6) / 2, tz);
      for (const y of o.courses) b.mesh(new THREE.CylinderGeometry(tr + 0.25, tr + 0.25, 0.4, 8), st2, tx, y + 0.2, tz);
      b.mesh(new THREE.CylinderGeometry(tr * 0.83, tr * 0.95, 2.4, 8), st2, tx, T + 2.8, tz); pinnacle(b, st2, tx, T + 4, tz, tr * 1.85, o.spire, true); }
    for (const [ax, az, ex, ez] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) battle(b, st, x + ax * (hw - 0.3), z + az * (hw - 0.3), x + ex * (hw - 0.3), z + ez * (hw - 0.3), T, 0.6);
    for (const [sx, sz] of sides) pinnacle(b, st2, x + sx * (hw - 0.4), T + 1.3, z + sz * (hw - 0.4), 0.8, 4.5);
    b.box(w - 1.2, 0.6, w - 1.2, roofM(), x, T, z, false);
  }
  return (K0 = { cur, pyramidRoof, bay, roseMat, lead, poly, face, roof, leanTo, battle, pinnacle, buttress, flyer, prism, facets, halfCone, onionCap, vessel, tower, glow });
}

// ---------- Westminster Abbey ----------
// Set out from the real plan: west front with Hawksmoor's twin towers (69 m), an eleven-bay nave with double
// flying buttresses, the north transept's rose and triple porches, the stubby crossing lantern, the apse with its
// chevet of chapels, Henry VII's Lady Chapel with its domed turrets, the octagonal Chapter House and the cloister.
// Local frame: +x east, -z north, origin at the crossing.
export function westminsterAbbey(L) {
  const K = gothicKit(L), { B, MAT } = L, b = new B(), m = MAT(); K.cur.roof = null; K.cur.tint = null;
  const st = new THREE.MeshStandardMaterial({ color: 0xd3c8ac, roughness: 0.9 }), st2 = new THREE.MeshStandardMaterial({ color: 0xc4b899, roughness: 0.92 });
  const n = 6.2, a = 13.5, H = 31, Ha = 14.5, Hl = 19, xw = -80, xt = -69;
  // nave (eleven bays, west of the crossing) and choir (four bays to the apse)
  K.vessel(b, { axis: 'x', s0: xt, s1: -n, bays: 11, n, a, H, Ha, Hl, st, st2, skip1: true });
  K.vessel(b, { axis: 'x', s0: n, s1: 30, bays: 4, n, a, H, Ha, Hl, st, st2, skip0: true });
  // transepts: the north arm runs out to its great facade, the south arm is shorter (the cloister abuts it)
  K.vessel(b, { axis: 'z', s0: -34, s1: -n, bays: 4, n, a, H, Ha, Hl, st, st2, skip1: true, gables: [true, false] });
  K.vessel(b, { axis: 'z', s0: n, s1: 28, bays: 3, n, a, H, Ha, Hl, st, st2, skip0: true, gables: [false, true] });
  // crossing: a short square lantern just clearing the ridges, battlemented, with corner pinnacles and a low pyramid
  b.box(2 * n + 0.6, H, 2 * n + 0.6, st, 0, 0, 0);
  b.box(13.2, 14.5, 13.2, st, 0, H, 0);
  for (const [sx, sz, ang] of [[0, -1, Math.PI], [0, 1, 0], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2]]) K.face(b, 'clere', sx * 6.6, sz * 6.6, ang, 12, 39.5, H + 14.5, 3);
  for (const [ax, az, ex, ez] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) K.battle(b, st, ax * 6.4, az * 6.4, ex * 6.4, ez * 6.4, H + 14.5);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.mesh(new THREE.CylinderGeometry(0.9, 0.9, 16, 8), st2, sx * 6.6, H + 8, sz * 6.6); K.pinnacle(b, st2, sx * 6.6, H + 16, sz * 6.6, 1.5, 6, true); }
  { const g = new THREE.ConeGeometry(9, 3.2, 4); g.rotateY(Math.PI / 4); b.mesh(g, K.lead(), 0, H + 14.5 + 1.6, 0); }
  // the west front: Hawksmoor's towers over the aisle ends, the great west window and porch between them
  for (const side of [-1, 1]) K.tower(b, { x: (xw + xt) / 2, z: side * 9.75, w: 11, top: 57, spire: 8, st, st2,
    stages: [['aisle', 0, Ha], ['tower', Ha + 0.6, H], [side < 0 ? null : 'blind', H + 0.5, 37], ['belfry', 37.5, 52], ['blind', 52.4, 56.8]], courses: [Ha, H, 37, 52],
    skipFace: (sx, sz) => sz === -side && false });
  { const T = m.clock, f = new THREE.Mesh(new THREE.CircleGeometry(2.0, 40), T); f.position.set((xw + xt) / 2, 34, -9.75 - 5.56); f.rotation.y = Math.PI; b.g.add(f);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.18, 6, 40), m.gold); rim.position.copy(f.position); rim.rotation.y = Math.PI; b.g.add(rim);
    b.box(4.4, 0.4, 0.4, st2, (xw + xt) / 2, 36.3, -15.4, false); K.face(b, 'blind', (xw + xt) / 2 - 5.56, -9.75, -Math.PI / 2, 8.4, H + 0.5, 37, 2); }
  b.box(xt - xw, H, 9.2, st, (xw + xt) / 2, 0, 0);
  K.face(b, 'west', xw, 0, -Math.PI / 2, 7.6, 12.5, 30.2, 1); K.face(b, 'blind', xw, 0, -Math.PI / 2, 8.6, 30.4, H + 0.2, 2);
  K.roof(b, xw, 0, xt, 0, 4.6, H, 8.5, st, [true, false]); K.pinnacle(b, st2, xw - 0.2, H + 8.5, 0, 1.1, 4.5);
  for (const sz of [-1, 1]) b.box(1.1, H + 3, 1.6, st2, xw - 0.5, 0, sz * 4.4, false);
  // west porch with a gabled hood
  b.box(2.2, 11, 7.6, st, xw - 1.1, 0, 0); K.face(b, 'portal', xw - 2.2, 0, -Math.PI / 2, 6.4, 0, 9.5, 1); K.roof(b, xw - 2.4, 0, xw, 0, 3.8, 11, 3.6, st, [true, false]); K.battle(b, st, xw - 2.25, -3.8, xw - 2.25, 3.8, 9.4, 0.4);
  // the north transept front: three gabled porches, a lancet arcade, the great rose and flanking octagonal turrets
  { const zf = -34;
    for (const [px, w, h] of [[0, 6.4, 12], [-9.85, 4.6, 9.5], [9.85, 4.6, 9.5]]) { b.box(w + 1, h, 2.6, st, px, 0, zf - 1.3); K.face(b, 'portal', px, zf - 2.6, Math.PI, w, 0, h - 1.4, 1); K.roof(b, px, zf - 2.8, px, zf, w / 2 + 0.3, h, w * 0.55, st, [true, false]); K.pinnacle(b, st2, px, h + w * 0.55, zf - 2.9, 0.7, 3); }
    K.face(b, 'lancets', 0, zf, Math.PI, 11.6, 12.4, 17.4, 2);
    const r = new THREE.Mesh(new THREE.CircleGeometry(5.3, 48), K.roseMat()); r.position.set(0, 24, zf - 0.08); r.rotation.y = Math.PI; b.g.add(r);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.32, 6, 48), st2); ring.position.set(0, 24, zf - 0.1); b.g.add(ring);
    K.face(b, 'blind', 0, zf, Math.PI, 11.6, H - 1.6, H + 0.3, 3);
    for (const sx of [-1, 1]) { b.mesh(new THREE.CylinderGeometry(1.5, 1.6, 38, 8), st2, sx * 6.4, 19, zf - 0.3); for (const y of [Ha, H]) b.mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.4, 8), st2, sx * 6.4, y, zf - 0.3); K.pinnacle(b, st2, sx * 6.4, 38, zf - 0.3, 2.9, 7, true);
      b.mesh(new THREE.CylinderGeometry(0.9, 1.0, 19, 8), st2, sx * 13.6, 9.5, zf); K.pinnacle(b, st2, sx * 13.6, 19, zf, 1.6, 5, true); }
    K.pinnacle(b, st2, 0, H + 9, zf - 0.2, 1.1, 4.5); }
  // the south transept's rose above the cloister roofs
  { const r = new THREE.Mesh(new THREE.CircleGeometry(4.8, 48), K.roseMat()); r.position.set(0, 23.5, 28.08); b.g.add(r); const ring = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.3, 6, 48), st2); ring.position.set(0, 23.5, 28.1); b.g.add(ring);
    for (const sx of [-1, 1]) { b.mesh(new THREE.CylinderGeometry(1.3, 1.4, 40, 8), st2, sx * 6.4, 20, 28.3); K.pinnacle(b, st2, sx * 6.4, 40, 28.3, 2.5, 7, true); } }
  // the apse and its chevet: a polygonal sanctuary in a ring of lower chapels
  { const cx = 30; K.prism(b, st, cx, 0, n / Math.cos(Math.PI / 10), 10, 0, H, true); K.facets(b, 'clere', cx, 0, n / Math.cos(Math.PI / 10), 10, 0, 4, Hl + 0.2, H);
    K.halfCone(b, K.lead(), cx, 0, n / Math.cos(Math.PI / 10), 10, H, 8.5);
    K.prism(b, st, cx, 0, a, 10, 0, Ha, true); K.facets(b, 'aisle', cx, 0, a, 10, 0, 4, 0, Ha);
    { const g = new THREE.CylinderGeometry(n + 0.3, a + 0.3, Hl - Ha, 5, 1, true, 0, Math.PI); b.mesh(g, K.lead(), cx, (Hl + Ha) / 2, 0); }
    for (let i = 0; i < 5; i++) { const ph = (i + 0.5) / 10 * Math.PI * 2, R = a + 2.4, x = cx + Math.sin(ph) * R, z = Math.cos(ph) * R;
      K.prism(b, st, x, z, 3.4, 8, 0, 12, false, Math.PI / 8); K.facets(b, 'aisle', x, z, 3.4, 8, 0, 7, 0, 12, Math.PI / 8); const c = new THREE.ConeGeometry(3.7, 4, 8); c.rotateY(Math.PI / 8); b.mesh(c, K.lead(), x, 14, z);
      const vx = cx + Math.sin(i / 5 * Math.PI) * (a + 0.3), vz = Math.cos(i / 5 * Math.PI) * (a + 0.3); if (i > 0) { K.buttress(b, st2, vx, vz, Math.sin(i / 5 * Math.PI), Math.cos(i / 5 * Math.PI), 1.2, [[2.2, 8], [1.6, Ha + 4]], 5.5); K.flyer(b, st2, vx, vz, -Math.sin(i / 5 * Math.PI), -Math.cos(i / 5 * Math.PI), a - n, Ha + 7, H - 1.8, 0.55); } } }
  // Henry VII's Lady Chapel: lower, almost all glass, its aisles bowed into canted bays between domed turrets
  { const x0 = 42, x1 = 76, nl = 5.2, al = 10, Hc = 24.5, Hs = 13, bays = 6, bl = (x1 - x0) / bays;
    b.box(x1 - x0, Hc, nl * 2, st, (x0 + x1) / 2, 0, 0); K.roof(b, x0, 0, x1, 0, nl, Hc, 3.5, st, [false, false]);
    for (const side of [-1, 1]) { K.face(b, 'lady', (x0 + x1) / 2, side * nl, side < 0 ? Math.PI : 0, x1 - x0, Hs + 1.5, Hc, bays); K.battle(b, st, x0, side * (nl + 0.1), x1, side * (nl + 0.1), Hc);
      b.box(x1 - x0, Hs, al - nl, st, (x0 + x1) / 2, 0, side * (nl + al) / 2); b.box(x1 - x0, 0.4, al - nl, K.lead(), (x0 + x1) / 2, Hs, side * (nl + al) / 2, false); K.battle(b, st, x0, side * (al + 0.1), x1, side * (al + 0.1), Hs);
      for (let k = 0; k < bays; k++) { const cx = x0 + (k + 0.5) * bl; K.prism(b, st, cx, side * al, 2.6, 8, 0, Hs, false, Math.PI / 8); K.facets(b, 'lady', cx, side * al, 2.6, 8, side < 0 ? 3 : -1, side < 0 ? 5 : 1, 0.6, Hs - 0.4, Math.PI / 8); K.battle(b, st, cx - 2.4, side * (al + 1.0), cx + 2.4, side * (al + 1.0), Hs - 0.2, 0.4); }
      for (let k = 0; k <= bays; k++) { const tx = x0 + k * bl, tz = side * (al + 0.4); b.mesh(new THREE.CylinderGeometry(0.95, 1.05, 18, 8), st2, tx, 9, tz); for (const y of [6, Hs]) b.mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.35, 8), st2, tx, y, tz);
        K.onionCap(b, st2, tx, 18, tz, 1.0); K.flyer(b, st2, tx, tz, 0, -side, al - nl + 0.4, Hs + 6, Hc - 1.5, 0.5); K.pinnacle(b, st2, tx, Hc + 0.7, side * (nl + 0.2), 0.6, 3); } }
    // the east end: a polygonal apse with radiating chapels and more domed turrets
    K.prism(b, st, x1, 0, nl / Math.cos(Math.PI / 10), 10, 0, Hc, true); K.facets(b, 'lady', x1, 0, nl / Math.cos(Math.PI / 10), 10, 0, 4, Hs + 1.5, Hc); K.halfCone(b, K.lead(), x1, 0, nl / Math.cos(Math.PI / 10), 10, Hc, 3.5);
    K.prism(b, st, x1, 0, al, 10, 0, Hs, true); K.facets(b, 'lady', x1, 0, al, 10, 0, 4, 0.6, Hs - 0.4);
    { const g = new THREE.CylinderGeometry(nl, al, 0.4, 5, 1, false, 0, Math.PI); b.mesh(g, K.lead(), x1, Hs + 0.2, 0); }
    for (let i = 1; i < 5; i++) { const ph = i / 5 * Math.PI, tx = x1 + Math.sin(ph) * (al + 0.4), tz = Math.cos(ph) * (al + 0.4); b.mesh(new THREE.CylinderGeometry(0.95, 1.05, 18, 8), st2, tx, 9, tz); K.onionCap(b, st2, tx, 18, tz, 1.0); K.flyer(b, st2, tx, tz, -Math.sin(ph), -Math.cos(ph), al - nl, Hs + 6, Hc - 1.5, 0.5); } }
  // the Chapter House: an octagon of huge four-light windows under a steep lead spire-roof, ringed by flyers
  { const cx = 2, cz = 44, R = 9.5, Hh = 19, a0 = Math.PI / 8;
    K.prism(b, st, cx, cz, R, 8, 0, Hh, false, a0); b.solids.push([cx, cz, R * 1.5, R * 1.5, 0, Hh, 0]); K.facets(b, 'chapter', cx, cz, R, 8, 0, 7, 1.2, Hh - 0.4, a0);
    const c = new THREE.ConeGeometry(R + 0.4, 13, 8); c.rotateY(a0); b.mesh(c, K.lead(), cx, Hh + 6.5, cz); K.pinnacle(b, st2, cx, Hh + 12.6, cz, 0.6, 2.5);
    for (let i = 0; i < 8; i++) { const ph = a0 + i * Math.PI / 4, sx = Math.sin(ph), sz = Math.cos(ph), vx = cx + sx * R, vz = cz + sz * R; K.buttress(b, st2, vx, vz, sx, sz, 1.3, [[4.5, 7], [3.6, 13]], 5); K.flyer(b, st2, vx + sx * 3.4, vz + sz * 3.4, -sx, -sz, 3.6, 12.6, Hh - 0.8, 0.55); }
    for (let i = 0; i < 8; i++) { const p0 = a0 + i * Math.PI / 4, p1 = p0 + Math.PI / 4; K.battle(b, st, cx + Math.sin(p0) * (R - 0.2), cz + Math.cos(p0) * (R - 0.2), cx + Math.sin(p1) * (R - 0.2), cz + Math.cos(p1) * (R - 0.2), Hh); }
    b.box(8, 8, 5.5, st, -9, 0, cz); K.roof(b, -13, cz, -6, cz, 2.75, 8, 2.5, st, [false, false]); }
  // the great cloister: four arcaded walks round a lawn, lean-to lead roofs falling to the garth
  { const x0 = -50, x1 = -14, z0 = 14, z1 = 50, w = 5, hc = 7.5, mid = [(x0 + x1) / 2, (z0 + z1) / 2];
    b.box(x1 - x0 - 2 * w, 0.06, z1 - z0 - 2 * w, new THREE.MeshStandardMaterial({ color: 0x4f7c3c, roughness: 1 }), mid[0], 0, mid[1], false);
    for (const [ax, az, ex, ez, nx, nz] of [[x0, z0, x1, z0, 0, 1], [x1, z0, x1, z1, -1, 0], [x1, z1, x0, z1, 0, -1], [x0, z1, x0, z0, 1, 0]]) {
      const L2 = Math.hypot(ex - ax, ez - az), cx2 = (ax + ex) / 2 + nx * w / 2, cz2 = (az + ez) / 2 + nz * w / 2;
      nx ? b.box(w, hc, L2, st, cx2, 0, cz2) : b.box(L2, hc, w, st, cx2, 0, cz2);
      K.face(b, 'cloister', (ax + ex) / 2 + nx * w, (az + ez) / 2 + nz * w, Math.atan2(nx, nz), L2 - 2 * w, 0, hc - 0.6, Math.round((L2 - 2 * w) / 4.2));
      K.leanTo(b, ax + nx * 0.2, az + nz * 0.2, ex + nx * 0.2, ez + nz * 0.2, nx, nz, w, hc + 2.5, hc);
      K.battle(b, st, ax + nx * (w + 0.1), az + nz * (w + 0.1), ex + nx * (w + 0.1), ez + nz * (w + 0.1), hc - 0.6, 0.4);
    } }
  // a paved forecourt to the west and the churchyard lawn along the north side
  b.box(40, 0.05, 50, new THREE.MeshStandardMaterial({ color: 0xa8a294, roughness: 0.95 }), xw - 22, 0, 0, false);
  b.box(110, 0.05, 16, new THREE.MeshStandardMaterial({ color: 0x527e3e, roughness: 1 }), -20, 0, -a - 9, false);
  b.g.userData.winGlow = K.glow;
  return b;
}

// any Gothic cathedral from a handful of real measurements (length, width, nave height, towers, spires), set out
// with the same kit: aisled nave and choir, transept with rose fronts, chevet apse, west towers with spires
export function cathedral(L, o) {
  const K = gothicKit(L), b = new L.B(), st = o.mat, Lg = o.len, W = o.w, H = o.h, tw = o.towerW || W * 0.3, th = o.towerH || H * 1.6;
  const st2 = new THREE.MeshStandardMaterial({ color: st.color.clone().multiplyScalar(0.9), roughness: st.roughness });
  K.cur.roof = o.roof || null; K.cur.tint = st.color.clone();
  const n = W * 0.21, a = W * 0.5, Ha = H * 0.52, Hl = H * 0.66, xc = Lg * 0.15, rose = new THREE.Mesh(new THREE.CircleGeometry(1, 48), K.roseMat());
  const bays = (len) => Math.max(2, Math.round(len / Math.max(6, H * 0.19)));
  const pin = o.pin ? { pinW: Math.min(o.pin * 0.6, 9), pinB: o.pin } : {};
  const apseX = o.apse ? Lg / 2 - n : Lg / 2;
  if (o.transept) {
    K.vessel(b, { axis: 'x', s0: -Lg / 2, s1: xc - n, bays: bays(xc - n + Lg / 2), n, a, H, Ha, Hl, st, st2, skip1: true, ...pin });
    K.vessel(b, { axis: 'x', s0: xc + n, s1: apseX, bays: bays(apseX - xc - n), n, a, H, Ha, Hl, st, st2, skip0: true, gables: [false, !o.apse], ...pin });
    for (const sd of [-1, 1]) { const z0 = sd * n, z1 = sd * W * 0.575; K.vessel(b, { axis: 'z', c: xc, s0: Math.min(z0, z1), s1: Math.max(z0, z1), bays: 2, n, a: n + (a - n) * 0.8, H, Ha, Hl, st, st2, sides: [-1, 1], skip0: sd > 0, skip1: sd < 0, gables: sd < 0 ? [true, false] : [false, true], ...pin });
      const r2 = Math.min(n * 0.78, H * 0.22); const r = rose.clone(); r.scale.setScalar(r2); r.position.set(xc, H * 0.68, z1 + sd * 0.08); r.rotation.y = sd < 0 ? Math.PI : 0; b.g.add(r);
      K.face(b, 'portal', xc, z1, sd < 0 ? Math.PI : 0, Math.min(2 * n * 0.6, 8), 0, Math.min(H * 0.35, 11), 1);
      for (const sx of [-1, 1]) { b.mesh(new THREE.CylinderGeometry(1.2, 1.3, H + 4, 8), st2, xc + sx * n, (H + 4) / 2, z1); K.pinnacle(b, st2, xc + sx * n, H + 4, z1, 2.3, 6, true); } }
    b.box(2 * n + 0.6, H, 2 * n + 0.6, st, xc, 0, 0);
  } else K.vessel(b, { axis: 'x', s0: -Lg / 2, s1: apseX, bays: bays(apseX + Lg / 2), n, a, H, Ha, Hl, st, st2, gables: [false, !o.apse], ...pin });
  if (o.apse) { const R = n / Math.cos(Math.PI / 10); K.prism(b, st, apseX, 0, R, 10, 0, H, true); K.facets(b, 'clere', apseX, 0, R, 10, 0, 4, Hl + 0.2, H); K.halfCone(b, K.cur.roof || K.lead(), apseX, 0, R, 10, H, n * 1.3);
    K.prism(b, st, apseX, 0, a, 10, 0, Ha, true); K.facets(b, 'aisle', apseX, 0, a, 10, 0, 4, 0, Ha); b.mesh(new THREE.CylinderGeometry(n + 0.3, a + 0.3, Hl - Ha, 5, 1, true, 0, Math.PI), K.cur.roof || K.lead(), apseX, (Hl + Ha) / 2, 0);
    for (let i = 1; i < 5; i++) { const ph = i / 5 * Math.PI, sx = Math.sin(ph), sz = Math.cos(ph); K.buttress(b, st2, apseX + sx * (a + 0.3), sz * (a + 0.3), sx, sz, 1.2, [[2.2, Ha * 0.5], [1.6, Ha + 4]], o.pin || 5.5); K.flyer(b, st2, apseX + sx * (a + 0.3), sz * (a + 0.3), -sx, -sz, a - n, Ha + 7, H - 1.8, 0.55); } }
  if (o.crossSpire) { const x = o.transept ? xc : 0; b.mesh(new THREE.CylinderGeometry(n * 0.55, n * 0.6, H * 0.3, 8), st2, x, H * 1.15, 0); K.pinnacle(b, o.spireMat || st2, x, H * 1.3, 0, n * 1.1, o.crossSpire, true); }
  // west towers and front
  const tx = -Lg / 2 - tw * 0.3, zs = o.single ? [0] : [-1, 1];
  for (const sd of zs) { const z = sd * (W / 2 - tw / 2); const stages = [['aisle', 0, Math.min(Ha, th * 0.3)], ['tower', Math.min(Ha, th * 0.3) + 0.6, Math.min(H, th * 0.6)]], courses = [Math.min(Ha, th * 0.3), Math.min(H, th * 0.6)];
    let y = Math.min(H, th * 0.6); const k = Math.max(1, Math.round((th - y) / 18)); for (let i = 0; i < k; i++) { const y1 = y + (th - 1 - y) / (k - i); stages.push([i === k - 1 ? 'belfry' : 'tower', y + 0.5, y1 - 0.4]); courses.push(y1); y = y1; }
    K.tower(b, { x: tx, z, w: tw, top: th, spire: Math.min(tw * 0.8, 9), st, st2, stages, courses });
    if (o.spire !== false) { const sh = o.spireH || th * 0.55, sm = o.spireMat || st2, g = new THREE.ConeGeometry(tw * 0.42, sh, 8); g.rotateY(Math.PI / 8); b.mesh(g, sm, tx, th + 0.6 + sh / 2, z);
      for (let i = 1; i < 4; i++) { const f = i / 4, r = tw * 0.42 * (1 - f) + 0.25; b.mesh(new THREE.CylinderGeometry(r, r + 0.15, 0.5, 8), sm, tx, th + 0.6 + sh * f, z); }
      b.solids.push([tx, z, tw * 0.6, tw * 0.6, th, th + sh * 0.4, 0]); } }
  if (!o.single) { const wz = W / 2 - tw, x0 = tx - tw / 2; b.box(-Lg / 2 - x0, H, wz * 2, st, (x0 - Lg / 2) / 2, 0, 0); K.face(b, 'portal', x0, 0, -Math.PI / 2, Math.min(wz * 1.4, 10), 0, Math.min(H * 0.33, 13), 1);
    if (o.rose) { const r = rose.clone(); r.scale.setScalar(Math.min(wz * 0.8, H * 0.2)); r.position.set(x0 - 0.08, H * 0.66, 0); r.rotation.y = -Math.PI / 2; b.g.add(r); } else K.face(b, 'west', x0, 0, -Math.PI / 2, wz * 1.5, H * 0.38, H * 0.95, 1);
    K.roof(b, x0, 0, -Lg / 2, 0, wz, H, wz * 1.3, st, [true, false]); }
  b.g.userData.winGlow = K.glow; K.cur.roof = null; K.cur.tint = null;
  return b;
}

// ---------- the Palace of Westminster ----------
// Barry and Pugin's Houses of Parliament: the 266 m river front of panelled Perpendicular bays with its pavilions,
// the Victoria Tower (98 m), the octagonal Central Lobby spire (91 m), medieval Westminster Hall with its great roof,
// and ranges round inner courts, all bristling with pinnacles. Local frame: +x towards the river, -z north.
export function palaceOfWestminster(L) {
  const K = gothicKit(L), { B, MAT } = L, b = new B(), m = MAT();
  const st = new THREE.MeshStandardMaterial({ color: 0xcdb98c, roughness: 0.88 }), st2 = new THREE.MeshStandardMaterial({ color: 0xbfa97a, roughness: 0.9 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x4e565e, roughness: 0.55, metalness: 0.35 });
  K.cur.tint = st.color.clone(); K.cur.roof = slate;
  const bayW = 4.4;
  // a range: a block of storeys of panelled bays with a steep roof, battlemented parapet and pinnacled buttress shafts
  function range(x0, z0, x1, z1, H, o = {}) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, alongZ = d > w, L2 = alongZ ? d : w, D = alongZ ? w : d;
    b.box(w, H, d, st, cx, 0, cz);
    const st0 = o.storey || 5.4, vr = Math.max(1, Math.round(H / st0));
    for (const [nx, nz, ang] of [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]]) {
      if (o.skip && o.skip(nx, nz)) continue; const len = nx ? d : w, fx = nx ? (nx > 0 ? x1 : x0) : cx, fz = nz ? (nz > 0 ? z1 : z0) : cz;
      K.face(b, 'perp', fx, fz, ang, len, 0, H - 0.3, Math.max(1, Math.round(len / bayW)), vr);
      const n2 = Math.max(1, Math.round(len / bayW)); if (!o.noShafts) for (let k = 0; k <= n2; k++) { const t = -len / 2 + k * len / n2, px = nx ? fx + nx * 0.25 : cx + t, pz = nz ? fz + nz * 0.25 : cz + t;
        b.box(0.55, H + 1.6, 0.55, st2, px, 0, pz, false); K.pinnacle(b, st2, px, H + 1.6, pz, 0.55, 2.6); }
      const [ax, az, ex, ez] = nx ? [fx + nx * 0.1, z0, fx + nx * 0.1, z1] : [x0, fz + nz * 0.1, x1, fz + nz * 0.1]; K.battle(b, st, ax, az, ex, ez, H, 0.45);
    }
    if (o.roof !== false) { const rise = o.rise || D * 0.42; alongZ ? K.roof(b, cx, z0 + 0.3, cx, z1 - 0.3, D / 2 - 0.4, H, rise, slate, [true, true]) : K.roof(b, x0 + 0.3, cz, x1 - 0.3, cz, D / 2 - 0.4, H, rise, slate, [true, true]);
      // iron cresting and little ventilator turrets along the ridge
      const n3 = Math.floor(L2 / 14); for (let k = 1; k <= n3; k++) { const t = -L2 / 2 + k * L2 / (n3 + 1), px = alongZ ? cx : cx + t, pz = alongZ ? cz + t : cz; b.mesh(new THREE.CylinderGeometry(0.7, 0.8, 2.2, 8), slate, px, H + rise + 0.6, pz); const c = new THREE.ConeGeometry(0.85, 2.6, 8); b.mesh(c, slate, px, H + rise + 3, pz); } }
  }
  // a pavilion: a taller block with a steep pyramid roof, corner turrets with ogee caps and a central lantern
  function pavilion(x, z, w, d, H) {
    range(x - w / 2, z - d / 2, x + w / 2, z + d / 2, H, { roof: false, noShafts: true });
    K.pyramidRoof(b, slate, x, z, w, d, H, Math.min(w, d) * 0.75);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const tx = x + sx * w / 2, tz = z + sz * d / 2; b.mesh(new THREE.CylinderGeometry(0.95, 1.05, H + 3, 8), st2, tx, (H + 3) / 2, tz); for (const y of [H * 0.35, H * 0.7, H]) b.mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.35, 8), st2, tx, y, tz); K.onionCap(b, slate, tx, H + 3, tz, 0.95); }
  }
  // laid out on the surveyed footprints: river front at x 52-66, the spine through the Central Lobby, courts between
  const z0 = -122, z1 = 128;
  range(52, z0, 66, z1, 22);
  for (const pz of [-112, -40, 45, 118]) pavilion(67.2, pz, 6, 18, 26);
  pavilion(60, z0 + 2, 14, 14, 28); pavilion(60, z1 - 2, 14, 14, 28);
  b.box(7, 1.2, z1 - z0 + 8, new THREE.MeshStandardMaterial({ color: 0xa89c86, roughness: 0.95 }), 73.7, 0, (z0 + z1) / 2);   // the terrace
  K.battle(b, st, 77.1, z0 - 4, 77.1, z1 + 4, 1.2, 0.5);
  range(4, -118, 18, 70, 24, { rise: 6 });                                         // the spine: chambers and lobbies
  for (const z of [-100, -50, -5, 40, 85]) range(18, z - 5, 52, z + 5, 21);      // ranges between the courts
  range(4, 76, 16, 128, 22); range(24, 76, 36, 128, 22); range(16, 108, 24, 118, 20);   // the Lords end
  range(-26, 21, -11, 128, 22);                                                    // the west front to Old Palace Yard
  range(-58, 6, 4, 22, 24, { rise: 9 });                                           // St Stephen's Hall and porch
  range(-28, -74, -6, -64, 22); range(-27, -64, -15, -34, 20); range(-26, -122, 4, -108, 18);
  range(-62, -60, -52, 0, 14, { rise: 4 }); range(-32, -60, -26, 0, 14, { rise: 4 });
  // the Central Lobby: an octagonal lantern and spire over the crossing of the spine
  { const cx = 11, cz = 13, R = 9.5;
    K.prism(b, st, cx, cz, R, 8, 0, 46, false, Math.PI / 8); b.solids.push([cx, cz, R * 1.5, R * 1.5, 0, 46, 0]); K.facets(b, 'perpTall', cx, cz, R, 8, 0, 7, 31, 45.6, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const ph = Math.PI / 8 + i * Math.PI / 4; K.pinnacle(b, st2, cx + Math.sin(ph) * R, 46, cz + Math.cos(ph) * R, 1.1, 6, true); }
    K.prism(b, st, cx, cz, 6.5, 8, 46, 12, false, Math.PI / 8); K.facets(b, 'perpTall', cx, cz, 6.5, 8, 0, 7, 46.5, 57.5, Math.PI / 8);
    const c = new THREE.ConeGeometry(6.8, 28, 8); c.rotateY(Math.PI / 8); b.mesh(c, slate, cx, 58 + 14, cz);
    for (let i = 1; i < 5; i++) { const f = i / 5, r = 6.8 * (1 - f) + 0.3; b.mesh(new THREE.CylinderGeometry(r, r + 0.2, 0.6, 8), st2, cx, 58 + 28 * f, cz); }
    const f = b.mesh(new THREE.OctahedronGeometry(1, 0), m.gold, cx, 86.5, cz); f.scale.set(0.5, 1.2, 0.5); }
  // the Victoria Tower: the royal entrance arch, stage upon stage of panelling, octagonal corner turrets, flag
  { const vx = -8, vz = 137, w = 23;
    K.tower(b, { x: vx, z: vz, w, top: 84, spire: 9, st, st2, stages: [['portal', 0, 18], ['perpTall', 18.6, 35], ['perpTall', 35.6, 51], ['perpTall', 51.6, 67], ['belfry', 67.6, 83]], courses: [18, 35, 51, 67] });
    b.cyl(0.3, 0.22, 18, m.iron, vx, 84, vz, 8, false); const fl = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), m.flag); fl.position.set(vx + 4.6, 99, vz); b.g.add(fl); b.g.userData.flag = fl;
    range(-20, 122, 4, 126, 20, { roof: false }); }
  // Westminster Hall (1097): buttressed medieval walls, a vast steep roof, the north front's great window and towers
  { const hx0 = -52, hx1 = -32, hz0 = -68, hz1 = 6, Hh = 13;
    b.box(hx1 - hx0, Hh, hz1 - hz0, st, (hx0 + hx1) / 2, 0, (hz0 + hz1) / 2);
    K.roof(b, (hx0 + hx1) / 2, hz0, (hx0 + hx1) / 2, hz1, (hx1 - hx0) / 2, Hh, 17, st, [true, true]);
    for (let k = 1; k < 4; k++) { const z = hz0 + k * (hz1 - hz0) / 4; b.mesh(new THREE.CylinderGeometry(0.9, 1.1, 3, 8), m.lead, (hx0 + hx1) / 2, Hh + 17.5, z); b.mesh(new THREE.ConeGeometry(1.1, 3, 8), m.lead, (hx0 + hx1) / 2, Hh + 20.5, z); }
    K.face(b, 'west', (hx0 + hx1) / 2, hz0, Math.PI, 12, 10, 27, 1); K.face(b, 'portal', (hx0 + hx1) / 2, hz0, Math.PI, 8, 0, 9.5, 1);
    for (const sx of [-1, 1]) { const tx = (hx0 + hx1) / 2 + sx * 8.2; b.box(5, 28, 5, st, tx, 0, hz0 - 0.5); K.face(b, 'perp', tx, hz0 - 3.0, Math.PI, 4, 0, 27.6, 1, 5); K.battle(b, st, tx - 2.5, hz0 - 3.1, tx + 2.5, hz0 - 3.1, 28, 0.45); for (const sz of [-1, 1]) K.pinnacle(b, st2, tx + sz * 2.2, 28.7, hz0 - 2.8, 0.9, 4.5, true); } }
  // New Palace Yard lawn and Old Palace Yard paving
  b.box(40, 0.05, 36, new THREE.MeshStandardMaterial({ color: 0x5a8444, roughness: 1 }), -48, 0, -96, false);
  b.g.userData.winGlow = K.glow; K.cur.tint = null; K.cur.roof = null;
  return b;
}
