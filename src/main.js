// Boot, quality presets, the frame loop and travel between places on Earth.
import { MeshSolids } from './meshsolid.js';
import { SkyShow } from './skyshow.js';
import { Specials } from './specials.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { G, clamp, damp, isTouch } from './util.js';
import { Geo } from './geo.js';
import { SkySystem } from './sky.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { VFX } from './vfx.js';
import { Ents, Wanted } from './entities.js';
import { Player } from './player.js';
import { Powers, HEROES } from './powers.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { City } from './city.js';
import { Props } from './props.js';
import { Landmarks } from './landmarks.js';
import { setVehicleLights } from './vehicles.js';
import { Weapons, WEAPONS } from './weapons.js';
import { Bases } from './bases.js';
import { Nav } from './nav.js';
import { Air } from './air.js';
import { Events } from './events.js';
import { Fauna } from './fauna.js';
import { Throwables } from './throw.js';
import { Shops } from './shop.js';
import { Progress } from './progress.js';
import { Gore } from './gore.js';
import * as RIG from './rig.js';
import { Missions } from './missions.js';
import { installHud } from './hudfx.js';
import { installHudV2 } from './touchui.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { N8AOPass } from 'n8ao';
import { shellTasks, makeVehicle } from './vehicles.js';
import { airframeGeo, airframe } from './airframe.js';

const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search);
const PRESETS = {
  Low: { buildR: 4, groundR: 2, propR: 2, farCells: 44, groundSeg: 10, treeDensity: 18, cars: 7, peds: 8, bloom: false, msaa: 0, dpr: 1.1, shadow: 1024, lampLights: 3 },
  Medium: { buildR: 6, groundR: 3, propR: 2, farCells: 52, groundSeg: 12, treeDensity: 26, cars: 10, peds: 12, bloom: true, msaa: 0, dpr: 1.5, shadow: 1024, lampLights: 4 },
  High: { buildR: 8, groundR: 4, propR: 3, farCells: 76, groundSeg: 14, treeDensity: 40, cars: 15, peds: 18, bloom: true, msaa: 4, dpr: 2, shadow: 2048, lampLights: 8, ao: true },
};
const mobile = isTouch();
let qName = 'Auto'; try { qName = localStorage.getItem('eh.q') || 'Auto'; } catch (e) { }
if (qs.get('q')) qName = qs.get('q');
const q = PRESETS[qName] || (mobile ? PRESETS.Medium : PRESETS.High);
if (qs.get('debug')) { window.G = G; window.THREE = { Raycaster: THREE.Raycaster, Box3: THREE.Box3, Vector3: THREE.Vector3 }; window.City = City; window.RIG = RIG; window.WEAPONS = WEAPONS; window.Landmarks = Landmarks; window.Geo = Geo; }
G.qName = qName; G.time = 0; G.state = 'boot'; G.shake = 0;
G.stats = { renown: 0, defeated: 0, orbs: 0, infected: 0, crews: 0 };
let save = {}; try { save = JSON.parse(localStorage.getItem('eh.save') || '{}'); } catch (e) { }
if (save.stats) Object.assign(G.stats, save.stats);

async function boot() {
  await Geo.load();
  const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: !q.bloom, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let scale = qs.get('fixed') ? 1 : Math.min(1, Math.max(0.55, +(localStorage.getItem('eh.scale') || 1))), pendingResize = false; const baseDpr = Math.min(devicePixelRatio || 1, q.dpr); renderer.setPixelRatio(baseDpr * scale);   // resume at the resolution that ran smoothly last time
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.ctxLost = true; }, false);
  canvas.addEventListener('webglcontextrestored', () => { location.reload(); }, false);
  const scene = G.scene = new THREE.Scene(), camera = G.camera = new THREE.PerspectiveCamera(62, 1, 0.25, 60000);
  let composer = null, bloom = null, clampU = { value: 48 };
  if (q.bloom) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa });
    composer = new EffectComposer(renderer, rt);
    if (q.ao) {
      // ambient occlusion: soft shadow where walls meet the ground, in corners and under cars
      const ao = new N8AOPass(scene, camera, innerWidth, innerHeight); ao.setQualityMode('Performance');
      Object.assign(ao.configuration, { aoRadius: 3.5, distanceFalloff: 1.2, intensity: 2.2, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false });
      composer.addPass(ao); G.aoPass = ao;
    } else composer.addPass(new RenderPass(scene, camera));
    const clampPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uMax: { value: 6 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; uniform float uMax; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(min(c.rgb, vec3(uMax)), c.a); }' }); composer.addPass(clampPass); clampU = clampPass.uniforms.uMax;
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.6, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
    // the grade: a filmic curve, warm highlights and cool shadows, vignette and fine grain; and the feel layer on top of it:
    // speed (radial blur and lens fringing at the edges when you swing, dive or drive fast), hurt (a red pulse from the edges)
    // and punch (a short contrast kick on every takedown)
    const gradePass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uV: { value: 0.32 }, uSpeed: { value: 0 }, uHurt: { value: 0 }, uPunch: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uV, uSpeed, uHurt, uPunch, uT; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 d = vUv - 0.5; float r2 = dot(d, d); vec4 c = texture2D(tDiffuse, vUv);
          if (uSpeed > 0.01) { float k = uSpeed * smoothstep(0.03, 0.25, r2) * 0.06; vec3 acc = c.rgb;
            for (int i = 1; i <= 6; i++) { float f = float(i) / 6.0; acc += texture2D(tDiffuse, vUv - d * k * f).rgb; } c.rgb = acc / 7.0;
            vec2 o = d * k * 0.35; c.r = mix(c.r, texture2D(tDiffuse, vUv + o).r, 0.6); c.b = mix(c.b, texture2D(tDiffuse, vUv - o).b, 0.6); }
          float v = 1.0 - (uV + uSpeed * 0.25) * r2 * 2.2; vec3 g = c.rgb * v;
          float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
          g = mix(g, g * vec3(1.04, 1.0, 0.94), smoothstep(0.4, 1.0, l)); g = mix(g, g * vec3(0.95, 1.0, 1.06), 1.0 - smoothstep(0.0, 0.35, l));
          g = mix(vec3(l), g, 1.12 + uPunch * 0.3); g = clamp((g - 0.5) * (1.07 + uPunch * 0.25) + 0.5 - 0.012, 0.0, 1.0);
          g = g * g * (3.0 - 2.0 * g) * 0.18 + g * 0.82;
          g = mix(g, vec3(0.75, 0.02, 0.03), uHurt * smoothstep(0.08, 0.5, r2) * 0.7);
          g += (h(vUv * 1000.0 + uT) - 0.5) * 0.018;
          gl_FragColor = vec4(g, c.a); }` });
    composer.addPass(gradePass); G.grade = gradePass.uniforms;
    if (!q.msaa || q.ao) composer.addPass(new FXAAPass());   // smooth jagged edges where hardware multisampling is off
  }
  if (qs.get('debug')) G.forceResize = () => { pendingResize = true; };
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(baseDpr * scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) { composer.setPixelRatio(baseDpr * scale); composer.setSize(w, h); } };
  addEventListener('resize', () => { pendingResize = true; }); addEventListener('orientationchange', () => setTimeout(() => { pendingResize = true; }, 200));

  G.audio = new Audio(); G.fx = new FX(scene); G.vfx = new VFX(scene); G.renderer = renderer; G.sky = new SkySystem(scene, renderer, mobile); G.world = new World(scene, q);
  G.props = new Props(scene, q); G.ents = new Ents(q); G.wanted = new Wanted(); G.bases = new Bases(); G.nav = new Nav(scene); G.air = new Air(); G.events = new Events(); G.fauna = new Fauna(); G.throwables = new Throwables(); G.specials = new Specials(); G.meshSolids = new MeshSolids(); G.skyshow = new SkyShow(); G.shop = new Shops(); G.settings = { assist: true }; try { Object.assign(G.settings, JSON.parse(localStorage.getItem('eh.settings')) || {}); } catch (e) { } G.gore = new Gore(); G.progress = new Progress(); G.missions = new Missions(); G.ui = new UI(); installHud(G.ui); installHudV2(G.ui); G.player = new Player(HEROES); G.powers = new Powers(); G.weapons = new Weapons(); G.weapons.select(0);
  if (qs.get('t')) G.sky.timeOffset = +qs.get('t');

  G.setHero = i => { G.player.setHero(i); G.ui.setHero(HEROES[i], i); G.weapons && G.weapons.attachModel(G.weapons.current); };
  G.cycleHero = () => { if (G.player.mode !== 'foot') return; G.setHero((G.player.heroIndex + 1) % HEROES.length); const h = G.player.hero; G.ui.toast(`${h.name} · ${h.title}`, `${h.traverse}: ${h.tip}`); G.fx.burst(G.player.pos.clone().setY(G.player.pos.y + 1), h.rope, 40, 6, 0.6, 1.4); };
  G.onDefeat = n => { G.stats.defeated++; if (G.progress && !n.prog) { n.prog = true; G.progress.kill(n, n.lastHead, n.pos.distanceTo(G.player.pos)); } if (n.kind === 'thug') { G.stats.renown += n.heavy ? 25 : 10; G.player.energy = Math.min(100, G.player.energy + 12); } };
  G.onGangCleared = () => { G.stats.crews++; G.stats.renown += 100; G.ui.toast('Crew cleared', '+100 renown'); };
  G.onOrb = n => { G.stats.orbs += n; G.stats.renown += 20 * n; G.player.energy = 100; G.ui.toast('Signal shard recovered', `${G.stats.orbs} found · they sit on tall rooftops`); G.audio.power(2, 2); };
  // put the world down at lat/lon; inside a real city, its map data is loaded first
  const place = async (lat, lon) => {
    const zone = City.zoneAt(lat, lon, 1500);
    let city = null;
    if (zone) { try { $('loadMsg').textContent = 'Loading ' + zone.name + '…'; city = await City.load(zone, m => $('loadMsg').textContent = m); } catch (e) { console.warn(e); G.ui && G.ui.toast && G.ui.toast('Real map of ' + zone.name + ' unavailable', 'Using a generated city instead'); } }
    const t0 = performance.now(); G.ents.clear(); G.wanted.clearAll(false); G.world.reset(); G.powers.reset();
    if (G.bases) { for (const B of G.bases.live.values()) G.bases.drop(B); G.bases.live.clear(); }
    if (G.nav) G.nav.clear(); if (G.shop) G.shop.clear(); if (G.throwables) G.throwables.clear(); if (G.specials) G.specials.clear(); if (G.skyshow) G.skyshow.clear();
    if (G.events) G.events.list.length = 0;
    if (G.fauna) G.fauna.clear();
    if (G.air) { if (G.player && G.player.craft) G.player.exitCraft(true); for (const B of G.air.live.values()) G.air.drop(B); G.air.live.clear(); G.air.clearPads(); G.air.clearFoes(); }
    const p = Geo.setOrigin(lat, lon, city ? zone : null); City.attach(city); G.world.setCity(city);
    G.world.loadAll(p.x, p.z);
    // land on the ground or a roof, never inside a building
    const roofAt = (x, z) => { let y = Math.max(Geo.height(x, z), 0) + 0.2; G.world.forBoxes(x - 0.5, z - 0.5, x + 0.5, z + 0.5, b => { if (b.maxy > y - 2) y = Math.max(y, b.maxy + 0.2); }); return y; };
    let y = roofAt(p.x, p.z);
    // arriving at a tower or landmark: stand on the street beside it, looking up, not on its roof
    if (y > 25) for (let r = 8; r < 260; r += 6) { let found = false; for (let a = 0; a < 12; a++) { const x = p.x + Math.sin(a / 12 * 6.283) * r, z = p.z + Math.cos(a / 12 * 6.283) * r, yy = roofAt(x, z); if (yy < 4 && Geo.height(x, z) > 0) { p.x = x; p.z = z; y = yy; found = true; break; } } if (found) break; }
    G.player.teleport(p.x, p.z, y); G.sky.refreshWeather(lat, lon);
    G.loadMs = Math.round(performance.now() - t0); console.info('world ready in', G.loadMs, 'ms');
    return city;
  };
  G.travel = (lat, lon, after) => {
    $('loading').style.display = 'grid'; $('loading').style.opacity = 1; $('loadMsg').textContent = 'Travelling…';
    setTimeout(async () => {
      const city = await place(lat, lon); G.player.camYaw = Math.random() * 6;
      if (G.state === 'map' || G.state === 'title') G.closeMap(true);
      const nc = Geo.nearestCity(lat, lon); if (city) G.ui.toast(`Welcome to ${city.name}`, 'Real streets and buildings from OpenStreetMap'); else if (nc.city && nc.km < 60) G.ui.toast(nc.km < Geo.cityRadiusKm(nc.city[3]) ? `Welcome to ${nc.city[0]}` : `${Math.round(nc.km)} km outside ${nc.city[0]}`, nc.city[4]);
      if (after) after(city); persist(); $('loading').style.opacity = 0; setTimeout(() => $('loading').style.display = 'none', 500);
    }, 60);
  };
  // fast travel inside the current city: a quick fade, then you stand on the street at the destination
  G.fastTravel = (x, z, name) => {
    if (G.wanted && G.wanted.level > 0) { G.ui.toast('Lose the police first', 'You cannot fast travel while wanted'); return; }
    if (G.missions && G.missions.active) { G.ui.toast('Finish your contract first', 'Fast travel is off during a contract'); return; }
    const fade = $('ftFade') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'ftFade' }); fade.style.cssText = 'position:fixed;inset:0;background:#05070c;opacity:0;transition:opacity .25s;pointer-events:none;z-index:60';
    requestAnimationFrame(() => fade.style.opacity = 1); G.closeLocal();
    setTimeout(() => {
      const p = G.player; if (p.craft) p.exitCraft(true); if (p.car) p.exitCar(true);
      G.world.loadAll(x, z);
      // clear of buildings, landmarks and street clutter by a body width, on dry street-level ground
      const gAt = (x2, z2) => Math.max(G.world.groundAt(x2, z2), 0);
      const roofAt = (x2, z2) => { const g = gAt(x2, z2); let y = g + 0.05; G.world.forBoxes(x2 - 1.2, z2 - 1.2, x2 + 1.2, z2 + 1.2, b => { if (b.maxy > g + 0.5 && b.miny < g + 2.5) y = Math.max(y, b.maxy + 50); });
        if (G.meshSolids) { const tp = new THREE.Vector3(x2, g, z2), tv = new THREE.Vector3(), o = {}; G.meshSolids.collide(tp, 0.9, 1.8, tv, o); if (Math.hypot(tp.x - x2, tp.z - z2) > 0.05 || tp.y > g + 0.5) y = g + 50; } return y; };
      const okAt = (x2, z2, yy) => yy < gAt(x2, z2) + 1 && Geo.height(x2, z2) > -0.5 && G.world.groundAt(x2, z2) > -0.3;
      let tx = x, tz = z, y = roofAt(x, z), ok = okAt(x, z, y);
      // never inside a building or in the river: spiral out to the nearest open street
      for (let r = 6; !ok && r < 320; r += 6) for (let a = 0; a < 16 && !ok; a++) { const xx = x + Math.sin(a / 16 * 6.283) * r, zz = z + Math.cos(a / 16 * 6.283) * r, yy = roofAt(xx, zz); if (okAt(xx, zz, yy) && (!City.inside(xx, zz) || City.maskAt(xx, zz) !== 0)) { tx = xx; tz = zz; y = yy; ok = true; } }
      p.teleport(tx, tz, ok ? y : G.world.surfaceAt(tx, tz, 1e9) + 0.1); if (G.ents) G.ents.refillN = 40; p.camYaw = Math.atan2(x - tx, z - tz) || p.camYaw;
      if (G.nav) G.nav.clear(); G.ui.toast('Fast travelled', name || 'Dropped pin', { col: '#5ac8ff' }); G.audio.ping && G.audio.ping(p.pos);
      setTimeout(() => { fade.style.opacity = 0; }, 120); persist();
    }, 280);
  };
  const setState = s => { G.state = s; $('shop').classList.toggle('on', s === 'shop'); $('hud').classList.toggle('on', s === 'play'); $('title').classList.toggle('on', s === 'title'); $('mapScreen').classList.toggle('on', s === 'map'); $('pause').classList.toggle('on', s === 'pause'); $('lmap').classList.toggle('on', s === 'lmap'); $('arsenal').classList.toggle('on', s === 'arsenal'); if (s !== 'perks') { const pk = document.getElementById('hxPerks'); if (pk) pk.classList.remove('on'); } if (s !== 'play' && document.pointerLockElement) document.exitPointerLock(); };
  G.setState = setState;
  G.openMap = () => { G.ui.map.open(Geo.toLat(G.player.pos.z), Geo.toLon(G.player.pos.x)); setState('map'); };
  G.openLocal = () => { G.ui.openLocal(); setState('lmap'); };
  G.closeLocal = () => setState('play');
  G.closeMap = () => { G.audio.start(); setState('play'); };
  G.setPause = on => { if (on) $('stats').textContent = `Renown ${G.stats.renown} · Crews cleared ${G.stats.crews} · Defeated ${G.stats.defeated} · Shards ${G.stats.orbs} · Infected ${G.stats.infected}`; setState(on ? 'pause' : 'play'); };
  const persist = () => { try { localStorage.setItem('eh.save', JSON.stringify({ lat: Geo.toLat(G.player.pos.z), lon: Geo.toLon(G.player.pos.x), hero: G.player.heroIndex, stats: G.stats })); } catch (e) { } };
  setInterval(() => G.state === 'play' && persist(), 8000); addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') G.setPause(true); });

  // first location: last save, URL, or Westminster Bridge facing Big Ben
  const lat = +(qs.get('lat') ?? save.lat ?? 51.50085), lon = +(qs.get('lon') ?? save.lon ?? -0.12240);
  await place(lat, lon); if (!qs.get('lat') && save.lat === undefined) G.player.camYaw = Math.PI / 2 + 0.25;
  G.setHero(+(qs.get('hero') ?? save.hero ?? 0)); resize();
  // smooth start: car and aircraft sculptures are meshed while the title screen idles; whatever is left, plus a
  // compile of every shader the first minutes of play will need, happens at the moment you press Go - not mid-game
  const warmQ = [...shellTasks(), ...['fighter', 'jet', 'prop', 'airliner'].map(k => () => airframeGeo(k))];
  G.warmStep = () => { if (warmQ.length) warmQ.shift()(); };
  const warmUp = () => {
    while (warmQ.length) warmQ.shift()();
    try { const g = new THREE.Group(); g.position.copy(camera.position); camera.getWorldDirection(_wv); g.position.addScaledVector(_wv, 12);
      g.add(makeVehicle('sedan', 0x808080, false, 'uk').root, makeVehicle('sedan', 0x808080, 'uk', 'uk').root, airframe('jet', 0xffffff, 0x2040a0)); G.gore.warm(g); scene.add(g);
      renderer.compile(scene, camera); scene.remove(g); } catch (e) { console.warn(e); }
  };
  const _wv = new THREE.Vector3();
  const start = () => { warmUp(); G.audio.start(); G.ents.gangT = 25; setState('play'); const h = G.player.hero; G.ui.toast(`${h.name} · ${h.title}`, `${h.traverse}: ${h.tip}`); };
  $('s-go').onclick = start; $('s-map').onclick = () => { G.audio.start(); G.openMap(); };
  $('s-here').onclick = () => { G.audio.start(); if (!navigator.geolocation) return G.ui.toast('Location is not available'); $('s-here').textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(g => { setState('play'); G.travel(g.coords.latitude, g.coords.longitude); }, () => { $('s-here').textContent = 'Location blocked'; }, { timeout: 10000, maximumAge: 600000 }); };
  setState('title'); if (qs.get('autostart')) start();
  $('loading').style.opacity = 0; setTimeout(() => $('loading').style.display = 'none', 500);

  let last = performance.now(), acc = 0, frames = 0, dynT = 0, lowN = 0, highN = 0, playT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    now = performance.now(); const raw = Math.max(0, (now - last) / 1000); last = now; const r0 = Math.min(0.066, raw); G.sdt = G.sdt === undefined ? r0 : G.sdt + (r0 - G.sdt) * (r0 > G.sdt * 2.5 ? 0.25 : 0.5); G.rawDt = G.sdt; const dt = G.rawDt * (G.timeScale || 1);
    if (pendingResize) { pendingResize = false; resize(); }
    if (G.state === 'map') { G.ui.map.render(renderer); return; }
    G.realTime = (G.realTime || 0) + raw;
    if (G.state === 'lmap') { G.ui.drawLocal(); return; }
    if (G.state === 'pause' || G.state === 'arsenal' || G.state === 'shop' || G.state === 'perks') return;
    if (G.progress) G.progress.update(Math.min(raw, 0.25)); if (G.ui.floatsFrame) G.ui.floatsFrame(G.sdt);
    if (G.hitStop && G.state === 'play') { if (composer) composer.render(); else renderer.render(scene, camera); return; }
    G.time += dt; const I = G.input; G.ui.poll();
    if (G.state === 'title') { G.warmStep(); I.mx = I.my = 0; I.lookX = dt * 0.12; I.lookY = (0.12 - G.player.camPitch) * dt; for (const k in I.hit) I.hit[k] = false; }
    G.player.update(dt); G.weapons.update(dt); G.powers.update(dt); G.ents.update(dt); G.bases.update(dt); G.nav.update(dt); G.air.update(dt); G.events.update(dt); G.fauna.update(dt); G.throwables.update(dt); G.specials.update(dt); G.meshSolids.update(dt); G.skyshow.update(dt); G.shop.update(dt); if (G.state === 'play') G.missions.update(dt); G.wanted.update(dt); G.props.update(dt); Landmarks.update(dt);
    G.world.update(G.player.pos.x, G.player.pos.z, mobile ? 4 : 5); G.sky.cityGlow = City.inside(G.player.pos.x, G.player.pos.z) ? 1 : Geo.urban(G.player.pos.x, G.player.pos.z); G.sky.update(dt, camera); G.world.setLighting(G.sky.night, G.powers.blackoutT > 0); setVehicleLights(G.sky.night);
    G.fx.update(dt); G.vfx.update(dt); G.gore.update(dt); G.audio.frame(dt); if (G.state === 'play') { G.ui.frame(dt); G.ui.missionFrame(); }
    I.lookX = I.lookY = 0; for (const k in I.hit) I.hit[k] = false;
    if (bloom) { const n = G.sky.night; bloom.enabled = true; clampU.value = 3 + n * 45; bloom.strength = 0.12 + n * 0.5; bloom.threshold = 1.35 - n * 0.45; bloom.radius = 0.45 + n * 0.1; }
    if (G.grade) { const U = G.grade, P = G.player, sp = P.mode === 'car' && P.car ? Math.abs(P.car.vf) : P.vel ? P.vel.length() : 0, ts = P.mode === 'foot' && !P.grounded ? 22 : P.mode === 'car' ? 28 : 999;
      U.uSpeed.value = damp(U.uSpeed.value, G.state === 'play' && !P.fps && !(G.weapons && G.weapons.bcam) ? clamp((sp - ts) / 30, 0, 1) : 0, 4, G.sdt); U.uHurt.value = Math.max(0, U.uHurt.value - G.sdt * 1.6, P.hp < 30 ? (0.25 + Math.sin(G.realTime * 5) * 0.12) * (1 - P.hp / 30) : 0);
      U.uPunch.value = Math.max(0, U.uPunch.value - G.sdt * 4); U.uT.value = (G.realTime || 0) % 100; }
    if (composer) composer.render(); else renderer.render(scene, camera);
    // dynamic resolution keeps the frame rate up on slower devices
    acc += raw; frames++;
    // dynamic resolution, with hysteresis: drop quickly when the frame rate is clearly low, climb back only when it
    // has been comfortably high for a while, and never more than once every few seconds. The resize itself is applied
    // at the START of the next frame, before anything is drawn - resizing after drawing blanks the canvas (black flash)
    const win = playT < 12 ? 0.6 : 1.5; if (G.state === 'play') playT += raw;
    if (acc > win) { const fps = frames / acc; dynT += acc; acc = 0; frames = 0; G.fps = fps;
      lowN = fps < 38 ? lowN + (playT < 12 && fps < 30 ? 2 : 1) : 0; highN = fps > 57 ? highN + 1 : 0;
      let ns = scale; if (lowN >= 2) ns = scale * 0.85; else if (highN >= 4) ns = scale * 1.08;
      ns = Math.round(clamp(ns, 0.55, 1) * 20) / 20;
      if (ns !== scale && dynT > (playT < 12 ? 1.2 : 6) && !qs.get('fixed')) { scale = ns; dynT = 0; lowN = highN = 0; pendingResize = true; try { localStorage.setItem('eh.scale', scale); } catch (e) { } } }
  }
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
boot().catch(e => { console.error(e); $('loadMsg').textContent = 'Could not start: ' + e.message; });
