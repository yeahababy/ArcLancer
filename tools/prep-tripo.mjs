// Prepares a Tripo auto-rigged, Tripo-textured GLB for the game pipeline (instead of paint-views.mjs, which paints
// our own drawings on an untextured Tripo body): Tripo humanoid bone names -> the Mixamo names the game and
// retarget-varco.mjs use, and the AI normal map dropped (the toon material uses the colour texture only).
// usage: node prep-tripo.mjs <tripo_rigged.glb> <out.glb>
// then:  node retarget-varco.mjs <out.glb> ../assets/sera_anims.glb.js <anim.glb>;  node build-varco.mjs <anim.glb> <name> 4096
import { readFileSync, writeFileSync } from 'node:fs';
const [inp, outp] = process.argv.slice(2);
const buf = readFileSync(inp);
const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
// bones
const REN = { Chest: 'Spine1', UpperChest: 'Spine2' };
for (const S of ['Left', 'Right']) Object.assign(REN, { [S + '_Shoulder']: S + 'Shoulder', [S + '_UpperArm']: S + 'Arm', [S + '_LowerArm']: S + 'ForeArm', [S + '_Hand']: S + 'Hand', [S + '_UpperLeg']: S + 'UpLeg', [S + '_LowerLeg']: S + 'Leg', [S + '_Foot']: S + 'Foot', [S + '_Toes']: S + 'ToeBase' });
let renamed = 0; for (const nd of j.nodes) if (nd.name && REN[nd.name]) { nd.name = REN[nd.name]; renamed++; }
// materials: colour only
const drop = new Set();
for (const m of j.materials || []) {
  if (m.normalTexture) { drop.add(j.textures[m.normalTexture.index].source); delete m.normalTexture; }
  delete m.extensions; m.pbrMetallicRoughness = { ...m.pbrMetallicRoughness, metallicFactor: 0, roughnessFactor: 1 };
}
const keepImg = j.images.map((_, i) => i).filter(i => !drop.has(i)), imgMap = new Map(keepImg.map((o, n) => [o, n]));
const deadViews = new Set([...drop].map(i => j.images[i].bufferView));
j.images = keepImg.map(i => j.images[i]);
const keepTex = j.textures.map((t, i) => i).filter(i => imgMap.has(j.textures[i].source)), texMap = new Map(keepTex.map((o, n) => [o, n]));
j.textures = keepTex.map(i => ({ ...j.textures[i], source: imgMap.get(j.textures[i].source) }));
for (const m of j.materials || []) if (m.pbrMetallicRoughness.baseColorTexture) m.pbrMetallicRoughness.baseColorTexture.index = texMap.get(m.pbrMetallicRoughness.baseColorTexture.index);
j.extensionsUsed = (j.extensionsUsed || []).filter(e => e !== 'KHR_materials_volume'); if (!j.extensionsUsed.length) delete j.extensionsUsed;
// rebuild the binary without the dropped image
const chunks = []; let off = 0; const pad4 = n => (n + 3) & ~3;
j.bufferViews.forEach((bv, k) => {
  const data = deadViews.has(k) ? Buffer.alloc(0) : bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  bv.byteOffset = off; bv.byteLength = data.length; chunks.push(data);
  const p = pad4(data.length) - data.length; if (p) chunks.push(Buffer.alloc(p)); off += pad4(data.length);
});
j.buffers = [{ byteLength: off }];
const newBin = Buffer.concat(chunks);
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + newBin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
writeFileSync(outp, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(newBin.length, 0x004e4942), newBin]));
console.log('renamed', renamed, 'bones; dropped', drop.size, 'image(s) ->', outp, (off / 1048576).toFixed(2) + 'MB');
