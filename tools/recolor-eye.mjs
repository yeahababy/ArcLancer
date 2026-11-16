// Repaints one iris on a Tripo-textured body (Tripo's texture model often drops heterochromia: both eyes come out
// one colour). Texels are located on the body: front of the head, on the chosen side of the face, at eye height,
// and coloured like the iris (warm and saturated): they get the new hue with their own brightness kept, so the
// pupil, the iris shading and the white highlights stay as painted.
// usage: node recolor-eye.mjs <body.glb> <texture.png> <out.png> <left|right> <r,g,b>   (side = HER left / right)
// DEBUG=1 prints the height spread of the candidate texels instead of writing.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { rasterTri } from './texlab.mjs';
const [gf, texF, outF, side, rgb] = process.argv.slice(2);
const target = rgb.split(',').map(Number);
const buf = readFileSync(gf), jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = ai => { const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], off = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(off, off + a.count * n * T.BYTES_PER_ELEMENT)); };
const meshNode = j.nodes.findIndex(n => n.mesh != null), prim = j.meshes[0].primitives[0];
const pos = read(prim.attributes.POSITION), nrm = read(prim.attributes.NORMAL), UV = read(prim.attributes.TEXCOORD_0), idx = read(prim.indices), NV = pos.length / 3;
const objs = j.nodes.map(n => { const o = new THREE.Object3D(); if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); } else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); } return o; });
j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
j.scenes[j.scene || 0].nodes.forEach(r => objs[r].updateMatrixWorld(true));
const MW = objs[meshNode].matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(MW);
const W = new Float32Array(NV * 3), WN = new Float32Array(NV * 3), v3 = new THREE.Vector3();
for (let i = 0; i < NV; i++) { v3.fromArray(pos, i * 3).applyMatrix4(MW).toArray(W, i * 3); v3.fromArray(nrm, i * 3).applyMatrix3(NM).normalize().toArray(WN, i * 3); }
const jointNames = j.skins[0].joints.map(k => j.nodes[k].name);
const bonePos = n => objs[j.skins[0].joints[jointNames.indexOf(n)]].getWorldPosition(new THREE.Vector3());
const F = bonePos('LeftHand').x > 0 ? 1 : -1, head = bonePos('Head'), neckY = bonePos('Neck').y;
const sideSign = (side === 'left' ? 1 : -1) * F; // her left is +x when she faces +z
const tex = PNG.sync.read(readFileSync(texF)), S = tex.width, d = tex.data;
const EY0 = +(process.env.EYE_Y0 ?? -1), EY1 = +(process.env.EYE_Y1 ?? -1);
const hist = new Map(), hit = new Uint8Array(S * S); let n = 0;
const p = [0, 0, 0], nn = [0, 0, 0];
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  rasterTri(UV[a * 2] * S, UV[a * 2 + 1] * S, UV[b * 2] * S, UV[b * 2 + 1] * S, UV[c * 2] * S, UV[c * 2 + 1] * S, S, S, (x, y, w0, w1, w2) => {
    for (let q = 0; q < 3; q++) { p[q] = W[a * 3 + q] * w0 + W[b * 3 + q] * w1 + W[c * 3 + q] * w2; nn[q] = WN[a * 3 + q] * w0 + WN[b * 3 + q] * w1 + WN[c * 3 + q] * w2; }
    if (p[1] < neckY || (p[2] - head.z) * F < 0.02 || nn[2] * F < 0.2) return;
    const dx = (p[0] - head.x) * sideSign; if (dx < 0.008 || dx > 0.06) return;
    const k = y * S + x, r = d[k * 4], g = d[k * 4 + 1], bb = d[k * 4 + 2], mx = Math.max(r, g, bb), mn = Math.min(r, g, bb);
    if (!(r > g && g >= bb * 0.9 && r - bb > +(process.env.RB ?? 45) && (mx - mn) / mx > +(process.env.SAT ?? 0.35))) return; // warm, saturated: the iris
    if (r > 215 && g > 175) return; // skin highlights
    const yb = Math.round((p[1] - head.y) * 200) / 200; hist.set(yb, (hist.get(yb) || 0) + 1);
    if (EY0 > -1 && (p[1] - head.y < EY0 || p[1] - head.y > EY1)) return;
    hit[k] = 1;
  });
}
if (process.env.DEBUG) { console.log('candidate texels by height above the head bone (m):'); [...hist].sort((a, b) => a[0] - b[0]).forEach(([y, c]) => console.log(y.toFixed(3), c)); process.exit(0); }
const tl = 0.3 * target[0] + 0.59 * target[1] + 0.11 * target[2];
for (let k = 0; k < S * S; k++) if (hit[k]) {
  const L = 0.3 * d[k * 4] + 0.59 * d[k * 4 + 1] + 0.11 * d[k * 4 + 2], s = L / tl;
  for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.min(255, target[c] * s); n++;
}
writeFileSync(outF, PNG.sync.write(tex)); console.log('iris texels repainted', n, '->', outF);
