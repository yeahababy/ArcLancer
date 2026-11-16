// Generic smear clean-up for a Tripo-textured body: Tripo blends neighbouring parts' colours where they meet (white
// jacket bleeding into the hair, green hair onto the collar). Every texel is labelled with the nearest of K base
// colours (k-means over the texture), the labels get a majority vote in a window (stray patches smaller than the
// window take their surroundings' label), and texels whose label changed take the local mean colour of their new
// label. The face (front of the head, chin to brows) is left untouched.
// usage: node clean-palette.mjs <body.glb> <texture.png> <out.png> [K=10] [R=4]
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { rasterTri } from './texlab.mjs';
const [gf, texF, outF, kArg, rArg] = process.argv.slice(2);
const K = +(kArg || 10), R = +(rArg || 4);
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
const tex = PNG.sync.read(readFileSync(texF)), S = tex.width, T = S * S, d = tex.data;
// coverage and face zone
const COV = new Uint8Array(T), FACE = new Uint8Array(T), p = [0, 0, 0], nn = [0, 0, 0];
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  rasterTri(UV[a * 2] * S, UV[a * 2 + 1] * S, UV[b * 2] * S, UV[b * 2 + 1] * S, UV[c * 2] * S, UV[c * 2 + 1] * S, S, S, (x, y, w0, w1, w2) => {
    for (let q = 0; q < 3; q++) { p[q] = W[a * 3 + q] * w0 + W[b * 3 + q] * w1 + W[c * 3 + q] * w2; nn[q] = WN[a * 3 + q] * w0 + WN[b * 3 + q] * w1 + WN[c * 3 + q] * w2; }
    const k = y * S + x; COV[k] = 1;
    if (p[1] > neckY - 0.005 && p[1] < head.y + 0.06 && (p[2] - head.z) * F > 0.005 && nn[2] * F > 0.1 && Math.abs(p[0] - head.x) < 0.07) FACE[k] = 1;
  });
}
// k-means palette (sampled)
const samp = []; for (let k = 0; k < T; k += 37) if (COV[k]) samp.push([d[k * 4], d[k * 4 + 1], d[k * 4 + 2]]);
let C = Array.from({ length: K }, (_, i) => samp[Math.floor((i + 0.5) * samp.length / K)].slice());
const near = (r, g, b) => { let bi = 0, bd = 1e9; for (let i = 0; i < K; i++) { const e = (C[i][0] - r) ** 2 + (C[i][1] - g) ** 2 + (C[i][2] - b) ** 2; if (e < bd) { bd = e; bi = i; } } return bi; };
for (let it = 0; it < 20; it++) { const A = C.map(() => [0, 0, 0, 0]); for (const s of samp) { const i = near(...s); A[i][0] += s[0]; A[i][1] += s[1]; A[i][2] += s[2]; A[i][3]++; } C = A.map((a, i) => a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : C[i]); }
console.log('palette', C.map(c => c.map(Math.round).join(',')).join(' | '));
const L = new Uint8Array(T).fill(255); for (let k = 0; k < T; k++) if (COV[k]) L[k] = near(d[k * 4], d[k * 4 + 1], d[k * 4 + 2]);
// majority vote over a (2R+1)^2 window of covered texels; the label must win clearly to change a texel
const NL = L.slice(); let changed = 0; const cnt = new Uint16Array(K);
for (let y = R; y < S - R; y++) for (let x = R; x < S - R; x++) {
  const k = y * S + x; if (!COV[k] || FACE[k]) continue;
  cnt.fill(0); let tot = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const q = k + dy * S + dx; if (L[q] !== 255) { cnt[L[q]]++; tot++; } }
  let best = L[k]; for (let i = 0; i < K; i++) if (cnt[i] > cnt[best]) best = i;
  if (best !== L[k] && cnt[best] > tot * 0.6 && cnt[L[k]] < tot * 0.2) { NL[k] = best; changed++; }
}
// changed texels: mean colour of their new label within the window (unchanged texels of that label)
const out = new Uint8Array(d);
for (let y = R; y < S - R; y++) for (let x = R; x < S - R; x++) {
  const k = y * S + x; if (NL[k] === L[k]) continue;
  let r = 0, g = 0, b = 0, c = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const q = k + dy * S + dx; if (L[q] === NL[k] && NL[q] === L[q]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; c++; } }
  if (!c) { [r, g, b] = C[NL[k]]; c = 1; }
  out[k * 4] = r / c; out[k * 4 + 1] = g / c; out[k * 4 + 2] = b / c;
}
tex.data.set(out); writeFileSync(outF, PNG.sync.write(tex));
console.log('texels relabelled', changed, '->', outF);
