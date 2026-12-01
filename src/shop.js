// Shops: spend the cash you earn. A gun shop (weapons, throwables, body armour) and a clothes shop (outfits for
// your hero) are never far away in a town: a lit kiosk with a neon sign and a glowing door marker, shown on the
// radar. Walk up and press F (USE on touch).
import * as THREE from 'three';
import { G, freeTree } from './util.js';
import { Geo } from './geo.js';
import { City } from './city.js';
import { WEAPONS, BY_ID } from './weapons.js';
import { THROWN } from './throw.js';
import { makeRig } from './rig.js';

export const OUTFITS = [
  { id: 'classic', name: 'Signature suit', price: 0, blurb: 'Your hero\'s own suit.', look: {} },
  { id: 'street', name: 'Street casual', price: 1500, blurb: 'Hoodie, jeans, clean trainers. Off duty.', look: { suit: undefined, helmet: false, top: 0x2a2c30, bottom: 0x34486a, shoes: 0xf2f2f2, hair: 0x1a1008, accent: 0x2a2c30, accentGlow: 0, emblem: false } },
  { id: 'business', name: 'Sharp suit', price: 2500, blurb: 'Tailored charcoal, polished shoes.', look: { suit: undefined, helmet: false, top: 0x1c2028, bottom: 0x1c2028, shoes: 0x0a0a0a, hair: 0x2a1a10, accent: 0x9a1020, accentGlow: 0, emblem: false } },
  { id: 'jungle', name: 'Jungle ops', price: 2500, blurb: 'Olive drab, built for the bush.', look: { suit: 0x3a4a2a, second: 0x24301a, pattern: 'web', glowK: 0.2, accent: 0xa0c060, lenses: 0xd0ff80, gloves: 0x1a2010, boots: 0x2a2010 } },
  { id: 'midnight', name: 'Midnight', price: 3000, blurb: 'All black. Silver eyes.', look: { suit: 0x0b0b0e, second: 0x1c1c22, pattern: 'web', glowK: 0.4, accent: 0xe8e8f0, lenses: 0xffffff, gloves: 0x050505, boots: 0x050505 } },
  { id: 'crimson', name: 'Crimson classic', price: 3500, blurb: 'Red and blue, web-lined. Looks familiar.', look: { suit: 0xb01818, second: 0x1a3a9a, pattern: 'web', glowK: 0.25, accent: 0x101010, lenses: 0xffffff, gloves: 0xb01818, boots: 0xb01818, accentGlow: 0 } },
  { id: 'arctic', name: 'Arctic', price: 3500, blurb: 'White and ice-blue.', look: { suit: 0xe8eef2, second: 0x8a98a4, pattern: 'ice', glowK: 0.8, accent: 0x9fe8ff, lenses: 0x9fe8ff, gloves: 0xc8d8e0, boots: 0x5a6a78 } },
  { id: 'neon', name: 'Neon runner', price: 4500, blurb: 'Glowing circuits in pink and cyan.', look: { suit: 0x1a0a2a, second: 0x2a0a3a, pattern: 'circuit', glowK: 2.4, accent: 0xff3af0, accentGlow: 2.6, lenses: 0x3af0ff, gloves: 0x100818, boots: 0x100818 } },
  { id: 'inferno', name: 'Inferno', price: 5000, blurb: 'Cracked obsidian with lava running through it.', look: { suit: 0x1c0d0a, second: 0x121214, pattern: 'magma', glowK: 2.2, accent: 0xff6a1a, accentGlow: 3, lenses: 0xff7a1a, gloves: 0x2a1a14, boots: 0x18100c } },
  { id: 'gold', name: '24-carat', price: 8000, blurb: 'Mirror-polished gold. Subtle it is not.', look: { suit: 0xc8a040, second: 0x5a4418, metal: 0.9, rough: 0.22, pattern: undefined, accent: 0xfff0a0, accentGlow: 1.5, lenses: 0xfff0a0, gloves: 0xc8a040, boots: 0x5a4418 } },
];
const ARMOR = { id: 'armor', name: 'Body armour', price: 1500, blurb: 'Soaks up most of the damage from the next 100 points of hits.' };
const _v = new THREE.Vector3();
const SIGN = {}; function sign(kind) { if (SIGN[kind]) return SIGN[kind]; const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#0a0a10'; x.fillRect(0, 0, 512, 128);
  x.font = '900 76px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const col = kind === 'gun' ? '#ff4a3a' : '#e05aff'; x.shadowColor = col; x.shadowBlur = 24; x.fillStyle = col; x.fillText(kind === 'gun' ? 'GUNS · AMMO' : 'THREADS', 256, 68); x.shadowBlur = 0; x.fillStyle = '#fff'; x.globalAlpha = 0.85; x.fillText(kind === 'gun' ? 'GUNS · AMMO' : 'THREADS', 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return SIGN[kind] = t; }

export class Shops {
  constructor() { this.list = []; this.t = 1; this.tab = 'weapons'; }
  get cash() { return G.events ? G.events.cash : 0; }
  spend(n) { G.events.cash -= n; try { localStorage.setItem('eh.cash', G.events.cash); } catch (e) { } }
  // a kiosk on the pavement: walls, counter, striped awning, neon sign, a glowing door marker
  build(kind, x, z, yaw) {
    const g0 = G.world.groundAt(x, z), grp = new THREE.Group(), col = kind === 'gun' ? 0xc02818 : 0x8a2ac0;
    const wall = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7 }), trim = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }), glass = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.7, emissive: kind === 'gun' ? 0x401808 : 0x301040, emissiveIntensity: 1 });
    const box = (w, h, d, m, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); b.castShadow = b.receiveShadow = true; grp.add(b); return b; };
    box(7, 4, 4.5, wall, 0, 2, -0.5); box(7.2, 0.3, 4.7, trim, 0, 4.15, -0.5); box(6, 2.2, 0.08, glass, 0, 1.6, 1.76);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 1.6), trim); aw.position.set(0, 3.2, 2.4); aw.rotation.x = 0.28; aw.castShadow = true; grp.add(aw);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: sign(kind), toneMapped: false })); sg.position.set(0, 4.95, 1.0); grp.add(sg);
    const sgb = box(6.6, 1.8, 0.2, wall, 0, 4.95, 0.88);
    // goods in the window
    if (kind === 'gun') for (let i = 0; i < 5; i++) box(0.9, 0.12, 0.25, new THREE.MeshStandardMaterial({ color: 0x1c1e22, metalness: 0.8, roughness: 0.3 }), -2.2 + i * 1.1, 1.2 + (i % 2) * 0.6, 1.5);
    else for (let i = 0; i < 4; i++) { const m = box(0.7, 1.4, 0.3, new THREE.MeshStandardMaterial({ color: [0xe05aff, 0x30c0ff, 0xffd040, 0xffffff][i] }), -1.8 + i * 1.2, 1.3, 1.5); m.castShadow = false; }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false })); ring.position.set(0, 0.06, 3.4); grp.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(0, 1.5, 3.4); grp.add(beam);
    grp.position.set(x, g0, z); grp.rotation.y = yaw; G.scene.add(grp);
    const door = new THREE.Vector3(0, 0, 3.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(grp.position);
    const s = Math.sin(yaw), c = Math.cos(yaw), solid = { minx: x - 4, maxx: x + 4, minz: z - 4, maxz: z + 4, miny: g0, maxy: g0 + 4.3, solid: true, until: 1e12, shop: true, rings: [new Float32Array([[-3.5, -2.75], [3.5, -2.75], [3.5, 1.75], [-3.5, 1.75]].flatMap(([u, v]) => [x + u * c + v * s, z - u * s + v * c]))] };
    G.world.dyn.push(solid);
    return { kind, grp, ring, beam, door, solid, x, z };
  }
  spot(min, max) {
    const p = G.player.pos;
    for (let k = 0; k < 12; k++) { const s = City.active && City.inside(p.x, p.z) ? G.ents.cityWalkSpot(min, max) : G.ents.walkSpot(min, max); if (!s) continue;
      const x = s.x, z = s.z; if (x === undefined) continue;
      const yaw = Math.random() * 6.28; let bad = Geo.height(x, z) < 0.5; G.world.forBoxes(x - 6, z - 6, x + 6, z + 6, b => { if (b.maxy > G.world.groundAt(x, z) + 0.6) bad = true; }); if (bad) continue;
      return { x, z, yaw }; }
    return null;
  }
  update(dt) {
    const p = G.player.pos; this.t -= dt;
    if (this.t <= 0) { this.t = 2; const urban = (City.active && City.inside(p.x, p.z)) || Geo.urban(p.x, p.z) > 0.15;
      for (let i = this.list.length - 1; i >= 0; i--) { const S = this.list[i]; if (Math.hypot(S.x - p.x, S.z - p.z) > 1500) { this.drop(S); this.list.splice(i, 1); } }
      if (urban && G.player.mode === 'foot') for (const kind of ['gun', 'clothes']) if (!this.list.some(S => S.kind === kind && Math.hypot(S.x - p.x, S.z - p.z) < 650)) { const s = this.spot(50, 200); if (s) { this.list.push(this.build(kind, s.x, s.z, s.yaw)); if (!this.hinted) { this.hinted = true; G.ui.toast('Shops nearby', 'Gun shop and clothes shop on your radar · spend your cash'); } } }
    }
    for (const S of this.list) { S.ring.material.opacity = 0.55 + Math.sin(G.time * 4) * 0.3; S.beam.material.opacity = 0.12 + Math.sin(G.time * 4) * 0.06; }
  }
  drop(S) { G.scene.remove(S.grp); freeTree(S.grp); G.world.dyn = G.world.dyn.filter(d => d !== S.solid); }
  clear() { for (const S of this.list) this.drop(S); this.list = []; }
  near(pos) { for (const S of this.list) if (Math.hypot(S.door.x - pos.x, S.door.z - pos.z) < 2.6 && Math.abs(S.door.y - pos.y) < 2.5) return S; return null; }
  markers() { return this.list.map(S => ({ x: S.door.x, z: S.door.z, kind: S.kind })); }
  // ---------- the shop screen ----------
  open(S) { this.cur = S; this.tab = S.kind === 'gun' ? 'weapons' : 'outfits'; this.render(); G.setState('shop'); G.audio.door && G.audio.door(); }
  close() { G.setState('play'); }
  render() {
    const $ = id => document.getElementById(id), S = this.cur, W = G.weapons, T = G.throwables, gun = S.kind === 'gun';
    $('shopTitle').textContent = gun ? 'Gun shop' : 'Clothes shop'; $('shopCash').textContent = '$' + Math.round(this.cash).toLocaleString();
    const tabs = gun ? [['weapons', 'Weapons'], ['throw', 'Throwables'], ['gear', 'Armour']] : [['outfits', 'Outfits']];
    $('shopTabs').innerHTML = tabs.map(([k, n]) => `<button class="btn ${this.tab === k ? 'primary' : 'glass'}" data-t="${k}">${n}</button>`).join('');
    $('shopTabs').onclick = e => { const b = e.target.closest('button'); if (b) { this.tab = b.dataset.t; this.render(); } };
    const card = (id, name, blurb, price, state, extra = '') => `<button class="wcard glass ${state}" data-id="${id}"><b>${name}</b><i>${blurb}</i>${extra}<div class="price">${state === 'owned' ? 'Owned' : state === 'equipped' ? 'Wearing' : '$' + price.toLocaleString()}</div></button>`;
    let html = '';
    if (this.tab === 'weapons') html = WEAPONS.filter(w => w.price).sort((a, b) => a.price - b.price).map(w => card(w.id, w.name, w.blurb, w.price, W.owns(w.id) ? 'owned' : this.cash >= w.price ? '' : 'poor')).join('');
    else if (this.tab === 'throw') html = Object.entries(THROWN).map(([k, t]) => card(k, `${t.icon} ${t.name} ×${t.pack}`, t.blurb, t.price, this.cash >= t.price ? '' : 'poor', `<small>You have ${T.count[k] || 0}</small>`)).join('');
    else if (this.tab === 'gear') html = card('armor', ARMOR.name, ARMOR.blurb, ARMOR.price, this.cash >= ARMOR.price ? '' : 'poor', `<small>Armour now ${Math.round(G.player.armor || 0)}</small>`);
    else { const cur = G.player.outfitId(); html = OUTFITS.map(o => card(o.id, o.name, o.blurb, o.price, cur === o.id ? 'equipped' : G.player.ownsOutfit(o.id) ? 'owned' : this.cash >= o.price ? '' : 'poor')).join(''); }
    $('shopGrid').innerHTML = html;
    $('shopGrid').onclick = e => { const b = e.target.closest('.wcard'); if (b) this.buy(b.dataset.id); };
  }
  buy(id) {
    const W = G.weapons, T = G.throwables, P = G.player; let price = 0, done = '';
    if (this.tab === 'weapons') { const w = BY_ID[id]; if (W.owns(id)) { G.ui.toast(w.name, 'Already yours: equip it in the Arsenal (Tab / hold GUN)'); return; } price = w.price; if (this.cash < price) return this.poor(price); W.buy(id); const lo = W.loadout.slice(); lo[W.slot ? W.slot - 1 : 4] = id; W.setLoadout(lo); done = w.name + ' bought and equipped'; }
    else if (this.tab === 'throw') { const t = THROWN[id]; price = t.price; if (this.cash < price) return this.poor(price); T.count[id] = (T.count[id] || 0) + t.pack; T.save(); T.sel = Object.keys(THROWN).indexOf(id); done = `${t.pack} × ${t.name}`; }
    else if (this.tab === 'gear') { price = ARMOR.price; if ((P.armor || 0) >= 100) { G.ui.toast('Armour is full'); return; } if (this.cash < price) return this.poor(price); P.armor = 100; done = 'Body armour on'; }
    else { const o = OUTFITS.find(o => o.id === id); if (!P.ownsOutfit(id)) { price = o.price; if (this.cash < price) return this.poor(price); P.buyOutfit(id); } P.wearOutfit(id); done = 'Wearing ' + o.name; }
    if (price) this.spend(price); G.audio.ping && G.audio.ping(P.pos); G.ui.toast(done, price ? `-$${price.toLocaleString()}` : ''); this.render();
  }
  poor(price) { G.ui.toast('Not enough cash', `You need $${(price - Math.round(this.cash)).toLocaleString()} more · stop crimes, clear gangs and bases, shoot down jets`); }
}
// rebuild a hero's rig with an outfit on top of their own look
export function outfitRig(hero, id) { const o = OUTFITS.find(o => o.id === id) || OUTFITS[0]; const look = { ...hero.look, ...o.look }; return makeRig(look); }
