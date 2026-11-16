// Tripo's auto-rig decimates the mesh (~280k -> ~20k triangles: a faceted face). This puts the rig back on the
// dense, unrigged export: the rigged GLB's skeleton + skin are kept, its mesh is replaced by the dense mesh (with
// the dense export's own UVs and colour texture), and every dense vertex takes the bone weights of the rigged mesh
// around it (inverse-distance blend of the K nearest rigged vertices, top 4 bones kept).
// The two exports sit in different frames (the rigged one is turned about Y): the turn that best overlays the two
// meshes is found automatically.
// usage: node transfer-skin.mjs <dense.glb> <rigged.glb> <out.glb>
import { readFileSync, writeFileSync } from 'node:fs';
const [denseF, rigF, outF] = process.argv.slice(2);
const parse = f => { const buf = readFileSync(f), jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8')); const bl = buf.readUInt32LE(20 + jl); return { j, bin: buf.subarray(28 + jl, 28 + jl + bl) }; };
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = (G, ai) => {
  const a = G.j.accessors[ai], bv = G.j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], es = T.BYTES_PER_ELEMENT;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * es, out = new T(a.count * n);
  const dv = new DataView(G.bin.buffer, G.bin.byteOffset, G.bin.byteLength);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) { const o = base + i * stride + c * es;
    out[i * n + c] = T === Float32Array ? dv.getFloat32(o, true) : T === Uint32Array ? dv.getUint32(o, true) : T === Uint16Array ? dv.getUint16(o, true) : dv.getUint8(o); }
  return out;
};
const D = parse(denseF), R = parse(rigF);
const dp = D.j.meshes[0].primitives[0], rp = R.j.meshes[0].primitives[0];
const dPos = read(D, dp.attributes.POSITION), dNrm = read(D, dp.attributes.NORMAL), dUV = read(D, dp.attributes.TEXCOORD_0), dIdx = read(D, dp.indices);
const rNrm = read(R, rp.attributes.NORMAL), rPos = read(R, rp.attributes.POSITION), rJ = read(R, rp.attributes.JOINTS_0), rW = read(R, rp.attributes.WEIGHTS_0);
const nD = dPos.length / 3, nR = rPos.length / 3;
// arm bones: Tripo's auto-weights tie loose cloth next to the arms (the skirt beside the hands, the jacket hem
// beside the elbows) to the arm, which drags it along when the arm moves. A vertex farther than ARM_R from its
// arm's bone chain gets no arm/hand weight.
const ARM_R = +(process.env.ARM_R ?? 0.06);
const jn = R.j.skins[0].joints.map(k => R.j.nodes[k].name || ''), IBM = read(R, R.j.skins[0].inverseBindMatrices);
const boneP = n => { const ji = jn.indexOf(n); if (ji < 0) return null; const m = IBM.subarray(ji * 16, ji * 16 + 16);
  // inverse of a rigid 4x4 (column-major): position = -R^T t
  const t = [m[12], m[13], m[14]]; return [-(m[0] * t[0] + m[1] * t[1] + m[2] * t[2]), -(m[4] * t[0] + m[5] * t[1] + m[6] * t[2]), -(m[8] * t[0] + m[9] * t[1] + m[10] * t[2])]; };
const ARMS = ['Left', 'Right'].map(sd => {
  const a = boneP(sd + '_UpperArm'), b = boneP(sd + '_LowerArm'), c = boneP(sd + '_Hand'); if (!a || !b || !c) return null;
  const e = [c[0] + (c[0] - b[0]) * 0.6, c[1] + (c[1] - b[1]) * 0.6, c[2] + (c[2] - b[2]) * 0.6]; // fingertips
  const set = new Set(jn.map((n, i) => (n.startsWith(sd + '_') && !/Shoulder|UpperLeg|LowerLeg|Foot|Toes/.test(n)) ? i : -1).filter(i => i >= 0));
  // upper arm (sleeve, wide) / forearm and hand (bare skin and glove, tight)
  const up = jn.indexOf(sd + "_UpperArm"), lower = new Set([...set].filter(k => k !== up));
  return { segs: [[a, b, +(process.env.ARM_UP ?? 0.11)], [b, c, ARM_R], [c, e, ARM_R]], set, up, lower, fore: [b, c] };
}).filter(Boolean);
const segDist = (p, [a, b]) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t); };
let stripped = 0, skirt = 0, cuff = 0;
// skirts: cloth hanging off the hips, away from the thigh, follows the hips more than the thigh (a thigh-bound
// skirt panel flares out sideways when the legs spread in the combat stance)
const LEG_R = +(process.env.LEG_R ?? 0.075), SKIRT_HIP = +(process.env.SKIRT_HIP ?? 0.75), hipsJ = jn.indexOf('Hips');
const LEGS = ['Left', 'Right'].map(sd => { const a = boneP(sd + '_UpperLeg'), b = boneP(sd + '_LowerLeg'); return a && b ? { j: jn.indexOf(sd + '_UpperLeg'), seg: [a, b] } : null; }).filter(Boolean);
console.log('arm chains', ARMS.length, 'arm bones', ARMS.map(a => a.set.size).join('/'));
// grid over the rigged vertices
const CELL = 0.01, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
for (let i = 0; i < nR; i++) { const k = key(Math.floor(rPos[i * 3] / CELL), Math.floor(rPos[i * 3 + 1] / CELL), Math.floor(rPos[i * 3 + 2] / CELL)); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(i); }
const nearest = (x, y, z, K) => {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL), best = [];
  for (let r = 1; r <= 6 && best.length < K; r++) {
    best.length = 0;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const cell = grid.get(key(cx + a, cy + b, cz + c)); if (!cell) continue;
      for (const i of cell) best.push([(rPos[i * 3] - x) ** 2 + (rPos[i * 3 + 1] - y) ** 2 + (rPos[i * 3 + 2] - z) ** 2, i]); }
  }
  best.sort((p, q) => p[0] - q[0]); return best.slice(0, K);
};
// frame: try turns about Y
const turns = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]]; // (x,z) -> (a*x + b*z, c*x + d*z)
let T = turns[0], bestErr = 1e9;
for (const t of turns) { let e = 0, n = 0; for (let i = 0; i < nD; i += 97) { const x = dPos[i * 3], z = dPos[i * 3 + 2], q = nearest(t[0] * x + t[1] * z, dPos[i * 3 + 1], t[2] * x + t[3] * z, 1); e += q.length ? Math.sqrt(q[0][0]) : 0.1; n++; } e /= n; console.log('turn', t.join(','), 'mean dist', e.toFixed(4)); if (e < bestErr) { bestErr = e; T = t; } }
const pos = new Float32Array(nD * 3), nrm = new Float32Array(nD * 3), J = new Uint16Array(nD * 4), Wt = new Float32Array(nD * 4);
for (let i = 0; i < nD; i++) {
  const x = dPos[i * 3], y = dPos[i * 3 + 1], z = dPos[i * 3 + 2], nx = dNrm[i * 3], nz = dNrm[i * 3 + 2];
  pos[i * 3] = T[0] * x + T[1] * z; pos[i * 3 + 1] = y; pos[i * 3 + 2] = T[2] * x + T[3] * z;
  nrm[i * 3] = T[0] * nx + T[1] * nz; nrm[i * 3 + 1] = dNrm[i * 3 + 1]; nrm[i * 3 + 2] = T[2] * nx + T[3] * nz;
  // neighbours on the same surface only: a rigged vertex whose normal points another way (the hand next to the
  // skirt, the arm next to the sleeve cuff) would tie this vertex to the wrong bone and stretch it when animated
  const ny = dNrm[i * 3 + 1], nl = Math.hypot(nrm[i * 3], ny, nrm[i * 3 + 2]) || 1;
  let q = nearest(pos[i * 3], y, pos[i * 3 + 2], 12).filter(([, v]) => (rNrm[v * 3] * nrm[i * 3] + rNrm[v * 3 + 1] * ny + rNrm[v * 3 + 2] * nrm[i * 3 + 2]) / nl > 0.3).slice(0, 4);
  if (!q.length) q = nearest(pos[i * 3], y, pos[i * 3 + 2], 1);
  const acc = new Map();
  for (const [d2, v] of q) { const w = 1 / (Math.sqrt(d2) + 1e-4); for (let c = 0; c < 4; c++) { const wt = rW[v * 4 + c]; if (wt > 0) acc.set(rJ[v * 4 + c], (acc.get(rJ[v * 4 + c]) || 0) + wt * w); } }
  for (const A of ARMS) { if (![...acc.keys()].some(k => A.set.has(k))) continue;
    const p3 = [pos[i * 3], y, pos[i * 3 + 2]], near = A.segs.some(sg => segDist(p3, sg) <= sg[2]);
    // the rolled sleeve cuff at the elbow: cloth outside the bare forearm's skin, on the upper half of the forearm
    // or above it, follows the upper arm only (part of it on the forearm stretches into a wing when the elbow bends)
    if (near) { const [b0, c0] = A.fore, ab = [c0[0] - b0[0], c0[1] - b0[1], c0[2] - b0[2]], tt = ((p3[0] - b0[0]) * ab[0] + (p3[1] - b0[1]) * ab[1] + (p3[2] - b0[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2);
      if (tt < 0.45 && segDist(p3, A.fore) > +(process.env.SKIN_R ?? 0.045)) { let mv = 0; for (const k of [...acc.keys()]) if (A.lower.has(k)) { mv += acc.get(k); acc.delete(k); } if (mv) { acc.set(A.up, (acc.get(A.up) || 0) + mv); cuff++; } } }
    if (!near) { for (const k of [...acc.keys()]) if (A.set.has(k)) acc.delete(k); stripped++;
      if (!acc.size) { // all its weight was arm: take the nearest rigged vertices that carry no arm weight
        for (const [d2, v] of nearest(p3[0], y, p3[2], 40)) { let army = false; for (let c = 0; c < 4; c++) if (rW[v * 4 + c] > 0.05 && A.set.has(rJ[v * 4 + c])) army = true; if (army) continue;
          const w = 1 / (Math.sqrt(d2) + 1e-4); for (let c = 0; c < 4; c++) if (rW[v * 4 + c] > 0) acc.set(rJ[v * 4 + c], (acc.get(rJ[v * 4 + c]) || 0) + rW[v * 4 + c] * w); if (acc.size >= 2) break; }
        if (!acc.size) acc.set(jn.indexOf('Hips'), 1); } } }
  for (const Lg of LEGS) { const w = acc.get(Lg.j); if (!w) continue;
    const dl = segDist([pos[i * 3], y, pos[i * 3 + 2]], Lg.seg); if (dl <= LEG_R) continue;
    const f = SKIRT_HIP * Math.min(1, (dl - LEG_R) / 0.02); acc.set(Lg.j, w * (1 - f)); acc.set(hipsJ, (acc.get(hipsJ) || 0) + w * f); skirt++; }
  const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0) || 1;
  top.forEach(([jj, w], c) => { J[i * 4 + c] = jj; Wt[i * 4 + c] = w / s; });
}
// write: rigged GLB's JSON (nodes, skin, inverse binds) with the dense mesh and the dense texture
const j = R.j, chunks = []; let off = 0; const pad4 = n => (n + 3) & ~3, views = [], accessors = [];
const push = (data, target) => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b); const p = pad4(b.length) - b.length; if (p) chunks.push(Buffer.alloc(p)); off += pad4(b.length); return views.length - 1; };
const acc = (data, type, ct, target, extra = {}) => { accessors.push({ bufferView: push(data, target), componentType: ct, count: data.length / NC[type], type, ...extra }); return accessors.length - 1; };
const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nD; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], pos[i * 3 + c]); mx[c] = Math.max(mx[c], pos[i * 3 + c]); }
const attrs = { POSITION: acc(pos, 'VEC3', 5126, 34962, { min: mn, max: mx }), NORMAL: acc(nrm, 'VEC3', 5126, 34962), TEXCOORD_0: acc(Float32Array.from(dUV), 'VEC2', 5126, 34962), JOINTS_0: acc(J, 'VEC4', 5123, 34962), WEIGHTS_0: acc(Wt, 'VEC4', 5126, 34962) };
const ind = acc(Uint32Array.from(dIdx), 'SCALAR', 5125, 34963);
const ibm = acc(read(R, j.skins[0].inverseBindMatrices), 'MAT4', 5126);
const dImg = D.j.images[D.j.textures[D.j.materials[dp.material].pbrMetallicRoughness.baseColorTexture.index].source], dbv = D.j.bufferViews[dImg.bufferView];
const imgView = push(D.bin.subarray(dbv.byteOffset || 0, (dbv.byteOffset || 0) + dbv.byteLength));
j.accessors = accessors; j.bufferViews = views; j.buffers = [{ byteLength: off }];
j.images = [{ bufferView: imgView, mimeType: dImg.mimeType }]; j.textures = [{ source: 0, sampler: 0 }];
j.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
j.materials = [{ name: 'tripo', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true }];
j.meshes = [{ name: 'body', primitives: [{ attributes: attrs, indices: ind, material: 0 }] }];
j.skins[0].inverseBindMatrices = ibm;
delete j.extensionsUsed; delete j.extensionsRequired;
const bin = Buffer.concat(chunks);
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
writeFileSync(outF, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
console.log('arm weight stripped from', stripped, 'vertices; skirt to hips', skirt, '; cuff to upper arm', cuff); console.log('dense vertices', nD, 'triangles', dIdx.length / 3, '->', outF, (off / 1048576).toFixed(1) + 'MB');
