// Cleans the colour texture of a Tripo-textured body (Tripo paints its own texture; this keeps it and only tidies
// it) and bakes the part mask the game's hair recolour uses (R = silver hair, G = crimson streak).
// Each texel is located on the body (UV triangles rasterised, bind-pose world position + normal), so hair, streak
// and face are told apart by where they are, not only by colour:
//  - streak: red on the head, made one solid crimson clump (brush strokes and shine lines inside it closed, the
//    pink fringe decided red or silver, edges smoothed by a vote)
//  - hair: silver on the head and the sheet down the back, pulled toward one flat silver (Tripo's grey brush
//    shading becomes smooth); dark line work on the hair away from the face refilled from clean silver around it
//  - face: eyes, brows, lashes, mouth untouched (only light silver there is flattened)
// usage: node fix-tripo-tex.mjs <body.glb (prep-tripo output)> <texture.png> <out_colour.png> <out_mask.png>
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { rasterTri } from './texlab.mjs';
const [gf, texF, outC, outM] = process.argv.slice(2);
const HAIR_FLAT = +(process.env.HAIR_FLAT ?? 0.85), DIRTY = +(process.env.DIRTY_LUM ?? 170), CLOSE_R = +(process.env.CLOSE_R ?? 4);
const buf = readFileSync(gf);
const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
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
const F = bonePos('LeftHand').x > 0 ? 1 : -1; // faces +z when the left hand is at +x
const neckY = bonePos('Neck').y, head = bonePos('Head'), hipsY = bonePos('Hips').y;
const spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].filter(n => jointNames.includes(n)).map(bonePos);
const spineZ = y => { for (let s = 0; s < spine.length - 1; s++) { const a = spine[s], b = spine[s + 1]; if (y <= b.y) return a.z + (b.z - a.z) * Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))); } return spine[spine.length - 1].z; };
console.log('vertices', NV, 'faces +z', F > 0, 'neck', neckY.toFixed(3), 'head', head.toArray().map(v => v.toFixed(3)).join(','));
// texture
const tex = PNG.sync.read(readFileSync(texF)), S = tex.width, T = S * S;
const D = new Float32Array(T * 3); for (let k = 0; k < T; k++) for (let c = 0; c < 3; c++) D[k * 3 + c] = tex.data[k * 4 + c];
// locate texels
const ZONE = new Uint8Array(T); // 0 none, 1 body, 2 hair zone (head / back sheet), 3 face (front of the head, eyes to chin)
const p = [0, 0, 0], n = [0, 0, 0];
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  rasterTri(UV[a * 2] * S, UV[a * 2 + 1] * S, UV[b * 2] * S, UV[b * 2 + 1] * S, UV[c * 2] * S, UV[c * 2 + 1] * S, S, S, (x, y, w0, w1, w2) => {
    for (let q = 0; q < 3; q++) { p[q] = W[a * 3 + q] * w0 + W[b * 3 + q] * w1 + W[c * 3 + q] * w2; n[q] = WN[a * 3 + q] * w0 + WN[b * 3 + q] * w1 + WN[c * 3 + q] * w2; }
    const k = y * S + x;
    let z = 1;
    if (p[1] > neckY + 0.005) z = 2;
    else if (p[1] > hipsY && Math.abs(p[0] - head.x) < 0.15 && (spineZ(p[1]) - p[2]) * F > 0.06) z = 2;
    // face: in front of the head centre, facing forward, between the brow line and the chin
    const fwd = n[2] * F / (Math.hypot(n[0], n[1], n[2]) || 1);
    if (z === 2 && (p[2] - head.z) * F > 0.0 && fwd > 0.15 && p[1] < head.y + 0.075 && p[1] > neckY - 0.01 && Math.abs(p[0] - head.x) < 0.075) z = 3;
    if (z > ZONE[k]) ZONE[k] = z;
  });
}
const lum = k => 0.3 * D[k * 3] + 0.59 * D[k * 3 + 1] + 0.11 * D[k * 3 + 2];
const isRed = k => { const r = D[k * 3], g = D[k * 3 + 1], b = D[k * 3 + 2]; return r > 100 && r > g * 1.6 && r > b * 1.4; };
const redness = k => { const r = D[k * 3], g = D[k * 3 + 1]; return (r - g) / (r + 1); };
const isSilver = k => { const r = D[k * 3], g = D[k * 3 + 1], b = D[k * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx > 120 && (mx - mn) / mx < 0.16; };
// ---- streak ----
const RED = new Uint8Array(T), SPECK = new Uint8Array(T);
for (let k = 0; k < T; k++) if (ZONE[k] >= 2 && isRed(k)) RED[k] = 1;
// keep only sizeable red clumps (small red specks elsewhere on the hair become silver)
{ const seen = new Uint8Array(T), st = []; let kept = 0, dropped = 0;
  for (let s0 = 0; s0 < T; s0++) { if (!RED[s0] || seen[s0]) continue; const comp = []; st.push(s0); seen[s0] = 1;
    while (st.length) { const k = st.pop(); comp.push(k); for (const q of [k - 1, k + 1, k - S, k + S]) if (q >= 0 && q < T && RED[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
    if (comp.length < 60) { for (const k of comp) { RED[k] = 0; SPECK[k] = 1; } dropped += comp.length; } else kept += comp.length; }
  console.log('streak texels', kept, 'specks dropped', dropped); }
// closing: dilate R then erode R (fills the shine lines and brush gaps inside the streak)
const box = (src, R, isMax) => { // separable square max/min over texels in the hair zone
  const A = new Uint8Array(T), B = new Uint8Array(T);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = isMax ? 0 : 1; for (let d = -R; d <= R; d++) { const xx = x + d; if (xx < 0 || xx >= S) continue; const k = y * S + xx; const s = ZONE[k] >= 2 ? src[k] : (isMax ? 0 : 1); v = isMax ? Math.max(v, s) : Math.min(v, s); } A[y * S + x] = v; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = isMax ? 0 : 1; for (let d = -R; d <= R; d++) { const yy = y + d; if (yy < 0 || yy >= S) continue; v = isMax ? Math.max(v, A[yy * S + x]) : Math.min(v, A[yy * S + x]); } B[y * S + x] = v; }
  return B;
};
// partly-red fringe joins the streak where it touches it
for (let pass = 0; pass < 3; pass++) for (let k = S; k < T - S; k++) if (!RED[k] && ZONE[k] >= 2 && redness(k) > 0.22 && (RED[k - 1] || RED[k + 1] || RED[k - S] || RED[k + S])) RED[k] = 1;
const closed = box(box(RED, CLOSE_R, true), CLOSE_R, false);
let sr = 0, sg = 0, sb = 0, ns = 0; for (let k = 0; k < T; k++) if (RED[k] && redness(k) > 0.6) { sr += D[k * 3]; sg += D[k * 3 + 1]; sb += D[k * 3 + 2]; ns++; }
const crimson = ns ? [sr / ns, sg / ns, sb / ns] : [200, 24, 30];
// smooth the edge with a 5x5 vote
const STK = new Uint8Array(T);
for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) { const k = y * S + x; if (ZONE[k] < 2) continue; let c = 0, m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = k + dy * S + dx; if (ZONE[q] >= 2) { m++; c += closed[q]; } } STK[k] = m && c * 2 > m ? 1 : 0; }
console.log('streak colour', crimson.map(Math.round).join(','));
// ---- hair ----
const HAIR = new Uint8Array(T), dirty = new Uint8Array(T);
for (let k = 0; k < T; k++) {
  if (ZONE[k] < 2 || STK[k]) continue;
  const r = D[k * 3], g = D[k * 3 + 1], b = D[k * 3 + 2], L = lum(k), mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
  const skin = r > b + 18 && r > g + 4 && L > 140;
  if (skin) continue;
  if (ZONE[k] === 3) continue; // face: eyes, lashes, mouth and the bangs over them stay as painted
  if (sat < 0.2 && L > 60) { HAIR[k] = 1; if (L < DIRTY || isRed(k)) dirty[k] = 1; }
  else if (isRed(k) || redness(k) > 0.15) { HAIR[k] = 1; dirty[k] = 1; } // stray red / pink on silver hair
}
// streak texels: solid crimson
for (let k = 0; k < T; k++) if (STK[k]) { D[k * 3] = crimson[0]; D[k * 3 + 1] = crimson[1]; D[k * 3 + 2] = crimson[2]; }
// dirty hair texels refilled from clean hair around them, then all hair flattened toward one silver
{ const ok = new Uint8Array(T); for (let k = 0; k < T; k++) ok[k] = HAIR[k] && !dirty[k] ? 1 : 0; let left = 0; for (let k = 0; k < T; k++) if (dirty[k]) left++;
  console.log('hair texels', HAIR.reduce((a, b) => a + b, 0), 'dirty', left);
  for (let it = 0; it < 200 && left; it++) { const set = [];
    for (let k = S + 1; k < T - S - 1; k++) { if (!dirty[k] || ok[k]) continue; let r = 0, g = 0, b = 0, c = 0; for (const q of [k - 1, k + 1, k - S, k + S]) if (ok[q]) { r += D[q * 3]; g += D[q * 3 + 1]; b += D[q * 3 + 2]; c++; } if (c) set.push(k, r / c, g / c, b / c); }
    if (!set.length) break; for (let i = 0; i < set.length; i += 4) { const k = set[i]; D[k * 3] = set[i + 1]; D[k * 3 + 1] = set[i + 2]; D[k * 3 + 2] = set[i + 3]; ok[k] = 1; left--; } }
  for (let k = 0; k < T; k++) if (dirty[k] && !ok[k]) { D[k * 3] = 222; D[k * 3 + 1] = 222; D[k * 3 + 2] = 230; }
  const target = [226, 226, 234];
  for (let k = 0; k < T; k++) if (HAIR[k]) for (let c = 0; c < 3; c++) D[k * 3 + c] += (target[c] - D[k * 3 + c]) * HAIR_FLAT;
}
// red specks (anywhere on the head, incl. the face): refilled from the non-red colour around them
{ const ok = new Uint8Array(T); for (let k = 0; k < T; k++) ok[k] = ZONE[k] && !SPECK[k] && !STK[k] && !isRed(k) ? 1 : 0; let left = 0; for (let k = 0; k < T; k++) if (SPECK[k] && !STK[k]) left++;
  // grow the specks by 2 texels (their pink fringe)
  for (let pass = 0; pass < 2; pass++) { const add = []; for (let k = S; k < T - S; k++) if (!SPECK[k] && !STK[k] && ZONE[k] >= 2 && redness(k) > 0.1 && (SPECK[k - 1] || SPECK[k + 1] || SPECK[k - S] || SPECK[k + S])) add.push(k); for (const k of add) { SPECK[k] = 1; ok[k] = 0; left++; } }
  for (let it = 0; it < 60 && left > 0; it++) { const set = [];
    for (let k = S + 1; k < T - S - 1; k++) { if (!SPECK[k] || ok[k] || STK[k]) continue; let r = 0, g = 0, b = 0, c = 0; for (const q of [k - 1, k + 1, k - S, k + S]) if (ok[q]) { r += D[q * 3]; g += D[q * 3 + 1]; b += D[q * 3 + 2]; c++; } if (c) set.push(k, r / c, g / c, b / c); }
    if (!set.length) break; for (let i = 0; i < set.length; i += 4) { const k = set[i]; D[k * 3] = set[i + 1]; D[k * 3 + 1] = set[i + 2]; D[k * 3 + 2] = set[i + 3]; ok[k] = 1; left--; } }
  console.log('red specks refilled'); }
// suit piping (body): strong red becomes one flat crimson; dark red smear around it (red bled into the black suit)
// is refilled from the non-red colour around it
{ const sm = new Uint8Array(T), ok = new Uint8Array(T); let nS = 0, nP = 0;
  for (let k = 0; k < T; k++) { if (ZONE[k] !== 1) continue; const r = D[k * 3], g = D[k * 3 + 1], b = D[k * 3 + 2];
    if (r > 130 && r > g * 2.2 && r > b * 2) { D[k * 3] = crimson[0]; D[k * 3 + 1] = crimson[1]; D[k * 3 + 2] = crimson[2]; nP++; }
    else if (r > 45 && r > g * 1.8 && r > b * 1.6) { sm[k] = 1; nS++; } }
  for (let k = 0; k < T; k++) ok[k] = ZONE[k] === 1 && !sm[k] && !(D[k * 3] > 45 && D[k * 3] > D[k * 3 + 1] * 1.8) ? 1 : 0;
  let left = nS; for (let it = 0; it < 40 && left > 0; it++) { const set = [];
    for (let k = S + 1; k < T - S - 1; k++) { if (!sm[k] || ok[k]) continue; let r = 0, g = 0, b = 0, c = 0; for (const q of [k - 1, k + 1, k - S, k + S]) if (ok[q]) { r += D[q * 3]; g += D[q * 3 + 1]; b += D[q * 3 + 2]; c++; } if (c) set.push(k, r / c, g / c, b / c); }
    if (!set.length) break; for (let i = 0; i < set.length; i += 4) { const k = set[i]; D[k * 3] = set[i + 1]; D[k * 3 + 1] = set[i + 2]; D[k * 3 + 2] = set[i + 3]; ok[k] = 1; left--; } }
  console.log('piping', nP, 'red smear refilled', nS - left); }
// ---- write ----
const out = new PNG({ width: S, height: S }); for (let k = 0; k < T; k++) { for (let c = 0; c < 3; c++) out.data[k * 4 + c] = Math.max(0, Math.min(255, D[k * 3 + c])); out.data[k * 4 + 3] = 255; }
writeFileSync(outC, PNG.sync.write(out));
// mask at a quarter size, padded past island edges
{ const MS = S / 4, m = new PNG({ width: MS, height: MS }), has = new Uint8Array(MS * MS);
  for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) { let h = 0, s = 0, c = 0;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const k = (y * 4 + dy) * S + x * 4 + dx; if (ZONE[k]) { h += HAIR[k] * 255; s += STK[k] * 255; c++; } }
    const o = (y * MS + x) * 4; if (c) { m.data[o] = h / c; m.data[o + 1] = s / c; has[y * MS + x] = 1; } m.data[o + 3] = 255; }
  for (let pass = 0; pass < 4; pass++) { const add = []; for (let i = MS + 1; i < MS * MS - MS - 1; i++) if (!has[i]) for (const q of [i - 1, i + 1, i - MS, i + MS]) if (has[q]) { add.push(i, q); break; } for (let a = 0; a < add.length; a += 2) { m.data[add[a] * 4] = m.data[add[a + 1] * 4]; m.data[add[a] * 4 + 1] = m.data[add[a + 1] * 4 + 1]; has[add[a]] = 1; } }
  writeFileSync(outM, PNG.sync.write(m)); }
console.log('wrote', outC, outM);
