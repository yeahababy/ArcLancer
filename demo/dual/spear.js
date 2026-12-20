// 창술사 3D 모델 설정: 몸(spear-body.js) + 롱코트·흉갑·견갑 + 시그니처 창
import * as THREE from 'three';
import { V, buildBody, spineW } from './model.js';
import { build, glow, edge } from './weapon-spear.js';
const ss = THREE.MathUtils.smoothstep, H = [.96, 1.07, 1.18, 1.3];

const J = { pelvis: [0, .95, 0], spine_01: [0, 1.04, 0], spine_02: [0, 1.14, 0], spine_03: [0, 1.25, -.01], neck_01: [0, 1.44, -.04], Head: [0, 1.5, -.03] };
const JL = { clavicle: [.03, 1.39, -.03], upperarm: [.13, 1.365, -.045], lowerarm: [.232, 1.18, -.047], hand: [.342, .99, -.035], thigh: [.085, .9, -.005], calf: [.078, .54, -.02], foot: [.09, .16, -.055], ball: [.1, .03, .04], ball_leaf: [.1, .03, .1] };

const lance = B => { const { g: m, sway } = build(), g = new THREE.Group(); m.scale.setScalar(.098); m.position.y = .196; g.add(m); m.scale.x = m.scale.z = .115;
  const q = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.725, 1.385, -.035), hb = B.hand_r; hb.updateWorldMatrix(true, false); q.premultiply(hb.matrixWorld.clone().invert()); q.decompose(g.position, g.quaternion, g.scale); hb.add(g);
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.y = 1.13; base.position.y = .62; g.add(tip, base); return [{ g, tip, base, sway }] };

const EDGE = [[1.3, .13], [1.24, .135], [1.15, .15], [1.1, .175], [1.034, .205], [.996, .24], [.9, .28], [.8, .3]];
const edgeX = y => { if (y >= 1.3) return .13; for (let i = 0; i < EDGE.length - 1; i++) if (y >= EDGE[i + 1][0]) { const a = EDGE[i], b = EDGE[i + 1]; return a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]) } return 9 };
const hips = (p, max = .8) => { const t = (1 - ss(p.y, .86, 1.04)) * max, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };
const weight = ({ along, fing, chainW }) => p => {
  const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
  if (y > 1.2 && p.z < -.14 && !(y > 1.52 && p.z > -.152 && x < .1)) return chainW(p, 0, 'Head');
  if (y > 1.425 && x < .25) { const h = ss(y, 1.44, 1.49), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
  if (y > 1.27 ? x > .085 : x > edgeX(y)) { const a = y > 1.27 ? ss(x, .085, .165) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .17, .25), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .19, .235); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
  if (y > 1.04) return spineW(y, H);
  if (y > .86) return hips(p);
  const k = 1 - ss(y, .48, .61), f = 1 - ss(y, .13, .21), b = ss(p.z, .0, .05) * f, h = ss(y, .74, .86) * .2; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };

// 격자 면: f(u, v) → 위치, c(u, v) → 색
const sheet = (nu, nv, f, c) => { const P = [], C = [], I = [], k = new THREE.Color(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); k.set(c(i / nu, j / nv)); C.push(k.r, k.g, k.b); if (i < nu && j < nv) { const a = j * (nu + 1) + i; I.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g };
// 코트 단면: 높이 → [좌우, 앞, 뒤] 반지름
const COAT = [[1.11, .128, .112, .112], [1.04, .188, .135, .135], [.865, .25, .168, .2], [.6, .285, .2, .265], [.34, .31, .22, .31]];
const ring = y => { let i = 0; while (i < COAT.length - 2 && y < COAT[i + 1][0]) i++; const a = COAT[i], b = COAT[i + 1], t = (a[0] - y) / (a[0] - b[0]); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t) };
const extra = ({ wear, chainW, ramp }) => {
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
  const navy = 0x3b466f, trim = 0xc9d2e6, teal = 0x3fb6c2, steel = 0xd3daea, dark = 0x5c6788;
  // 롱코트 자락 좌우 한 장씩: 앞은 열리고 뒤는 가운데가 트임
  for (const s of [1, -1]) { const G = sheet(16, 18, (u, v) => { const y = 1.11 - v * .77, r = ring(y), a0 = .62 + v * .22, a = a0 + (Math.PI - .02 - Math.max(0, v - .4) * .12 - a0) * u, c = Math.cos(a); return [s * Math.sin(a) * r[0], y - Math.sin(u * Math.PI) * .03 * v, c * (c > 0 ? r[1] : r[2])] }, (u, v) => v > .97 || u < .04 ? trim : v > .9 ? teal : navy);
    if (s < 0) { const I = G.index.array; for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; G.computeVertexNormals() }
    wear(G, toon, p => { const back = ss(-p.z, .0, .16) * ss(1 - p.y, -.02, .12), side = s > 0 ? 1 : 2, w = hips(p, .85).map(([b, q]) => [b, q * (1 - back)]); return [...w, ...chainW(p, side, 'pelvis').map(([b, q]) => [b, q * back])].reduce((a, [b, q]) => { const e = a.find(k => k[0] === b); e ? e[1] += q : a.push([b, q]); return a }, []) }) }
  // 흉갑
  wear(sheet(14, 8, (u, v) => { const a = (u - .5) * 2.3, y = 1.345 - Math.abs(u - .5) * .06 - v * (.215 - Math.abs(u - .5) * .12), bulge = .128 + .022 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2 + .2) - .012 * v; return [Math.sin(a) * .142, y, Math.cos(a) * bulge] }, (u, v) => Math.abs(u - .5) < .05 && v > .25 && v < .62 ? teal : v < .1 || v > .9 || u < .06 || u > .94 ? dark : steel), toon, p => spineW(p.y, H));
  // 오른쪽 어깨 견갑 두 겹
  for (const k of [0, 1]) wear(sheet(10, 5, (u, v) => { const a = (u - .5) * 2.9, e = 1.35 - v * 1.25, r = .085 - k * .004, n = V(-Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); return [-.135 - k * .035 + n.x * r, 1.365 - k * .045 + n.y * r, -.045 + n.z * r] }, (u, v) => v > .8 ? teal : steel), toon, () => [['upperarm_r', .6], ['clavicle_r', .4]]);
};
const tail = s => ({ parent: 'pelvis', pts: [[s * .12, 1.02, -.12], [s * .13, .86, -.17], [s * .14, .69, -.215], [s * .145, .52, -.255], [s * .15, .34, -.29]], hang: i => [s * .06, -1, -.22] });
export const buildSpear = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons: lance, weight, extra,
  chains: [{ parent: 'Head', pts: [[.06, 1.73, -.14], [.11, 1.61, -.2], [.16, 1.48, -.215], [.21, 1.36, -.21], [.25, 1.24, -.2]], hang: i => [i < 2 ? .25 : .12, -1, -.22] }, tail(1), tail(-1)] });
  glow.color.set(0x5ff2fb); edge.emissiveIntensity = .5;
  // 힘 모으기(weapon_charge 02): 코어가 하얗게 달아오르고 창날 둘레와 자루를 따라 번개가 튐
  const N = 54, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xd8fdff }), N), O = new THREE.Object3D(), g = D.swords[0].g, hot = new THREE.Color(0xffffff), cool = new THREE.Color(0x5ff2fb); arc.frustumCulled = false; arc.count = 0; g.add(arc); let wait = 0;
  const bolts = k => { let n = 0; const seg = (a, b, w) => { O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) }, rnd = r => (Math.random() - .5) * r;
    for (let j = 0; j < 9; j++) { const shaft = j > 5, d = Math.random() * 6.28, y = shaft ? -.55 + Math.random() * .9 : .58 + Math.random() * .4; let p = V(Math.cos(d) * .05, y, Math.sin(d) * .05); for (let i = 0; i < 6; i++) { const q = p.clone().add(shaft ? V(rnd(.07), .05, rnd(.07)) : V(Math.cos(d) * .07 * k + rnd(.06), rnd(.12), Math.sin(d) * .07 * k + rnd(.06))); seg(p, q, .02 - i * .0022); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  D.power = (k, dt) => { glow.color.lerpColors(cool, hot, k); edge.emissiveIntensity = .5 + k * 1.2; wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.5 + k) } }; return D };
