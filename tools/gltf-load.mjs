// load a .gltf with an external .bin in node: repack it as a .glb in memory (three's loader would
// otherwise fetch the .bin, which node can't do), then parse. Textures are dropped unless kept.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const pad4 = (buf, fill) => { const r = buf.length % 4; return r ? Buffer.concat([buf, Buffer.alloc(4 - r, fill)]) : buf; };
export function gltfToGlb(file) {
  const dir = path.dirname(file), j = JSON.parse(readFileSync(file, 'utf8'));
  if ((j.buffers || []).length !== 1) throw new Error('expected exactly one buffer in ' + file);
  const bin = readFileSync(path.join(dir, decodeURIComponent(j.buffers[0].uri)));
  delete j.buffers[0].uri; j.buffers[0].byteLength = bin.length;
  delete j.images; delete j.textures; delete j.samplers;
  for (const m of j.materials || []) { const p = m.pbrMetallicRoughness || {}; delete p.baseColorTexture; delete p.metallicRoughnessTexture; delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; }
  const json = pad4(Buffer.from(JSON.stringify(j)), 0x20), body = pad4(bin, 0);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + body.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([head, ch(json.length, 0x4e4f534a), json, ch(body.length, 0x004e4942), body]);
}
export function loadGltf(file) {
  const g = gltfToGlb(file);
  return new Promise((res, rej) => new GLTFLoader().parse(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength), '', res, rej));
}
