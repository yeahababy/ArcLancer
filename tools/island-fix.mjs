// Per-UV-island colour fix for a Tripo-textured body. A hair strand and the face are separate pieces of the mesh,
// so separate UV islands: an island that is mostly hair colour gets its off-colour texels (skin or white bleeding
// onto strand tips, pale smears) repainted with the hair colour around them. Optionally the island at a given
// 3D point (a hairpin) is repainted one flat colour with its shading kept.
// usage: node island-fix.mjs <body.glb> <tex.png> <out.png> <hair r,g,b> [pin x,y,z r,g,b]
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { rasterTri } from './texlab.mjs';
const [gf, texF, outF, hairArg, pinPt, pinCol] = process.argv.slice(2);
const HAIR = hairArg.split(',').map(Number), MIN_FRAC = +(process.env.MIN_FRAC ?? 0.6), TOL = +(process.env.TOL ?? 70);
const buf = readFileSync(gf), jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = ai => { const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], off = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(off, off + a.count * n * T.BYTES_PER_ELEMENT)); };
const meshNode = j.nodes.findIndex(n => n.mesh != null), prim = j.meshes[0].primitives[0];
const pos = read(prim.attributes.POSITION), UV = read(prim.attributes.TEXCOORD_0), idx = read(prim.indices), NV = pos.length / 3;
const objs = j.nodes.map(n => { const o = new THREE.Object3D(); if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); } else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); } return o; });
j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
j.scenes[j.scene || 0].nodes.forEach(r => objs[r].updateMatrixWorld(true));
const MW = objs[meshNode].matrixWorld, W = new Float32Array(NV * 3), v3 = new THREE.Vector3();
for (let i = 0; i < NV; i++) v3.fromArray(pos, i * 3).applyMatrix4(MW).toArray(W, i * 3);
// islands: triangles joined through shared vertex indices (a UV seam splits vertices, so this follows UV islands)
const par = new Int32Array(NV).map((_, i) => i), find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); par[b] = a; par[find(c)] = a; }
const tex = PNG.sync.read(readFileSync(texF)), S = tex.width, T = S * S, d = tex.data;
const ISL = new Int32Array(T).fill(-1);
for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2], id = find(a);
  rasterTri(UV[a * 2] * S, UV[a * 2 + 1] * S, UV[b * 2] * S, UV[b * 2 + 1] * S, UV[c * 2] * S, UV[c * 2 + 1] * S, S, S, (x, y) => { ISL[y * S + x] = id; }); }
const dist = (k, c) => Math.hypot(d[k * 4] - c[0], d[k * 4 + 1] - c[1], d[k * 4 + 2] - c[2]);
const isHair = k => { const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2]; return g > r + 25 && g >= b - 10 || dist(k, HAIR) < TOL; };
const stat = new Map(); for (let k = 0; k < T; k++) if (ISL[k] >= 0) { const s = stat.get(ISL[k]) || [0, 0]; s[0]++; if (isHair(k)) s[1]++; stat.set(ISL[k], s); }
const hairIsl = new Set([...stat].filter(([, s]) => s[0] > 30 && s[1] / s[0] >= MIN_FRAC).map(([id]) => id));
// pin island (optional): the island holding the vertex nearest the given point
let pinIsl = -1; if (pinPt) { const q = pinPt.split(',').map(Number); let bd = 1e9; for (let i = 0; i < NV; i++) { const e = (W[i * 3] - q[0]) ** 2 + (W[i * 3 + 1] - q[1]) ** 2 + (W[i * 3 + 2] - q[2]) ** 2; if (e < bd) { bd = e; pinIsl = find(i); } } hairIsl.delete(pinIsl); console.log('pin island texels', stat.get(pinIsl)?.[0], 'dist', Math.sqrt(bd).toFixed(4)); }
// repaint: off-colour texels in hair islands take the mean of hair texels around them (growing outward)
const ok = new Uint8Array(T), bad = []; for (let k = 0; k < T; k++) if (hairIsl.has(ISL[k])) { if (isHair(k)) ok[k] = 1; else bad.push(k); }
let left = new Set(bad); console.log('hair islands', hairIsl.size, 'off-colour texels', bad.length);
for (let it = 0; it < 300 && left.size; it++) { const set = [];
  for (const k of left) { let r = 0, g = 0, b = 0, c = 0; for (const q of [k - 1, k + 1, k - S, k + S, k - S - 1, k - S + 1, k + S - 1, k + S + 1]) if (q >= 0 && q < T && ok[q] && ISL[q] === ISL[k]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; c++; } if (c) set.push(k, r / c, g / c, b / c); }
  if (!set.length) break; for (let i = 0; i < set.length; i += 4) { const k = set[i]; d[k * 4] = set[i + 1]; d[k * 4 + 1] = set[i + 2]; d[k * 4 + 2] = set[i + 3]; ok[k] = 1; left.delete(k); } }
for (const k of left) { d[k * 4] = HAIR[0]; d[k * 4 + 1] = HAIR[1]; d[k * 4 + 2] = HAIR[2]; }
if (pinIsl >= 0 && pinCol) { const pc = pinCol.split(',').map(Number), tl = 0.3 * pc[0] + 0.59 * pc[1] + 0.11 * pc[2]; let n = 0;
  for (let k = 0; k < T; k++) if (ISL[k] === pinIsl) { const L = 0.3 * d[k * 4] + 0.59 * d[k * 4 + 1] + 0.11 * d[k * 4 + 2], s = 0.55 + 0.45 * Math.min(1.4, L / tl); for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.min(255, pc[c] * s); n++; }
  console.log('pin texels', n); }
writeFileSync(outF, PNG.sync.write(tex)); console.log('->', outF);
