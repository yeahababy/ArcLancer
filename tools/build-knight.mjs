// Builds assets/knight.glb: the UAL2 mannequin (CC0, Quaternius) with a curated set of clips.
// UAL2 clips are used as-is; UAL1 clips (different bone names) are retargeted onto the UAL2 skeleton
// by transferring each bone's world-space rotation relative to both libraries' A_TPose frame.
//
// usage (from tools/):  node build-knight.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// --- minimal browser shims for the exporter in node ---
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend && this.onloadend(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(b => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(b).toString('base64'); this.onloadend && this.onloadend(); }); }
};

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', 'assets', 'source');
const OUT = path.join(here, '..', 'assets', 'knight.glb');
const FPS = 30;

function load(file) {
  const buf = readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej));
}

// UAL1 (Rigify DEF-*) -> UAL2 (UE-style) bone names
const MAP = {
  'root': 'root', 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03',
  'DEF-neck': 'neck_01', 'DEF-head': 'Head'
};
for (const [s, t] of [['L', 'l'], ['R', 'r']]) {
  Object.assign(MAP, {
    [`DEF-shoulder.${s}`]: `clavicle_${t}`, [`DEF-upper_arm.${s}`]: `upperarm_${t}`, [`DEF-forearm.${s}`]: `lowerarm_${t}`, [`DEF-hand.${s}`]: `hand_${t}`,
    [`DEF-thigh.${s}`]: `thigh_${t}`, [`DEF-shin.${s}`]: `calf_${t}`, [`DEF-foot.${s}`]: `foot_${t}`, [`DEF-toe.${s}`]: `ball_${t}`
  });
  for (const f of ['index', 'middle', 'pinky', 'ring']) for (const i of [1, 2, 3]) MAP[`DEF-f_${f}.0${i}.${s}`] = `${f}_0${i}_${t}`;
  for (const i of [1, 2, 3]) MAP[`DEF-thumb.0${i}.${s}`] = `thumb_0${i}_${t}`;
}
// three.js strips reserved characters (like '.') from node names on load, so match the sanitized form
for (const k of Object.keys(MAP)) { const s = THREE.PropertyBinding.sanitizeNodeName(k); if (s !== k) { MAP[s] = MAP[k]; delete MAP[k]; } }
const HIPS = THREE.PropertyBinding.sanitizeNodeName('DEF-hips');

// clips to keep: [sourceLibrary, sourceClip, gameName]
const KEEP = [
  ['UAL1', 'Idle_Loop', 'Idle'],
  ['UAL1', 'Sword_Idle', 'CombatIdle'],
  ['UAL1', 'Walk_Loop', 'Walk'],
  ['UAL1', 'Jog_Fwd_Loop', 'Jog'],
  ['UAL1', 'Sprint_Loop', 'Sprint'],
  ['UAL1', 'Roll', 'Roll'],
  ['UAL1', 'Hit_Chest', 'HitChest'],
  ['UAL1', 'Hit_Head', 'HitHead'],
  ['UAL1', 'Death01', 'Death'],
  ['UAL1', 'Sword_Attack', 'SwordOverhead'],
  ['UAL1', 'Spell_Simple_Shoot', 'Cast'],
  ['UAL2', 'Sword_Regular_A', 'SlashA'],
  ['UAL2', 'Sword_Regular_A_Rec', 'SlashA_Rec'],
  ['UAL2', 'Sword_Regular_B', 'SlashB'],
  ['UAL2', 'Sword_Regular_B_Rec', 'SlashB_Rec'],
  ['UAL2', 'Sword_Regular_C', 'SlashC'],
  ['UAL2', 'Sword_Dash_RM', 'Dash'],
  ['UAL2', 'Sword_Block', 'Block'],
  ['UAL2', 'Hit_Knockback', 'Knockback'],
  ['UAL2', 'OverhandThrow', 'Throw'],
  ['UAL2', 'NinjaJump_Start', 'LeapStart'],
  ['UAL2', 'NinjaJump_Land', 'LeapLand'],
  ['UAL2', 'Melee_Hook', 'Hook']
];

function skinnedOf(scene) { let s = null; scene.traverse(o => { if (o.isSkinnedMesh && !s) s = o; }); return s; }
function boneMap(skel) { const m = {}; skel.bones.forEach(b => m[b.name] = b); return m; }
function pose(gltf, clip, t) {
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const a = mixer.clipAction(clip); a.play(); mixer.setTime(t);
  gltf.scene.updateMatrixWorld(true);
  return mixer;
}
const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const wp = (o) => o.getWorldPosition(new THREE.Vector3());

// strip horizontal root motion so the game drives movement; keep vertical bob
function inPlace(clip) {
  for (const tr of clip.tracks) {
    if (tr.name === 'root.position' || tr.name === 'pelvis.position') {
      const v = tr.values, x0 = v[0], z0 = v[2];
      if (tr.name === 'root.position') for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
    }
  }
  return clip;
}

function retarget(src, tgt, clip, srcRef, tgtRef) {
  const sSk = skinnedOf(src.scene).skeleton, tSk = skinnedOf(tgt.scene).skeleton;
  const sB = boneMap(sSk), tB = boneMap(tSk);
  const inv = {}; for (const [s, t] of Object.entries(MAP)) inv[t] = s;
  const missing = Object.keys(MAP).filter(s => !sB[s]).concat(Object.values(MAP).filter(t => !tB[t]));
  if (missing.length) throw new Error('unmapped bones: ' + missing.join(', '));

  // reference (A_TPose frame 0) world rotations and hip heights
  let m = pose(src, srcRef, 0); const sRefQ = {}; for (const b of sSk.bones) sRefQ[b.name] = wq(b); const sHip0 = wp(sB[HIPS]); m.stopAllAction();
  m = pose(tgt, tgtRef, 0); const tRefQ = {}, tRefLocalQ = {}; for (const b of tSk.bones) { tRefQ[b.name] = wq(b); tRefLocalQ[b.name] = b.quaternion.clone(); }
  const tHip0 = wp(tB.pelvis); const tPelvisLocal0 = tB.pelvis.position.clone(); m.stopAllAction();
  const k = tHip0.y / sHip0.y;

  const n = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const times = new Float32Array(n);
  const qv = {}; for (const b of tSk.bones) qv[b.name] = new Float32Array(n * 4);
  const pv = new Float32Array(n * 3);
  const mixer = new THREE.AnimationMixer(src.scene); const act = mixer.clipAction(clip); act.play();
  const parentWorld = new THREE.Quaternion(), q = new THREE.Quaternion(), tmp = new THREE.Quaternion();
  // target bones in hierarchy order (skeleton.bones is already parent-first for these exports)
  for (let f = 0; f < n; f++) {
    const t = Math.min(clip.duration, f / FPS); times[f] = t;
    mixer.setTime(t); src.scene.updateMatrixWorld(true);
    const tw = {}; // target world quats computed this frame
    for (const b of tSk.bones) {
      const pName = b.parent && b.parent.isBone ? b.parent.name : null;
      if (pName) parentWorld.copy(tw[pName]); else parentWorld.copy(wq(b.parent));
      const s = inv[b.name];
      if (s && sB[s]) {
        // world = srcAnim * srcRef^-1 * tgtRef
        q.copy(wq(sB[s])).multiply(tmp.copy(sRefQ[s]).invert()).multiply(tRefQ[b.name]);
      } else {
        q.copy(parentWorld).multiply(tRefLocalQ[b.name]);
      }
      tw[b.name] = q.clone();
      const local = tmp.copy(parentWorld).invert().multiply(q);
      local.toArray(qv[b.name], f * 4);
    }
    // pelvis translation: scaled delta from reference, expressed in the pelvis parent's space
    const d = wp(sB[HIPS]).sub(sHip0).multiplyScalar(k);
    const world = tHip0.clone().add(d);
    tB.pelvis.parent.updateMatrixWorld(true);
    const local = tB.pelvis.parent.worldToLocal(world.clone());
    local.toArray(pv, f * 3);
  }
  const tracks = [];
  for (const b of tSk.bones) tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, qv[b.name]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

const ual1 = await load(path.join(SRC, 'UAL1', 'UAL1_Standard.glb'));
const ual2 = await load(path.join(SRC, 'UAL2', 'UAL2_Standard.glb'));
const byName = (g, n) => { const c = g.animations.find(a => a.name === n); if (!c) throw new Error('missing clip ' + n); return c; };
const ref1 = byName(ual1, 'A_TPose'), ref2 = byName(ual2, 'A_TPose');

const out = [];
for (const [lib, name, game] of KEEP) {
  let clip;
  if (lib === 'UAL2') clip = byName(ual2, name).clone();
  else clip = retarget(ual1, ual2, byName(ual1, name), ref1, ref2);
  if (name.endsWith('_RM')) inPlace(clip);
  clip.name = game;
  clip.optimize();
  out.push(clip);
  console.log(`${game.padEnd(14)} <- ${lib}:${name}  ${clip.duration.toFixed(2)}s  ${clip.tracks.length} tracks`);
}

// reset the mannequin to its bind pose before export
const sk = skinnedOf(ual2.scene).skeleton; sk.pose(); ual2.scene.updateMatrixWorld(true);
const exporter = new GLTFExporter();
const glb = await new Promise((res, rej) => exporter.parse(ual2.scene, res, rej, { binary: true, animations: out }));
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, Buffer.from(glb));
console.log('wrote', OUT, (glb.byteLength / 1024 / 1024).toFixed(2) + ' MB');
// artifact hosting serves scripts but not .glb, so ship the same bytes as a base64 ES module too
const JS = OUT + '.js';
writeFileSync(JS, '// assets/knight.glb as base64 (generated by tools/build-knight.mjs; CC0 Quaternius UAL1+UAL2)\nexport default "' + Buffer.from(glb).toString('base64') + '";\n');
console.log('wrote', JS);

// female body (same UE-style skeleton, so it plays every clip above): mesh only, no clips
const fem = await load(path.join(SRC, 'UAL2', 'Mannequin_F.glb'));
const fglb = await new Promise((res, rej) => exporter.parse(fem.scene, res, rej, { binary: true }));
const FOUT = path.join(here, '..', 'assets', 'heroine.glb');
writeFileSync(FOUT, Buffer.from(fglb));
writeFileSync(FOUT + '.js', '// assets/heroine.glb as base64 (generated by tools/build-knight.mjs; CC0 Quaternius UAL2 Mannequin_F)\nexport default "' + Buffer.from(fglb).toString('base64') + '";\n');
console.log('wrote', FOUT, (fglb.byteLength / 1024 / 1024).toFixed(2) + ' MB');
