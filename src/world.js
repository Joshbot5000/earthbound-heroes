// Streaming world. Inside a real city (London, Mumbai...) every chunk is built from map data: real
// building footprints and heights, streets, river banks, parks, trees and street furniture. Elsewhere
// cities are generated at real city locations in the architecture of their region.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, clamp, lerp, smooth, hash2, rng, fbm } from './util.js';
import { Geo, CH, BLOCK } from './geo.js';
import { City, BASE } from './city.js';
import { region, regionFor } from './regions.js';
import { makeFacadeTextures, facadeMaterial, MeshBuilder } from './buildings.js';
import { Storefronts } from './kit.js';
import { cityMaterials, maskTexture, streetMeshes, bridgeSolids } from './citymesh.js';
import { insideSolid, nearestWall, rayPrism, topAt } from './solid.js';
import { Landmarks, surfTop } from './landmarks.js';

const key = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const ROAD = 7, WALK = 4, INSET = ROAD + WALK;

function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function speckle(x, S, n, a) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; x.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 3); } }
function gridTexture(lot, reg) {
  return canvasTex(1024, (x, S) => {
    const m = S / BLOCK, r = ROAD * m, w = WALK * m;
    x.fillStyle = reg.dusty ? '#4a4744' : '#2b2d30'; x.fillRect(0, 0, S, S); speckle(x, S, 9000, 0.07);
    x.fillStyle = '#' + reg.pave.toString(16).padStart(6, '0'); x.fillRect(r, r, S - 2 * r, S - 2 * r);
    x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 1;
    for (let i = r; i < S - r; i += 1.2 * m) { x.beginPath(); x.moveTo(i, r); x.lineTo(i, r + w); x.moveTo(i, S - r - w); x.lineTo(i, S - r); x.moveTo(r, i); x.lineTo(r + w, i); x.moveTo(S - r - w, i); x.lineTo(S - r, i); x.stroke(); }
    x.strokeStyle = '#c4c2bb'; x.lineWidth = 3; x.strokeRect(r, r, S - 2 * r, S - 2 * r);
    x.fillStyle = lot; x.fillRect(r + w, r + w, S - 2 * (r + w), S - 2 * (r + w));
    x.save(); x.beginPath(); x.rect(r + w, r + w, S - 2 * (r + w), S - 2 * (r + w)); x.clip(); speckle(x, S, 14000, 0.06); x.restore();
    x.fillStyle = reg.drive === 'left' ? '#e8e8e4' : '#d9b846';
    for (let i = r + 6 * m; i < S - r - 6 * m; i += 6 * m) { x.fillRect(0, i, 1.6, 3 * m); x.fillRect(S - 1.6, i, 1.6, 3 * m); x.fillRect(i, 0, 3 * m, 1.6); x.fillRect(i, S - 1.6, 3 * m, 1.6); }
    x.fillStyle = '#d6d6d2';
    for (const e of [r + 0.6 * m, S - r - 3.2 * m]) for (let i = 0.8 * m; i < r - 2; i += 1.3 * m) {
      x.fillRect(i, e, 0.6 * m, 2.6 * m); x.fillRect(S - i - 0.6 * m, e, 0.6 * m, 2.6 * m); x.fillRect(e, i, 2.6 * m, 0.6 * m); x.fillRect(e, S - i - 0.6 * m, 2.6 * m, 0.6 * m);
    }
  });
}

// height of a vehicle body from its spec; sizes of parked aircraft fuselages [length, width, height]
function vehHeight(S) { if (S.bus === 2) return 4.3; if (S.bus) return 3.1; if (S.tank) return 2.5; let t = 0; for (const b of S.body || []) t = Math.max(t, b[1] + b[3] * 0.5); if (S.cab) t = Math.max(t, (S.body ? S.body[1][1] : 1) + Math.max(...S.cab.map(c => c[1]))); return Math.min(3.2, Math.max(1.4, t)); }
const CRAFT_BOX = { jet: [17, 2.6, 3.4], prop: [8.5, 1.8, 2.4], fighter: [15.5, 2.6, 3.2], stealth: [14, 3.4, 2.8], airliner: [36, 4.4, 6.5], heli: [9, 2.2, 3.2], gunship: [12, 2.4, 3.4] };
export class World {
  constructor(scene, q) {
    this.store = new Storefronts(scene); this.shopVer = 0;
    this.scene = scene; this.q = q; this.chunks = new Map(); this.dyn = []; this.queue = []; this.stamp = 0; this.bigs = new Set(); this.surfs = new Set();
    this.collected = new Set(); try { this.collected = new Set(JSON.parse(localStorage.getItem('eh.orbs') || '[]')); } catch (e) { }
    const detail = canvasTex(256, (x, S) => { x.fillStyle = '#b8b8b8'; x.fillRect(0, 0, S, S); speckle(x, S, 9000, 0.16); });
    this.matRural = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 0.95, metalness: 0 });
    // countryside ground: world-space detail at two scales (no visible tiling), grass clumps on the flat and
    // layered rock on steep slopes, so open land reads as terrain rather than flat paint
    const grassD = canvasTex(256, (x, S) => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0, px = Math.random() * S, py = Math.random() * S; x.strokeStyle = `rgba(${v},${v},${v},0.7)`; x.lineWidth = 1 + Math.random(); x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 4, py - 3 - Math.random() * 6); x.stroke(); } speckle(x, S, 4000, 0.2); }, false);
    const macro = canvasTex(256, (x, S) => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); for (let i = 0; i < 220; i++) { const px = Math.random() * S, py = Math.random() * S, r = 8 + Math.random() * 40, v = Math.random() < 0.5 ? '40,40,40' : '210,210,210', g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${v},0.22)`); g.addColorStop(1, `rgba(${v},0)`); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); } }, false);
    const rockD = canvasTex(256, (x, S) => { x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, S, S); for (let j = 0; j < 40; j++) { const y = Math.random() * S, v = 70 + Math.random() * 100 | 0; x.fillStyle = `rgba(${v},${v},${v},0.55)`; x.beginPath(); x.moveTo(0, y); for (let i = 0; i <= 8; i++) x.lineTo(i * S / 8, y + (Math.random() - 0.5) * 10); x.lineTo(S, y + 4 + Math.random() * 8); x.lineTo(0, y + 6); x.fill(); } speckle(x, S, 6000, 0.25); }, false);
    this.matRural.onBeforeCompile = sh => {
      sh.uniforms.tG = { value: grassD }; sh.uniforms.tM = { value: macro }; sh.uniforms.tR = { value: rockD };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tG, tM, tR; varying vec3 vWP; varying vec3 vWN;').replace('#include <map_fragment>', `
        { float slope = 1.0 - smoothstep(0.62, 0.86, abs(vWN.y)); float dist = length(vWP - cameraPosition);
          float near = 1.0 - smoothstep(60.0, 260.0, dist);
          vec3 g = texture2D(tG, vWP.xz * 0.21).rgb * 0.6 + texture2D(tG, vWP.xz * 0.043).rgb * 0.4;
          vec3 mac = texture2D(tM, vWP.xz * 0.0021).rgb * 0.6 + texture2D(tM, vWP.xz * 0.00043).rgb * 0.4;
          vec3 wn = abs(vWN); vec3 r = texture2D(tR, vec2(vWP.x, vWP.y) * 0.06).rgb * wn.z + texture2D(tR, vec2(vWP.z, vWP.y) * 0.06).rgb * wn.x + texture2D(tR, vWP.xz * 0.06).rgb * wn.y;
          vec3 det = mix(mix(vec3(0.5), g, near), r, slope);
          diffuseColor.rgb *= det * 2.0 * (mac * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.74, 0.7) * 1.15, slope * 0.8); }`);
    };
    this.matFar = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    this.T = makeFacadeTextures(); this.facades = {}; this.grids = {}; this.cityMats = null;
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x66f6ff }); this.orbGeo = new THREE.OctahedronGeometry(0.9, 0);
    // ocean with moving normals and sky reflections
    const wn = canvasTex(256, (x, S) => {
      const id = x.createImageData(S, S), H = (u, v) => { let h = 0; for (let k = 1; k <= 6; k++) h += Math.sin((u * k * 1.0 + v * (7 - k)) * 6.283 + k * 1.7) / k + Math.sin((u * (k + 2) - v * k * 2) * 6.283 + k) / (k + 1); return h; };
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const u = i / S, v = j / S, e = 1 / S, dx = (H(u + e, v) - H(u - e, v)) * 0.9, dy = (H(u, v + e) - H(u, v - e)) * 0.9, o = (j * S + i) * 4;
        id.data[o] = 128 + clamp(dx * 127, -127, 127); id.data[o + 1] = 128 + clamp(dy * 127, -127, 127); id.data[o + 2] = 255; id.data[o + 3] = 255;
      } x.putImageData(id, 0, 0);
    }, false);
    // water: two wave layers at different scales and directions (no visible tiling), Fresnel sky reflection
    // from the environment, and a body colour that matches the real water body (murky river, blue ocean)
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x0e3a52, roughness: 0.04, metalness: 0.0 });
    const wu = this.waterMat.userData.u = { tWave: { value: wn }, uT: { value: 0 }, uChop: { value: 0.5 }, uSky: { value: new THREE.Color(0x9fb8d0) } };
    this.waterMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, wu);
      sh.vertexShader = 'varying vec3 vWW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWW = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'uniform sampler2D tWave; uniform float uT, uChop; varying vec3 vWW;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 p = vWW.xz;
          vec3 a = texture2D(tWave, p / 23.0 + vec2(uT * 0.011, uT * 0.006)).xyz * 2.0 - 1.0;
          vec3 b = texture2D(tWave, p / 61.0 * mat2(0.8, -0.6, 0.6, 0.8) - vec2(uT * 0.004, uT * 0.009)).xyz * 2.0 - 1.0;
          vec3 c = texture2D(tWave, p / 7.3 * mat2(0.6, 0.8, -0.8, 0.6) + vec2(uT * 0.03, -uT * 0.02)).xyz * 2.0 - 1.0;
          float dist = length(vWW - cameraPosition), fade = 1.0 / (1.0 + dist * 0.004);
          vec2 g = (a.xy * 0.55 + b.xy * 0.45 + c.xy * 0.35 * fade) * uChop;
          vec3 nW = normalize(vec3(g.x, 1.0, g.y));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`);
    };
    this.waterMat.customProgramCacheKey = () => 'water-v2';
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), this.waterMat);
    this.water.rotation.x = -Math.PI / 2; this.water.receiveShadow = true; scene.add(this.water);
    // distant terrain
    const N = q.farCells; this.farN = N;
    const fg = new THREE.PlaneGeometry(N * CH, N * CH, N, N); fg.rotateX(-Math.PI / 2);
    fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array((N + 1) * (N + 1) * 3), 3));
    this.far = new THREE.Mesh(fg, this.matFar); this.far.frustumCulled = false; scene.add(this.far);
    this.cc = { x: 1e9, z: 1e9 };
  }
  facade(regKey) {
    if (!this.facades[regKey]) { const r = region(regKey); this.facades[regKey] = facadeMaterial(this.T, { weathered: !!r.weathered, dusty: !!r.dusty }); }
    return this.facades[regKey];
  }
  grid(regKey, lot) { const k = regKey + lot; if (!this.grids[k]) this.grids[k] = new THREE.MeshStandardMaterial({ map: gridTexture(lot, region(regKey)), roughness: 0.88 }); return this.grids[k]; }
  // real colour of the water you are standing by
  setWater(c) {
    const W = { london: [0x3a3a2a, 0.28], paris: [0x384034, 0.25], mumbai: [0x324c4c, 0.55], newyork: [0x22383e, 0.5], tokyo: [0x26404a, 0.45], dubai: [0x1f6a72, 0.4], sydney: [0x15405a, 0.5] };
    let col = 0x0e3a52, chop = 0.6;
    if (c && W[c.zone.key]) [col, chop] = W[c.zone.key];
    else { const lat = Math.abs(Geo.lat0 || 0); col = lat < 25 ? 0x0f5a6e : lat < 50 ? 0x0e3a52 : 0x1a3540; }
    this.waterMat.color.setHex(col); this.waterMat.userData.u.uChop.value = chop;
  }
  // called after travel: switch the real-city layer on or off
  setCity(c) {
    this.setWater(c);
    if (c) {
      const reg = region(c.region); this.cityMats = cityMaterials(reg, c.region); this.cityMats.ground.userData.u.tMask.value = maskTexture(c);
      this.cityMats.ground.userData.u.uMaskO.value.set(c.x0, c.z0, c.mr, 0);
      c.bridges = bridgeSolids(c); c.hidden = Landmarks.hiddenBuildings(c);
    } else this.cityMats = null;
  }

  // ---------- generation ----------
  groundColor(x, z, h, slope, out) {
    const lat = Geo.toLat(z), lon = Geo.toLon(x); Geo.color(lat, lon, out);
    // washed-out, colourless pixels (cloud and haze baked into the satellite map): use local vegetation instead
    { const mx = Math.max(out[0], out[1], out[2]), mn = Math.min(out[0], out[1], out[2]), sat = mx - mn; if (mx > 0.5 && sat < 0.12) { const k = clamp((mx - 0.5) * 4, 0, 1) * clamp((0.12 - sat) * 12, 0, 1), trop = Math.abs(lat) < 25; out[0] = lerp(out[0], trop ? 0.36 : 0.32, k); out[1] = lerp(out[1], trop ? 0.4 : 0.42, k); out[2] = lerp(out[2], trop ? 0.2 : 0.22, k); } }
    // land the satellite colour map shows as sea (coarse coastlines): use a dry-grass land colour instead of blue
    if (out[2] > out[1] * 1.02 && out[2] > out[0] * 1.1) { const k = clamp((out[2] - Math.max(out[0], out[1])) * 25, 0, 1); out[0] = lerp(out[0], 0.36, k); out[1] = lerp(out[1], 0.37, k); out[2] = lerp(out[2], 0.24, k); }
    const n = 0.86 + 0.28 * fbm((Geo.ox * CH + x) / 140, (Geo.oz * CH + z) / 140, 3);
    out[0] = out[0] * 1.35 * n + 0.03; out[1] = out[1] * 1.3 * n + 0.035; out[2] = out[2] * 1.2 * n + 0.02;
    const rock = smooth(0.55, 1.1, slope), sand = (1 - smooth(0.4, 3.2, h)) * (h > -4 ? 1 : 0.3), snow = smooth(0, 500, h - (4700 - Math.abs(lat) * 62));
    const mix = (r, g, b, t) => { out[0] = lerp(out[0], r, t); out[1] = lerp(out[1], g, t); out[2] = lerp(out[2], b, t); };
    mix(0.36, 0.34, 0.32, rock); mix(0.74, 0.68, 0.5, sand); mix(0.93, 0.95, 0.98, snow * (1 - rock * 0.5));
    return out;
  }
  genChunk(cx, cz) {
    const x0 = cx * CH, z0 = cz * CH, mid = Geo.urbanLL(Geo.toLat(z0 + CH / 2), Geo.toLon(x0 + CH / 2));
    const ax = Geo.ox + cx, az = Geo.oz + cz, R = rng((hash2(ax, az, Math.round(Geo.band * 1000)) * 4294967296) | 0);
    const inCity = City.chunkInside(cx, cz);
    const regKey = inCity ? City.active.region : regionFor(mid.city ? mid.city[4] : (() => { const nc = Geo.nearestCity(Geo.toLat(z0 + CH / 2), Geo.toLon(x0 + CH / 2)); return nc.city && nc.km < 600 ? nc.city[4] : ''; })(), Geo.toLat(z0));
    const ch = { cx, cz, x0, z0, u: mid.u, tier: mid.tier, city: mid.city, urban: inCity || mid.u > 0.1, real: inCity, regKey, boxes: [], foot: [], props: [], orbs: [], marks: [], ground: null, bmesh: null, extra: [] };
    for (const L of Landmarks.inChunk(cx, cz)) ch.marks.push(L);
    if (inCity) this.genCity(ch, R);
    else if (ch.urban) this.genGrid(ch, R, mid);
    else this.genRural(ch, R);
    for (const L of ch.marks) { for (const s of L.solids) { ch.boxes.push(s); if (s.minx < x0 || s.maxx > x0 + CH || s.minz < z0 || s.maxz > z0 + CH) this.bigs.add(s); } if (L.surf) { L.surf._ch = ch; this.surfs.add(L.surf); } }
    return ch;
  }
  genRural(ch, R) {
    const col = [0, 0, 0]; Geo.color(Geo.toLat(ch.z0 + CH / 2), Geo.toLon(ch.x0 + CH / 2), col);
    const green = clamp((col[1] - Math.max(col[0], col[2])) * 9 + 0.25 - Math.max(0, col[0] - 0.35) * 2, 0, 1), lat = Math.abs(Geo.toLat(ch.z0));
    const n = Math.round(green * this.q.treeDensity * (0.5 + R()));
    const reserved = (x, z) => (G.air && G.air.reservedAt(x, z)) || (G.bases && G.bases.reservedAt(x, z));
    // farmland: a patchwork of fields (painted into the ground colours), hedgerow trees along their edges, a farmstead
    const cx = ch.x0 + CH / 2, cz = ch.z0 + CH / 2, h0 = Geo.height(cx, cz), flat = Math.abs(Geo.height(cx + 60, cz) - h0) + Math.abs(Geo.height(cx, cz + 60) - h0) < 14;
    const arid = col[0] > col[1] * 1.05 && green < 0.2, reg = region(ch.regKey);
    ch.fields = [];
    if (flat && h0 > 2 && h0 < 2500 && lat < 62 && !reserved(cx, cz)) {
      const farmy = hash2(Geo.ox + ch.cx >> 2, Geo.oz + ch.cz >> 2, 77) < (arid ? 0.25 : 0.7);
      if (farmy) { const cols = arid ? [[0.62, 0.5, 0.32], [0.5, 0.42, 0.3], [0.45, 0.55, 0.28]] : [[0.78, 0.66, 0.32], [0.38, 0.55, 0.2], [0.45, 0.33, 0.22], [0.55, 0.68, 0.28], [0.7, 0.62, 0.25]];
        const sx = 2 + (R() * 2 | 0), sz = 2 + (R() * 2 | 0), wx = CH / sx, wz = CH / sz;
        for (let i = 0; i < sx; i++) for (let j = 0; j < sz; j++) { if (R() < 0.15) continue; const f = { x0: ch.x0 + i * wx + 2, z0: ch.z0 + j * wz + 2, x1: ch.x0 + (i + 1) * wx - 2, z1: ch.z0 + (j + 1) * wz - 2, col: cols[R() * cols.length | 0], rows: R() < 0.5 ? 0 : 1 }; ch.fields.push(f);
          if (!arid && R() < 0.6) for (let k = 0; k < 6; k++) ch.props.push({ t: 20, x: f.x0 + R() * (f.x1 - f.x0), z: R() < 0.5 ? f.z0 : f.z1, s: 0.7 + R() * 0.4, sp: lat > 50 ? 'conifer' : 'broadleaf', r: R() }); }
        if (R() < 0.35) this.farmstead(ch, R, cx + (R() - 0.5) * 80, cz + (R() - 0.5) * 80, reg);
      }
      // a village every so often: a cluster of houses in the local style
      else if (hash2(Geo.ox + ch.cx, Geo.oz + ch.cz, 313) < 0.07) for (let k = 0; k < 9; k++) { const a = R() * 6.28, r = 12 + R() * 60; this.house(ch, R, cx + Math.cos(a) * r, cz + Math.sin(a) * r, reg, 7 + R() * 4, 7 + R() * 4, 4 + R() * 3); }
    }
    for (let i = 0; i < n; i++) {
      const tx = ch.x0 + R() * CH, tz = ch.z0 + R() * CH, h = Geo.height(tx, tz); if (h < 1.5 || h > 3600) continue;
      if (ch.fields.some(f => tx > f.x0 && tx < f.x1 && tz > f.z0 && tz < f.z1)) continue;
      ch.props.push({ t: 20, x: tx, z: tz, s: 0.8 + R() * 0.9, sp: lat > 48 || h > 1500 || R() < 0.15 ? 'conifer' : lat < 20 && R() < 0.4 ? 'palm' : 'broadleaf', r: R() });
    }
    ch.props = ch.props.filter(p => !reserved(p.x, p.z));
  }
  // a single small building on the open land, styled for the region
  house(ch, R, x, z, reg, w, d, h, wallIx, roofCol) {
    const g = Geo.height(x, z); if (g < 1 || Math.abs(Geo.height(x + w, z + d) - g) > 3) return;
    for (const b of ch.boxes) if (x + w / 2 > b.minx - 2 && x - w / 2 < b.maxx + 2 && z + d / 2 > b.minz - 2 && z - d / 2 < b.maxz + 2) return;
    const wall = wallIx ?? reg.walls[R() * reg.walls.length | 0], col = new THREE.Color(wall[2][R() * wall[2].length | 0]).multiplyScalar(0.9 + R() * 0.15);
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const bx = { minx: x0, maxx: x1, minz: z0, maxz: z1, miny: g - 2, maxy: g + h + 3 };
    ch.foot.push({ rings: [[x0, z0, x1, z0, x1, z1, x0, z1]], y0: g - 2, y1: g + h, g, col, roofCol: new THREE.Color(roofCol ?? reg.roofs[R() * reg.roofs.length | 0]), style: 8, tex: wall[1], seed: R(), roof: R() < 0.8 ? 1 : 2, box: bx });
    ch.boxes.push(bx);
  }
  farmstead(ch, R, x, z, reg) {
    this.house(ch, R, x, z, reg, 11, 8, 6);
    this.house(ch, R, x + 20, z + 4, reg, 18, 11, 8, [6, 0, [0x8a2a22, 0x6a3a2a, 0x7a7a74]], 0x3a3a3a);
    const g = Geo.height(x + 20, z - 12); ch.foot.push({ rings: [[x + 17, z - 15, x + 23, z - 15, x + 23, z - 9, x + 17, z - 9]], y0: g - 1, y1: g + 13, g, col: new THREE.Color(0xb8bcc0), roofCol: new THREE.Color(0xa8acb0), style: 6, tex: 3, seed: R(), roof: 4 });
    ch.boxes.push({ minx: x + 17, maxx: x + 23, minz: z - 15, maxz: z - 9, miny: g - 1, maxy: g + 16 });
  }
  // generated city on the block grid, in the style of the region
  genGrid(ch, R, mid) {
    const reg = region(ch.regKey), euro = ['uk', 'europe', 'france'].includes(ch.regKey), ax = Geo.ox + ch.cx, az = Geo.oz + ch.cz;
    const pick = (list) => { let t = 0; for (const w of list) t += w[3]; let r = R() * t; for (const w of list) { r -= w[3]; if (r <= 0) return w; } return list[0]; };
    const add = (x0, z0, x1, z1, h, wall, opts = {}) => {
      if (Landmarks.clearAt(ch, (x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2)) return;
      if (G.air && G.air.reservedAt((x0 + x1) / 2, (z0 + z1) / 2)) return;
      // low-rise regions: most buildings stay at a few storeys, with the odd tower
      if (reg.maxH && h > reg.maxH && R() > (reg.towers || 0)) { h = reg.maxH * (0.45 + R() * 0.55); if (wall === undefined || reg.tall.includes(wall)) wall = pick(reg.walls); }
      const g = Geo.height((x0 + x1) / 2, (z0 + z1) / 2); if (g < 0.6) return;
      const col = new THREE.Color(wall[2][Math.floor(R() * wall[2].length)]).multiplyScalar(0.92 + R() * 0.16);
      let roof = 0; if (h < 16 && R() < reg.pitched) roof = R() < 0.6 ? 1 : 2; if (reg.mansard && h > 14 && h < 30 && R() < 0.85) roof = 5;
      const bx = { minx: x0, maxx: x1, minz: z0, maxz: z1, miny: g - 4, maxy: g + h + (roof ? 3 : 0) };
      ch.foot.push({ rings: [[x0, z0, x1, z0, x1, z1, x0, z1]], y0: g - 4, y1: g + h, g, col, roofCol: new THREE.Color(reg.roofs[Math.floor(R() * reg.roofs.length)]), style: wall[0], tex: wall[1], seed: R(), shop: opts.shop, roof, box: bx });
      ch.boxes.push(bx);
      return ch.boxes[ch.boxes.length - 1];
    };
    for (let b = 0; b < 4; b++) {
      const bx = ch.x0 + (b & 1) * BLOCK, bz = ch.z0 + (b >> 1) * BLOCK, mx = bx + BLOCK / 2, mz = bz + BLOCK / 2;
      if (Geo.height(mx, mz) < 0.8) continue;
      const u = clamp(Geo.urban(mx, mz) + (R() - 0.5) * 0.12, 0, 1);
      for (const [lx, lz] of [[bx + ROAD + 1.2, bz + ROAD + 1.2], [bx + BLOCK - ROAD - 1.2, bz + BLOCK - ROAD - 1.2]]) ch.props.push({ t: 1, x: lx, z: lz, r: R() });
      const s0 = bx + INSET, s1 = bx + BLOCK - INSET, t0 = bz + INSET, t1 = bz + BLOCK - INSET, span = s1 - s0;
      if (R() < 0.07 + (u < 0.3 ? 0.08 : 0)) {          // park
        for (let i = 0; i < 12; i++) ch.props.push({ t: 20, x: s0 + R() * span, z: t0 + R() * span, s: 0.8 + R() * 0.6, sp: reg.trees, r: R() });
        for (let i = 0; i < 3; i++) ch.props.push({ t: 2, x: s0 + 4 + R() * (span - 8), z: t0 + 4 + R() * (span - 8), rot: R() * 6, r: R() });
        continue;
      }
      const maxH = 9 + Math.pow(mid.tier, 1.5) * 360 * Math.pow(u, 2.3);
      if (euro) {
        // perimeter block: a continuous street wall of narrow buildings around a courtyard
        const n0 = ch.foot.length, fw = ch.regKey === 'uk' ? 6 : 13, depth = ch.regKey === 'uk' ? 11 : 15, base = ch.regKey === 'france' ? 18 + R() * 6 : ch.regKey === 'uk' ? (u > 0.6 ? 15 : 11) : (u > 0.5 ? 17 + R() * 5 : 12 + R() * 4), wall = pick(reg.walls);
        for (let side = 0; side < 4; side++) {
          let s = s0 + (side % 2 ? depth : 0); const end = s1 - (side % 2 ? depth : 0);
          while (s < end - 3) {
            const w = Math.min(fw * (0.8 + R() * 0.5), end - s), h = Math.max(6, base + (R() - 0.5) * 5 + (R() < 0.08 ? 6 : 0));
            const ww = R() < 0.25 ? pick(reg.walls) : wall, shop = u > 0.4 && R() < 0.55;
            const k0 = ch.foot.length;
            if (side === 0) add(s, t0, s + w, t0 + depth, h, ww, { shop }); else if (side === 2) add(s, t1 - depth, s + w, t1, h, ww, { shop });
            else if (side === 1) add(s1 - depth, s, s1, s + w, h, ww, { shop }); else add(s0, s, s0 + depth, s + w, h, ww, { shop });
            if (ch.foot.length > k0) ch.foot[ch.foot.length - 1].perim = true;
            s += w;
          }
        }
        // distant version: each side of the block as one building of average height
        const side = ch.foot.slice(n0); if (!ch.footFar) ch.footFar = [];
        if (side.length) { const avg = side.reduce((a, f) => a + f.y1 - f.g, 0) / side.length, f0 = side[0], g = f0.g;
          for (const [x0, z0, x1, z1] of [[s0, t0, s1, t0 + depth], [s0, t1 - depth, s1, t1], [s1 - depth, t0 + depth, s1, t1 - depth], [s0, t0 + depth, s0 + depth, t1 - depth]]) ch.footFar.push({ ...f0, rings: [[x0, z0, x1, z0, x1, z1, x0, z1]], y1: g + avg, roof: 0, shop: false }); }
        if (R() < 0.6) for (let i = 0; i < 2; i++) ch.props.push({ t: 20, x: mx + (R() - 0.5) * 20, z: mz + (R() - 0.5) * 20, s: 0.7 + R() * 0.4, sp: reg.trees, r: R() });
        continue;
      }
      const n = u > 0.72 ? (R() < 0.45 ? 1 : 2) : u > 0.36 ? 2 : ch.regKey === 'india' ? 3 : 3, ls = span / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (R() < 0.06) continue;
        const lx = s0 + (i + 0.5) * ls, lz = t0 + (j + 0.5) * ls;
        if (n === 3 && ch.regKey !== 'india') {
          const w = 8 + R() * 5, d = 8 + R() * 4, h = 3.2 + (R() < 0.4 ? 3 : 0);
          add(lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2, h, pick(reg.walls));
          if (R() < 0.7) ch.props.push({ t: 20, x: lx + (R() - 0.5) * (ls - 4), z: lz + ls * 0.38, s: 0.6 + R() * 0.4, sp: reg.trees, r: R() });
          continue;
        }
        const pad = 1.5 + R() * 3, w = ls - pad * 2 - R() * 4, d = ls - pad * 2 - R() * 4;
        let h = (ch.regKey === 'india' ? 10 : 9) + maxH * Math.pow(R(), n === 1 ? 1.3 : 2.4); h = Math.round(h / 3.3) * 3.3;
        const wall = h > 45 ? pick(reg.tall) : pick(reg.walls), shop = h < 40 && u > 0.35 && R() < 0.6;
        if (h > 70 && R() < 0.6) {   // setback tower
          let y = 0; const tiers = [[w, d, h * 0.6], [w * 0.76, d * 0.76, h * 0.26], [w * 0.5, d * 0.5, h * 0.14]];
          for (const [tw, td, th] of tiers) { const bx2 = add(lx - tw / 2, lz - td / 2, lx + tw / 2, lz + td / 2, y + th, wall, { shop: !y && shop }); if (bx2 && y) { const f = ch.foot[ch.foot.length - 1]; f.y0 = f.g + y; bx2.miny = f.g + y; } y += th; }
        } else add(lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2, h, wall, { shop });
        if (h > 55 && R() < 0.3) { const id = ax + '.' + az + '.' + b + i + j, bb = ch.boxes[ch.boxes.length - 1]; if (bb && !this.collected.has(id)) ch.orbs.push([lx, bb.maxy + 2.2, lz, id]); }
      }
      if (u < 0.75) for (let i = 0; i < 3; i++) if (R() < 0.6) ch.props.push({ t: 20, x: bx + ROAD + 1.6, z: bz + 20 + i * 26, s: 0.7 + R() * 0.3, sp: reg.trees, r: R() });
    }
  }
  // chunk of a real city
  genCity(ch, R) {
    const c = City.active, k = ch.cx + ',' + ch.cz, B = c.b, reg = region(c.region);
    for (const i of c.bOver.get(k) || []) if (!c.hidden.has(i)) ch.boxes.push(City.solid(i));
    for (const s of c.bridges.get(k) || []) ch.boxes.push(s);
    // real street furniture and trees
    const P = c.p, lamps = [];
    for (const i of c.pHome.get(k) || []) { const t = P.t[i], x = P.v[i * 2], z = P.v[i * 2 + 1]; if (t === 1) lamps.push(x, z); ch.props.push({ t, x, z, s: 0.75 + R() * 0.5, sp: reg.trees, r: R(), real: true }); }
    // fill in lamps along streets where the map has none, on the correct side for driving
    const Rr = c.r; const near = (x, z, d) => { for (let i = 0; i < lamps.length; i += 2) if ((lamps[i] - x) ** 2 + (lamps[i + 1] - z) ** 2 < d * d) return true; return false; };
    for (const e of c.eHome.get(k) || []) {
      const cls = Rr.cls[e]; if (cls < 1 || cls > 7 || (Rr.flags[e] & 2) || Rr.len[e] < 12) continue;
      const w = [0, 15, 13, 11.5, 10, 8.5, 7, 6][cls], o = {}, step = cls <= 3 ? 26 : 32;
      for (let s = 8, side = 1; s < Rr.len[e] - 6; s += step, side = -side) {
        City.along(e, s, 1, side * (w / 2 + 0.9), o); if (near(o.x, o.z, 14)) continue;
        if (City.maskAt(o.x, o.z) === 0) continue; lamps.push(o.x, o.z); ch.props.push({ t: 1, x: o.x, z: o.z, rot: Math.atan2(-o.hz * side, o.hx * side) + Math.PI / 2, r: R() });
      }
    }
    // traffic signals stand at the kerb, not in the middle of the junction
    for (const p of ch.props) if (p.t === 6) { let best = null, bd = 1e9; for (const e of c.eOver.get(k) || []) { if (Rr.cls[e] > 8 || !Rr.cls[e]) continue; for (let j = Rr.ps[e]; j < Rr.ps[e + 1] - 1; j++) { const ax = Rr.v[j * 2], az = Rr.v[j * 2 + 1], bx = Rr.v[j * 2 + 2], bz = Rr.v[j * 2 + 3], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (l || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = (qx - p.x) ** 2 + (qz - p.z) ** 2; if (d < bd) { bd = d; const L = Math.sqrt(l) || 1; best = { qx, qz, nx: -dz / L, nz: dx / L, w: [0, 15, 13, 11.5, 10, 8.5, 7, 6, 4.5][Rr.cls[e]] }; } } } if (best && bd < 400) { const sgn = ((p.x - best.qx) * best.nx + (p.z - best.qz) * best.nz) >= 0 ? 1 : -1; p.x = best.qx + best.nx * sgn * (best.w / 2 + 0.6); p.z = best.qz + best.nz * sgn * (best.w / 2 + 0.6); p.rot = Math.atan2(best.nx * sgn, best.nz * sgn); } }
    // trees fill parks and woods
    for (let i = 0; i < 26; i++) {
      const x = ch.x0 + R() * CH, z = ch.z0 + R() * CH, m = City.maskAt(x, z);
      if ((m === 2 && R() < 0.45) || m === 5) { let blocked = false; for (const b of ch.boxes) if (x > b.minx - 2 && x < b.maxx + 2 && z > b.minz - 2 && z < b.maxz + 2 && insideSolid(b, x, z)) { blocked = true; break; } if (!blocked) ch.props.push({ t: 20, x, z, s: 0.8 + R() * 0.6, sp: reg.trees, r: R() }); }
    }
    // signal shards on some of the taller rooftops
    for (const i of c.bHome.get(k) || []) if (B.hgt[i] > 45 && hash2(i, 7, 3) < 0.25 && !c.hidden.has(i)) { const id = c.zone.key + i; if (!this.collected.has(id)) ch.orbs.push([(B.box[i * 4] + B.box[i * 4 + 2]) / 2 + c.ox, BASE + B.hgt[i] + 2.2, (B.box[i * 4 + 1] + B.box[i * 4 + 3]) / 2 + c.oz, id]); }
  }
  // merged mesh of every building in the chunk
  buildBuildings(ch, far) {
    const mb = new MeshBuilder(); let n = 0; const tops = [];
    // street-facing ground floors of shop buildings, for the modelled shopfronts
    ch.shopWalls = far ? null : []; this.shopVer++;
    const MAS = new Set([0, 1, 5, 9, 11]), shopWalls = (ring, y, style, seed) => { if (far) return; const n = ring.length / 2; let a = 0; for (let q = 0; q < n; q++) { const r = (q + 1) % n; a += ring[q * 2] * ring[r * 2 + 1] - ring[r * 2] * ring[q * 2 + 1]; } const sg = a > 0 ? 1 : -1;
      for (let q = 0; q < n; q++) { const r = (q + 1) % n, ax = ring[q * 2], az = ring[q * 2 + 1], bx = ring[r * 2], bz = ring[r * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 3.5) continue;
        const nx = sg * (bz - az) / L, nz = -sg * (bx - ax) / L, mx = (ax + bx) / 2 + nx * 6, mz = (az + bz) / 2 + nz * 6;
        if (ch.real && !(City.onRoad(mx, mz) || City.onRoad(mx + nx * 4, mz + nz * 4) || City.maskAt(mx, mz) === 6)) continue;
        ch.shopWalls.push({ ax, az, bx, bz, nx, nz, y, classic: MAS.has(style), seed: (seed * 7.31 + q * 0.137) % 1 }); } };
    if (ch.real) {
      const c = City.active, B = c.b, reg = region(c.region), k = ch.cx + ',' + ch.cz;
      for (const i of c.bHome.get(k) || []) {
        if (c.hidden.has(i)) continue;
        const rings = []; for (let r = B.ringStart[i]; r < B.ringStart[i + 1]; r++) { const o = B.rings[r * 2], m = B.rings[r * 2 + 1]; rings.push(B.v.subarray(o * 2, (o + m) * 2)); }
        const look = this.realLook(c, reg, i);
        const info = mb.building({ rings, y0: BASE + (B.minh[i] > 0.5 ? B.minh[i] : -4), y1: BASE + B.hgt[i], g: BASE, col: look.col, roofCol: look.roof, style: look.style, tex: look.tex, seed: hash2(i, 3, 1), shop: look.shop, roof: B.roof[i], parapet: !far });
        if (look.shop && B.hgt[i] > 6 && B.minh[i] < 0.5) shopWalls(rings[0], BASE, look.style, hash2(i, 17, 3));
        { const sd = City.solid(i); if (info) { sd.y1 = info.y1; sd.maxy = info.roof ? info.y1 + info.rh : info.y1; if (info.roof) { sd.roofK = info.roof; sd.ob = info.ob; sd.rh = info.rh; } } }
        n++;
        if (!far && reg.tanks && B.hgt[i] < 45 && !B.roof[i]) { const w = B.box[i * 4 + 2] - B.box[i * 4], d = B.box[i * 4 + 3] - B.box[i * 4 + 1], k = Math.floor(Math.min(3, w * d / 120)); for (let t = 0; t < k; t++) { const tx = B.box[i * 4] + c.ox + w * (0.3 + 0.4 * hash2(i, t, 1)), tz = B.box[i * 4 + 1] + c.oz + d * (0.3 + 0.4 * hash2(i, t, 2)); if (rings.length === 1 && insideSolid({ rings }, tx, tz)) tops.push([tx, BASE + B.hgt[i], tz, 0]); } }
        if (!far && c.region === 'us' && B.hgt[i] > 18 && B.hgt[i] < 110 && hash2(i, 7, 3) < 0.38) { const w = B.box[i * 4 + 2] - B.box[i * 4], d = B.box[i * 4 + 3] - B.box[i * 4 + 1]; if (w * d > 180) { const tx = B.box[i * 4] + c.ox + w * (0.25 + 0.5 * hash2(i, 1, 4)), tz = B.box[i * 4 + 1] + c.oz + d * (0.25 + 0.5 * hash2(i, 2, 4)); if (rings.length === 1 && insideSolid({ rings }, tx, tz)) { tops.push([tx, BASE + B.hgt[i], tz, 2]); tops.push([tx, BASE + B.hgt[i], tz, 3]); } } }
        if (!far && c.region === 'uk' && B.roof[i] && B.hgt[i] < 20) { const cx2 = (B.box[i * 4] + B.box[i * 4 + 2]) / 2 + c.ox, cz2 = (B.box[i * 4 + 1] + B.box[i * 4 + 3]) / 2 + c.oz; if (hash2(i, 5, 5) < 0.8) tops.push([cx2 + (hash2(i, 1, 9) - 0.5) * 3, BASE + B.hgt[i] + 1.2, cz2 + (hash2(i, 2, 9) - 0.5) * 3, 1]); }
      }
    } else {
      // far chunks: merged perimeter blocks plus any detached buildings
      const list = far && ch.footFar ? ch.footFar.concat(ch.foot.filter(f => !f.perim)) : ch.foot;
      for (const f of list) { const info = mb.building({ ...f, parapet: !far && f.parapet }); n++; if (f.shop && !f.perim && f.y0 < f.g + 0.5 && f.y1 - f.g > 6) shopWalls(f.rings[0], f.g, f.style, f.seed); const bx = f.box; if (bx && info && !f.perim) { bx.y1 = info.y1; bx.maxy = info.roof ? info.y1 + info.rh : info.y1; if (info.roof) { bx.roofK = info.roof; bx.ob = info.ob; bx.rh = info.rh; } else bx.roofK = 0; } }
    }
    if (mb.extra && !ch.plant) { ch.plant = true; for (const e of mb.extra) ch.boxes.push(e); }   // rooftop plant is solid too
    if (!n || mb.empty) return null;
    const m = new THREE.Mesh(mb.geometry(), this.facade(ch.regKey)); m.castShadow = true; m.receiveShadow = true;
    if (tops.length) {
      if (!this.topGeo) { this.topGeo = [new THREE.CylinderGeometry(0.75, 0.8, 1.5, 14).translate(0, 0.75, 0), new THREE.BoxGeometry(0.7, 2.4, 1.4).translate(0, 1.2, 0)]; this.topMat = [new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 0.9 })];
        // New York water tower: cedar barrel with iron hoops and a conical cap, on a steel stand
        const staves = document.createElement('canvas'); staves.width = 128; staves.height = 128; const sx = staves.getContext('2d'); sx.fillStyle = '#7a5a3e'; sx.fillRect(0, 0, 128, 128); for (let i = 0; i < 128; i += 8) { const v = 90 + Math.random() * 40 | 0; sx.fillStyle = `rgb(${v + 30},${v},${v - 30})`; sx.fillRect(i, 0, 7, 128); } sx.fillStyle = '#2a2826'; for (const y of [10, 40, 70, 100, 122]) sx.fillRect(0, y, 128, 3);
        const wt = new THREE.CanvasTexture(staves); wt.wrapS = THREE.RepeatWrapping; wt.repeat.set(3, 1); wt.colorSpace = THREE.SRGBColorSpace;
        this.topGeo[2] = mergeGeometries([new THREE.CylinderGeometry(2.1, 2.2, 4.4, 20).translate(0, 3.4 + 2.2, 0), new THREE.ConeGeometry(2.4, 1.9, 20).translate(0, 3.4 + 4.4 + 0.95, 0)]); this.topMat[2] = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 });
        const legs = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; legs.push(new THREE.CylinderGeometry(0.09, 0.09, 3.4, 5).translate(Math.cos(a) * 1.7, 1.7, Math.sin(a) * 1.7)); } legs.push(new THREE.CylinderGeometry(2.3, 2.3, 0.25, 20).translate(0, 3.3, 0)); legs.push(new THREE.TorusGeometry(1.7, 0.05, 4, 20).rotateX(Math.PI / 2).translate(0, 1.6, 0));
        this.topGeo[3] = mergeGeometries(legs.map(g => g.index ? g.toNonIndexed() : g)); this.topMat[3] = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.6, metalness: 0.5 }); }
      for (const kind of [0, 1, 2, 3]) { const list = tops.filter(t => t[3] === kind); if (!list.length) continue; const im = new THREE.InstancedMesh(this.topGeo[kind], this.topMat[kind], list.length), mx = new THREE.Matrix4(); list.forEach((t, j) => { mx.makeTranslation(t[0], t[1], t[2]); im.setMatrixAt(j, mx); }); im.castShadow = true; im.computeBoundingSphere(); m.add(im); }
    }
    return m;
  }
  // how a real building should look: its mapped colour/material where known, else typical for the city
  realLook(c, reg, i) {
    const B = c.b, h = B.hgt[i], cls = B.cls[i], mat = B.mat[i], r = hash2(i, 11, 5), r2 = hash2(i, 13, 9);
    const area = (B.box[i * 4 + 2] - B.box[i * 4]) * (B.box[i * 4 + 3] - B.box[i * 4 + 1]);
    const list = h > 42 || (cls === 4 && h > 24) ? reg.tall : reg.walls;
    let t = 0; for (const w of list) t += w[3]; let x = r * t, wall = list[0]; for (const w of list) { x -= w[3]; if (x <= 0) { wall = w; break; } }
    let style = wall[0], tex = wall[1], col = new THREE.Color(wall[2][Math.floor(r2 * wall[2].length)]);
    if (mat === 1) { tex = 0; if (style > 1) style = c.region === 'india' ? 4 : 0; col.setHex([0x8a5a44, 0x9b6b4f, 0x7a4d3a, 0xa88a6a][Math.floor(r2 * 4)]); }
    else if (mat === 2) { tex = 1; if (style === 0 || style === 2) style = 1; col.setHex([0xd9d2c0, 0xcfc6b0, 0xc9b896][Math.floor(r2 * 3)]); }
    else if (mat === 3) { tex = 2; if (style === 2) style = 1; }
    else if (mat === 5) { style = 2; tex = 4; }
    else if (mat === 4) { tex = 3; if (style === 0) style = 3; }
    if (B.col[i]) { const v = B.col[i]; col.setRGB(((v >> 11) & 31) / 31, ((v >> 5) & 63) / 63, (v & 31) / 31, THREE.SRGBColorSpace); }
    const nm = B.name[i] ? c.names[B.name[i]] : '';
    if (nm && /Palace|Parliament|Abbey|Cathedral|Museum|Gallery|Terminus|Station|Town Hall|University|High Court|Library|Admiralty|Treasury|Foreign/.test(nm) && h < 60) { style = c.region === 'india' ? 5 : 1; tex = 1; col.setHex(c.region === 'india' ? 0xc9a77a : 0xe2dccb); }
    if (cls === 5) { style = 7; tex = 1; }
    if (cls === 6 && h < 40 && (c.region === 'uk' || c.region === 'india')) { style = c.region === 'india' ? 5 : 1; tex = 1; }
    if (cls === 7) style = 6;
    if (cls === 8 || h < 5) style = 8;
    if (c.region === 'india' && area < 70 && h < 8) { style = 8; col.setHex([0x8a8f96, 0x5f7a9a, 0xb0a890, 0x9a6a5a, 0x7a8a9a][Math.floor(r2 * 5)]); tex = 3; }
    col.multiplyScalar(0.92 + r * 0.16);
    const roof = new THREE.Color(B.roof[i] ? reg.roofs[Math.floor(r * reg.roofs.length)] : (c.region === 'india' ? 0x8a8478 : 0x6a6a68));
    return { style, tex, col, roof, shop: cls === 3 || (h < 30 && h > 7 && r2 < (c.region === 'india' ? 0.55 : 0.3) && cls !== 1 && cls !== 5) };
  }
  buildGround(ch) {
    const real = ch.real, N = real ? 48 : this.q.groundSeg * 2, g = new THREE.PlaneGeometry(CH, CH, N, N); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), c = [0, 0, 0];
    ch.hN = N; ch.hgt = new Float32Array(p.count);   // kept so physics stands on exactly the surface that is drawn
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i) + CH / 2, lz = p.getZ(i) + CH / 2, x = ch.x0 + lx, z = ch.z0 + lz, h = Geo.height(x, z); ch.hgt[i] = h;
      p.setXYZ(i, lx, h, lz); uv.setXY(i, lx / BLOCK, -lz / BLOCK);
      if (!ch.urban) { const s = Math.abs(Geo.height(x + 6, z) - h) / 6 + Math.abs(Geo.height(x, z + 6) - h) / 6; this.groundColor(x, z, h, s, c);
        if (ch.fields) for (const f of ch.fields) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) { const v = 0.9 + 0.12 * Math.sin((f.rows ? x : z) * 0.9); c[0] = f.col[0] * v; c[1] = f.col[1] * v; c[2] = f.col[2] * v; break; }
        col.set(c, i * 3); }
    }
    if (!ch.urban) { g.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 8); }
    g.computeVertexNormals();
    const mat = real ? this.cityMats.ground : ch.urban ? this.grid(ch.regKey, ['westafrica', 'eastafrica', 'africa'].includes(ch.regKey) ? (ch.u > 0.36 ? '#8a6a4e' : '#9a6440') : ch.u > 0.36 ? '#7a7870' : '#56703f') : this.matRural;
    const m = new THREE.Mesh(g, mat); m.position.set(ch.x0, 0, ch.z0); m.receiveShadow = true; g.computeBoundingSphere();
    ch.ground = m; this.scene.add(m);
    if (real) for (const s of streetMeshes(ch.cx, ch.cz, this.cityMats)) { ch.extra.push(s); this.scene.add(s); }
  }
  // height of the drawn ground (same triangles as the mesh); exact terrain where no mesh is loaded
  groundAt(x, z) {
    const ch = this.chunks.get(key(Math.floor(x / CH), Math.floor(z / CH)));
    if (!ch || !ch.hgt) return Geo.height(x, z);
    const N = ch.hN, s = CH / N, fx = (x - ch.x0) / s, fz = (z - ch.z0) / s; let ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix > N - 1) ix = N - 1; if (iz > N - 1) iz = N - 1; if (ix < 0) ix = 0; if (iz < 0) iz = 0;
    const tx = fx - ix, tz = fz - iz, w = N + 1, H = ch.hgt, a = H[iz * w + ix], b = H[(iz + 1) * w + ix], d = H[iz * w + ix + 1];
    let h; if (tx + tz <= 1) h = a + (d - a) * tx + (b - a) * tz; else { const c = H[(iz + 1) * w + ix + 1]; h = c + (b - c) * (1 - tx) + (d - c) * (1 - tz); }
    // in a mapped city the streets, pavements and lawns are drawn flat at street level right up to the river wall,
    // while the coarse ground mesh dips towards the water: stand on what is drawn, never inside it
    if (ch.real && h < BASE && City.inside(x, z) && (City.maskAt(x, z) !== 0 || City.onRoad(x, z))) h = Math.max(h, Geo.height(x, z));
    return h;
  }
  // the highest walkable thing under (x, z) that something at height y could stand on: ground, bridge decks,
  // plinths and steps (anything within a step of y), and landmark floors. Used by traffic, which has no body collision.
  surfaceAt(x, z, y = 1e9) {
    let g = this.groundAt(x, z); const lim = y + 0.7;
    this.forBoxes(x - 0.05, z - 0.05, x + 0.05, z + 0.05, b => { if (b.miny > lim) return; const t = topAt(b, x, z); if (t > g && t <= lim && insideSolid(b, x, z)) g = t; });
    for (const s of this.surfs) if (x > s.minx && x < s.maxx && z > s.minz && z < s.maxz) { const t = surfTop(s, x, z); if (t > g && t <= lim) g = t; }
    return g;
  }
  // the terrain changed under this area (a base pad): rebuild the ground meshes there on the next update
  reground(x0, z0, x1, z1) { for (const ch of this.chunks.values()) { if (ch.x0 + CH < x0 || ch.x0 > x1 || ch.z0 + CH < z0 || ch.z0 > z1) continue; if (ch.ground) this.dropGround(ch); } this.cc = { x: NaN, z: NaN }; if (this.farK !== undefined) this.farK = null; }
  dropGround(ch) {
    if (ch.ground) { this.scene.remove(ch.ground); ch.ground.geometry.dispose(); ch.ground = null; ch.hgt = null; }
    for (const m of ch.extra) { this.scene.remove(m); m.geometry.dispose(); } ch.extra.length = 0;
  }
  dropBuildings(ch) { if (ch.bmesh) { this.scene.remove(ch.bmesh); ch.bmesh.geometry.dispose(); ch.bmesh = null; } if (ch.orbMesh) { this.scene.remove(ch.orbMesh); if (ch.orbMesh.isInstancedMesh) ch.orbMesh.dispose(); ch.orbMesh = null; } for (const L of ch.marks) if (L.group) this.scene.remove(L.group); }

  // ---------- streaming ----------
  update(px, pz, budgetMs = 6) {
    this.store.update(px, pz, this.chunks, this.shopVer);
    const cx = Math.floor(px / CH), cz = Math.floor(pz / CH), Rb = this.q.buildR, Rg = this.q.groundR;
    if (cx !== this.cc.x || cz !== this.cc.z) {
      this.cc = { x: cx, z: cz }; this.queue.length = 0;
      for (const [k, ch] of this.chunks) {
        const d = Math.max(Math.abs(ch.cx - cx), Math.abs(ch.cz - cz));
        if (d > Rb + 1) { for (const L of ch.marks) { for (const s of L.solids) this.bigs.delete(s); if (L.surf) this.surfs.delete(L.surf); } this.dropGround(ch); this.dropBuildings(ch); G.props && G.props.dropChunk(ch); this.chunks.delete(k); }
        else { if (d > Rg + 1) this.dropGround(ch); }
      }
      for (let r = 0; r <= Rb; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const ch = this.chunks.get(key(cx + i, cz + j)); if (!ch || !ch.built || (r <= Rg && !ch.ground) || (ch.bmesh && (r > 3) !== ch.farMesh)) this.queue.push([cx + i, cz + j, r]);
      }
      this.updateFar(cx, cz); G.props && G.props.recenter(cx, cz);
    }
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const [x, z, r] = this.queue.shift(), k = key(x, z); let ch = this.chunks.get(k);
      if (!ch) { ch = this.genChunk(x, z); this.chunks.set(k, ch); G.props && G.props.addChunk(ch, r); }
      if (ch.built && ch.bmesh && (r > 3) !== ch.farMesh) {
        const old = ch.bmesh; ch.farMesh = r > 3; ch.bmesh = this.buildBuildings(ch, ch.farMesh); if (ch.bmesh) this.scene.add(ch.bmesh); this.scene.remove(old); old.geometry.dispose();
      }
      if (!ch.built) {
        ch.built = true; ch.farMesh = r > 3; ch.bmesh = this.buildBuildings(ch, ch.farMesh); if (ch.bmesh) this.scene.add(ch.bmesh);
        for (const L of ch.marks) { if (!L.group) L.group = L.build(); this.scene.add(L.group); G.meshSolids && G.meshSolids.add(L.group); }
        if (ch.orbs.length) this.buildOrbs(ch);
      }
      if (r <= Rg && !ch.ground) this.buildGround(ch);
    }
    this.water.position.set(Math.round(px / 36.4) * 36.4, 0, Math.round(pz / 36.4) * 36.4);
    for (let i = this.dyn.length - 1; i >= 0; i--) if (this.dyn[i].until < G.time) { const d = this.dyn[i]; if (d.mesh) { this.scene.remove(d.mesh); } this.dyn.splice(i, 1); }
  }
  buildOrbs(ch) {
    if (ch.orbMesh) this.scene.remove(ch.orbMesh);
    const m = new THREE.InstancedMesh(this.orbGeo, this.orbMat, ch.orbs.length), mx = new THREE.Matrix4();
    ch.orbs.forEach((o, i) => { mx.makeTranslation(o[0], o[1], o[2]); m.setMatrixAt(i, mx); }); m.frustumCulled = false; ch.orbMesh = m; this.scene.add(m);
  }
  loadAll(px, pz) { this.cc = { x: 1e9, z: 1e9 }; this.update(px, pz, 1e9); }
  reset() { this.store.clear(); for (const ch of this.chunks.values()) { this.dropGround(ch); this.dropBuildings(ch); } G.props && G.props.clear(); this.chunks.clear(); this.bigs.clear(); this.surfs.clear(); this.queue.length = 0; this.cc = { x: 1e9, z: 1e9 }; for (const d of this.dyn) if (d.mesh) this.scene.remove(d.mesh); this.dyn.length = 0; }
  updateFar(cx, cz) {
    const N = this.farN, g = this.far.geometry, p = g.attributes.position, col = g.attributes.color, c = [0, 0, 0], Rg = this.q.groundR;
    this.far.position.set((cx + 0.5) * CH - CH / 2, 0, (cz + 0.5) * CH - CH / 2);
    const ox = this.far.position.x, oz = this.far.position.z;
    for (let i = 0; i < p.count; i++) {
      const x = ox + p.getX(i), z = oz + p.getZ(i), h = Geo.height(x, z), u = Geo.urban(x, z);
      const near = Math.max(Math.abs(x / CH - cx - 0.5), Math.abs(z / CH - cz - 0.5)) < Rg - 0.6;
      p.setY(i, near ? h - 60 : City.inside(x, z) && h > 0.5 ? h - 0.12 : h - 1.5);
      this.groundColor(x, z, h, 0, c); const t = smooth(0.1, 0.4, u);
      if (City.inside(x, z)) { const m = City.maskAt(x, z); if (m === 2 || m === 5) col.setXYZ(i, 0.24, 0.34, 0.16); else col.setXYZ(i, 0.42, 0.41, 0.39); } else col.setXYZ(i, lerp(c[0], 0.36, t), lerp(c[1], 0.36, t), lerp(c[2], 0.36, t));
    }
    p.needsUpdate = true; col.needsUpdate = true; g.computeVertexNormals();
  }
  setLighting(night, blackout) {
    const on = blackout ? 0 : 1, wet = G.sky.wet || 0;
    for (const m of Object.values(this.facades)) { const u = m.userData.u; u.uLit.value = on * lerp(0.05, 0.45, night); u.uGlow.value = on * lerp(0.0, 2.2, night); u.uWet.value = wet; }
    if (this.cityMats) this.cityMats.road.userData.u.uWet.value = wet;
    for (const m of Object.values(this.grids)) m.roughness = lerp(0.88, 0.3, wet);
    this.waterMat.userData.u.uT.value = G.time;
    for (const ch of this.chunks.values()) if (ch.orbMesh) ch.orbMesh.rotation.y = 0;
    G.props && G.props.setLighting(night, blackout); this.store.setLighting(night, blackout);
  }

  // ---------- queries ----------
  chunkAt(x, z) { return this.chunks.get(key(Math.floor(x / CH), Math.floor(z / CH))); }
  isRoadChunk(x, z) { const c = this.chunkAt(x, z); return !!(c && c.urban && !c.real && Geo.height(x, z) > 0.8); }
  forBoxes(minx, minz, maxx, maxz, cb) {
    const st = ++this.stamp;
    for (let cx = Math.floor(minx / CH); cx <= Math.floor(maxx / CH); cx++) for (let cz = Math.floor(minz / CH); cz <= Math.floor(maxz / CH); cz++) {
      const ch = this.chunks.get(key(cx, cz)); if (!ch) continue;
      for (const b of ch.boxes) if (b._q !== st && b.maxx > minx && b.minx < maxx && b.maxz > minz && b.minz < maxz) { b._q = st; cb(b); }
    }
    for (const b of this.bigs) if (b._q !== st && b.maxx > minx && b.minx < maxx && b.maxz > minz && b.minz < maxz) { b._q = st; cb(b); }
    for (const b of this.dyn) if (b.solid && b.maxx > minx && b.minx < maxx && b.maxz > minz && b.minz < maxz) cb(b);
  }
  // Move a vertical cylinder out of buildings, street furniture and onto the ground. Mutates p and v.
  collide(p, r, h, v, out, noProps) {
    out.grounded = false; out.wall = null; out.box = null; out.water = false;
    // two passes: being pushed out of one building can push you into the one sharing its wall
    for (let pass = 0; pass < 2; pass++) this.forBoxes(p.x - r, p.z - r, p.x + r, p.z + r, b => {
      const top = topAt(b, p.x, p.z); if (p.y >= top || p.y + h <= b.miny) return;
      const inside = insideSolid(b, p.x, p.z), d2 = nearestWall(b, p.x, p.z, _n);
      if (!inside && d2 >= r * r) return;
      if (p.y > top - 0.7 - Math.max(0, -v.y) * 0.035 && v.y <= 0.5 && (inside || d2 < r * r * 0.25)) { p.y = top; if (v.y < 0) v.y = 0; out.grounded = true; out.box = b; return; }
      // feet level with the roof and only overhanging the edge: no wall to cling to - you simply step off
      if (!inside && p.y > top - 0.45) return;
      let ox = p.x - _n.x, oz = p.z - _n.z; const d = Math.sqrt(d2) || 1e-6; ox /= d; oz /= d;
      if (inside) { ox = -ox; oz = -oz; p.x = _n.x + ox * r; p.z = _n.z + oz * r; } else { p.x = _n.x + ox * r; p.z = _n.z + oz * r; }
      const vn = v.x * ox + v.z * oz; if (vn < 0) { v.x -= vn * ox; v.z -= vn * oz; }
      out.wall = { x: ox, z: oz, box: b };
    });
    // landmark surfaces: feet never end up below anything drawn underfoot
    for (const s of this.surfs) if (p.x > s.minx && p.x < s.maxx && p.z > s.minz && p.z < s.maxz) { const t = surfTop(s, p.x, p.z);
      if (t > p.y - 0.03 && t < p.y + 0.75 + Math.max(0, -v.y) * 0.035 && v.y <= 0.5) { p.y = t; if (v.y < 0) v.y = 0; out.grounded = true; } }
    if (G.meshSolids) G.meshSolids.collide(p, r, h, v, out);
    if (G.props && !noProps) G.props.collide(p, r, h, v, out);
    if (!noProps) this.collideVehicles(p, r, h, v, out);
    const g = this.groundAt(p.x, p.z);
    if (p.y <= g) { p.y = g; if (v.y < 0) v.y = 0; out.grounded = true; }
    out.ground = g; return out;
  }
  // vehicles are solid to anyone on foot: an oriented box per car, tank or parked aircraft; you can stand on roofs
  collideVehicles(p, r, h, v, out) {
    const test = (cx, cy, cz, yaw, hl, hw, H) => {
      const dx = p.x - cx, dz = p.z - cz; if (Math.abs(dx) > hl + hw + r || Math.abs(dz) > hl + hw + r) return;
      if (p.y >= cy + H || p.y + h <= cy) return;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), lf = dx * fx + dz * fz, ls = dx * fz - dz * fx, pf = hl + r - Math.abs(lf), ps = hw + r - Math.abs(ls); if (pf <= 0 || ps <= 0) return;
      if (p.y > cy + H - 0.65 && v.y <= 0.5) { p.y = cy + H; if (v.y < 0) v.y = 0; out.grounded = true; return; }
      let nx, nz; if (pf < ps) { const s = Math.sign(lf) || 1; nx = fx * s; nz = fz * s; p.x += nx * pf; p.z += nz * pf; } else { const s = Math.sign(ls) || 1; nx = fz * s; nz = -fx * s; p.x += nx * ps; p.z += nz * ps; }
      const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; }
    };
    if (G.ents) for (const c of G.ents.cars) { if (c === G.player.car && G.player.mode !== 'foot') continue; const S = c.spec; test(c.pos.x, c.pos.y, c.pos.z, c.yaw, S.len / 2, S.w / 2, S.hgt || (S.hgt = vehHeight(S))); }
    if (G.air) for (const c of G.air.craft) { if (c.dead || c.flown) continue; const D = CRAFT_BOX[c.kind]; if (!D) continue; test(c.pos.x, c.pos.y - (c.T.heli ? 1.5 : c.T.gear || 1.5), c.pos.z, c.yaw !== undefined ? c.root.rotation.y : 0, D[0] / 2, D[1] / 2, D[2]); }
  }
  // is this point inside any building (below its roof)?
  insideAny(p, h = 1.8) { let hit = false; this.forBoxes(p.x - 0.01, p.z - 0.01, p.x + 0.01, p.z + 0.01, b => { if (!hit && p.y + 0.3 < topAt(b, p.x, p.z) - 0.75 && p.y + h > b.miny && insideSolid(b, p.x, p.z)) hit = true; }); return hit; }
  // First hit along a ray against buildings and terrain.
  raycast(o, d, max, hit = {}) {
    let best = max, nx = 0, ny = 0, nz = 0, box = null;
    const ex = o.x + d.x * max, ez = o.z + d.z * max;
    this.forBoxes(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), b => {
      if (b.rings) { const t = rayPrism(b, o, d, best, _rn); if (t >= 0 && t < best) { best = t; nx = _rn.x; ny = _rn.y; nz = _rn.z; box = b; } return; }
      let t0 = 0, t1 = best, ax = -1, sg = 0;
      for (let a = 0; a < 3; a++) {
        const oo = a === 0 ? o.x : a === 1 ? o.y : o.z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z, mn = a === 0 ? b.minx : a === 1 ? b.miny : b.minz, mx = a === 0 ? b.maxx : a === 1 ? b.maxy : b.maxz;
        if (Math.abs(dd) < 1e-8) { if (oo < mn || oo > mx) return; continue; }
        let ta = (mn - oo) / dd, tb = (mx - oo) / dd, s = -1; if (ta > tb) { const t = ta; ta = tb; tb = t; s = 1; }
        if (ta > t0) { t0 = ta; ax = a; sg = s; } if (tb < t1) t1 = tb; if (t0 > t1) return;
      }
      if (ax >= 0 && t0 < best) { best = t0; nx = ax === 0 ? sg : 0; ny = ax === 1 ? sg : 0; nz = ax === 2 ? sg : 0; box = b; }
    });
    // march the terrain; always test the end of the ray too, so short rays (bullets, rockets per frame) hit the ground
    let t = 0, step = Math.min(3, best), prev = 0;
    for (;;) {
      if (o.y + d.y * t < this.groundAt(o.x + d.x * t, o.z + d.z * t)) {
        let a = prev, b2 = t; for (let i = 0; i < 8; i++) { const m = (a + b2) / 2; if (o.y + d.y * m < this.groundAt(o.x + d.x * m, o.z + d.z * m)) b2 = m; else a = m; }
        best = b2; nx = 0; ny = 1; nz = 0; box = null; break;
      }
      if (t >= best) break;
      prev = t; t = Math.min(best, t + step); step = Math.min(step * 1.15, 14);
    }
    hit.hit = best < max; hit.t = best; hit.x = o.x + d.x * best; hit.y = o.y + d.y * best; hit.z = o.z + d.z * best; hit.nx = nx; hit.ny = ny; hit.nz = nz; hit.box = box;
    return hit;
  }
  los(a, b) { const d = _d.set(b.x - a.x, b.y - a.y, b.z - a.z), l = d.length(); if (l < 0.01) return true; d.multiplyScalar(1 / l); return !this.raycast(a, d, l - 0.5, _h).hit; }
  collectOrbs(p) {
    const ch = this.chunkAt(p.x, p.z); if (!ch) return 0; let n = 0;
    for (let i = ch.orbs.length - 1; i >= 0; i--) { const o = ch.orbs[i]; if (Math.abs(o[0] - p.x) < 3 && Math.abs(o[2] - p.z) < 3 && Math.abs(o[1] - p.y - 1) < 4) { this.collected.add(o[3]); ch.orbs.splice(i, 1); n++; } }
    if (n) { if (ch.orbs.length) this.buildOrbs(ch); else if (ch.orbMesh) { this.scene.remove(ch.orbMesh); ch.orbMesh = null; } try { localStorage.setItem('eh.orbs', JSON.stringify([...this.collected].slice(-4000))); } catch (e) { } }
    return n;
  }
}
const _d = new THREE.Vector3(), _h = {}, _n = {}, _rn = {};
