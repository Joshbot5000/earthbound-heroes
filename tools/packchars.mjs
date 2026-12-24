import { readGltf, pack } from './gltfread.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const D = 'assets/models/characters/', out = {};
for (const n of ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Regular', 'Eyebrows_Female']) {
  const { prims } = readGltf(D + n + '.gltf'); out[n] = { tex: prims[0].mat === 'MI_Hair_2' ? 2 : 1, prims: pack(prims) };
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const p of prims) for (let k = 0; k < p.pos.length; k++) { mn[k % 3] = Math.min(mn[k % 3], p.pos[k]); mx[k % 3] = Math.max(mx[k % 3], p.pos[k]); }
  console.log(n.padEnd(20), mn.map(x => x.toFixed(3)).join(','), mx.map(x => x.toFixed(3)).join(','));
}
fs.writeFileSync('src/gen/hair.json', JSON.stringify(out));
// textures: neutral grey strand maps, brightened so the per-character hair colour reads true; normals at 512
for (const k of [1, 2]) {
  execSync(`convert ${D}T_Hair_${k}_BaseColor.png -colorspace Gray -resize 512x512 -level 25%,85% -quality 82 src/gen/hair${k}.jpg`);
  execSync(`convert ${D}T_Hair_${k}_Normal.png -resize 512x512 -quality 88 src/gen/hair${k}n.jpg`);
}
console.log('hair.json', (fs.statSync('src/gen/hair.json').size / 1024).toFixed(0), 'KB');
