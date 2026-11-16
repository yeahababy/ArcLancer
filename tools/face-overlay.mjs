// Lays the face of the front drawing over a Tripo-textured body's face (Tripo paints faces soft: brows broken,
// lips smeared). The drawing is mapped by an affine fitted on three landmarks: both pupils and the mouth, measured
// on the drawing (pixels) and found on the model (the iris texels' 3D centroids, mouth below them).
// Strands of the bangs (hair-coloured texels) keep their colour; skin is never painted with the drawing's hair.
// usage: node face-overlay.mjs <body.glb> <tex.png> <drawing.png> <out.png> <Rx,Ry> <Lx,Ly> <Mx,My>
//   R = HER right pupil (image left), L = her left pupil, M = mouth centre, all in drawing pixels
// env: MOUTH_K (mouth drop / eye distance on the model, default from the drawing), DEBUG_OUT=<png> (50% blend)
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { rasterTri, sample } from './texlab.mjs';
const [gf, texF, drawF, outF, rA, lA, mA] = process.argv.slice(2);
const DR = rA.split(',').map(Number), DL = lA.split(',').map(Number), DM = mA.split(',').map(Number);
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
const draw = PNG.sync.read(readFileSync(drawF));
// pass 1: locate face texels, and the irises (eye band, coloured, saturated) per side
const P = new Float32Array(T * 3), NZ = new Float32Array(T).fill(-9), FZ = new Uint8Array(T);
const acc = { 1: [0, 0, 0], [-1]: [0, 0, 0] }, p = [0, 0, 0], nn = [0, 0, 0];
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  rasterTri(UV[a * 2] * S, UV[a * 2 + 1] * S, UV[b * 2] * S, UV[b * 2 + 1] * S, UV[c * 2] * S, UV[c * 2 + 1] * S, S, S, (x, y, w0, w1, w2) => {
    for (let q = 0; q < 3; q++) { p[q] = W[a * 3 + q] * w0 + W[b * 3 + q] * w1 + W[c * 3 + q] * w2; nn[q] = WN[a * 3 + q] * w0 + WN[b * 3 + q] * w1 + WN[c * 3 + q] * w2; }
    if (p[1] < neckY - 0.03 || (p[2] - head.z) * F < 0.0) return;
    const k = y * S + x, fwd = nn[2] * F / (Math.hypot(nn[0], nn[1], nn[2]) || 1);
    P[k * 3] = p[0]; P[k * 3 + 1] = p[1]; P[k * 3 + 2] = p[2]; NZ[k] = fwd; FZ[k] = 1;
    const dy = p[1] - head.y, dx = (p[0] - head.x) * F; // dx > 0: her left
    if (dy < 0.006 || dy > 0.032 || Math.abs(dx) < 0.008 || Math.abs(dx) > 0.06 || fwd < 0.2) return;
    const r = d[k * 4], g = d[k * 4 + 1], bb = d[k * 4 + 2], mx = Math.max(r, g, bb), mn = Math.min(r, g, bb);
    const sat = (mx - mn) / (mx || 1); if (mx < 70) return;
    // amber iris: warm and saturated; grey-green iris: green but pale and dull (the hair is darker and stronger)
    const s = dx > 0 ? 1 : -1, warm = sat > 0.3 && r > g && g > bb && r - bb > 45, greenish = r > 30 && Math.abs(g / r - 1.32) < 0.12 && Math.abs(bb / r - 1.12) < 0.1; // the hue recolor-eye painted
    if ((s < 0 && warm) || (s > 0 && greenish)) { acc[s][0] += p[0]; acc[s][1] += p[1]; acc[s][2]++; }
  });
}
const ER = [acc[-1][0] / acc[-1][2], acc[-1][1] / acc[-1][2]], EL = [acc[1][0] / acc[1][2], acc[1][1] / acc[1][2]];
console.log('model pupils: her right', ER.map(v => v.toFixed(4)), '(' + acc[-1][2] + ')', 'her left', EL.map(v => v.toFixed(4)), '(' + acc[1][2] + ')');
// mouth on the model: below the eye midpoint, perpendicular to the eye line, at the drawing's ratio unless given
const dEyeD = Math.hypot(DL[0] - DR[0], DL[1] - DR[1]), midD = [(DR[0] + DL[0]) / 2, (DR[1] + DL[1]) / 2];
const kD = Math.hypot(DM[0] - midD[0], DM[1] - midD[1]) / dEyeD, K = +(process.env.MOUTH_K ?? kD);
const mid = [(ER[0] + EL[0]) / 2, (ER[1] + EL[1]) / 2], eyeV = [EL[0] - ER[0], EL[1] - ER[1]], dEye = Math.hypot(...eyeV);
// "down" in the model's front view (x right = her left, y up): perpendicular to the eye line, pointing down
const down = [eyeV[1] / dEye, -eyeV[0] / dEye]; if (down[1] > 0) { down[0] = -down[0]; down[1] = -down[1]; }
let EM = [mid[0] + down[0] * K * dEye, mid[1] + down[1] * K * dEye];
// the painted lip line on the model, if found: reddish-dark texels on the front midline below the nose
{ let sx = 0, sy = 0, c = 0;
  for (let k = 0; k < T; k++) { if (!FZ[k] || NZ[k] < 0.5) continue; const x = P[k * 3], y = P[k * 3 + 1];
    if (Math.abs(x - mid[0]) > 0.35 * dEye || y > mid[1] - 0.45 * dEye || y < mid[1] - 1.1 * dEye) continue;
    const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2]; if (r > g + 28 && r > b + 15 && 0.3 * r + 0.59 * g + 0.11 * b < 185) { sx += x; sy += y; c++; } }
  if (c > 30 && !process.env.MOUTH_K) { EM = [sx / c, sy / c]; console.log('lip line found', c, 'texels at', EM.map(v => v.toFixed(4))); } }
console.log('mouth ratio drawing', kD.toFixed(3), 'used', K.toFixed(3), 'model mouth', EM.map(v => v.toFixed(4)));
// affine model (x,y) -> drawing (u,v) from three pairs: solve [u v] = [x y 1] A
const solve3 = (M, b) => { // 3x3 Cramer
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D0 = det(M); return [0, 1, 2].map(c => det(M.map((row, r) => row.map((v, cc) => cc === c ? b[r] : v))) / D0);
};
const Mm = [[ER[0], ER[1], 1], [EL[0], EL[1], 1], [EM[0], EM[1], 1]];
const au = solve3(Mm, [DR[0], DL[0], DM[0]]), av = solve3(Mm, [DR[1], DL[1], DM[1]]);
const toD = (x, y) => [au[0] * x + au[1] * y + au[2], av[0] * x + av[1] * y + av[2]];
// face ellipse in model units: centred between the eyes and the mouth
const C = [(mid[0] + EM[0]) / 2, (mid[1] + EM[1]) / 2 + 0.1 * dEye], RX = dEye * +(process.env.FACE_RX ?? 0.95), RY = dEye * +(process.env.FACE_RY ?? 0.8);
const chinY = EM[1] - 0.25 * dEye; // nothing below just under the mouth (the jaw line and the collar)
const isHairC = (r, g, b) => g > r + 18 && g >= b - 12; // green hair
const isSkinC = (r, g, b) => r > 190 && r > b + 8 && g > 150;
// the drawing's hair outlines: dark pixels within 3 px of the drawing's green hair count as hair
const DW = draw.width, DH = draw.height, dHair = new Uint8Array(DW * DH);
for (let i = 0; i < DW * DH; i++) if (isHairC(draw.data[i * 4], draw.data[i * 4 + 1], draw.data[i * 4 + 2])) dHair[i] = 1;
const nearHair = (u, v) => { const x0 = Math.round(u), y0 = Math.round(v); for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = x0 + dx, y = y0 + dy; if (x >= 0 && y >= 0 && x < DW && y < DH && dHair[y * DW + x]) return true; } return false; };
let n = 0;
const dbg = process.env.DEBUG_OUT ? new Uint8Array(d) : null;
for (let k = 0; k < T; k++) {
  if (!FZ[k] || NZ[k] < 0.25) continue;
  const x = P[k * 3], y = P[k * 3 + 1]; if (y < chinY) continue; const e = ((x - C[0]) / RX) ** 2 + ((y - C[1]) / RY) ** 2; if (e > 1) continue;
  const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2]; if (isHairC(r, g, b)) continue; // a bang strand: keep
  const [u, v] = toD(x, y); if (u < 0 || v < 0 || u >= draw.width || v >= draw.height) continue;
  const c = sample(draw, u / draw.width, v / draw.height);
  if ((isHairC(c[0], c[1], c[2]) || (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] < 120 && nearHair(u, v))) && isSkinC(r, g, b)) continue; // the drawing has hair here, the model skin: keep skin
  const w = Math.min(1, (1 - e) / 0.35) * Math.min(1, (NZ[k] - 0.25) / 0.25);
  for (let q = 0; q < 3; q++) d[k * 4 + q] = d[k * 4 + q] * (1 - w) + c[q] * w;
  if (dbg) for (let q = 0; q < 3; q++) dbg[k * 4 + q] = dbg[k * 4 + q] * 0.5 + c[q] * 0.5;
  n++;
}
writeFileSync(outF, PNG.sync.write(tex));
if (dbg) { tex.data.set(dbg); writeFileSync(process.env.DEBUG_OUT, PNG.sync.write(tex)); }
console.log('face texels painted', n, '->', outF);
