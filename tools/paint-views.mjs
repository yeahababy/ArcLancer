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
// optional 6th: face.json { image, sheet: [[x,y] x4 on the front sheet: left pupil, right pupil, nose tip, mouth],
// portrait: the same four on a high-res face portrait, region: [cx, cy, rx, ry] face ellipse on the sheet }
const FACE = rest[5] ? JSON.parse(readFileSync(rest[5], 'utf8')) : null;
const HAIR_FLAT = +(process.env.HAIR_FLAT ?? 0.95);
const DIRTY_LUM = +(process.env.DIRTY_LUM ?? 175); // hair texels darker than this are line work: refilled
const GRAZE = +(process.env.GRAZE ?? 0.35); // best view sees the surface flatter than this: refilled
const BLEND_POW = +(process.env.BLEND_POW ?? 24); // 0 = drawings' hair as is, 1 = one flat silver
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
console.log('bones', ['Neck', 'Left_Shoulder', 'Left_UpperArm', 'Left_LowerArm', 'Right_UpperArm', 'Hips'].filter(n => jointNames.includes(n)).map(n => n + ' ' + bonePos(n).toArray().map(v => v.toFixed(3)).join(',')).join(' | '));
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
// each drawing's figure edge: background flood-filled from the borders, then grown 4 px. A drawing's pixels at its
// own silhouette (outline, trim) land on the model's rim wherever the two silhouettes differ a little, smearing
// gold and dark line paint over the shoulder tops and arm sides; there the other drawings are preferred
for (const V of VIEWS) {
  const I = V.img, w = I.width, h = I.height, d = I.data, bg = new Uint8Array(w * h), st = [];
  const isBg = i => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; return Math.abs(r - 217) < 10 && Math.abs(g - 217) < 10 && Math.abs(b - 217) < 10; };
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) { const i = st.pop(); if (bg[i] || !isBg(i)) continue; bg[i] = 1; const x = i % w; if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < w * h - w) st.push(i + w); }
  let e = bg; for (let pass = 0; pass < 4; pass++) { const n2 = e.slice(); for (let i = w; i < w * h - w; i++) if (!e[i] && (e[i - 1] || e[i + 1] || e[i - w] || e[i + w])) n2[i] = 1; e = n2; }
  V.edge = (x, y) => { const xi = Math.round(x), yi = Math.round(y); return xi < 0 || yi < 0 || xi >= w || yi >= h || e[yi * w + xi] === 1; };
}
// the streak in the front drawing = its large red clumps only; small red bits (warm line work on other strands)
// would leave red specks on the silver hair
const BIGRED = (() => {
  const I = VIEWS[0].img, w = I.width, h = I.height, d = I.data, m = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (r > 100 && r > g * 1.6 && r > b * 1.4) m[i] = 1; }
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (m[s] !== 1) continue; const comp = []; stack.push(s); m[s] = 2;
    while (stack.length) { const i = stack.pop(); comp.push(i); const x = i % w;
      for (const q of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (q >= 0 && q < w * h && m[q] === 1) { m[q] = 2; stack.push(q); } }
    if (comp.length >= 120) for (const i of comp) out[i] = 1;
  }
  return (x, y) => { const xi = Math.round(x), yi = Math.round(y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = xi + dx, yy = yi + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && out[yy * w + xx]) return true; } return false; };
})();
// ---------- unwrap ----------
const XA = Api(createXAtlasModule);
const xa = await new Promise(res => { const a = new XA(() => res(a), () => path.join(here, 'node_modules/xatlasjs/dist/node/xatlas.wasm')); });
xa.createAtlas();
// the head gets 3x the texel density: its vertices are spread out (about the head centre) for the unwrap only
const headY = bonePos('Neck').y, headC = bonePos('Head');
// bare forearms (elbow to wrist, a little above the elbow for the skin under the short sleeves): any drawn colour
// there that is not skin (dark bits of the belt or gloves behind the arm in a drawing, hair) is repainted as skin
const ARMSEG = ['Left', 'Right'].filter(sd => jointNames.includes(sd + '_LowerArm') && jointNames.includes(sd + '_Hand')).map(sd => [bonePos(sd + '_LowerArm'), bonePos(sd + '_Hand')]);
const onForearm = p => ARMSEG.some(([a, b]) => { const ab = [b.x - a.x, b.y - a.y, b.z - a.z], ap = [p[0] - a.x, p[1] - a.y, p[2] - a.z], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2;
  if (t < 0.02 || t > 0.78) return false; const d = Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t); return d < 0.03; });
const WU = Float32Array.from(W);
for (let i = 0; i < NV; i++) {
  const t = Math.min(1, Math.max(0, (W[i * 3 + 1] - headY + 0.01) / 0.03)), s = 1 + 2 * t;
  for (let c = 0; c < 3; c++) WU[i * 3 + c] = headC.getComponent(c) + (W[i * 3 + c] - headC.getComponent(c)) * s;
}
xa.addMesh(Uint16Array.from(idx), WU, WN, null, 'm', true, false, 1);
const atlas = xa.generateAtlas({ maxIterations: 2 }, { resolution: SIZE, padding: 6, bilinear: true });
const am = atlas.meshes[0], nv = am.vertexCount, oldI = am.oldIndexes, newIdx = am.index;
let umax = 0; for (let i = 0; i < am.vertex.coords1.length; i++) umax = Math.max(umax, am.vertex.coords1[i]);
const uvScale = umax > 2 ? 1 / SIZE : 1;
const UV = Float32Array.from(am.vertex.coords1, v => v * uvScale);
console.log('unwrapped', nv, 'vertices,', newIdx.length / 3, 'triangles, atlas', atlas.width, 'x', atlas.height, 'uv max', umax.toFixed(2));
// ---------- face portrait ----------
// sheet px -> portrait px by a least-squares affine through the landmark pairs
let faceAt = null, faceMap = null, faceImg = null;
if (FACE) {
  const img = readPng(FACE.image), S = FACE.sheet, Q = FACE.portrait;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
  S.forEach(([x, y], i) => { const r = [x, y, 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += r[a] * r[b]; bx[a] += r[a] * Q[i][0]; by[a] += r[a] * Q[i][1]; } });
  const Ai = new THREE.Matrix3().set(...A.flat()).invert().elements; // column-major
  const mul = v => [0, 1, 2].map(r => Ai[r] * v[0] + Ai[3 + r] * v[1] + Ai[6 + r] * v[2]);
  const ax = mul(bx), ay = mul(by), [cx, cy, rx, ry] = FACE.region, F0 = VIEWS[0];
  faceMap = (x, y) => [ax[0] * x + ax[1] * y + ax[2], ay[0] * x + ay[1] * y + ay[2]]; faceImg = img;
  const eyeR = [(S[1][0] - S[0][0]) * 0.28, (S[1][0] - S[0][0]) * 0.18];
  const isSkin = c => c[0] > 190 && c[0] - c[2] > 14 && c[0] - c[1] > 4;
  const isHair = c => { const mx = Math.max(...c), mn = Math.min(...c); return (mx > 150 && (mx - mn) / mx < 0.12) || (c[0] > 120 && c[0] > c[1] * 1.8); };
  // Hair or skin is decided by the SHAPE, not by either drawing: a bang strand is a thin sheet with the forehead
  // a little way behind it, so in the front view a second camera-facing surface lies within a few cm behind.
  // Second-layer depth: the nearest camera-facing surface at least 3 mm behind the front one.
  const L2 = new Float32Array(F0.DW * F0.DH).fill(-1e9), P2 = [[0, 0], [0, 0], [0, 0]];
  for (let t = 0; t < idx.length; t += 3) {
    const vs = [idx[t], idx[t + 1], idx[t + 2]];
    const fn = vs.reduce((s, k) => s + WN[k * 3] * F0.toCam[0] + WN[k * 3 + 1] * F0.toCam[1] + WN[k * 3 + 2] * F0.toCam[2], 0); if (fn <= 0) continue;
    vs.forEach((k, m) => { const q = F0.px(W.subarray(k * 3, k * 3 + 3)); P2[m][0] = q[0] * 2; P2[m][1] = q[1] * 2; });
    if (Math.max(P2[0][1], P2[1][1], P2[2][1]) < (cy - ry) * 2 || Math.min(P2[0][1], P2[1][1], P2[2][1]) > (cy + ry) * 2) continue;
    const d = vs.map(k => F0.dep(W.subarray(k * 3, k * 3 + 3)));
    rasterTri(P2[0][0], P2[0][1], P2[1][0], P2[1][1], P2[2][0], P2[2][1], F0.DW, F0.DH, (x, y, w0, w1, w2) => {
      const z = d[0] * w0 + d[1] * w1 + d[2] * w2, k = y * F0.DW + x; if (z < F0.depth[k] - 0.003 && z > L2[k]) L2[k] = z;
    });
  }
  // the face's flat skin tone and the silver hair tone, from the portrait (cheek / a bang)
  const fq = (x, y) => sample(img, (ax[0] * x + ax[1] * y + ax[2]) / img.width, (ay[0] * x + ay[1] * y + ay[2]) / img.height);
  const skinTone = fq(cx - rx * 0.45, cy + ry * 0.3);
  const pc_ = (x, y) => fq(x, y), w_ = (e, f) => Math.min(1, (1 - e) / 0.2) * Math.min(1, (f - 0.25) / 0.25);
  // returns [r,g,b,weight] for a world point and its unit normal, or null outside the face
  faceAt = (p, n) => {
    const f = n[0] * F0.toCam[0] + n[1] * F0.toCam[1] + n[2] * F0.toCam[2]; if (f < 0.25) return null;
    const [x, y] = F0.px(p), e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (e > 1) return null;
    const dx = Math.round(x * 2), dy = Math.round(y * 2), k = dy * F0.DW + dx, z = F0.dep(p);
    if (z < F0.depth[k] - 0.006) return null;
    // eyes (eyeball behind the lid shelf) and the mouth are layered too: there the portrait always draws
    const inEye = [S[0], S[1]].some(([ex, ey]) => ((x - ex) / (eyeR[0] * 1.25)) ** 2 + ((y - ey) / (eyeR[1] * 1.5)) ** 2 < 1);
    // mouth, and the nose and chin around it: below the eyes the face has no bangs in front of it
    const inMouth = y > S[2][1] - 3 && Math.abs(x - S[2][0]) < (S[1][0] - S[0][0]) * 0.55;
    const layered = L2[k] > z - 0.04, deep = L2[k] < z - 0.01; // something behind; and more than 1 cm behind
    // eyes: a bang crossing the eye has the eyeball 1 cm+ behind it (lids sit closer); the mouth area never has bangs
    // (the neck behind the chin would read as layered)
    const strand = !inMouth && layered && (!inEye || deep);
    if (inMouth || (inEye && !strand)) return [...pc_(x, y), w_(e, f), 1]; // (5th: an eye/mouth texel, never hair)
    const u = ax[0] * x + ax[1] * y + ax[2], v = ay[0] * x + ay[1] * y + ay[2];
    if (u < 0 || v < 0 || u >= img.width || v >= img.height) return null;
    const pc = sample(img, u / img.width, v / img.height);
    const w = Math.min(1, (1 - e) / 0.2) * Math.min(1, (f - 0.25) / 0.25);
    if (strand) {
      // a bang: the portrait's hair where it drew hair here, otherwise the sheet's own colour if it is hair,
      // otherwise plain silver (never skin colour on a strand)
      // (the streak only where the sheet's streak is: the portrait draws it a little off, leaving red bits on
      // silver strands; and the portrait's dark strand lines become plain silver too)
      const redAt = c => c[0] > 120 && c[0] > c[1] * 1.8, onStreak = BIGRED(x, y);
      const clean = c => redAt(c) ? onStreak : (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) >= DIRTY_LUM;
      const flat = c => redAt(c) ? c : c.map((v, i) => v + ([226, 226, 234][i] - v) * HAIR_FLAT); // bangs as flat as the rest of the hair
      if (isHair(pc) && clean(pc)) return [...flat(pc), w];
      const sc = sample(F0.img, x / F0.img.width, y / F0.img.height);
      return isHair(sc) && clean(sc) ? [...flat(sc), w] : [226, 226, 234, w];
    }
    // skin: the portrait's features and skin; where the portrait drew a bang over it, plain skin
    return isHair(pc) ? [...skinTone, w] : [...pc, w];
  };
  console.log('face portrait', FACE.image, 'scale', Math.hypot(ax[0], ay[0]).toFixed(2), 'px per sheet px');
}
// RENDER_VIEWS=<dir>: write the model's shape in each view (same framing as that view's sheet), soft grey shading
// on a flat #D9D9D9 background, for an image model to paint over (so the drawings match the shape exactly)
if (process.env.RENDER_VIEWS) {
  const names = ['front', 'right', 'left', 'back'];
  VIEWS.forEach((V, vi) => {
    const SS = 2, w = V.img.width * SS, h = V.img.height * SS, dz = new Float32Array(w * h).fill(-1e9), sh = new Float32Array(w * h);
    // key light from the camera, a little from above and the viewer's left; ambient fill
    const L = [V.toCam[0] * 0.8 - V.toCam[2] * 0.35, 0.45, V.toCam[2] * 0.8 + V.toCam[0] * 0.35], ll = Math.hypot(...L); L.forEach((_, i) => L[i] /= ll);
    for (let t = 0; t < idx.length; t += 3) {
      const vs = [idx[t], idx[t + 1], idx[t + 2]], q = vs.map(k => V.px(W.subarray(k * 3, k * 3 + 3))), d = vs.map(k => V.dep(W.subarray(k * 3, k * 3 + 3)));
      rasterTri(q[0][0] * SS, q[0][1] * SS, q[1][0] * SS, q[1][1] * SS, q[2][0] * SS, q[2][1] * SS, w, h, (x, y, a, b, c) => {
        const z = d[0] * a + d[1] * b + d[2] * c, k = y * w + x; if (z <= dz[k]) return; dz[k] = z;
        const n = [0, 1, 2].map(ci => WN[vs[0] * 3 + ci] * a + WN[vs[1] * 3 + ci] * b + WN[vs[2] * 3 + ci] * c), nl = Math.hypot(...n) || 1;
        sh[k] = 0.55 + 0.45 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl);
      });
    }
    // silhouette and crease lines: depth jumps between neighbours
    const out = new PNG({ width: V.img.width, height: V.img.height });
    for (let y = 0; y < V.img.height; y++) for (let x = 0; x < V.img.width; x++) {
      let s = 0, cov = 0, edge = 0;
      for (let oy = 0; oy < SS; oy++) for (let ox = 0; ox < SS; ox++) {
        const X = x * SS + ox, Y = y * SS + oy, k = Y * w + X;
        if (dz[k] > -1e8) { s += sh[k]; cov++; }
        for (const [nx, ny] of [[X + 1, Y], [X, Y + 1]]) { if (nx >= w || ny >= h) continue; const k2 = ny * w + nx, a = dz[k] > -1e8, b = dz[k2] > -1e8; if (a !== b || (a && Math.abs(dz[k] - dz[k2]) > 0.01)) edge++; }
      }
      const bg = 217, fig = cov ? (s / cov) * 240 : bg, cv = cov / (SS * SS);
      let v = bg * (1 - cv) + fig * cv; if (edge) v = v * (1 - Math.min(1, edge / 3) * 0.75) + 40 * Math.min(1, edge / 3) * 0.75;
      out.data.set([v, v, v, 255], (y * V.img.width + x) * 4);
    }
    const f = path.join(process.env.RENDER_VIEWS, `shape_${vi + 1}_${names[vi]}.png`); writeFileSync(f, PNG.sync.write(out)); console.log('wrote', f);
  });
  process.exit(0);
}
// DEBUG_FACE=x0,y0,x1,y1: write the front view's shape (shaded by normal, sheet pixel space, 8x) beside the sheet
// with a 5 px grid, to read where the model's eyes and bangs really are
if (process.env.DEBUG_FACE) {
  const [x0, y0, x1, y1] = process.env.DEBUG_FACE.split(',').map(Number), Z = 8, V = VIEWS[0];
  const w = (x1 - x0) * Z, h = (y1 - y0) * Z, img = new PNG({ width: w * 2 + 8, height: h }), dz = new Float32Array(w * h).fill(-1e9), sh = new Float32Array(w * h);
  for (let t = 0; t < idx.length; t += 3) {
    const vs = [idx[t], idx[t + 1], idx[t + 2]], q = vs.map(k => V.px(W.subarray(k * 3, k * 3 + 3))), d = vs.map(k => V.dep(W.subarray(k * 3, k * 3 + 3)));
    rasterTri((q[0][0] - x0) * Z, (q[0][1] - y0) * Z, (q[1][0] - x0) * Z, (q[1][1] - y0) * Z, (q[2][0] - x0) * Z, (q[2][1] - y0) * Z, w, h, (x, y, a, b, c) => {
      const z = d[0] * a + d[1] * b + d[2] * c, k = y * w + x; if (z <= dz[k]) return; dz[k] = z;
      const nz = vs.reduce((s, vv, m) => s + (WN[vv * 3] * V.toCam[0] + WN[vv * 3 + 2] * V.toCam[2]) * [a, b, c][m], 0);
      const ny = vs.reduce((s, vv, m) => s + WN[vv * 3 + 1] * [a, b, c][m], 0);
      sh[k] = Math.max(0, Math.min(1, 0.25 + 0.6 * nz + 0.35 * ny));
    });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 2 + 8; x++) {
    const o = (y * (w * 2 + 8) + x) * 4; let c;
    if (x < w) { const v = dz[y * w + x] > -1e8 ? sh[y * w + x] * 255 : 30; c = [v, v, v]; }
    else if (x < w + 8) c = [20, 20, 24];
    else {
      const sx = x0 + (x - w - 8) / Z, sy = y0 + y / Z;
      c = sample(V.img, sx / V.img.width, sy / V.img.height);
      // with a face file: the portrait as it will be mapped, over the shape (half and half)
      if (FACE && faceMap) { const [u, vv] = faceMap(sx, sy), pi = faceImg; if (u >= 0 && vv >= 0 && u < pi.width && vv < pi.height) { const pc = sample(pi, u / pi.width, vv / pi.height), k = y * w + (x - w - 8), g = dz[k] > -1e8 ? sh[k] * 255 : 30; c = pc.map(q => q * 0.6 + g * 0.4); } }
    }
    const gx = x0 + (x % (w + 8)) / Z, gy = y0 + y / Z;
    if ((x % (w + 8)) < w && ((x % (w + 8)) % (Z * 5) === 0 || y % (Z * 5) === 0)) c = (Math.round(gx) % 25 === 0 && (x % (w + 8)) % (Z * 5) === 0) || (Math.round(gy) % 25 === 0 && y % (Z * 5) === 0) ? [0, 140, 255] : [90, 170, 230];
    img.data.set([c[0], c[1], c[2], 255], o);
  }
  writeFileSync(process.env.DEBUG_OUT, PNG.sync.write(img)); console.log('debug face', process.env.DEBUG_OUT); process.exit(0);
}
// ---------- part mask setup (hair / streak, for the in-game colour change) ----------
// hair = silver on the head; below the neck, the sheet hanging behind the back (6 cm+ behind the spine line, the
// rule the game's hair-sway bone uses) and locks lying over the clothes in front (another camera-facing surface
// 1.5-5 cm behind them in the front view)
const spineNames = ['Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head'].filter(nm => jointNames.includes(nm));
const spinePts = spineNames.map(bonePos), hipsY = bonePos('Hips').y;
const spineZ = y => { for (let s = 0; s < spinePts.length - 1; s++) { const a = spinePts[s], b = spinePts[s + 1]; if (y <= b.y) return a.z + (b.z - a.z) * Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))); } return spinePts[spinePts.length - 1].z; };
const F0v = VIEWS[0], L2F = new Float32Array(F0v.DW * F0v.DH).fill(-1e9);
{ const P2 = [[0, 0], [0, 0], [0, 0]];
  for (let t = 0; t < idx.length; t += 3) {
    const vs = [idx[t], idx[t + 1], idx[t + 2]];
    if (vs.reduce((s, k) => s + WN[k * 3] * F0v.toCam[0] + WN[k * 3 + 2] * F0v.toCam[2], 0) <= 0) continue;
    vs.forEach((k, m) => { const q = F0v.px(W.subarray(k * 3, k * 3 + 3)); P2[m][0] = q[0] * 2; P2[m][1] = q[1] * 2; });
    const d = vs.map(k => F0v.dep(W.subarray(k * 3, k * 3 + 3)));
    rasterTri(P2[0][0], P2[0][1], P2[1][0], P2[1][1], P2[2][0], P2[2][1], F0v.DW, F0v.DH, (x, y, w0, w1, w2) => { const z = d[0] * w0 + d[1] * w1 + d[2] * w2, k = y * F0v.DW + x; if (z < F0v.depth[k] - 0.003 && z > L2F[k]) L2F[k] = z; });
  } }
const MASK = new Uint8Array(SIZE * SIZE * 2); // [hair, streak] per texel, 0..255
const ZH = new Uint8Array(SIZE * SIZE); // hair possible here by shape
function classify(k, p, n, nl, r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (p[1] > headY - 0.02 && r > 110 && r > g * 1.7 && r > b * 1.5) { MASK[k * 2 + 1] = 255; return; }
  // where hair can be by shape alone (the colour test is redone on the finished texture: see "part mask" below)
  if (p[1] > headY + 0.005) ZH[k] = 1;
  else if (p[1] > hipsY - 0.1 && Math.abs(p[0]) < 0.15 && (spineZ(p[1]) - p[2]) * F > 0.07) ZH[k] = 1;
  if (!(mx > 120 && (mx - mn) / mx < 0.14)) return;
  let h = p[1] > headY + 0.005 ? 1 : 0;
  if (!h && p[1] > hipsY - 0.1 && Math.abs(p[0]) < 0.15) { const dz = (spineZ(p[1]) - p[2]) * F; h = Math.min(1, Math.max(0, (dz - 0.055) / 0.03)); }
  if (h < 1 && p[1] > hipsY) {
    const fz = (n[0] * F0v.toCam[0] + n[2] * F0v.toCam[2]) / nl;
    if (fz > 0.2) { const [ix, iy] = F0v.px(p), kk = Math.round(iy * 2) * F0v.DW + Math.round(ix * 2), z = F0v.dep(p);
      if (z >= F0v.depth[kk] - 0.006 && L2F[kk] < z - 0.015 && L2F[kk] > z - 0.05) h = 1; }
  }
  MASK[k * 2] = Math.round(h * 255);
  if (h > 0.5) ZH[k] = 1;
}
// ---------- bake ----------
const T = SIZE * SIZE, D = new Float32Array(T * 4), cover = new Uint8Array(T), seen = new Uint8Array(T), faceP = new Uint8Array(T);
const shoulderT = new Uint8Array(T), DOM = new Uint8Array(T); // DOM: which drawing painted the texel (debug) // texels on the pauldrons / jacket shoulders (wider speck cleanup there)
// normals smoothed over a few cm (vertices welded across UV/normal seams), used only to CHOOSE the drawing: on bumpy
// parts (pauldrons, folds) the raw normals flip between two views texel by texel, giving a checkerboard of two
// drawings whose lines don't meet; smoothed, each part is painted by one drawing in large coherent areas
const SN = (() => {
  const key = new Map(), wid = new Int32Array(NV); let nw = 0;
  for (let i = 0; i < NV; i++) { const kk = Math.round(W[i * 3] * 2e4) + ',' + Math.round(W[i * 3 + 1] * 2e4) + ',' + Math.round(W[i * 3 + 2] * 2e4); let w = key.get(kk); if (w === undefined) { w = nw++; key.set(kk, w); } wid[i] = w; }
  let A = new Float32Array(nw * 3); for (let i = 0; i < NV; i++) for (let c = 0; c < 3; c++) A[wid[i] * 3 + c] += WN[i * 3 + c];
  const nb = Array.from({ length: nw }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) nb[wid[idx[t + a]]].add(wid[idx[t + b]]);
  const nbA = nb.map(x => Int32Array.from(x));
  for (let it = 0; it < +(process.env.NSMOOTH ?? 10); it++) { const B = new Float32Array(nw * 3);
    for (let v = 0; v < nw; v++) { let x = A[v * 3], y = A[v * 3 + 1], z = A[v * 3 + 2]; for (const q of nbA[v]) { x += A[q * 3]; y += A[q * 3 + 1]; z += A[q * 3 + 2]; } const l = Math.hypot(x, y, z) || 1; B[v * 3] = x / l; B[v * 3 + 1] = y / l; B[v * 3 + 2] = z / l; }
    A = B; }
  const out = new Float32Array(NV * 3); for (let i = 0; i < NV; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = A[wid[i] * 3 + c]; return out;
})();
const p = [0, 0, 0], n = [0, 0, 0], ns = [0, 0, 0];
for (let t = 0; t < newIdx.length; t += 3) {
  const vs = [newIdx[t], newIdx[t + 1], newIdx[t + 2]], o = vs.map(k => oldI[k]);
  rasterTri(UV[vs[0] * 2] * SIZE, UV[vs[0] * 2 + 1] * SIZE, UV[vs[1] * 2] * SIZE, UV[vs[1] * 2 + 1] * SIZE, UV[vs[2] * 2] * SIZE, UV[vs[2] * 2 + 1] * SIZE, SIZE, SIZE, (x, y, w0, w1, w2) => {
    const k = y * SIZE + x; cover[k] = 1;
    for (let c = 0; c < 3; c++) { p[c] = W[o[0] * 3 + c] * w0 + W[o[1] * 3 + c] * w1 + W[o[2] * 3 + c] * w2; n[c] = WN[o[0] * 3 + c] * w0 + WN[o[1] * 3 + c] * w1 + WN[o[2] * 3 + c] * w2; ns[c] = SN[o[0] * 3 + c] * w0 + SN[o[1] * 3 + c] * w1 + SN[o[2] * 3 + c] * w2; }
    if (p[1] < headY && p[1] > headY - 0.3 && Math.abs(p[0]) > 0.09) shoulderT[k] = 1;
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    let r = 0, g = 0, b = 0, sw = 0, frontSees = false, maxF = 0, er = 0, eg = 0, eb = 0, esw = 0, inF = 0, dom = 0, domW = -1, edom = 0, edomW = -1;
    for (const V of VIEWS) {
      const f = (n[0] * V.toCam[0] + n[1] * V.toCam[1] + n[2] * V.toCam[2]) / nl; if (f <= 0.05) continue;
      const [ix, iy] = V.px(p), dx = Math.round(ix * 2), dy = Math.round(iy * 2);
      if (dx < 0 || dy < 0 || dx >= V.DW || dy >= V.DH) continue;
      if (V.dep(p) < V.depth[dy * V.DW + dx] - 0.006) continue; // hidden behind something in this view
      if (V === VIEWS[0] && f > 0.15) frontSees = true;
      if (f > maxF) maxF = f;
      // sharp weighting: one drawing dominates each area (blending two drawings of slightly different shading
      // and line placement is what makes the colour blotchy); they only mix in a narrow band at ~45 degrees
      const fs_ = Math.max(0.02, (ns[0] * V.toCam[0] + ns[1] * V.toCam[1] + ns[2] * V.toCam[2]) / (Math.hypot(ns[0], ns[1], ns[2]) || 1)); let w = fs_ ** BLEND_POW; let c = sample(V.img, ix / V.img.width, iy / V.img.height);
      // the crimson streak is placed by the front drawing only: side/back drawings draw it loosely on other
      // strands, so their red counts as silver hair (and barely, where the front drawing sees the spot)
      let isRed = c[0] > 110 && c[0] > c[1] * 1.7 && c[0] > c[2] * 1.5;
      if (isRed && V === VIEWS[0] && p[1] > headY && !BIGRED(ix, iy)) { isRed = false; c = [222, 222, 230]; }
      if (V !== VIEWS[0] && isRed) { c = [222, 222, 230]; if (frontSees) w *= 0.01; }
      // the front drawing's streak wins even on strands that turn sideways
      if (V === VIEWS[0] && isRed && p[1] > headY) w = Math.max(w, 1) * 1e6;
      if (V.edge(ix, iy) && !(isRed && V === VIEWS[0])) { // this drawing's own silhouette rim: kept aside
        er += c[0] * w; eg += c[1] * w; eb += c[2] * w; esw += w; if (w > edomW) { edomW = w; edom = 5 + VIEWS.indexOf(V); } continue; }
      r += c[0] * w; g += c[1] * w; b += c[2] * w; sw += w; if (f > inF) inF = f; if (w > domW) { domW = w; dom = 1 + VIEWS.indexOf(V); }
    }
    // rim paint only where no other drawing sees the spot well
    if (esw > 0 && (sw === 0 || inF < 0.3)) { r += er; g += eg; b += eb; sw += esw; if (edomW > domW) dom = edom; }
    DOM[k] = dom;
    if (sw > 0) {
      r /= sw; g /= sw; b /= sw;
      // silver hair on the head: the drawings' strand lines come out as dark scratches on the 3D strands (the
      // shape already makes the strands): pull grey-ish texels toward one flat silver, keeping a little variation
      classify(k, p, n, nl, r, g, b);
      const isHairTx = MASK[k * 2] > 128;
      if (p[1] > headY + 0.005 || isHairTx) {
        // skin colour on the head away from the face (under bangs, inside side locks, ears): hair, not skin
        // (also brown: skin in the drawings' shadow, and warm line work around the face)
        if (FACE && r < g * 1.6 && ((r > 170 && r - b > 18 && r - g > 6) || (r > 60 && r - b > 25 && r > g && g > b))) { // (not the red streak)
          const F0 = VIEWS[0], fz = (n[0] * F0.toCam[0] + n[1] * F0.toCam[1] + n[2] * F0.toCam[2]) / nl, [fx, fy] = F0.px(p);
          const [cx, cy, rx, ry] = FACE.region, inFace = fz > 0.2 && ((fx - cx) / (rx * 1.05)) ** 2 + ((fy - cy) / (ry * 1.15)) ** 2 < 1;
          const aboveMouth = fy < FACE.sheet[3][1] - 2 || fz < -0.2; // the neck and throat under the chin stay skin
          if (!inFace && aboveMouth) { r = 222; g = 222; b = 230; }
        }
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx > 70 && (mx - mn) / mx < 0.16) { const a = HAIR_FLAT; r += (226 - r) * a; g += (226 - g) * a; b += (232 - b) * a; }
      }
      D[k * 4] = r; D[k * 4 + 1] = g; D[k * 4 + 2] = b; seen[k] = 1;
      // texels whose drawn colour is not to be trusted are dropped and refilled from clean neighbours below:
      // - on the hair: the drawings' dark strand lines and blue-grey shadow strokes (spots and scratches on the
      //   3D strands, which already make their own shading)
      // - anywhere: surfaces every drawing sees only at a grazing angle (the top of the shoulders), where the
      //   projection smears a few drawing pixels across a wide area
      const red = MASK[k * 2 + 1] > 128, lum = 0.3 * r + 0.59 * g + 0.11 * b;
      const hairZone = p[1] > headC.y - 0.02 || MASK[k * 2] > 128;
      const skinish = r > b + 18 && r > g && lum > 135; // (dark brown/maroon there is line work, not skin)
      if (!red && ((hairZone && !skinish && (lum < DIRTY_LUM || b > r + 14)) || maxF < GRAZE)) seen[k] = 0;
      if (!red && maxF < GRAZE && shoulderT[k]) shoulderT[k] = 3; // grazed shoulder top: refilled with the white cloth only
      if (onForearm(p)) { shoulderT[k] = 4; if (!(r > b + 15 && r > g && lum > 150)) seen[k] = 0; } // forearm: skin only
    }
    if (faceAt) {
      const q = faceAt(p, [n[0] / nl, n[1] / nl, n[2] / nl]);
      if (q) { for (let c = 0; c < 3; c++) D[k * 4 + c] = D[k * 4 + c] * (1 - q[3]) + q[c] * q[3]; if (q[3] > 0.3) { seen[k] = 1; faceP[k] = q[4] ? 2 : 1; } }
    }
  });
}
// the streak as one solid clump: close the narrow silver gaps (the drawing's shine lines) inside it
{
  const R = 5, red = new Uint8Array(T); let sr = 0, sg = 0, sb = 0, nr = 0;
  for (let k = 0; k < T; k++) if (MASK[k * 2 + 1] > 128) { red[k] = 1; sr += D[k * 4]; sg += D[k * 4 + 1]; sb += D[k * 4 + 2]; nr++; }
  if (nr) {
    const dil = new Uint8Array(T);
    for (let y = R; y < SIZE - R; y++) for (let x = R; x < SIZE - R; x++) { const k = y * SIZE + x; if (!red[k]) continue; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) dil[k + dy * SIZE + dx] = 1; }
    let filled = 0;
    for (let y = R; y < SIZE - R; y++) for (let x = R; x < SIZE - R; x++) {
      const k = y * SIZE + x; if (red[k] || !dil[k] || !cover[k]) continue;
      // closing = dilate then erode: keep only spots surrounded by dilated red on all sides
      let all = true; for (let dy = -R; dy <= R && all; dy += R) for (let dx = -R; dx <= R; dx += R) if (!dil[k + dy * SIZE + dx]) { all = false; break; }
      if (!all) continue;
      D[k * 4] = sr / nr; D[k * 4 + 1] = sg / nr; D[k * 4 + 2] = sb / nr; MASK[k * 2 + 1] = 255; MASK[k * 2] = 0; filled++;
    }
    console.log('streak gaps filled', filled);
  }
}
// dark specks on light surfaces (black blotches on the white pauldrons and jacket, where a drawing's shadow,
// background or a neighbouring dark part landed): a grey closing on brightness finds dark bits narrower than
// ~2R texels with light all around; they are dropped and refilled from their light surroundings
for (const [R, only] of [[6, null], [18, shoulderT]]) {
  const L = new Float32Array(T), A = new Float32Array(T), B = new Float32Array(T);
  for (let k = 0; k < T; k++) L[k] = cover[k] && seen[k] ? 0.3 * D[k * 4] + 0.59 * D[k * 4 + 1] + 0.11 * D[k * 4 + 2] : -1;
  const pass = (src, dst, horiz, isMax, empty) => {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      let v = isMax ? -1 : 1e9;
      for (let d = -R; d <= R; d++) { const xx = horiz ? x + d : x, yy = horiz ? y : y + d; if (xx < 0 || yy < 0 || xx >= SIZE || yy >= SIZE) continue;
        let s = src[yy * SIZE + xx]; if (s < 0) s = empty; v = isMax ? Math.max(v, s) : Math.min(v, s); }
      dst[y * SIZE + x] = v;
    }
  };
  // (off-island texels stay "empty" through the dilation and count as light in the erosion, so a speck that
  // touches a UV seam still closes)
  pass(L, A, true, true, -1); pass(A, B, false, true, -1); // dilate (light spreads over the specks)
  pass(B, A, true, false, 255); pass(A, B, false, false, 255); // erode back
  let n = 0;
  for (let k = 0; k < T; k++) if (L[k] >= 0 && (!only || only[k]) && !faceP[k] && MASK[k * 2 + 1] < 128 && B[k] > 170 && B[k] - L[k] > 90) { seen[k] = 0; n++; if (process.env.DEBUG_SPECK) shoulderT[k] = 2; }
  console.log('dark specks refilled', R, n);
}
// forearm texels that were not skin: one flat skin tone (the mean of the forearms' good skin); refilling them from
// neighbours streaked along the UV direction
{ let sr = 0, sg = 0, sb = 0, n = 0, bad = 0;
  for (let k = 0; k < T; k++) if (shoulderT[k] === 4 && seen[k]) { sr += D[k * 4]; sg += D[k * 4 + 1]; sb += D[k * 4 + 2]; n++; }
  if (n) for (let k = 0; k < T; k++) if (shoulderT[k] === 4 && !seen[k] && cover[k]) { D[k * 4] = sr / n; D[k * 4 + 1] = sg / n; D[k * 4 + 2] = sb / n; seen[k] = 1; bad++; }
  console.log('forearm skin repainted', bad); }
const seenOrig = seen.slice(); // (debug: what kept its drawn colour)
// fill unseen texels from seen neighbours (within islands), then pad islands
let left = 0; for (let k = 0; k < T; k++) if (cover[k] && !seen[k]) left++;
console.log('unseen texels', left);
// (the grazed shoulder tops take only white-cloth neighbours for the first passes: averaging in the gold trim
// and dark seams around them made a smeared gold blob)
const skinAt = q => { const r = D[q * 4], g = D[q * 4 + 1], b = D[q * 4 + 2]; return r > b + 15 && r > g && 0.3 * r + 0.59 * g + 0.11 * b > 150; };
const whiteAt = q => { const r = D[q * 4], g = D[q * 4 + 1], b = D[q * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx > 175 && (mx - mn) / mx < 0.15; };
for (let it = 0; it < 600 && left; it++) {
  const set = [], picky = it < 300;
  for (let k = SIZE + 1; k < T - SIZE - 1; k++) {
    if (!cover[k] || seen[k]) continue; let r = 0, g = 0, b = 0, c = 0;
    const onlyWhite = picky && shoulderT[k] === 3, onlySkin = picky && shoulderT[k] === 4;
    for (const q of [k - 1, k + 1, k - SIZE, k + SIZE]) if (seen[q] && (!onlyWhite || whiteAt(q)) && (!onlySkin || skinAt(q))) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; c++; }
    if (c) set.push(k, r / c, g / c, b / c);
  }
  if (!set.length) { if (picky) { it = 299; continue; } break; }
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
// outfit clean-up (CLOTH_CLEAN=0 skips): the projected drawings leave the white cloth with grey brush strokes and
// the gold trim and red piping as soft smears. Each outfit texel gets a part label (white cloth / gold / red /
// other), the labels are cleaned by a neighbourhood vote (crisp, coherent edges), and the white and gold parts are
// repainted near flat (white keeps a little of its drawn shading; gold two-tone, light and dark), red flat.
// Dark parts (the suit, the chest belt and its leather) and everything else keep their own drawn colour.
if (process.env.CLOTH_CLEAN !== '0') {
  const LB = new Uint8Array(T); // 0 keep, 1 white, 2 gold, 3 red
  const isOutfit = k => cover[k] && !ZH[k] && !faceP[k] && MASK[k * 2] < 128 && MASK[k * 2 + 1] < 128 && shoulderT[k] !== 4;
  for (let k = 0; k < T; k++) {
    if (!isOutfit(k)) continue;
    const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = 0.3 * r + 0.59 * g + 0.11 * b, sat = mx ? (mx - mn) / mx : 0;
    if (r > 65 && r > g * 1.8 && r > b * 1.8) LB[k] = 3;
    else if (r > g && g > b && r - b > 55 && sat > 0.3 && lum > 70 && !(r - g < 25 && lum > 170)) LB[k] = 2; // (not skin: skin is light with r close to g... and pink)
    else if (lum > 140 && sat < 0.14) LB[k] = 1; // (white cloth incl. its drawn grey shading)
  }
  // skin is never relabelled: light warm texels with a small r-g gap and a pink cast stay "keep"
  for (let k = 0; k < T; k++) if (LB[k] === 2) { const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2]; if (r > 225 && g > 185 && b > 160) LB[k] = 0; }
  // vote: 5x5 majority among outfit texels; a red texel stays red with 5+ red votes (thin piping survives the
  // vote, stray red bits do not) and nothing else turns red
  for (let pass = 0; pass < 2; pass++) {
    const NL = LB.slice();
    for (let y = 2; y < SIZE - 2; y++) for (let x = 2; x < SIZE - 2; x++) {
      const k = y * SIZE + x; if (!isOutfit(k)) continue;
      const cnt = [0, 0, 0, 0];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = k + dy * SIZE + dx; if (isOutfit(q)) cnt[LB[q]]++; }
      if (LB[k] === 3) { NL[k] = cnt[3] >= 5 ? 3 : 0; continue; }
      cnt[3] = 0;
      let best = LB[k]; for (let l = 0; l < 3; l++) if (cnt[l] > cnt[best]) best = l;
      NL[k] = best;
    }
    LB.set(NL);
  }
  // small gold islands on the white cloth (the drawings' filigree, which the projection turns into blobs) become
  // white; the trims (long runs) and the big emblems (large islands) stay
  { const SZ = {}, GMIN = +(process.env.GOLD_MIN ?? 1200), seenC = new Uint8Array(T), st = []; let gone = 0;
    for (let s0 = 0; s0 < T; s0++) {
      if (LB[s0] !== 2 || seenC[s0]) continue; const comp = []; let wb = 0, ob = 0; st.push(s0); seenC[s0] = 1;
      while (st.length) { const k = st.pop(); comp.push(k);
        for (const q of [k - 1, k + 1, k - SIZE, k + SIZE]) { if (q < 0 || q >= T) continue; if (LB[q] === 2) { if (!seenC[q]) { seenC[q] = 1; st.push(q); } } else if (LB[q] === 1) wb++; else ob++; } }
      { const b = comp.length < 300 ? "<300" : comp.length < 1200 ? "<1200" : comp.length < 3000 ? "<3000" : comp.length < 8000 ? "<8000" : comp.length < 20000 ? "<20000" : "big"; SZ[b] = SZ[b] || [0, 0]; SZ[b][0]++; SZ[b][1] += comp.length; }
      // (on the sleeves and pauldrons any island under 600 texels (crumbs): their filigree has dark outlines, so the border
      // test fails there, while everything gold on them that matters, the hem trims and the emblem, is larger)
      const onSleeve = comp.filter(k => shoulderT[k]).length > comp.length * 0.5;
      if ((comp.length < GMIN && wb > (wb + ob) * 0.6) || (onSleeve && comp.length < 600)) { for (const k of comp) LB[k] = 1; gone += comp.length; }
    }
    console.log('gold blobs whitened', gone, 'islands by size', JSON.stringify(SZ)); }
  // on the sleeves / pauldrons: small dark or grey crumbs inside the white cloth (outlines of the filigree, drawn
  // shadow strokes) become white too. Only there: the chest belt, its buckle and the suit are elsewhere and large.
  { const seenC = new Uint8Array(T), st = []; let gone = 0;
    for (let s0 = 0; s0 < T; s0++) {
      if (LB[s0] !== 0 || seenC[s0] || !isOutfit(s0) || !shoulderT[s0] || shoulderT[s0] === 4) continue;
      const comp = []; let wb = 0, ob = 0, big = false; st.push(s0); seenC[s0] = 1;
      while (st.length) { const k = st.pop(); comp.push(k); if (comp.length > 600) big = true;
        for (const q of [k - 1, k + 1, k - SIZE, k + SIZE]) { if (q < 0 || q >= T) continue;
          if (LB[q] === 0 && isOutfit(q)) { if (!seenC[q]) { seenC[q] = 1; st.push(q); } } else if (LB[q] === 1 || LB[q] === 2) wb++; else ob++; } }
      if (!big && wb > (wb + ob) * 0.7 && comp.every(k => shoulderT[k])) { for (const k of comp) LB[k] = 1; gone += comp.length; }
    }
    console.log('sleeve crumbs whitened', gone); }
  const n = [0, 0, 0, 0];
  for (let k = 0; k < T; k++) {
    const l = LB[k]; if (!l || !isOutfit(k)) continue; n[l]++;
    const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2], lum = 0.3 * r + 0.59 * g + 0.11 * b;
    let c;
    if (l === 1) { const v = 236 + (Math.min(lum, 245) - 236) * 0.35; c = [v, v, v + 5]; }
    else if (l === 2) c = lum > 135 ? [222, 172, 84] : [168, 118, 52];
    else c = [196, 32, 44];
    D[k * 4] = c[0]; D[k * 4 + 1] = c[1]; D[k * 4 + 2] = c[2];
  }
  console.log('outfit clean: white', n[1], 'gold', n[2], 'red', n[3]);
}
// part mask, hair: redone on the FINISHED colours (the in-game hair recolour paints over exactly these texels;
// the bake-time guess, made on the raw drawings, left holes wherever a line was later cleaned to silver, and
// those holes showed as blotches of unrecoloured paint): silver (neutral or cool, light) where hair can be
{
  const H = new Uint8Array(T); let nh = 0;
  for (let k = 0; k < T; k++) {
    if (!cover[k] || faceP[k] === 2 || MASK[k * 2 + 1] > 128) continue;
    const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx > 140 && (mx - mn) / mx < 0.16 && b > r - 12) H[k] = 1;
  }
  // where hair can be: by shape, or next to it (texels the shape test never reached: unseen, then refilled)
  const Z = new Uint8Array(T); for (let k = 0; k < T; k++) Z[k] = ZH[k];
  for (let pass = 0; pass < 3; pass++) { const add = []; for (let k = SIZE + 1; k < T - SIZE - 1; k++) if (!Z[k] && cover[k] && (Z[k - 1] || Z[k + 1] || Z[k - SIZE] || Z[k + SIZE])) add.push(k); for (const k of add) Z[k] = 1; }
  // pinholes (a few texels of shading or a thin line inside the hair): closed
  const HC = new Uint8Array(T);
  for (let k = SIZE * 2 + 2; k < T - SIZE * 2 - 2; k++) {
    if (H[k] || !Z[k] || !cover[k] || faceP[k] === 2 || MASK[k * 2 + 1] > 128) continue;
    let c = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) c += H[k + dy * SIZE + dx];
    if (c >= 14) HC[k] = 1;
  }
  for (let k = 0; k < T; k++) { const h = (H[k] || HC[k]) && Z[k]; MASK[k * 2] = h ? 255 : 0; nh += h ? 1 : 0; }
  console.log('hair mask texels', nh);
}
const png = new PNG({ width: SIZE, height: SIZE });
for (let k = 0; k < T; k++) { png.data[k * 4] = D[k * 4]; png.data[k * 4 + 1] = D[k * 4 + 1]; png.data[k * 4 + 2] = D[k * 4 + 2]; png.data[k * 4 + 3] = 255; }
const pngBuf = PNG.sync.write(png);
writeFileSync(outp.replace(/\.glb$/, '_tex.png'), pngBuf);
if (process.env.DEBUG_VIEW) { // texel colour = the drawing that painted it, shaded by the texture (filled = grey)
  const PAL = [[128,128,128],[255,60,60],[60,255,60],[60,120,255],[255,230,40],[255,0,255],[255,0,255],[255,0,255],[255,0,255]];
  const q = new PNG({ width: SIZE, height: SIZE });
  for (let k = 0; k < T; k++) { const L = (png.data[k*4]*0.3+png.data[k*4+1]*0.59+png.data[k*4+2]*0.11)/255, c = PAL[seenOrig[k] ? DOM[k] : 0]; for (let j = 0; j < 3; j++) q.data[k*4+j] = c[j]*(0.35+0.65*L); q.data[k*4+3] = 255; }
  writeFileSync(process.env.DEBUG_VIEW, PNG.sync.write(q));
}
if (process.env.DEBUG_SPECK) { // the shoulder zone tinted magenta (to check the zone on the model)
  const q = new PNG({ width: SIZE, height: SIZE }); q.data.set(png.data);
  for (let k = 0; k < T; k++) if (shoulderT[k] === 2) { q.data[k * 4] = 0; q.data[k * 4 + 1] = 255; q.data[k * 4 + 2] = 0; }
  writeFileSync(process.env.DEBUG_SPECK, PNG.sync.write(q));
}
// part mask at a quarter of the texture size (R = hair, G = streak), islands padded like the colour
{
  const MS = SIZE / 4, m = new PNG({ width: MS, height: MS }), has = new Uint8Array(MS * MS);
  for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) {
    let h = 0, s = 0, c = 0;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const k = (y * 4 + dy) * SIZE + x * 4 + dx; if (cover[k]) { h += MASK[k * 2]; s += MASK[k * 2 + 1]; c++; } }
    const o = (y * MS + x) * 4; if (c) { m.data[o] = h / c; m.data[o + 1] = s / c; has[y * MS + x] = 1; } m.data[o + 3] = 255;
  }
  for (let pass = 0; pass < 4; pass++) { const add = []; for (let i = MS + 1; i < MS * MS - MS - 1; i++) if (!has[i]) for (const q of [i - 1, i + 1, i - MS, i + MS]) if (has[q]) { add.push(i, q); break; } for (let a = 0; a < add.length; a += 2) { m.data[add[a] * 4] = m.data[add[a + 1] * 4]; m.data[add[a] * 4 + 1] = m.data[add[a + 1] * 4 + 1]; has[add[a]] = 1; } }
  writeFileSync(outp.replace(/\.glb$/, '_mask.png'), PNG.sync.write(m));
}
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
