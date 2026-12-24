// Packs the Downtown City Megakit (CC0) pieces the game uses into one small embedded file, plus 512px textures.
import { readGltf, pack } from './gltfread.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const D = 'assets/models/city/', out = {};
const LIST = ['Metal_FirstFloor_Window', 'Metal_FirstFloor_Wall', 'DoorFrame_Metal_Single', 'Door_2', 'Door_3', 'Cornice_Metal_Center', 'Metal_FullWindow', 'DoorFrame_Trim', 'Cornice_Trim_Center'];
for (const n of LIST) { const { prims } = readGltf(D + n + '.gltf');
  for (const p of prims) if (p.mat.startsWith('MI_FakeInterior')) for (let k = 2; k < p.pos.length; k += 3) p.pos[k] -= 0.13;   // set the room back behind the glass
  out[n] = pack(prims);
  for (const p of prims) if (p.mat.startsWith('MI_FakeInterior') && p.uv) { let a = [1e9, 1e9], b = [-1e9, -1e9]; for (let k = 0; k < p.uv.length; k++) { a[k % 2] = Math.min(a[k % 2], p.uv[k]); b[k % 2] = Math.max(b[k % 2], p.uv[k]); } console.log(n, 'interior uv', a, b); }
  console.log(n, prims.map(p => p.mat + ':' + p.idx.length / 3).join(' ')); }
fs.writeFileSync('src/gen/kit.json', JSON.stringify(out));
const T = (src, dst, extra = '') => execSync(`convert ${D}${src} ${extra} -resize 512x512 -quality 84 src/gen/${dst}`);
T('T_lit_interior_1.png', 'int1.jpg'); T('T_lit_interior_2.png', 'int2.jpg'); T('T_dark_interior.png', 'int3.jpg');
T('T_Concrete_Normal.png', 'concn.jpg'); T('T_Concrete_BaseColor.png', 'conc.jpg');
console.log('kit.json', (fs.statSync('src/gen/kit.json').size / 1024).toFixed(0), 'KB');
