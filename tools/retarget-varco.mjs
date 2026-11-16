// Retargets the VARCO clips (assets/sera_anims.glb.js: Mixamo-style 23-bone skeleton) onto another rigged body
// (e.g. the Tripo Sera, bones already renamed to the Mixamo names by paint-views.mjs) and writes them into its GLB.
// Per bone, in world space:  target = srcAnim · srcRest⁻¹ · A · targetRest,  where A turns the target bone's rest
// direction onto the source bone's (so different A-poses still line up). Unmapped target bones (fingers, eyes,
// twist bones) keep their rest local rotation. Clips are resampled at 30 fps and turned to face forward at frame 0.
// The source Root's height change becomes a translation track on the target hips' parent (scaled by hip height).
// usage: node retarget-varco.mjs <body.glb> <anims.glb.js> <out.glb>
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
const [bodyF, animF, outF] = process.argv.slice(2);
const parseGlb = buf => { const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8')); const bl = buf.readUInt32LE(20 + jl); return { j, bin: Buffer.from(buf.subarray(28 + jl, 28 + jl + bl)) }; };
const B = parseGlb(readFileSync(bodyF));
const A = parseGlb(Buffer.from(readFileSync(animF, 'utf8').match(/"([A-Za-z0-9+/=]+)"/)[1], 'base64'));
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = (G, ai) => { const a = G.j.accessors[ai], bv = G.j.bufferViews[a.bufferView], T = CT[a.componentType], off = G.bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0); return new T(G.bin.buffer.slice(off, off + a.count * NC[a.type] * T.BYTES_PER_ELEMENT)); };
// node trees with rest locals
function tree(G) {
  const N = G.j.nodes.map((n, i) => {
    const o = { i, name: n.name || '', p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), parent: -1, children: n.children || [] };
    if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.p, o.q, o.s);
    else { if (n.translation) o.p.fromArray(n.translation); if (n.rotation) o.q.fromArray(n.rotation); if (n.scale) o.s.fromArray(n.scale); }
    return o;
  });
  N.forEach(o => o.children.forEach(c => { N[c].parent = o.i; }));
  return N;
}
// world rotation/position of every node given local rotation overrides (map index -> quaternion)
function worlds(N, locQ = {}, locP = {}) {
  const WQ = [], WP = [], M = [];
  const visit = i => {
    if (M[i]) return; const o = N[i];
    const lq = locQ[i] || o.q, lp = locP[i] || o.p, lm = new THREE.Matrix4().compose(lp, lq, o.s);
    if (o.parent >= 0) { visit(o.parent); M[i] = M[o.parent].clone().multiply(lm); WQ[i] = WQ[o.parent].clone().multiply(lq); }
    else { M[i] = lm; WQ[i] = lq.clone(); }
    WP[i] = new THREE.Vector3().setFromMatrixPosition(M[i]);
  };
  N.forEach((_, i) => visit(i));
  return { WQ, WP };
}
const TN = tree(B.j ? B : B), SN = tree(A);
const tIdx = n => TN.findIndex(o => o.name === n), sIdx = n => SN.findIndex(o => o.name === n);
const MAP = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => s + b))]
  .filter(n => tIdx(n) >= 0 && sIdx(n) >= 0);
const CHILD = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head' };
for (const s of ['Left', 'Right']) Object.assign(CHILD, { [s + 'Shoulder']: s + 'Arm', [s + 'Arm']: s + 'ForeArm', [s + 'ForeArm']: s + 'Hand', [s + 'UpLeg']: s + 'Leg', [s + 'Leg']: s + 'Foot', [s + 'Foot']: s + 'ToeBase' });
const LEAF = { Head: 'Neck', LeftHand: 'LeftForeArm', RightHand: 'RightForeArm', LeftToeBase: 'LeftFoot', RightToeBase: 'RightFoot' };
const tRest = worlds(TN), sRest = worlds(SN);
// facing: the left hand's side. If the two face opposite ways, the source world is turned 180° about y.
const faceT = Math.sign(tRest.WP[tIdx('LeftHand')].x - tRest.WP[tIdx('RightHand')].x), faceS = Math.sign(sRest.WP[sIdx('LeftHand')].x - sRest.WP[sIdx('RightHand')].x);
const Y = faceT === faceS ? new THREE.Quaternion() : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), Yi = Y.clone().invert();
const conj = q => Y.clone().multiply(q).multiply(Yi);
console.log('mapped bones', MAP.length, 'flip source', faceT !== faceS);
const off = {};
for (const n of MAP) {
  const dir = (R, idx, a, b) => R.WP[idx(b)].clone().sub(R.WP[idx(a)]).normalize();
  let Aq = new THREE.Quaternion();
  const c = CHILD[n] || CHILD[LEAF[n]], a = CHILD[n] ? n : LEAF[n];
  if (n !== 'Hips' && c && tIdx(c) >= 0 && sIdx(c) >= 0) Aq.setFromUnitVectors(dir(tRest, tIdx, a, c), dir(sRest, sIdx, a, c).applyQuaternion(Y));
  // target = srcAnim' · srcRest'^-1 · A · tRest   (primes: source world turned by Y)
  off[n] = conj(sRest.WQ[sIdx(n)]).invert().multiply(Aq).multiply(tRest.WQ[tIdx(n)]);
}
const hipH = n => worlds(n === 'T' ? TN : SN)[0];
const tHip = tRest.WP[tIdx('Hips')].y - Math.min(tRest.WP[tIdx('LeftToeBase')].y, tRest.WP[tIdx('LeftFoot')].y);
const sHip = sRest.WP[sIdx('Hips')].y - Math.min(sRest.WP[sIdx('LeftToeBase')].y, sRest.WP[sIdx('LeftFoot')].y);
const hipScale = tHip / sHip, tRootIdx = TN[tIdx('Hips')].parent;
// ---------- sample the source clips ----------
const sampler = (G, smp) => { const t = read(G, smp.input), v = read(G, smp.output), n = v.length / t.length; return { t, v, n, step: smp.interpolation === 'STEP' }; };
function sampleAt(S, time, out) {
  const { t, v, n } = S; let k = 0; while (k < t.length - 2 && t[k + 1] < time) k++;
  const a = t[k], b = t[Math.min(k + 1, t.length - 1)], f = b > a ? Math.min(1, Math.max(0, (time - a) / (b - a))) : 0;
  if (n === 4) { const q0 = new THREE.Quaternion().fromArray(v, k * 4), q1 = new THREE.Quaternion().fromArray(v, Math.min(k + 1, t.length - 1) * 4); return out.copy(q0).slerp(q1, S.step ? 0 : f); }
  return out.set(...[0, 1, 2].map(c => v[k * n + c] + (v[Math.min(k + 1, t.length - 1) * n + c] - v[k * n + c]) * (S.step ? 0 : f)));
}
const anims = [];
const tOrder = []; { const vis = i => { tOrder.push(i); TN[i].children.forEach(vis); }; TN.forEach(o => { if (o.parent < 0) vis(o.i); }); }
for (const an of A.j.animations || []) {
  const rot = {}, pos = {}; let dur = 0;
  for (const ch of an.channels) {
    const S = sampler(A, an.samplers[ch.sampler]); dur = Math.max(dur, S.t[S.t.length - 1]);
    if (ch.target.path === 'rotation') rot[ch.target.node] = S; else if (ch.target.path === 'translation') pos[ch.target.node] = S;
  }
  const FPS = 30, nF = Math.max(2, Math.round(dur * FPS) + 1), times = new Float32Array(nF);
  const outQ = Object.fromEntries(MAP.map(n => [n, new Float32Array(nF * 4)])), rootY = new Float32Array(nF * 3);
  const sRootIdx = SN[sIdx('Hips')].parent; let y0 = null, fix = null;
  for (let f = 0; f < nF; f++) {
    const time = Math.min(dur, f / FPS); times[f] = time;
    const lq = {}; for (const k in rot) lq[k] = sampleAt(rot[k], time, new THREE.Quaternion());
    // face forward at frame 0 (as faceClipForward did in the game): turn the source hips about y
    const hi = sIdx('Hips');
    if (lq[hi]) {
      if (!fix) { const r = new THREE.Vector3(1, 0, 0).applyQuaternion(lq[hi]); fix = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(-r.z, r.x)); }
      lq[hi].premultiply(fix);
    }
    const sW = worlds(SN, lq).WQ;
    // target worlds in hierarchy order
    const tLoc = {}, tW = [];
    for (const i of tOrder) {
      const o = TN[i], pw = o.parent >= 0 ? tW[o.parent] : new THREE.Quaternion();
      if (MAP.includes(o.name)) { const w = conj(sW[sIdx(o.name)]).multiply(off[o.name]); tW[i] = w; tLoc[i] = pw.clone().invert().multiply(w); }
      else tW[i] = pw.clone().multiply(o.q);
    }
    for (const n of MAP) tLoc[tIdx(n)].normalize().toArray(outQ[n], f * 4);
    // root height
    let dy = 0; if (pos[sRootIdx]) { const p = sampleAt(pos[sRootIdx], time, new THREE.Vector3()); if (y0 === null) y0 = p.y; dy = (p.y - y0) * hipScale; }
    const rp = TN[tRootIdx].p; rootY.set([rp.x, rp.y + dy, rp.z], f * 3);
  }
  // keep quaternion continuity (no sign flips between frames)
  for (const n of MAP) { const a = outQ[n]; for (let f = 1; f < nF; f++) { const d = a[f * 4] * a[f * 4 - 4] + a[f * 4 + 1] * a[f * 4 - 3] + a[f * 4 + 2] * a[f * 4 - 2] + a[f * 4 + 3] * a[f * 4 - 1]; if (d < 0) for (let c = 0; c < 4; c++) a[f * 4 + c] *= -1; } }
  anims.push({ name: an.name, times, outQ, rootY, dur });
}
console.log('clips', anims.length, anims.map(a => a.name).join(', '));
// ---------- write ----------
const pad4 = x => (x + 3) & ~3, chunks = [B.bin, Buffer.alloc(pad4(B.bin.length) - B.bin.length)]; let offB = pad4(B.bin.length);
const addView = data => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength); B.j.bufferViews.push({ buffer: 0, byteOffset: offB, byteLength: b.length }); chunks.push(b, Buffer.alloc(pad4(b.length) - b.length)); offB += pad4(b.length); return B.j.bufferViews.length - 1; };
const addAcc = (data, type, extra = {}) => { B.j.accessors.push({ bufferView: addView(data), componentType: 5126, count: data.length / NC[type], type, ...extra }); return B.j.accessors.length - 1; };
B.j.animations = anims.map(a => {
  const tA = addAcc(a.times, 'SCALAR', { min: [0], max: [a.dur] }), samplers = [], channels = [];
  for (const n of MAP) { samplers.push({ input: tA, output: addAcc(a.outQ[n], 'VEC4'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: tIdx(n), path: 'rotation' } }); }
  samplers.push({ input: tA, output: addAcc(a.rootY, 'VEC3'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: tRootIdx, path: 'translation' } });
  return { name: a.name, samplers, channels };
});
const newBin = Buffer.concat(chunks); B.j.buffers = [{ byteLength: newBin.length }];
let js = Buffer.from(JSON.stringify(B.j)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + newBin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
writeFileSync(outF, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(newBin.length, 0x004e4942), newBin]));
console.log('wrote', outF, (newBin.length / 1048576).toFixed(1) + 'MB bin');
