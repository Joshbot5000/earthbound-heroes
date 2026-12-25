// The big city map, drawn as cached tiles so it can show everything at any zoom: terrain shaded by height with the
// coast and rivers, the whole mapped city (every street and building footprint, parks, water), the generated towns
// and road grids beyond it, and farmland and hills out to the horizon. Tiles are painted a few per frame and kept.
import { G, clamp } from './util.js';
import { Geo, BLOCK, CH } from './geo.js';
import { City, ROAD_W } from './city.js';

const TS = 256, MAXT = 260;
const lerp = (a, b, t) => a + (b - a) * t;

function landColour(h, u, x, z) {
  if (h < 0) { const d = clamp(-h / 60, 0, 1); return [lerp(28, 10, d), lerp(78, 36, d), lerp(118, 72, d)]; }
  if (h < 2.5) return [196, 186, 150];                                              // beach and shore
  const t = clamp(h / 1800, 0, 1), snow = clamp((h - 2600) / 700, 0, 1);
  const n = (Math.sin(x * 0.0021 + z * 0.0013) + Math.sin(x * 0.0007 - z * 0.0019)) * 0.5;   // fields and woods
  let r = lerp(78 + n * 10, 132, t), g = lerp(112 + n * 14, 118, t), b = lerp(62, 92, t);
  const k = clamp(u / 0.3, 0, 1) * 0.85; r = lerp(r, 150, k); g = lerp(g, 150, k); b = lerp(b, 154, k);
  return [lerp(r, 236, snow), lerp(g, 240, snow), lerp(b, 246, snow)];
}
const MASK_COL = { 0: [26, 66, 104], 2: [58, 104, 52], 3: [186, 168, 120], 4: [62, 120, 58], 5: [44, 86, 44], 6: [118, 116, 112] };

export class MapTiles {
  constructor() { this.cache = new Map(); this.ver = ''; }
  key() { const c = City.active; return Geo.ox + ',' + Geo.oz + ',' + (c ? c.zone.key || c.name || 1 : 0); }
  level(k) { return clamp(Math.round(Math.log2(1 / k / 0.5)), 0, 9); }
  // paint the tiles covering the view; returns true while some are still missing
  draw(x, W, H, cx, cz, k, budgetMs = 14) {
    const v = this.key(); if (v !== this.ver) { this.ver = v; this.cache.clear(); }
    const L = this.level(k), mpp = 0.5 * 2 ** L, span = TS * mpp, t0 = performance.now(); let missing = false;
    const x0 = cx - W / 2 / k, z0 = cz - H / 2 / k, x1 = cx + W / 2 / k, z1 = cz + H / 2 / k;
    x.imageSmoothingEnabled = true;
    for (let tz = Math.floor(z0 / span); tz <= Math.floor(z1 / span); tz++) for (let tx = Math.floor(x0 / span); tx <= Math.floor(x1 / span); tx++) {
      const id = L + ':' + tx + ':' + tz; let t = this.cache.get(id);
      if (!t && performance.now() - t0 < budgetMs) { t = this.paint(L, tx, tz); this.cache.set(id, t); if (this.cache.size > MAXT) this.cache.delete(this.cache.keys().next().value); }
      const sx = W / 2 + (tx * span - cx) * k, sz = H / 2 + (tz * span - cz) * k, sw = span * k;
      if (t) { this.cache.delete(id); this.cache.set(id, t); x.drawImage(t, sx, sz, sw + 0.6, sw + 0.6); continue; }
      missing = true;
      // not painted yet: stretch a coarser tile that covers this spot, or a flat colour
      let drawn = false; for (let up = 1; up <= 3 && !drawn; up++) { const L2 = L + up; if (L2 > 9) break; const s2 = TS * 0.5 * 2 ** L2, ux = Math.floor(tx * span / s2), uz = Math.floor(tz * span / s2), p = this.cache.get(L2 + ':' + ux + ':' + uz);
        if (p) { const f = TS / (s2 / span), ox = (tx * span - ux * s2) / s2 * TS, oz = (tz * span - uz * s2) / s2 * TS; x.drawImage(p, ox, oz, f, f, sx, sz, sw + 0.6, sw + 0.6); drawn = true; } }
      if (!drawn) { x.fillStyle = '#2c3a2a'; x.fillRect(sx, sz, sw + 0.6, sw + 0.6); }
    }
    return missing;
  }
  paint(L, tx, tz) {
    const cv = document.createElement('canvas'); cv.width = cv.height = TS; const x = cv.getContext('2d'), mpp = 0.5 * 2 ** L, X0 = tx * TS * mpp, Z0 = tz * TS * mpp, X1 = X0 + TS * mpp, Z1 = Z0 + TS * mpp;
    const C = City.active, cityHere = C && X1 > C.x0 && X0 < C.x1 && Z1 > C.z0 && Z0 < C.z1;
    // ground: height-shaded terrain, the city's own land-use map where it has one
    const st = 4, n = TS / st, img = x.createImageData(n, n), D = img.data;
    for (let j = 0; j < TS; j += st) for (let i = 0; i < TS; i += st) {
      const wx = X0 + (i + st / 2) * mpp, wz = Z0 + (j + st / 2) * mpp; let col;
      if (cityHere && City.inside(wx, wz)) { const m = City.maskAt(wx, wz); col = MASK_COL[m] || [70, 72, 78]; }
      else { const h = Geo.height(wx, wz), u = h > 0 ? Geo.urban(wx, wz) : 0; col = landColour(h, u, wx, wz);
        // shade slopes from the north-west so hills stand out
        if (h > 2) { const e = mpp * st, s = (Geo.height(wx - e, wz - e) - h) / e; const f = clamp(1 + s * 0.5, 0.72, 1.25); col = [col[0] * f, col[1] * f, col[2] * f]; } }
      const o = ((j / st) * n + i / st) * 4; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
    }
    // painted coarse, then scaled up smoothly so fields and hills blend instead of showing squares
    const sm = document.createElement('canvas'); sm.width = sm.height = n; sm.getContext('2d').putImageData(img, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(sm, -st / 2, -st / 2, TS + st, TS + st);
    const T = (wx, wz) => [(wx - X0) / mpp, (wz - Z0) / mpp];
    // generated towns beyond the mapped city: the street grid and its blocks
    if (BLOCK / mpp >= 5) {
      const B0x = Math.floor(X0 / BLOCK), B1x = Math.floor(X1 / BLOCK), B0z = Math.floor(Z0 / BLOCK), B1z = Math.floor(Z1 / BLOCK);
      if ((B1x - B0x) * (B1z - B0z) < 40000) for (let bz = B0z; bz <= B1z; bz++) for (let bx = B0x; bx <= B1x; bx++) {
        const mx = bx * BLOCK + BLOCK / 2, mz = bz * BLOCK + BLOCK / 2; if (C && City.inside(mx, mz, 200)) continue;
        const u = Geo.urban(mx, mz); if (u < 0.12 || Geo.height(mx, mz) < 0.8) continue;
        const [a, b] = T(bx * BLOCK, bz * BLOCK), s = BLOCK / mpp;
        x.fillStyle = '#5c5f66'; x.fillRect(a, b, s + 0.5, s + 0.5);                                  // road surface around the block
        const ins = 7 / mpp; x.fillStyle = u > 0.45 ? '#a9adb6' : '#9a9a92'; x.fillRect(a + ins, b + ins, s - ins * 2, s - ins * 2);
      }
    }
    // the town street grid at any zoom: every block's street when there is room, else every 2nd/4th/8th, arterials brighter
    { const sp = BLOCK * Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, 11 * mpp / BLOCK)))), lw = Math.max(1, 8 / mpp), seg = sp;
      const urb = (x2, z2) => !(C && City.inside(x2, z2, 150)) && Geo.urban(x2, z2) > 0.12 && Geo.height(x2, z2) > 0.6;
      x.lineCap = 'butt';
      for (const pass of [0, 1]) for (let gx = Math.floor(X0 / sp) * sp; gx <= X1; gx += sp) for (let gz = Math.floor(Z0 / sp) * sp; gz <= Z1; gz += seg) {
        const art = Math.round(gx / BLOCK) % 8 === 0, art2 = Math.round(gz / BLOCK) % 8 === 0;
        if (pass === 1 && !art && !art2) continue;
        x.strokeStyle = pass ? 'rgba(236,220,170,.85)' : 'rgba(196,198,204,.55)'; x.lineWidth = pass ? Math.max(1.2, lw * 1.5) : Math.max(0.7, lw * 0.8);
        if ((pass === 0 || art) && urb(gx, gz + seg / 2)) { const [a, b] = T(gx, gz), [c2, d] = T(gx, gz + seg); x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); }
        if ((pass === 0 || art2) && urb(gx + sp / 2, gz)) { const [a, b] = T(gx, gz), [c2, d] = T(gx + sp, gz); x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); }
      } }
    // the mapped city: its streets, then every building footprint
    if (cityHere) {
      const R = C.r, B = C.b, cx0 = Math.floor(X0 / CH), cx1 = Math.floor(X1 / CH), cz0 = Math.floor(Z0 / CH), cz1 = Math.floor(Z1 / CH), seenE = new Set(), seenB = new Set();
      x.lineCap = 'round'; x.lineJoin = 'round';
      const edges = []; for (let gz = cz0; gz <= cz1; gz++) for (let gx = cx0; gx <= cx1; gx++) for (const e of C.eOver.get(gx + ',' + gz) || []) { if (seenE.has(e)) continue; seenE.add(e); const c2 = R.cls[e]; if (!ROAD_W[c2] || (L >= 6 && c2 > 6) || (L >= 8 && c2 > 4)) continue; edges.push(e); }
      for (const pass of [0, 1]) for (const e of edges) {
        const w = ROAD_W[R.cls[e]]; x.strokeStyle = pass === 0 ? '#3a3d44' : R.cls[e] <= 2 ? '#f2c66a' : R.cls[e] <= 4 ? '#e8e2d0' : '#d0d2d6';
        x.lineWidth = Math.max(pass === 0 ? 2 : 1, (w + (pass === 0 ? 3 : 0)) / mpp); x.beginPath();
        for (let j = R.ps[e]; j < R.ps[e + 1]; j++) { const [a, b] = T(R.v[j * 2], R.v[j * 2 + 1]); j === R.ps[e] ? x.moveTo(a, b) : x.lineTo(a, b); } x.stroke();
      }
      for (let gz = cz0; gz <= cz1; gz++) for (let gx = cx0; gx <= cx1; gx++) for (const i of C.bOver.get(gx + ',' + gz) || []) {
        if (seenB.has(i)) continue; seenB.add(i); const h = B.hgt[i], l = Math.min(88, 58 + h * 0.3);
        x.fillStyle = `hsl(222,10%,${l}%)`;
        const bx0 = B.box[i * 4] + C.ox, bz0 = B.box[i * 4 + 1] + C.oz, bx1 = B.box[i * 4 + 2] + C.ox, bz1 = B.box[i * 4 + 3] + C.oz;
        if (L >= 5 || (bx1 - bx0) / mpp < 2.5) { const [a, b] = T(bx0, bz0); x.fillRect(a, b, Math.max(1, (bx1 - bx0) / mpp), Math.max(1, (bz1 - bz0) / mpp)); continue; }
        x.beginPath(); for (let r = B.ringStart[i]; r < B.ringStart[i + 1]; r++) { const o = B.rings[r * 2], n = B.rings[r * 2 + 1]; for (let q = 0; q < n; q++) { const [a, b] = T(B.v[(o + q) * 2], B.v[(o + q) * 2 + 1]); q ? x.lineTo(a, b) : x.moveTo(a, b); } x.closePath(); }
        x.fill('evenodd'); if (L <= 1) { x.strokeStyle = 'rgba(40,44,52,.55)'; x.lineWidth = 1; x.stroke(); }
      }
    }
    return cv;
  }
}
