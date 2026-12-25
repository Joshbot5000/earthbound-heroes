// Real-Earth data layer: coastlines, elevation, satellite colour and 7,300 real cities,
// all bundled so the game works with no network.
import landUrl from '../assets/land.png';
import topoUrl from '../assets/topo.png';
import dayUrl from '../assets/day.jpg';
import nightUrl from '../assets/night.jpg';
import CITIES from '../assets/cities.json';
import { clamp, smooth, fbm } from './util.js';
import { City, BASE } from './city.js';

export const CH = 192;          // chunk size in metres (two city blocks)
export const BLOCK = 96;
const M = 111320;               // metres per degree of latitude

const img = {};
function loadImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}
function pixels(image, channels) {
  const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const n = c.width * c.height, out = new Uint8Array(n * channels);
  for (let i = 0; i < n; i++) for (let k = 0; k < channels; k++) out[i * channels + k] = d[i * 4 + k];
  return { w: c.width, h: c.height, d: out, ch: channels };
}
function sample(im, lat, lon, k = 0) {
  let fx = ((lon + 180) / 360) * im.w - 0.5, fy = ((90 - lat) / 180) * im.h - 0.5;
  fy = clamp(fy, 0, im.h - 1.001);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const xa = ((x0 % im.w) + im.w) % im.w, xb = (xa + 1) % im.w, c = im.ch;
  const a = im.d[(y0 * im.w + xa) * c + k], b = im.d[(y0 * im.w + xb) * c + k];
  const e = im.d[((y0 + 1) * im.w + xa) * c + k], f = im.d[((y0 + 1) * im.w + xb) * c + k];
  return (a + (b - a) * tx) * (1 - ty) + (e + (f - e) * tx) * ty;
}

const grid = new Map();
export const Geo = {
  cities: CITIES, dayImage: null, nightImage: null,
  lat0: 0, lon0: 0, cosB: 1, ox: 0, oz: 0, band: 0,
  async load() {
    const [l, t, d, n] = await Promise.all([landUrl, topoUrl, dayUrl, nightUrl].map(loadImage));
    img.land = pixels(l, 1); img.topo = pixels(t, 1); img.day = pixels(d, 3);
    this.dayImage = d; this.nightImage = n;
    CITIES.forEach((c, i) => {
      const k = Math.floor(c[1]) + ',' + Math.floor(c[2]);
      (grid.get(k) || grid.set(k, []).get(k)).push(i);
    });
  },
  land: (lat, lon) => sample(img.land, lat, lon) / 255,
  elev: (lat, lon) => sample(img.topo, lat, lon) / 255,
  color(lat, lon, out) { out[0] = sample(img.day, lat, lon, 0) / 255; out[1] = sample(img.day, lat, lon, 1) / 255; out[2] = sample(img.day, lat, lon, 2) / 255; return out; },

  // ---- local metric frame: x = east, z = south, anchored to a global chunk grid so places persist
  setOrigin(lat, lon, zone) {
    lat = clamp(lat, -84, 84);
    this.band = zone ? zone.lat0 : Math.round(lat); this.cosB = Math.cos(this.band * Math.PI / 180);
    this.oz = Math.round(-lat * M / CH); this.ox = Math.round(lon * M * this.cosB / CH);
    this.lat0 = lat; this.lon0 = lon; ucache.clear();
    // local position of the exact requested point
    return { x: lon * M * this.cosB - this.ox * CH, z: -lat * M - this.oz * CH };
  },
  toLat: z => -(Geo.oz * CH + z) / M,
  toLon(x) { let l = (this.ox * CH + x) / (M * this.cosB); return ((l + 540) % 360) - 180; },

  citiesNear(lat, lon, cb) {
    const span = Math.min(3, Math.ceil(0.35 / Math.max(0.15, Math.cos(lat * Math.PI / 180))));
    const la = Math.floor(lat), lo = Math.floor(lon);
    for (let i = -1; i <= 1; i++) for (let j = -span; j <= span; j++) {
      const b = grid.get((la + i) + ',' + (((lo + j + 540) % 360) - 180)); if (b) for (const c of b) cb(CITIES[c]);
    }
  },
  distKm(lat1, lon1, lat2, lon2) {
    const dy = (lat2 - lat1) * 111.32; let dl = lon2 - lon1; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const dx = dl * 111.32 * Math.cos((lat1 + lat2) * 0.5 * Math.PI / 180); return Math.hypot(dx, dy);
  },
  nearestCity(lat, lon) {
    let best = null, bd = 1e9;
    this.citiesNear(lat, lon, c => { const d = this.distKm(lat, lon, c[1], c[2]); if (d < bd) { bd = d; best = c; } });
    if (!best) for (let i = 0; i < 400; i++) { const c = CITIES[i], d = this.distKm(lat, lon, c[1], c[2]); if (d < bd) { bd = d; best = c; } }
    return { city: best, km: bd };
  },
  cityRadiusKm: pop => clamp(0.9 * Math.pow(Math.max(pop, 4000) / 1e5, 0.42), 0.55, 13),
  cityTier: pop => clamp((Math.log10(Math.max(pop, 4000)) - 3.7) / 3.6, 0.06, 1),
  // urban density 0..1, city size tier 0..1 and the dominant city at a lat/lon
  urbanLL(lat, lon) {
    let u = 0, tier = 0, city = null;
    this.citiesNear(lat, lon, c => {
      // the core (cityRadiusKm), then suburbs that thin out to about 2.4x as far: low-rise streets, then fields
      const r = this.cityRadiusKm(c[3]), R = r * (c[3] > 1e6 ? 3.1 : c[3] > 2e5 ? 2.4 : 1.8), d = this.distKm(lat, lon, c[1], c[2]);
      const n = fbm(lon * 28 + c[2], lat * 28 + c[1], 3), Rn = R * (0.6 + n * 0.9);
      if (d > Rn) return; const f = d < r ? 1 - smooth(0.08 * r, r, d) * 0.62 : 0.38 * (1 - smooth(r, Math.max(r * 1.05, Rn), d)) * (0.7 + n * 0.5);
      if (f > u) { u = f; tier = this.cityTier(c[3]); city = c; }
    });
    return { u, tier, city };
  },
  // cached at chunk corners, bilinear in between
  urbanCorner(cx, cz) {
    const k = cx + ',' + cz; let v = ucache.get(k);
    if (!v) { v = this.urbanLL(this.toLat(cz * CH), this.toLon(cx * CH)); ucache.set(k, v); }
    return v;
  },
  urban(x, z) {
    if (City.inside(x, z)) return 1;
    const fx = x / CH, fz = z / CH, cx = Math.floor(fx), cz = Math.floor(fz), tx = fx - cx, tz = fz - cz;
    const a = this.urbanCorner(cx, cz).u, b = this.urbanCorner(cx + 1, cz).u, c = this.urbanCorner(cx, cz + 1).u, d = this.urbanCorner(cx + 1, cz + 1).u;
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  },
  // flat pads laid under military bases and camps (local coords for the current origin): the ground inside each
  // rectangle sits at its height h, blending back into the hills over 'b' metres, so nothing floats or sinks there
  pads: [], padK: '',
  addPad(id, x0, z0, x1, z1, h, b) { const k = this.ox + ',' + this.oz; if (this.padK !== k) { this.pads = []; this.padK = k; } if (this.pads.some(p => p.id === id)) return false; this.pads.push({ id, x0, z0, x1, z1, h, b }); return true; },
  height(x, z) {
    let h = this.height0(x, z);
    if (this.pads.length && this.padK === this.ox + ',' + this.oz) for (const p of this.pads) { const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1); if (dx > p.b || dz > p.b) continue; const d = Math.hypot(dx, dz); if (d < p.b) h = p.h + (h - p.h) * smooth(0, p.b, d); }
    return h;
  },
  // terrain height in metres above sea level at a local position
  height0(x, z) {
    if (City.active) {
      const c = City.active, pad = 600, out = Math.max(c.x0 - x, x - c.x1, c.z0 - z, z - c.z1);
      const ch = (x, z) => { const l = City.landAt(x, z); if (l > 0.999 || (l > 0.05 && City.onRoad(x, z))) return BASE; return -3.2 + (BASE + 3.2) * smooth(0.3, 0.7, l); };
      if (out < 0) return ch(x, z);
      if (out < pad) { const k = smooth(0, pad, out), hb = ch(clamp(x, c.x0, c.x1 - 0.01), clamp(z, c.z0, c.z1 - 0.01)); return hb * (1 - k) + this.rawHeight(x, z) * k; }
    }
    return this.rawHeight(x, z);
  },
  rawHeight(x, z) {
    const lat = this.toLat(z), lon = this.toLon(x);
    const shore = (this.land(lat, lon) - 0.5) * 2;
    let h;
    if (shore < 0) h = Math.max(shore * 70, -60);
    else {
      const u = this.urban(x, z), e = this.elev(lat, lon), inl = smooth(0, 0.45, shore);
      const ax = this.ox * CH + x, az = this.oz * CH + z;
      const amp = (10 + e * 1100) * (1 - 0.94 * smooth(0.05, 0.3, u));
      const hills = (fbm(ax / 1100, az / 1100, 5) - 0.47) * 2 * amp + (fbm(ax / 90, az / 90, 2) - 0.5) * 5 * (1 - u);
      h = shore * 9 + (e * 5200 + hills) * inl;
      h = Math.max(h, Math.min(shore * 30, 0.5 + shore * 2.5));
    }
    // landmark terrain: famous mountains raised to their real summits, and land under landmarks the coarse
    // world map puts in the water (Istanbul's old city, for one)
    const F = this.featLocal(); for (let i = 0; i < F.length; i++) { const f = F[i], dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 >= f.r * f.r) continue; const t = Math.sqrt(d2) / f.r;
      if (f.pad) h = f.flat ? f.pad + (h - f.pad) * smooth(0.6, 1, t) : Math.max(h, f.pad + (h - f.pad) * smooth(0.55, 1, t));
      else h += f.add * profile(f.shape, t, dx / f.r, dz / f.r); }
    return h;
  },
  // features are given in lat/lon; convert them to the local frame once per origin
  features: [],
  featLocal() {
    const k = this.ox + ',' + this.oz + ',' + this.band; if (this._fk === k) return this._f;
    this._fk = k; this._f = [];
    for (const f of this.features) { const x = f.lon * M * this.cosB - this.ox * CH, z = -f.lat * M - this.oz * CH; if (Math.abs(x) > 90000 + f.r || Math.abs(z) > 90000 + f.r) continue; this._f.push({ x, z, r: f.r, shape: f.shape, pad: f.pad, add: 0, h: f.h, flat: f.flat }); }
    // 'auto' pads (airports) flatten to the natural ground height at their centre
    const list = this._f; this._f = []; for (const f of list) if (f.pad === 'auto') f.pad = Math.max(3, this.rawHeight(f.x, f.z));
    // a mountain's height is its real summit altitude: add only what the base terrain lacks
    this._f = list.filter(f => f.pad); for (const f of list) if (!f.pad) { const base = this.rawHeight(f.x, f.z); f.add = Math.max(0, f.h - base); }
    this._f = list; return list;
  },
};
const ucache = new Map();
// mountain shapes over t = 0 (summit) .. 1 (foot); u, v = offsets in units of the radius
function profile(shape, t, u, v) {
  if (shape === 'strato') { let p = Math.pow(1 - t, 2.1); if (t < 0.035) p -= 0.012 * (1 - t / 0.035); return p; }      // Fuji: long concave slopes, a crater
  if (shape === 'horn') { const a = Math.abs(u * 0.8 + v * 0.6), b = Math.abs(u * 0.6 - v * 0.8), q = (a + b) * 0.85; return Math.pow(Math.max(0, 1 - q), 1.25) * smooth(1, 0.75, t); }   // Matterhorn: four ridges to a point
  if (shape === 'mesa') return 0.78 * smooth(1, 0.8, t) + 0.22 * (1 - t);                                                 // Table Mountain: flat top, cliffs, scree
  if (shape === 'dome') return Math.pow(Math.max(0, 1 - t * t), 0.7);                                                     // Sugarloaf, Zuma Rock: bare granite domes
  return Math.pow(1 - t * t, 2);                                                                                          // a rounded hill
}
