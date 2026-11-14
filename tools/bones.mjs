// Prints bind-pose world position of key bones and which world direction each bone's local axes point.
// usage: node bones.mjs [clip] [time]   (from tools/)
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const buf = readFileSync(new URL('../assets/knight.glb', import.meta.url));
const g = await new Promise((r, j) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', r, j));
let sk; g.scene.traverse(o => { if (o.isSkinnedMesh) sk = o.skeleton; });
const clip = process.argv[2];
if (clip) { const m = new THREE.AnimationMixer(g.scene); m.clipAction(g.animations.find(a => a.name === clip)).play(); m.setTime(+(process.argv[3] || 0)); }
else sk.pose();
g.scene.updateMatrixWorld(true);
const f = v => v.toArray().map(x => x.toFixed(2)).join(',');
const box = new THREE.Box3().setFromObject(g.scene);
console.log('scene bbox', f(box.min), '->', f(box.max));
for (const n of ['root', 'pelvis', 'spine_03', 'Head', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'hand_l', 'thigh_r', 'calf_r', 'foot_r']) {
  const b = sk.bones.find(x => x.name === n); const p = b.getWorldPosition(new THREE.Vector3()); const q = b.getWorldQuaternion(new THREE.Quaternion());
  const ax = k => new THREE.Vector3(...k).applyQuaternion(q);
  const sc = b.getWorldScale(new THREE.Vector3());
  console.log(n.padEnd(11), 'pos', f(p), ' X->', f(ax([1, 0, 0])), ' Y->', f(ax([0, 1, 0])), ' Z->', f(ax([0, 0, 1])), ' scale', f(sc));
}
