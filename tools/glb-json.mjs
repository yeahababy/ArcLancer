// usage: node glb-json.mjs <file.glb>  — prints the glTF JSON summary (nodes, skins, meshes, images, animations) without decoding textures
import { readFileSync } from 'node:fs';
const buf = readFileSync(process.argv[2]);
const len = buf.readUInt32LE(12);
const j = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
console.log('asset', JSON.stringify(j.asset));
console.log('meshes', (j.meshes || []).map(m => m.name + ':' + m.primitives.length + 'prim attrs=' + Object.keys(m.primitives[0].attributes).join(',')).join(' | '));
console.log('materials', JSON.stringify(j.materials));
console.log('images', (j.images || []).map(i => i.mimeType + ' ' + (j.bufferViews[i.bufferView]?.byteLength)).join(' | '));
for (const s of j.skins || []) {
  console.log('skin joints', s.joints.length);
  console.log(s.joints.map(i => j.nodes[i].name).join(' '));
}
console.log('nodes with mesh', j.nodes.filter(n => n.mesh != null).map(n => n.name + JSON.stringify({ r: n.rotation, s: n.scale, t: n.translation })).join(' '));
console.log('roots', JSON.stringify(j.scenes[0].nodes.map(i => j.nodes[i].name)));
console.log('animations', (j.animations || []).map(a => a.name + ':' + a.channels.length).join(' '));
const acc = j.accessors[j.meshes[0].primitives[0].attributes.POSITION];
console.log('verts', acc.count, 'min', acc.min, 'max', acc.max);
