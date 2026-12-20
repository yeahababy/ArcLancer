// 창술사 3D 모델 설정: 몸(spear-body.js, 12/20 새 옷: 크롭탑·열린 재킷·청반바지, 그림 그대로) + 시그니처 창
// (예전 세일러복 판은 롱코트·흉갑·견갑을 코드로 덧입혔음 → git 기록)
import * as THREE from 'three';
import { V, buildBody, spineW } from './model.js';
import { build, glow, edge } from './weapon-spear.js';
const ss = THREE.MathUtils.smoothstep, H = [.875, .985, 1.095, 1.215];

// 몸에서 잰 관절 위치 (키 1.72m, 왼쪽 기준·오른쪽은 좌우 대칭)
const J = { pelvis: [0, .865, 0], spine_01: [0, .955, 0], spine_02: [0, 1.055, 0], spine_03: [0, 1.165, -.01], neck_01: [0, 1.355, -.025], Head: [0, 1.415, -.02] };
const JL = { clavicle: [.03, 1.305, -.03], upperarm: [.135, 1.285, -.04], lowerarm: [.235, 1.1, -.035], hand: [.342, .915, -.015], thigh: [.09, .82, 0], calf: [.105, .49, -.025], foot: [.115, .12, -.04], ball: [.125, .03, .06], ball_leaf: [.125, .03, .12] };

// 싸울 때는 흰 손잡이 가운데를 잡고(찌르는 거리 확보), 서 있을 때는 그림(weapon_carry 02)처럼 매듭 바로 아래 검은 자루를 잡음:
// 창 전체(sl)를 자루 방향으로 GRIP m만큼 내려 손이 창끝 쪽으로 올라간 것처럼 보이게 함. slide(0~1)
const GRIP = .32;
const lance = B => { const { g: m, sway } = build(), g = new THREE.Group(), sl = new THREE.Group(); m.scale.setScalar(.098); m.position.y = .196; sl.add(m); g.add(sl); m.scale.x = m.scale.z = .115;
  const q = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.725, 1.385, -.035), hb = B.hand_r; hb.updateWorldMatrix(true, false); q.premultiply(hb.matrixWorld.clone().invert()); q.decompose(g.position, g.quaternion, g.scale); hb.add(g);
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.y = 1.13; base.position.y = .62; sl.add(tip, base); return [{ g, tip, base, sway, slide: k => sl.position.y = -GRIP * k }] };

// 몸통(재킷 앞판)과 소매를 가르는 경계 (높이별 x). 재킷이 어깨 아래로 내려가 있어서 어깨 쪽 재킷은 팔을 따라감
const EDGE = [[1.2, .17], [1.1, .2], [1, .205], [.95, .215], [.9, .25], [.8, .26], [.7, .27]];
const edgeX = y => { if (y >= 1.2) return .17; for (let i = 0; i < EDGE.length - 1; i++) if (y >= EDGE[i + 1][0]) { const a = EDGE[i], b = EDGE[i + 1]; return a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]) } return 9 };
const hips = (p, max = .8) => { const t = (1 - ss(p.y, .775, .955)) * max, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };
// 포니테일: 뒤통수보다 뒤에 있는 머리 (아래쪽은 재킷 후드와 겹치지 않게 왼쪽으로 비켜난 부분만)
const tailHair = p => p.y > 1.0 && (p.y > 1.34 ? p.z < -.155 : p.z < -.19 || (p.x > .17 && p.z < -.15));
const weight = ({ along, fing, chainW }) => p => {
  const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
  if (tailHair(p)) return chainW(p, 0, 'Head');
  if (y > 1.34 && x < .25) { const h = ss(y, 1.355, 1.405), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
  if (y > 1.2 ? x > .1 : x > edgeX(y)) { const a = y > 1.2 ? ss(x, .1, .19) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .17, .25), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .19, .235); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
  if (y > .955) return spineW(y, H);
  if (y > .775) return hips(p);
  const k = 1 - ss(y, .44, .56), f = 1 - ss(y, .13, .2), b = ss(p.z, .02, .07) * f, h = ss(y, .675, .775) * .2; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };

export const buildSpear = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons: lance, weight,
  // 포니테일: 곱창밴드에서 왼쪽 뒤로 늘어짐
  chains: [{ parent: 'Head', pts: [[.02, 1.68, -.16], [.08, 1.53, -.2], [.15, 1.39, -.23], [.22, 1.26, -.27], [.25, 1.08, -.27]], hang: i => [i < 2 ? .3 : .15, -1, -.2] }] });
  glow.color.set(0x5ff2fb); edge.emissiveIntensity = .5;
  // 힘 모으기(weapon_charge 02): 코어가 하얗게 달아오르고 창날 둘레와 자루를 따라 번개가 튐
  const N = 54, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xd8fdff }), N), O = new THREE.Object3D(), g = D.swords[0].g, hot = new THREE.Color(0xffffff), cool = new THREE.Color(0x5ff2fb); arc.frustumCulled = false; arc.count = 0; g.add(arc); let wait = 0;
  const bolts = k => { let n = 0; const seg = (a, b, w) => { O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) }, rnd = r => (Math.random() - .5) * r;
    for (let j = 0; j < 9; j++) { const shaft = j > 5, d = Math.random() * 6.28, y = shaft ? -.55 + Math.random() * .9 : .58 + Math.random() * .4; let p = V(Math.cos(d) * .05, y, Math.sin(d) * .05); for (let i = 0; i < 6; i++) { const q = p.clone().add(shaft ? V(rnd(.07), .05, rnd(.07)) : V(Math.cos(d) * .07 * k + rnd(.06), rnd(.12), Math.sin(d) * .07 * k + rnd(.06))); seg(p, q, .02 - i * .0022); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  D.power = (k, dt) => { glow.color.lerpColors(cool, hot, k); edge.emissiveIntensity = .5 + k * 1.2; wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.5 + k) } }; return D };
