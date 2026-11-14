// usage: node inspect.mjs <file.glb|file.gltf>  — lists meshes, materials, bones, clips
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadGltf } from './gltf-load.mjs';
const f = process.argv[2];
let g;
if (f.endsWith('.gltf')) g = await loadGltf(f);
else { const buf = readFileSync(f); g = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej)); }
const bones = [];
g.scene.updateMatrixWorld(true);
g.scene.traverse(o => {
  if (o.isMesh) {
    const b = new THREE.Box3().setFromObject(o);
    console.log('mesh', JSON.stringify(o.name), o.isSkinnedMesh ? 'skinned' : '', 'mat=' + [].concat(o.material).map(m => m.name).join(','), 'verts=' + o.geometry.attributes.position.count, 'size', b.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(','), 'attrs=' + Object.keys(o.geometry.attributes).join(','));
  }
  if (o.isBone) bones.push(o.name);
});
console.log('bones', bones.length, bones.join(' '));
console.log('clips', g.animations.length, g.animations.slice(0, 10).map(a => a.name).join(' '));
