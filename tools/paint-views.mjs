// Paints an untextured, rigged AI model (Tripo) from its 2D design sheets.
//  - unwraps it (xatlas) and adds TEXCOORD_0 (vertices split at seams keep their skin weights)
//  - for every texel: its bind-pose point and normal are projected into each view image (front / right / left /
//    back, orthographic, fitted by the figure's bounding box); views that see the point (depth test) blend,
//    weighted by how squarely they face it, so each area takes its colour from the drawing that shows it best
//  - texels no view sees (armpits, under the skirt) are filled from their neighbours
//  - Tripo humanoid bone names are renamed to the Mixamo names the game expects
// usage: node paint-views.mjs <rig.glb> <out.glb> <front.png> <right.png> <left.png> <back.png> [size=2048]
// (right = the character's right side, face pointing to the image's right edge; left = face pointing left)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as THREE from 'three';
import { readPng, rasterTri, sample, figureBox } from './texlab.mjs';
import { PNG } from 'pngjs';
import { Api } from 'xatlasjs/dist/node/api.mjs';
import createXAtlasModule from 'xatlasjs/dist/node/xatlas.js';
const [gf, outp, ...rest] = process.argv.slice(2);
const SIZE = +(rest[4] || 2048), viewFiles = rest.slice(0, 4);
const here = path.dirname(fileURLToPath(import.meta.url));
// ---------- read ----------
const buf = readFileSync(gf);
const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = ai => { const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], off = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(off, off + a.count * n * T.BYTES_PER_ELEMENT)); };
const meshNode = j.nodes.findIndex(n => n.mesh != null), prim = j.meshes[0].primitives[0];
const pos = read(prim.attributes.POSITION), nrm = read(prim.attributes.NORMAL), JT = read(prim.attributes.JOINTS_0), WT = read(prim.attributes.WEIGHTS_0);
const idx = read(prim.indices), NV = pos.length / 3;
// world matrix of the mesh node (bind pose as displayed)
const objs = j.nodes.map(n => { const o = new THREE.Object3D(); if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); } else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); } return o; });
j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
const roots = j.scenes[j.scene || 0].nodes; roots.forEach(r => objs[r].updateMatrixWorld(true));
const MW = objs[meshNode].matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(MW);
const W = new Float32Array(NV * 3), WN = new Float32Array(NV * 3), v3 = new THREE.Vector3();
for (let i = 0; i < NV; i++) { v3.fromArray(pos, i * 3).applyMatrix4(MW).toArray(W, i * 3); v3.fromArray(nrm, i * 3).applyMatrix3(NM).normalize().toArray(WN, i * 3); }
// which way she faces: the left hand sits at +x when she faces +z
const jointNames = j.skins[0].joints.map(k => j.nodes[k].name);
const bonePos = n => objs[j.skins[0].joints[jointNames.indexOf(n)]].getWorldPosition(new THREE.Vector3());
const faceSign = bonePos('Left_Hand').x > 0 ? 1 : -1;
console.log('vertices', NV, 'faces +z?', faceSign > 0);
// ---------- views ----------
// each view: image axes from world: h = horizontal world coordinate growing to the image's right, toCam = direction to the camera
const F = faceSign;
const VIEWS = [
  { h: p => p[0] * F, toCam: [0, 0, F] },            // front
  { h: p => p[2] * F, toCam: [-F, 0, 0] },           // her right side: camera on her right, face to the image's right
  { h: p => -p[2] * F, toCam: [F, 0, 0] },           // her left side
  { h: p => -p[0] * F, toCam: [0, 0, -F] }           // back
].map((v, i) => ({ ...v, img: readPng(viewFiles[i]) }));
let ymin = 1e9, ymax = -1e9; for (let i = 0; i < NV; i++) { ymin = Math.min(ymin, W[i * 3 + 1]); ymax = Math.max(ymax, W[i * 3 + 1]); }
for (const V of VIEWS) {
  const b = figureBox(V.img, 26); let hmin = 1e9, hmax = -1e9;
  for (let i = 0; i < NV; i++) { const h = V.h(W.subarray(i * 3, i * 3 + 3)); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
  V.s = (b.y1 - b.y0) / (ymax - ymin); V.cx = (b.x0 + b.x1) / 2; V.hc = (hmin + hmax) / 2; V.top = b.y0;
  V.px = p => [V.cx + (V.h(p) - V.hc) * V.s, V.top + (ymax - p[1]) * V.s];
  V.dep = p => p[0] * V.toCam[0] + p[1] * V.toCam[1] + p[2] * V.toCam[2];
  // depth buffer at 2x the image resolution
  V.DS = 2; V.DW = V.img.width * 2; V.DH = V.img.height * 2; V.depth = new Float32Array(V.DW * V.DH).fill(-1e9);
  const P = [0, 1, 2].map(() => [0, 0]);
  for (let t = 0; t < idx.length; t += 3) {
    const vs = [idx[t], idx[t + 1], idx[t + 2]];
    vs.forEach((k, m) => { const q = V.px(W.subarray(k * 3, k * 3 + 3)); P[m][0] = q[0] * 2; P[m][1] = q[1] * 2; });
    const d = vs.map(k => V.dep(W.subarray(k * 3, k * 3 + 3)));
    rasterTri(P[0][0], P[0][1], P[1][0], P[1][1], P[2][0], P[2][1], V.DW, V.DH, (x, y, w0, w1, w2) => { const z = d[0] * w0 + d[1] * w1 + d[2] * w2, k = y * V.DW + x; if (z > V.depth[k]) V.depth[k] = z; });
  }
  console.log('view fit', viewFiles[VIEWS.indexOf(V)].split(/[\\/]/).pop(), 'box', b, 'px/unit', V.s.toFixed(1));
}
// ---------- unwrap ----------
const XA = Api(createXAtlasModule);
const xa = await new Promise(res => { const a = new XA(() => res(a), () => path.join(here, 'node_modules/xatlasjs/dist/node/xatlas.wasm')); });
xa.createAtlas();
xa.addMesh(Uint16Array.from(idx), W, WN, null, 'm', true, false, 1);
const atlas = xa.generateAtlas({ maxIterations: 2 }, { resolution: SIZE, padding: 6, bilinear: true });
const am = atlas.meshes[0], nv = am.vertexCount, oldI = am.oldIndexes, newIdx = am.index;
let umax = 0; for (let i = 0; i < am.vertex.coords1.length; i++) umax = Math.max(umax, am.vertex.coords1[i]);
const uvScale = umax > 2 ? 1 / SIZE : 1;
const UV = Float32Array.from(am.vertex.coords1, v => v * uvScale);
console.log('unwrapped', nv, 'vertices,', newIdx.length / 3, 'triangles, atlas', atlas.width, 'x', atlas.height, 'uv max', umax.toFixed(2));
// ---------- bake ----------
const T = SIZE * SIZE, D = new Float32Array(T * 4), cover = new Uint8Array(T), seen = new Uint8Array(T);
const p = [0, 0, 0], n = [0, 0, 0];
for (let t = 0; t < newIdx.length; t += 3) {
  const vs = [newIdx[t], newIdx[t + 1], newIdx[t + 2]], o = vs.map(k => oldI[k]);
  rasterTri(UV[vs[0] * 2] * SIZE, UV[vs[0] * 2 + 1] * SIZE, UV[vs[1] * 2] * SIZE, UV[vs[1] * 2 + 1] * SIZE, UV[vs[2] * 2] * SIZE, UV[vs[2] * 2 + 1] * SIZE, SIZE, SIZE, (x, y, w0, w1, w2) => {
    const k = y * SIZE + x; cover[k] = 1;
    for (let c = 0; c < 3; c++) { p[c] = W[o[0] * 3 + c] * w0 + W[o[1] * 3 + c] * w1 + W[o[2] * 3 + c] * w2; n[c] = WN[o[0] * 3 + c] * w0 + WN[o[1] * 3 + c] * w1 + WN[o[2] * 3 + c] * w2; }
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    let r = 0, g = 0, b = 0, sw = 0;
    for (const V of VIEWS) {
      const f = (n[0] * V.toCam[0] + n[1] * V.toCam[1] + n[2] * V.toCam[2]) / nl; if (f <= 0.05) continue;
      const [ix, iy] = V.px(p), dx = Math.round(ix * 2), dy = Math.round(iy * 2);
      if (dx < 0 || dy < 0 || dx >= V.DW || dy >= V.DH) continue;
      if (V.dep(p) < V.depth[dy * V.DW + dx] - 0.006) continue; // hidden behind something in this view
      const w = f ** 6, c = sample(V.img, ix / V.img.width, iy / V.img.height);
      r += c[0] * w; g += c[1] * w; b += c[2] * w; sw += w;
    }
    if (sw > 0) { D[k * 4] = r / sw; D[k * 4 + 1] = g / sw; D[k * 4 + 2] = b / sw; seen[k] = 1; }
  });
}
// fill unseen texels from seen neighbours (within islands), then pad islands
let left = 0; for (let k = 0; k < T; k++) if (cover[k] && !seen[k]) left++;
console.log('unseen texels', left);
for (let it = 0; it < 600 && left; it++) {
  const set = [];
  for (let k = SIZE + 1; k < T - SIZE - 1; k++) {
    if (!cover[k] || seen[k]) continue; let r = 0, g = 0, b = 0, c = 0;
    for (const q of [k - 1, k + 1, k - SIZE, k + SIZE]) if (seen[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; c++; }
    if (c) set.push(k, r / c, g / c, b / c);
  }
  if (!set.length) break;
  for (let i = 0; i < set.length; i += 4) { const k = set[i]; D[k * 4] = set[i + 1]; D[k * 4 + 1] = set[i + 2]; D[k * 4 + 2] = set[i + 3]; seen[k] = 1; left--; }
}
for (let pass = 0; pass < 8; pass++) {
  const set = [];
  for (let k = SIZE + 1; k < T - SIZE - 1; k++) {
    if (seen[k]) continue; let r = 0, g = 0, b = 0, c = 0;
    for (const q of [k - 1, k + 1, k - SIZE, k + SIZE]) if (seen[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; c++; }
    if (c) set.push(k, r / c, g / c, b / c);
  }
  for (let i = 0; i < set.length; i += 4) { const k = set[i]; D[k * 4] = set[i + 1]; D[k * 4 + 1] = set[i + 2]; D[k * 4 + 2] = set[i + 3]; seen[k] = 1; }
}
const png = new PNG({ width: SIZE, height: SIZE });
for (let k = 0; k < T; k++) { png.data[k * 4] = D[k * 4]; png.data[k * 4 + 1] = D[k * 4 + 1]; png.data[k * 4 + 2] = D[k * 4 + 2]; png.data[k * 4 + 3] = 255; }
const pngBuf = PNG.sync.write(png);
writeFileSync(outp.replace(/\.glb$/, '_tex.png'), pngBuf);
// ---------- write the new GLB ----------
const out = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), uv: UV, jt: new Uint16Array(nv * 4), wt: new Float32Array(nv * 4) };
for (let i = 0; i < nv; i++) { const o = oldI[i]; for (let c = 0; c < 3; c++) { out.pos[i * 3 + c] = pos[o * 3 + c]; out.nrm[i * 3 + c] = nrm[o * 3 + c]; } for (let c = 0; c < 4; c++) { out.jt[i * 4 + c] = JT[o * 4 + c]; out.wt[i * 4 + c] = WT[o * 4 + c]; } }
const chunks = []; let off = 0; const pad4 = x => (x + 3) & ~3, views = [];
const push = (data, target) => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); const pd = pad4(b.length) - b.length; if (pd) chunks.push(Buffer.alloc(pd)); off += pad4(b.length); return views.length - 1; };
// keep the inverse bind matrices
const ibmA = j.accessors[j.skins[0].inverseBindMatrices]; const ibm = read(j.skins[0].inverseBindMatrices);
const accessors = [];
const acc = (data, type, ct, target, extra = {}) => { accessors.push({ bufferView: push(data, target), componentType: ct, count: data.length / NC[type], type, ...extra }); return accessors.length - 1; };
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], out.pos[i * 3 + c]); mx[c] = Math.max(mx[c], out.pos[i * 3 + c]); }
const aPos = acc(out.pos, 'VEC3', 5126, 34962, { min: mn, max: mx }), aN = acc(out.nrm, 'VEC3', 5126, 34962), aUV = acc(out.uv, 'VEC2', 5126, 34962);
const aJ = acc(out.jt, 'VEC4', 5123, 34962), aW = acc(out.wt, 'VEC4', 5126, 34962), aI = acc(Uint32Array.from(newIdx), 'SCALAR', 5125, 34963);
const aIBM = acc(ibm, 'MAT4', 5126);
const imgView = push(new Uint8Array(pngBuf));
j.accessors = accessors; j.bufferViews = views; j.buffers = [{ byteLength: off }];
j.images = [{ bufferView: imgView, mimeType: 'image/png' }]; j.textures = [{ source: 0, sampler: 0 }]; j.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
j.materials = [{ name: 'painted', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true }];
j.meshes[0].primitives = [{ attributes: { POSITION: aPos, NORMAL: aN, TEXCOORD_0: aUV, JOINTS_0: aJ, WEIGHTS_0: aW }, indices: aI, material: 0 }];
j.skins[0].inverseBindMatrices = aIBM;
// Tripo humanoid names -> Mixamo names used by the game
const REN = { Chest: 'Spine1', UpperChest: 'Spine2' };
for (const S of ['Left', 'Right']) Object.assign(REN, { [S + '_Shoulder']: S + 'Shoulder', [S + '_UpperArm']: S + 'Arm', [S + '_LowerArm']: S + 'ForeArm', [S + '_Hand']: S + 'Hand', [S + '_UpperLeg']: S + 'UpLeg', [S + '_LowerLeg']: S + 'Leg', [S + '_Foot']: S + 'Foot', [S + '_Toes']: S + 'ToeBase' });
for (const nd of j.nodes) if (nd.name && REN[nd.name]) nd.name = REN[nd.name];
const newBin = Buffer.concat(chunks);
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + newBin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
writeFileSync(outp, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(newBin.length, 0x004e4942), newBin]));
console.log('wrote', outp);
process.exit(0);
