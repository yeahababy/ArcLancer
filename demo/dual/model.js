// 새 직업 3D 모델: 그림에서 뽑은 몸을 게임 뼈대(hero_f)에 맞춰 붙이는 공용 틀 + 듀얼블레이드 설정 (창술사는 spear.js)
// 좌표는 미터 단위 (+z 앞, +x 캐릭터의 왼쪽), 몸은 팔을 내린 A자 자세
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildBlade, charge } from './weapon-dual.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep;

export async function loadB64(mod) {
  const { default: b64 } = await import(mod);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, '');
}
export const rampTex = a => { const t = new THREE.DataTexture(new Uint8Array(a), a.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t };


const raw = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);

const AIM = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' };

export async function buildBody(gltf, data, cfg) {
  const J = { ...cfg.J }; for (const n in cfg.JL) for (const s of [1, -1]) J[n + (s > 0 ? '_l' : '_r')] = [cfg.JL[n][0] * s, cfg.JL[n][1], cfg.JL[n][2]];
  const root = gltf.scene; root.updateMatrixWorld(true);
  let body; const B = {};
  root.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isSkinnedMesh && o.name.startsWith('Superhero')) body = o });
  const bones = [...body.skeleton.bones]; root.traverse(o => { if (o.isMesh) o.visible = false });
  const ramp = rampTex([150, 205, 255]);
  // 무기는 뼈대를 돌리기 전 T자 자세의 손 좌표로 붙임
  const swords = cfg.weapons(B, ramp);

  // ---------- 뼈대를 몸에 맞춤: 길이는 몸대로, 방향은 A자 자세로 돌려 붙임 ----------
  const W = {}; root.traverse(o => { if (o.isBone) W[o.name] = { p: o.getWorldPosition(V(0, 0, 0)), q: o.getWorldQuaternion(new THREE.Quaternion()), lq: o.quaternion.clone(), lp: o.position.clone() } });
  const T = {}, I = new THREE.Quaternion();
  (function walk(b) {
    if (b.isBone) { const n = b.name, par = T[b.parent.name], m = n.match(/^(.*)_([lr])$/), t = J[n] && V(...J[n]); let d = par ? par.d : I;
      if (m && AIM[m[1]]) { const c = AIM[m[1]] + '_' + m[2]; d = new THREE.Quaternion().setFromUnitVectors(W[c].p.clone().sub(W[n].p).normalize(), V(...J[c]).sub(t).normalize()) } else if (m && m[1] === 'foot') d = I;
      const p = t || (par ? W[n].p.clone().sub(W[b.parent.name].p).multiplyScalar(.85).applyQuaternion(par.d).add(par.p) : W[n].p.clone());
      T[n] = { p, d }; const q = d.clone().multiply(W[n].q); b.updateWorldMatrix(true, false); const pm = b.parent.matrixWorld; b.position.copy(p).applyMatrix4(pm.clone().invert()); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true) }
    b.children.slice().forEach(walk) })(root);

  // 흔들리는 부분(스카프·머리·코트 자락)에 뼈를 이어 붙임. 이름은 모두 scarf+번호
  const CH = cfg.chains.map(c => new THREE.CatmullRomCurve3(c.pts.map(p => V(...p))));
  const chains = CH.map((c, k) => { const L = []; let par = B[cfg.chains[k].parent]; for (let i = 0; i < 6; i++) { const b = new THREE.Bone(); b.name = 'scarf' + k + i; par.add(b); b.position.copy(par.worldToLocal(c.getPoint(i / 5))); if (!i) b.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert()); b.updateMatrixWorld(true); B[b.name] = b; L.push(b); if (i < 5) bones.push(b); par = b } return L });
  const skel = new THREE.Skeleton(bones), ID = {}; bones.forEach((b, i) => ID[b.name] = i);

  // ---------- 몸 ----------
  const g = new THREE.BufferGeometry(), pos = raw(data.pos, Float32Array), uv = raw(data.uv, Float32Array), n = pos.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(raw(data.nrm, Float32Array), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(raw(data.idx, Uint32Array), 1));
  const tex = await new THREE.TextureLoader().loadAsync(data.tex); tex.flipY = data.flipY; tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  const cv = document.createElement('canvas'), S = cv.width = cv.height = 1024, cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.image, 0, 0, S, S); const px = cx.getImageData(0, 0, S, S).data;
  const color = i => { const u = ((uv[i * 2] % 1) + 1) % 1, v = ((uv[i * 2 + 1] % 1) + 1) % 1, o = (Math.min(S - 1, (data.flipY ? 1 - v : v) * S | 0) * S + Math.min(S - 1, u * S | 0)) * 4; return [px[o], px[o + 1], px[o + 2]] };
  const along = (p, a, b) => { const d = V(...J[b]).sub(V(...J[a])), l = d.length(); return p.clone().sub(V(...J[a])).dot(d) / l };
  // 손가락 마디: 손등을 지나면 가운뎃손가락 뼈를 따라 접힘
  const fing = (p, s) => { const o = T['hand' + s].p, k1 = T['middle_01' + s].p, d = k1.clone().sub(o), l = d.length(), u = p.clone().sub(o).dot(d) / l, l2 = T['middle_02' + s].p.distanceTo(o), a = ss(u, l - .012, l + .012), b = ss(u, l2 - .01, l2 + .012); return [['hand' + s, 1 - a], ['middle_01' + s, a * (1 - b)], ['middle_02' + s, a * b]] };
  // 흔들리는 뼈 k번에 붙이는 비율 (r = 시작 부분 섞임)
  const chainW = (p, k, root) => { let bt = 0, bd = 9; for (let i = 0; i <= 40; i++) { const d = CH[k].getPoint(i / 40).distanceTo(p); if (d < bd) { bd = d; bt = i / 40 } } const f = Math.min(3.999, Math.max(0, bt * 5 - .5)), j = f | 0, r = ss(bt, 0, .12); return [[root, 1 - r], ['scarf' + k + j, (1 - f + j) * r], ['scarf' + k + (j + 1), (f - j) * r]] };
  const weight = cfg.weight({ along, fing, chainW, color });
  const skinAttr = (geo, fn) => { const P = geo.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const w = fn(V(P.getX(i), P.getY(i), P.getZ(i)), i).filter(q => q[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((a, q) => a + q[1], 0); w.forEach(([b, q], k) => { si[i * 4 + k] = ID[b]; sw[i * 4 + k] = q / t }) }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return [si, sw] };
  const [si, sw] = skinAttr(g, weight);
  // patch = { near(p), stain(rgb) }: 손이 코트에 닿은 채 만들어진 모델은 그 자리에 장갑색이 칠해져 있어서, 손이 떠나면 얼룩이 드러남
  // → near 안의 몸 삼각형 중 얼룩색 점이 하나라도 있으면, 그 자리 텍스처를 주변 옷 색(near 안의 얼룩 아닌 점들의 평균)으로 칠함
  //   near 안 삼각형은 외곽선도 뺌 (손이 붙어 있던 자리라 메시에 틈이 많아 검은 외곽선 껍질이 금처럼 비쳐서)
  const noInk = new Set();
  if (cfg.patch) { const P = V(0, 0, 0), arm = i => { for (let k = 0; k < 4; k++) if (/arm|hand|index|middle|ring|pinky|thumb/.test(bones[si[i * 4 + k]].name) && sw[i * 4 + k] > .5) return true; return false };
    const near = new Uint8Array(n), bad = new Uint8Array(n), sum = [0, 0, 0]; let cnt = 0;
    for (let i = 0; i < n; i++) { P.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (!cfg.patch.near(P) || arm(i)) continue; near[i] = 1; const c = color(i); if (cfg.patch.stain(c)) bad[i] = 1; else { sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; cnt++ } }
    const W = tex.image.width, Hh = tex.image.height, c2 = document.createElement('canvas'); c2.width = W; c2.height = Hh; const x2 = c2.getContext('2d'); x2.drawImage(tex.image, 0, 0);
    const fill = cfg.patch.fill || `rgb(${sum.map(v => v / Math.max(1, cnt) | 0)})`; x2.fillStyle = x2.strokeStyle = fill; x2.lineWidth = 2; x2.lineJoin = 'round';
    const A = g.index.array, tx = i => { const u = ((uv[i * 2] % 1) + 1) % 1, v = ((uv[i * 2 + 1] % 1) + 1) % 1; return [u * W, (data.flipY ? 1 - v : v) * Hh] };
    for (let i = 0; i < A.length; i += 3) { const t = [A[i], A[i + 1], A[i + 2]]; if (!t.every(v => near[v])) continue; noInk.add(i); if (!t.some(v => bad[v])) continue; x2.beginPath(); t.map(tx).forEach(([a, b], k) => k ? x2.lineTo(a, b) : x2.moveTo(a, b)); x2.closePath(); x2.fill(); x2.stroke() }
    tex.image = c2; tex.needsUpdate = true }
  // tear = 높이(m): 그 아래에서 팔에 붙은 점과 몸에 붙은 점이 섞인 삼각형을 떼어 냄 (소매 끝이 코트에 붙어 만들어진 모델은 팔을 들면 그 다리가 길게 늘어나서)
  // 지우면 구멍이 나므로, 소수 쪽 꼭짓점을 복제해 다수 쪽 점의 무게를 줌 → 코트 삼각형은 코트에, 소매 삼각형은 팔에 그대로 붙어 감
  if (cfg.tear) { const isArm = i => { let s = 0; for (let k = 0; k < 4; k++) if (/arm|hand|index|middle|ring|pinky|thumb/.test(bones[si[i * 4 + k]].name)) s += sw[i * 4 + k]; return s > .5 }, A = g.index.array, at = g.attributes, n0 = at.position.count, add = [], dup = new Map(), out = new Uint32Array(A);
    for (let i = 0; i < A.length; i += 3) { const t = [A[i], A[i + 1], A[i + 2]], f = t.map(isArm); if ((f[0] === f[1] && f[1] === f[2]) || Math.max(...t.map(v => pos[v * 3 + 1])) >= cfg.tear) continue;
      const maj = f.filter(Boolean).length >= 2, donor = t[f.indexOf(maj)];
      for (let k = 0; k < 3; k++) if (f[k] !== maj) { const key = t[k] + '_' + donor; let nv = dup.get(key); if (nv === undefined) { nv = n0 + add.length; add.push([t[k], donor]); dup.set(key, nv) } out[i + k] = nv } }
    for (const [name, a] of Object.entries(at)) { const z = a.itemSize, arr = new a.array.constructor((n0 + add.length) * z); arr.set(a.array); add.forEach(([v, dn], j) => { const src = /^skin/.test(name) ? dn : v; for (let c = 0; c < z; c++) arr[(n0 + j) * z + c] = a.array[src * z + c] }); g.setAttribute(name, new THREE.BufferAttribute(arr, z, a.normalized)) }
    g.setIndex(new THREE.BufferAttribute(out, 1)) }
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: rampTex([185, 225, 255]), side: THREE.DoubleSide }), ink = new THREE.MeshBasicMaterial({ color: 0x14162a, side: THREE.BackSide }), line = { value: .0032 }, gain = { value: 1.35 };
  // 뽑힌 색이 어두워서 게임 조명에 맞게 밝기만 올림
  mat.onBeforeCompile = s => { s.uniforms.gain = gain; s.fragmentShader = 'uniform float gain;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = 1. - pow(1. - min(diffuseColor.rgb, 1.), vec3(gain));') };
  ink.onBeforeCompile = s => { s.uniforms.line = line; s.vertexShader = 'uniform float line;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * line;') };
  // 외곽선은 얇은 스카프 꼬리를 빼고 그림 (접히면 검은 면이 비쳐서)
  const g2 = g.clone(), tail = i => { for (let k = 0; k < 4; k++) if (sw[i * 4 + k] > .3 && bones[si[i * 4 + k]].name.startsWith('scarf')) return true; return false }, A = g.index.array, keep = []; for (let i = 0; i < A.length; i += 3) if (!noInk.has(i) && !tail(A[i]) && !tail(A[i + 1]) && !tail(A[i + 2])) keep.push(A[i], A[i + 1], A[i + 2]); g2.setIndex(keep);
  for (const m of [mat, ink]) { const q = new THREE.SkinnedMesh(m === ink ? g2 : g, m); q.frustumCulled = false; q.castShadow = m === mat; root.add(q); q.updateMatrixWorld(true); q.bind(skel, new THREE.Matrix4()) }
  // 몸 위에 덧입히는 부분 (코트·갑옷)
  const wear = (geo, m, fn, outline = true) => { skinAttr(geo, fn); for (const q of outline ? [m, ink] : [m]) { const k = new THREE.SkinnedMesh(geo, q); k.frustumCulled = false; k.castShadow = q === m; root.add(k); k.updateMatrixWorld(true); k.bind(skel, new THREE.Matrix4()) } };
  cfg.extra?.({ wear, chainW, ramp });
  const tris = g.index.count / 3;

  // ---------- 스카프 흔들림 ----------
  const a = V(0, 0, 0), c = V(0, 0, 0), q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const sim = chains.map(L => ({ L, pt: L.map(b => b.getWorldPosition(V(0, 0, 0))), old: L.map(b => b.getWorldPosition(V(0, 0, 0))), rest: L.map(b => b.position.clone()), rq: L.map(b => b.quaternion.clone()) }));
  let time = 0;
  // wind 0 = 서 있음(등 뒤로 늘어져 거의 멈춤), 1 = 달리거나 벨 때(휘날림)
  let wind = 0; const hang = V(0, 0, 0);
  function sway(dt, snap, move = 0) {
    wind += (move - wind) * Math.min(1, dt * (move > wind ? 12 : 3.5)); const still = 1 - wind, keep = .62 + .22 * wind, air = .0012 * wind * wind;
    time += dt; const h = Math.min(dt, 1 / 30) * 60;
    sim.forEach(({ L, pt, old, rest, rq }, k) => { for (let i = 0; i < 5; i++) {
      const b = L[i]; b.quaternion.copy(rq[i]); b.updateMatrixWorld(true);
      b.getWorldPosition(a); c.copy(rest[i + 1]).applyMatrix4(b.matrixWorld); const len = c.distanceTo(a); hang.set(...cfg.chains[k].hang(i)).transformDirection(root.matrixWorld).multiplyScalar(len).add(a); c.lerp(hang, still * .95).sub(a).setLength(len).add(a); const p = pt[i + 1], o = old[i + 1];
      if (snap) { p.copy(c); o.copy(c) } else { const vx = (p.x - o.x) * keep, vy = (p.y - o.y) * keep, vz = (p.z - o.z) * keep; o.copy(p); p.x += vx * h + Math.sin(time * 3 + i + k * 2) * air * h; p.y += vy * h - .0035 * wind * h + Math.sin(time * 4.1 + i * .9 + k) * air * h; p.z += vz * h; p.lerp(c, Math.min(1, (.14 - i * .02) * h)) }
      p.sub(a).setLength(len).add(a);
      c.copy(rest[i + 1]).applyMatrix4(b.matrixWorld); q.setFromUnitVectors(c.sub(a).normalize(), p.clone().sub(a).normalize()); b.getWorldQuaternion(wq).premultiply(q); b.parent.getWorldQuaternion(pq); b.quaternion.copy(pq.invert().multiply(wq)); b.updateMatrixWorld(true) } });
  }


  // 동작 클립은 원래 뼈 길이 기준이라, 골반 높이만 이 몸에 맞추고 다른 위치 값은 버림
  const r0 = W.pelvis.lp, r1 = B.pelvis.position.clone();
  const fit = c => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position').map(t => { if (t.name !== 'pelvis.position') return t; const v = t.values.slice(); for (let i = 0; i < v.length; i++) { const k = 'xyz'[i % 3]; v[i] = r1[k] + (v[i] - r0[k]) * .93 } return new THREE.VectorKeyframeTrack(t.name, t.times, v) }));
  return { root, bones: B, sway, swords, tris, line, gain, mats: { mat, ink }, fit };
}

// ================= 듀얼블레이드 =================
// 몸에서 잰 관절 위치 (왼쪽 기준, 오른쪽은 좌우 대칭)
const J = { pelvis: [0, .865, .02], spine_01: [0, .97, .03], spine_02: [0, 1.07, .03], spine_03: [0, 1.18, .02], neck_01: [0, 1.365, -.01], Head: [0, 1.43, 0] };
const JL = { clavicle: [.03, 1.33, .01], upperarm: [.145, 1.32, -.01], lowerarm: [.215, 1.1, -.012], hand: [.277, .93, .003], thigh: [.1, .87, .025], calf: [.125, .5, .02], foot: [.18, .12, -.015], ball: [.188, .03, .1], ball_leaf: [.19, .03, .17] };
// 시그니처 쌍검 (weapon-dual.js). 오른손은 바로, 왼손은 거꾸로 쥠
const dualSwords = B => ['r', 'l'].map(sd => {
  const s = sd === 'l' ? 1 : -1, { g, sway, power } = buildBlade(-s), hb = B['hand_' + sd]; hb.updateWorldMatrix(true, false);
  const m = new THREE.Matrix4().makeRotationX(Math.PI / 2 * -s).setPosition(s * .725, 1.385, -.035).premultiply(hb.matrixWorld.clone().invert()); m.decompose(g.position, g.quaternion, g.scale); hb.add(g);
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.y = .9; base.position.y = .22; g.add(tip, base); return { g, tip, base, sway, power } });
export const spineW = (y, h = [.92, 1.02, 1.13, 1.24]) => { const k = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((n, i) => [n, h[i]]); for (let i = 0; i < 3; i++) if (y < k[i + 1][1]) { const t = ss(y, k[i][1], k[i + 1][1]); return [[k[i][0], 1 - t], [k[i + 1][0], t]] } return [['spine_03', 1]] };
// 몸통과 팔을 가르는 경계 (높이별 x)
const EDGE = [[1.3, .135], [1.08, .145], [1, .19], [.92, .222], [.8, .24], [.7, .25]], edge = y => { if (y >= 1.3) return .135; for (let i = 0; i < 5; i++) if (y >= EDGE[i + 1][0]) { const [a, b] = [EDGE[i], EDGE[i + 1]], t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * t } return 9 };
const dualWeight = ({ along, fing, chainW, color }) => { const red = i => { const c = color(i); return c[0] > 70 && c[0] > c[1] * 2.2 }; return (p, i) => {
    const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
    if (y > 1.05 && y < 1.4 && (p.z < -.095 || x > .285 || (p.z < -.065 && red(i)))) return chainW(p, p.x < 0 ? 0 : 1, 'spine_03');
    if (y > 1.385 && x < .2) { const h = ss(y, 1.4, 1.445), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
    if (y > 1.2 ? x > .09 : x > edge(y)) { const a = y > 1.2 ? ss(x, .095, .175) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .19, .27), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .155, .2); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
    if (y > .97) return spineW(y);
    if (y > .795) { const t = (1 - ss(y, .8, .97)) * .8, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] }
    const k = 1 - ss(y, .44, .57), f = 1 - ss(y, .1, .18), b = ss(p.z, .06, .11) * f, h = ss(y, .7, .795) * .15; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] }; };
const tail = s => ({ parent: 'spine_03', pts: [[s * .07, 1.37, -.075], [s * .15, 1.3, -.11], [s * .23, 1.24, -.16], [s * .32, 1.2, -.21], [s * .37, 1.12, -.26]], hang: i => [-s * [.25, .3, .2, .05, 0][i], -1, i < 2 ? -.45 : -.1] });
export const buildDual = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons: dualSwords, chains: [tail(-1), tail(1)], weight: dualWeight });
  // 힘 모으기(weapon_charge 02): 코어가 하얗게, 칼날 테두리가 밝아지고 붉은 번개
  D.power = (k, dt) => { charge(k); D.swords.forEach(w => w.power(k, dt)) }; return D };
