// 듀얼블레이드 3D 모델: 그림에서 뽑은 몸(body.js)을 게임 뼈대(hero_f)에 맞춰 붙임
// 좌표는 미터 단위 (+z 앞, +x 캐릭터의 왼쪽), 몸은 팔을 내린 A자 자세
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep;

export async function loadB64(mod) {
  const { default: b64 } = await import(mod);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, '');
}
const rampTex = a => { const t = new THREE.DataTexture(new Uint8Array(a), a.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t };


const raw = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

// 몸에서 잰 관절 위치 (왼쪽 기준, 오른쪽은 좌우 대칭)
const J = { pelvis: [0, .865, .02], spine_01: [0, .97, .03], spine_02: [0, 1.07, .03], spine_03: [0, 1.18, .02], neck_01: [0, 1.365, -.01], Head: [0, 1.43, 0] };
const JL = { clavicle: [.03, 1.33, .01], upperarm: [.145, 1.32, -.01], lowerarm: [.215, 1.1, -.012], hand: [.277, .93, .003], thigh: [.1, .87, .025], calf: [.125, .5, .02], foot: [.18, .12, -.015], ball: [.188, .03, .1], ball_leaf: [.19, .03, .17] };
for (const n in JL) for (const s of [1, -1]) J[n + (s > 0 ? '_l' : '_r')] = [JL[n][0] * s, JL[n][1], JL[n][2]];
const AIM = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' };

export async function buildDual(gltf, data) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  let body; const B = {};
  root.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isSkinnedMesh && o.name.startsWith('Superhero')) body = o });
  const bones = [...body.skeleton.bones]; root.traverse(o => { if (o.isMesh) o.visible = false });
  const ramp = rampTex([150, 205, 255]);
  // ---------- 쌍검: 오른손은 바로, 왼손은 거꾸로 쥠 ----------
  const C = { black: 0x25252e, white: 0xf4f4fa, steel: 0xc3c6d2, maroon: 0xa22f45 };
  const swords = ['r', 'l'].map(sd => {
    const s = sd === 'l' ? 1 : -1, g = new THREE.Group(), toon = (col, e) => new THREE.MeshToonMaterial({ color: col, gradientMap: ramp, side: THREE.DoubleSide, emissive: e || 0 });
    const plate = (pts, d, m) => { const G = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }); G.translate(0, 0, -d / 2); const M = new THREE.Mesh(G, m); g.add(M); return M };
    plate([[-.035, .1], [.04, .1], [.05, .62], [-.02, .86], [-.04, .6]], .024, toon(C.black)); plate([[.02, .1], [.058, .12], [.068, .62], [-.02, .9], [.03, .6]], .014, toon(C.white, 0x555560));
    plate([[-.016, .13], [.004, .13], [.008, .56], [-.012, .64]], .034, new THREE.MeshBasicMaterial({ color: 0xff4038 }));
    plate([[-.07, .07], [.08, .07], [.06, .11], [-.05, .11]], .05, toon(C.steel)); const h = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .2, 7), toon(C.maroon)); h.position.y = -.02; g.add(h);
    const m = new THREE.Matrix4().makeRotationX(Math.PI / 2 * (sd === 'l' ? -1 : 1)).setPosition(s * .725, 1.385, -.035), hb = B['hand_' + sd]; hb.updateWorldMatrix(true, false);
    m.premultiply(hb.matrixWorld.clone().invert()); m.decompose(g.position, g.quaternion, g.scale); hb.add(g);
    const tip = new THREE.Object3D(); tip.position.set(0, .88, 0); const base = new THREE.Object3D(); base.position.set(0, .25, 0); g.add(tip, base); return { g, tip, base } });

  // ---------- 뼈대를 몸에 맞춤: 길이는 몸대로, 방향은 A자 자세로 돌려 붙임 ----------
  const W = {}; root.traverse(o => { if (o.isBone) W[o.name] = { p: o.getWorldPosition(V(0, 0, 0)), q: o.getWorldQuaternion(new THREE.Quaternion()), lq: o.quaternion.clone(), lp: o.position.clone() } });
  const T = {}, I = new THREE.Quaternion();
  (function walk(b) {
    if (b.isBone) { const n = b.name, par = T[b.parent.name], m = n.match(/^(.*)_([lr])$/), t = J[n] && V(...J[n]); let d = par ? par.d : I;
      if (m && AIM[m[1]]) { const c = AIM[m[1]] + '_' + m[2]; d = new THREE.Quaternion().setFromUnitVectors(W[c].p.clone().sub(W[n].p).normalize(), V(...J[c]).sub(t).normalize()) } else if (m && m[1] === 'foot') d = I;
      const p = t || (par ? W[n].p.clone().sub(W[b.parent.name].p).multiplyScalar(.85).applyQuaternion(par.d).add(par.p) : W[n].p.clone());
      T[n] = { p, d }; const q = d.clone().multiply(W[n].q); b.updateWorldMatrix(true, false); const pm = b.parent.matrixWorld; b.position.copy(p).applyMatrix4(pm.clone().invert()); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true) }
    b.children.slice().forEach(walk) })(root);

  // 스카프 두 갈래에 뼈를 이어 붙임 (흔들림용)
  const CH = [-1, 1].map(s => new THREE.CatmullRomCurve3([V(s * .07, 1.37, -.075), V(s * .15, 1.3, -.11), V(s * .23, 1.24, -.16), V(s * .32, 1.2, -.21), V(s * .37, 1.12, -.26)]));
  const chains = CH.map((c, k) => { const L = []; let par = B.spine_03; for (let i = 0; i < 6; i++) { const b = new THREE.Bone(); b.name = 'scarf' + k + i; par.add(b); b.position.copy(par.worldToLocal(c.getPoint(i / 5))); if (!i) b.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert()); b.updateMatrixWorld(true); B[b.name] = b; L.push(b); if (i < 5) bones.push(b); par = b } return L });
  const skel = new THREE.Skeleton(bones), ID = {}; bones.forEach((b, i) => ID[b.name] = i);

  // ---------- 몸 ----------
  const g = new THREE.BufferGeometry(), pos = raw(data.pos, Float32Array), uv = raw(data.uv, Float32Array), n = pos.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(raw(data.nrm, Float32Array), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(raw(data.idx, Uint32Array), 1));
  const tex = await new THREE.TextureLoader().loadAsync(data.tex); tex.flipY = data.flipY; tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  const cv = document.createElement('canvas'), S = cv.width = cv.height = 1024, cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.image, 0, 0, S, S); const px = cx.getImageData(0, 0, S, S).data;
  const red = i => { const u = ((uv[i * 2] % 1) + 1) % 1, v = ((uv[i * 2 + 1] % 1) + 1) % 1, o = (Math.min(S - 1, (data.flipY ? 1 - v : v) * S | 0) * S + Math.min(S - 1, u * S | 0)) * 4; return px[o] > 70 && px[o] > px[o + 1] * 2.2 };
  // 몸통과 팔을 가르는 경계 (높이별 x)
  const EDGE = [[1.3, .135], [1.08, .145], [1, .19], [.92, .222], [.8, .24], [.7, .25]], edge = y => { if (y >= 1.3) return .135; for (let i = 0; i < 5; i++) if (y >= EDGE[i + 1][0]) { const [a, b] = [EDGE[i], EDGE[i + 1]], t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * t } return 9 };
  const along = (p, a, b) => { const d = V(...J[b]).sub(V(...J[a])), l = d.length(); return p.clone().sub(V(...J[a])).dot(d) / l };
  const spineW = y => { const k = [['pelvis', .92], ['spine_01', 1.02], ['spine_02', 1.13], ['spine_03', 1.24]]; for (let i = 0; i < 3; i++) if (y < k[i + 1][1]) { const t = ss(y, k[i][1], k[i + 1][1]); return [[k[i][0], 1 - t], [k[i + 1][0], t]] } return [['spine_03', 1]] };
  const weight = (p, i) => {
    const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
    if (p.z < -.085 && y > 1.06 && y < 1.4 && red(i)) { const c = p.x < 0 ? 0 : 1; let bt = 0, bd = 9; for (let k = 0; k <= 40; k++) { const d = CH[c].getPoint(k / 40).distanceTo(p); if (d < bd) { bd = d; bt = k / 40 } } const f = Math.min(3.999, Math.max(0, bt * 5 - .5)), j = f | 0, w = [['scarf' + c + j, f - j < 0 ? 1 : 1 - f + j], ['scarf' + c + (j + 1), f - j]], r = ss(bt, 0, .12); return [['spine_03', 1 - r], ...w.map(([b, q]) => [b, q * r])] }
    if (y > 1.385 && x < .2) { const h = ss(y, 1.4, 1.445), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
    if (y > 1.2 ? x > .09 : x > edge(y)) { const a = y > 1.2 ? ss(x, .095, .175) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .19, .27), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .155, .2); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ['hand' + s, a * e * h]] }
    if (y > .97) return spineW(y);
    if (y > .795) { const t = (1 - ss(y, .8, .97)) * .8, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] }
    const k = 1 - ss(y, .44, .57), f = 1 - ss(y, .1, .18), b = ss(p.z, .06, .11) * f, h = ss(y, .7, .795) * .15; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const w = weight(V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), i).filter(q => q[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((a, q) => a + q[1], 0); w.forEach(([b, q], k) => { si[i * 4 + k] = ID[b]; sw[i * 4 + k] = q / t }) }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: rampTex([185, 225, 255]), side: THREE.DoubleSide }), ink = new THREE.MeshBasicMaterial({ color: 0x14162a, side: THREE.BackSide }), line = { value: .0032 }, gain = { value: 1.35 };
  // 뽑힌 색이 어두워서 게임 조명에 맞게 밝기만 올림
  mat.onBeforeCompile = s => { s.uniforms.gain = gain; s.fragmentShader = 'uniform float gain;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = 1. - pow(1. - min(diffuseColor.rgb, 1.), vec3(gain));') };
  ink.onBeforeCompile = s => { s.uniforms.line = line; s.vertexShader = 'uniform float line;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * line;') };
  // 외곽선은 얇은 스카프 꼬리를 빼고 그림 (접히면 검은 면이 비쳐서)
  const g2 = g.clone(), tail = i => { for (let k = 0; k < 4; k++) if (sw[i * 4 + k] > .3 && bones[si[i * 4 + k]].name.startsWith('scarf')) return true; return false }, A = g.index.array, keep = []; for (let i = 0; i < A.length; i += 3) if (!tail(A[i]) && !tail(A[i + 1]) && !tail(A[i + 2])) keep.push(A[i], A[i + 1], A[i + 2]); g2.setIndex(keep);
  for (const m of [mat, ink]) { const q = new THREE.SkinnedMesh(m === ink ? g2 : g, m); q.frustumCulled = false; q.castShadow = m === mat; root.add(q); q.updateMatrixWorld(true); q.bind(skel, new THREE.Matrix4()) }
  const tris = g.index.count / 3;

  // ---------- 스카프 흔들림 ----------
  const a = V(0, 0, 0), c = V(0, 0, 0), q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const sim = chains.map(L => ({ L, pt: L.map(b => b.getWorldPosition(V(0, 0, 0))), old: L.map(b => b.getWorldPosition(V(0, 0, 0))), rest: L.map(b => b.position.clone()), rq: L.map(b => b.quaternion.clone()) }));
  let time = 0;
  function sway(dt, snap) {
    time += dt; const h = Math.min(dt, 1 / 30) * 60;
    sim.forEach(({ L, pt, old, rest, rq }, k) => { for (let i = 0; i < 5; i++) {
      const b = L[i]; b.quaternion.copy(rq[i]); b.updateMatrixWorld(true);
      b.getWorldPosition(a); c.copy(rest[i + 1]).applyMatrix4(b.matrixWorld); const len = c.distanceTo(a), p = pt[i + 1], o = old[i + 1];
      if (snap) { p.copy(c); o.copy(c) } else { const vx = (p.x - o.x) * .84, vy = (p.y - o.y) * .84, vz = (p.z - o.z) * .84; o.copy(p); p.x += vx * h + Math.sin(time * 3 + i + k * 2) * .0012 * h; p.y += vy * h - .0035 * h + Math.sin(time * 4.1 + i * .9 + k) * .0012 * h; p.z += vz * h; p.lerp(c, Math.min(1, (.14 - i * .02) * h)) }
      p.sub(a).setLength(len).add(a);
      q.setFromUnitVectors(c.sub(a).normalize(), p.clone().sub(a).normalize()); b.getWorldQuaternion(wq).premultiply(q); b.parent.getWorldQuaternion(pq); b.quaternion.copy(pq.invert().multiply(wq)); b.updateMatrixWorld(true) } });
  }


  // 동작 클립은 원래 뼈 길이 기준이라, 골반 높이만 이 몸에 맞추고 다른 위치 값은 버림
  const r0 = W.pelvis.lp, r1 = B.pelvis.position.clone();
  const fit = c => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position').map(t => { if (t.name !== 'pelvis.position') return t; const v = t.values.slice(); for (let i = 0; i < v.length; i++) { const k = 'xyz'[i % 3]; v[i] = r1[k] + (v[i] - r0[k]) * .93 } return new THREE.VectorKeyframeTrack(t.name, t.times, v) }));
  return { root, bones: B, sway, swords, tris, line, gain, mats: { mat, ink }, fit };
}

// 동작을 좌우로 뒤집은 클립: 한 손 베기를 반대 손으로도 쓰기 위함
export function mirrorClip(root, bones, clip, rest) {
  const M = new THREE.AnimationMixer(root), act = M.clipAction(clip); rest(); root.updateMatrixWorld(true);
  const L = []; bones.pelvis.traverse(b => b.isBone && !b.name.startsWith('scarf') && L.push(b)); const other = n => /_l$/.test(n) ? n.replace(/_l$/, '_r') : n.replace(/_r$/, '_l');
  const bind = {}, Q = b => b.getWorldQuaternion(new THREE.Quaternion()); L.forEach(b => bind[b.name] = Q(b)); const pp = Q(bones.pelvis.parent), inv = bones.pelvis.parent.matrixWorld.clone().invert();
  act.play(); const n = Math.ceil(clip.duration * 30), T = [], out = {}, pos = []; L.forEach(b => out[b.name] = []);
  for (let f = 0; f <= n; f++) { const t = Math.min(clip.duration - 1e-4, f / 30); M.setTime(t); root.updateMatrixWorld(true); T.push(t);
    const w = {}; L.forEach(b => { const d = Q(b).multiply(bind[b.name].clone().invert()), o = other(b.name); if (bind[o]) w[o] = new THREE.Quaternion(d.x, -d.y, -d.z, d.w).multiply(bind[o]) });
    L.forEach(b => { const pq = b === bones.pelvis ? pp : w[b.parent.name], q = (pq.clone().invert()).multiply(w[b.name]); out[b.name].push(q.x, q.y, q.z, q.w) });
    const p = bones.pelvis.getWorldPosition(new THREE.Vector3()); p.x *= -1; p.applyMatrix4(inv); pos.push(p.x, p.y, p.z) }
  M.stopAllAction(); M.uncacheRoot(root); rest();
  return new THREE.AnimationClip(clip.name + '_M', clip.duration, [...L.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', T, out[b.name])), new THREE.VectorKeyframeTrack('pelvis.position', T, pos)]);
}
