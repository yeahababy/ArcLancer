// Cuts a dense VARCO 3D export (one skinned mesh, often ~1M triangles) down to a game budget with meshoptimizer.
// Seams (UV splits at one position) are kept closed by the simplifier; normals weigh in so creases survive.
// Every vertex attribute (POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0) is carried over unchanged for the
// vertices that remain. Textures, skin, nodes are copied as they are.
// usage (from tools/):  node simplify-varco.mjs <in.glb> <out.glb> [triangles=100000]
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
const [inp, outp, tgtArg] = process.argv.slice(2);
if (!inp || !outp) { console.log('usage: node simplify-varco.mjs <in.glb> <out.glb> [triangles]'); process.exit(1); }
const target = +(tgtArg || 100000);
const buf = readFileSync(inp);
const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function read(ai) {
  const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * T.BYTES_PER_ELEMENT;
  const out = new T(a.count * n);
  if (stride === n * T.BYTES_PER_ELEMENT) out.set(new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * stride)));
  else for (let i = 0; i < a.count; i++) out.set(new T(bin.buffer.slice(bin.byteOffset + off + i * stride, bin.byteOffset + off + i * stride + n * T.BYTES_PER_ELEMENT)), i * n);
  return out;
}
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true; // simplifyWithAttributes
const prim = j.meshes[0].primitives[0];
const pos = read(prim.attributes.POSITION), nrm = read(prim.attributes.NORMAL);
const idx = Uint32Array.from(read(prim.indices));
console.log('in', idx.length / 3, 'triangles,', pos.length / 3, 'vertices');
const [ni, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nrm, 3, [0.4, 0.4, 0.4], null, target * 3, 0.05, []);
console.log('out', ni.length / 3, 'triangles, error', err.toFixed(5));
// keep only the vertices still used, in first-use order (good for the vertex cache too)
const remap = new Int32Array(pos.length / 3).fill(-1); let nv = 0;
const outIdx = new Uint32Array(ni.length);
for (let i = 0; i < ni.length; i++) { let r = remap[ni[i]]; if (r < 0) r = remap[ni[i]] = nv++; outIdx[i] = r; }
const keep = new Int32Array(nv); remap.forEach((r, i) => { if (r >= 0) keep[r] = i; });
// rebuild the binary: images (and anything else not touched) keep their bytes; the mesh gets fresh views
const chunks = []; let off = 0; const pad4 = n => (n + 3) & ~3;
const push = data => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength); const o = off; chunks.push(b); const p = pad4(b.length) - b.length; if (p) chunks.push(Buffer.alloc(p)); off += pad4(b.length); return o; };
const views = [];
const meshAcc = new Set([prim.indices, ...Object.values(prim.attributes)]);
const usedByMesh = new Set([...meshAcc].map(a => j.accessors[a].bufferView));
// non-mesh views first (images, inverse bind matrices)
const viewMap = new Map();
j.bufferViews.forEach((bv, k) => {
  if (usedByMesh.has(k)) return;
  const data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  viewMap.set(k, views.length); views.push({ buffer: 0, byteOffset: push(data), byteLength: data.length, ...(bv.byteStride ? { byteStride: bv.byteStride } : {}), ...(bv.target ? { target: bv.target } : {}) });
});
for (const k of ['images', 'accessors']) for (const o of j[k] || []) if (o.bufferView != null && viewMap.has(o.bufferView)) o.bufferView = viewMap.get(o.bufferView);
function addAcc(ai, data, target) {
  const a = j.accessors[ai];
  const v = views.length; views.push({ buffer: 0, byteOffset: push(data), byteLength: data.byteLength, target });
  a.bufferView = v; a.byteOffset = 0; a.count = data.length / NC[a.type];
  if (a.min || a.max) { // POSITION needs bounds
    const n = NC[a.type], mn = Array(n).fill(Infinity), mx = Array(n).fill(-Infinity);
    for (let i = 0; i < data.length; i++) { const c = i % n; if (data[i] < mn[c]) mn[c] = data[i]; if (data[i] > mx[c]) mx[c] = data[i]; }
    a.min = mn; a.max = mx;
  }
}
for (const [name, ai] of Object.entries(prim.attributes)) {
  const src = read(ai), n = NC[j.accessors[ai].type], T = src.constructor, dst = new T(nv * n);
  for (let i = 0; i < nv; i++) for (let c = 0; c < n; c++) dst[i * n + c] = src[keep[i] * n + c];
  addAcc(ai, dst, 34962);
}
j.accessors[prim.indices].componentType = 5125;
addAcc(prim.indices, outIdx, 34963);
j.bufferViews = views; j.buffers = [{ byteLength: off }];
const newBin = Buffer.concat(chunks);
let js = Buffer.from(JSON.stringify(j), 'utf8'); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + newBin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
writeFileSync(outp, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(newBin.length, 0x004e4942), newBin]));
console.log('vertices', nv, '->', outp, ((12 + 16 + js.length + newBin.length) / 1048576).toFixed(1) + 'MB');
