// Bakes clips from the Universal Animation Library into the game's rig pose channels (the same scalar joint
// angles animateRig blends), so the moves play on every character with no runtime model or mixer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import fs from 'fs';
const SRC = 'assets/models/animations/UAL2_Standard.glb', OUT = 'src/anims.json', FPS = 30;
const CLIPS = { punch: 'Melee_Hook', punchRec: 'Melee_Hook_Rec', throw: 'OverhandThrow', land: 'NinjaJump_Land', climbUp: 'ClimbUp_1m', slide: 'Slide_Loop',
  hit: 'Hit_Knockback', phone: 'Idle_TalkingPhone_Loop', fold: 'Idle_FoldArms_Loop', no: 'Idle_No_Loop', yes: 'Yes', rail: 'Idle_Rail_Loop', drink: 'Consume',
  zIdle: 'Zombie_Idle_Loop', zWalk: 'Zombie_Walk_Fwd_Loop', zScratch: 'Zombie_Scratch', jumpStart: 'NinjaJump_Start', getUp: 'LayToIdle', slash: 'Sword_Regular_A' };
const buf = fs.readFileSync(SRC);
new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '', g => {
  const sc = g.scene; sc.updateMatrixWorld(true);
  const N = n => sc.getObjectByName(n), bones = ['pelvis', 'spine_03', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_l', 'ball_r'];
  const bindQ = {}; for (const b of bones) bindQ[b] = N(b).getWorldQuaternion(new THREE.Quaternion());
  const pelY0 = N('pelvis').getWorldPosition(new THREE.Vector3()).y;
  console.log('toe z', N('ball_l').getWorldPosition(new THREE.Vector3()).z, 'foot z', N('foot_l').getWorldPosition(new THREE.Vector3()).z);
  const mixer = new THREE.AnimationMixer(sc), out = { fps: FPS, clips: {} };
  const P = b => N(b).getWorldPosition(new THREE.Vector3()), canon = b => N(b).getWorldQuaternion(new THREE.Quaternion()).multiply(bindQ[b].clone().invert());
  const e = new THREE.Euler(), q = new THREE.Quaternion(), r2 = x => Math.round(x * 1000) / 1000;
  for (const [key, name] of Object.entries(CLIPS)) {
    const clip = g.animations.find(a => a.name === name); if (!clip) { console.log('missing', name); continue; }
    mixer.stopAllAction(); const act = mixer.clipAction(clip); act.reset().play();
    const n = Math.max(2, Math.round(clip.duration * FPS) + 1), ch = {}; const put = (k, v) => (ch[k] || (ch[k] = [])).push(r2(v));
    for (let f = 0; f < n; f++) {
      act.time = Math.min(clip.duration, f / FPS); mixer.update(0); sc.updateMatrixWorld(true);
      const qp = canon('pelvis'), qc = canon('spine_03'), qh = canon('Head');
      e.setFromQuaternion(qp, 'YXZ'); put('bodyX', e.x); put('bodyZ', e.z); put('pelY', e.y);
      put('bodyY', 0.94 + (P('pelvis').y - pelY0) * 0.94 / pelY0);
      e.setFromQuaternion(q.copy(qp).invert().multiply(qc), 'YXZ'); put('chestX', e.x); put('chestY', e.y);
      e.setFromQuaternion(q.copy(qc).invert().multiply(qh), 'XYZ'); put('headX', e.x); put('roll', e.z);
      const qci = qc.clone().invert(), qpi = qp.clone().invert();
      for (const [s, S] of [['l', 'L'], ['r', 'R']]) {
        const u = P('lowerarm_' + s).sub(P('upperarm_' + s)).normalize().applyQuaternion(qci), f2 = P('hand_' + s).sub(P('lowerarm_' + s)).normalize().applyQuaternion(qci);
        const az = Math.asin(THREE.MathUtils.clamp(u.x, -1, 1)); let ax = Math.atan2(-u.z, -u.y);
        // near the gimbal (arm straight out sideways) the pitch is ill-defined: hold it from the last frame
        const pk = 'a' + S + 'x', prev = ch[pk] ? ch[pk][ch[pk].length - 1] : null;
        if (prev !== null) { let d = ax - prev; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; ax = prev + d * THREE.MathUtils.clamp((Math.cos(az) - 0.12) / 0.3, 0, 1); }
        // forearm in the upper arm's frame (undo Rx * Rz), then twist about the bone and elbow flexion
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ax, 0, az, 'XZY')), fl = f2.clone().applyMatrix4(m.clone().invert());
        const flex = Math.acos(THREE.MathUtils.clamp(-fl.y, -1, 1)), b = Math.hypot(fl.x, fl.z), tw = b > 0.12 ? Math.atan2(fl.x, fl.z) : 0;
        put('a' + S + 'x', ax); put('a' + S + 'z', az); put('a' + S + 'y', tw * Math.min(1, b * 3)); put('f' + S, -flex);
        const t = P('calf_' + s).sub(P('thigh_' + s)).normalize().applyQuaternion(qpi), sh = P('foot_' + s).sub(P('calf_' + s)).normalize().applyQuaternion(qpi);
        put('l' + S + 'x', -Math.atan2(-t.z, -t.y)); put('l' + S + 'z', Math.asin(THREE.MathUtils.clamp(t.x, -1, 1))); put('s' + S, Math.acos(THREE.MathUtils.clamp(t.dot(sh), -1, 1)));
        const toe = P('ball_' + s).sub(P('foot_' + s)).normalize().applyQuaternion(qpi);   // foot pitch against the shin
        put('ank' + S, Math.asin(THREE.MathUtils.clamp(toe.y, -1, 1)) + 0.0);
      }
    }
    // ankle channel relative to the first frame so the rest stance reads as zero
    for (const S of ['L', 'R']) { const a = ch['ank' + S], z = a[0]; ch['ank' + S] = a.map(v => r2(v - z)); }
    out.clips[key] = { n, d: r2(clip.duration), ch };
  }
  fs.writeFileSync(OUT, JSON.stringify(out)); console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB');
  const c = out.clips.punch.ch; console.log('punch aRx', c.aRx.join(' ')); console.log('punch fR', c.fR.join(' ')); console.log('idle phone aLx', out.clips.phone.ch.aRx.slice(0, 5), out.clips.phone.ch.fR.slice(0, 5));
}, e => console.error(e));
