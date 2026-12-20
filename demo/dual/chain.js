// 체인서 3D 모델 설정: 몸(chain-body.js) + 시그니처 사슬낫(weapon-chain.js)
// 오른손은 낫 자루, 왼손은 사슬을 쥠. 낫 끝 고리 → 왼손 → 추까지 사슬은 줄 흔들림(무게 있는 점 + 거리 제약)으로 매 프레임 계산
import * as THREE from 'three';
import { V, buildBody, spineW } from './model.js';
import { buildSickle, buildWeight, linkGeo, M } from './weapon-chain.js';
const ss = THREE.MathUtils.smoothstep, H = [.87, .96, 1.06, 1.17];

// 몸에서 잰 관절 위치 (키 1.7m, 왼쪽 기준·오른쪽은 좌우 대칭)
const J = { pelvis: [0, .87, .01], spine_01: [0, .96, .015], spine_02: [0, 1.06, .02], spine_03: [0, 1.17, .01], neck_01: [0, 1.345, -.01], Head: [0, 1.405, -.01] };
const JL = { clavicle: [.03, 1.31, -.01], upperarm: [.14, 1.29, -.03], lowerarm: [.225, 1.075, -.045], hand: [.3, .86, -.02], thigh: [.1, .82, .01], calf: [.14, .47, -.01], foot: [.18, .11, -.03], ball: [.19, .03, .08], ball_leaf: [.19, .03, .14] };

// 오른손: 낫 자루 (T자 자세의 손 좌표에 붙임). 왼손 쪽 '무기'는 추: 손에 붙이지 않고 몸 기준으로 떠 있음
// 동작 굽기(motions.js)는 g의 y축을 L[3],L[4] 방향으로 돌리므로, 왼손은 g를 손끝 방향으로 둬서 L[3],L[4] = 손끝이 향하는 방향이 되게 함
let sickle, weight, wg; export let ROLL = -Math.PI / 2;
const weapons = B => { sickle = buildSickle(); const hb = B.hand_r; hb.updateWorldMatrix(true, false);
  new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.725, 1.385, -.035).premultiply(hb.matrixWorld.clone().invert()).decompose(sickle.g.position, sickle.g.quaternion, sickle.g.scale); hb.add(sickle.g);
  // 자루를 축으로 돌려 납작한 앞면(코어)이 앞을 보고 갈고리가 바깥(오른쪽)으로 향하게
  sickle.g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ROLL));
  const hl = B.hand_l; hl.updateWorldMatrix(true, false); const fing = V(1, 0, 0).applyQuaternion(hl.getWorldQuaternion(new THREE.Quaternion()).invert()), g = new THREE.Object3D(); g.quaternion.setFromUnitVectors(V(0, 1, 0), fing);
  wg = buildWeight(); weight = { g, tip: new THREE.Object3D(), base: new THREE.Object3D() }; wg.add(weight.tip); weight.tip.position.y = -.22;
  return [{ g: sickle.g, tip: sickle.tip, base: sickle.base }, weight] };

// 몸통(재킷 앞판·치마)과 소매를 가르는 경계 (높이별 x)
const EDGE = [[1.2, .14], [1.1, .145], [1, .135], [.95, .16], [.9, .185], [.8, .235], [.7, .25]];
const edgeX = y => { if (y >= 1.2) return .14; for (let i = 0; i < EDGE.length - 1; i++) if (y >= EDGE[i + 1][0]) { const a = EDGE[i], b = EDGE[i + 1]; return a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]) } return 9 };
// 트윈테일: 리본 아래로 어깨 뒤에 늘어진 머리 (끝은 하늘색). 재킷과 색이 비슷해서 자리로 가름
const tailHair = (p, c) => { const ax = Math.abs(p.x), y = p.y, z = p.z, cyan = c[2] > c[0] + 35 && c[1] > c[0] + 15, skin = c[0] > 190 && c[1] > 150, white = c[0] > 185 && c[1] > 185 && c[2] > 185;
  if (y < .95 || y > 1.62 || ax < .1) return false; if (y > 1.36) return ax > (y > 1.47 ? .15 : .19); if (z > -.03) return false;
  return (cyan && ax > .15) || (y > 1.12 && ax > .31) || (!skin && !white && z < -.08 && ax > .2 && y > 1.12) };
// 등 뒤로 젖혀진 재킷 후드: 머리가 아니라 등에 붙음
const hood = p => p.y > 1.2 && p.y < 1.52 && Math.abs(p.x) < .22 && p.z < -.14 - Math.max(0, p.y - 1.38) * .5;
// 주름치마: 다리를 들어도 반쯤만 따라가게
const hips = p => { const t = (1 - ss(p.y, .74, .955)) * .55, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };
const weight_ = ({ along, fing, chainW, color }) => (p, i) => {
  const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
  if (tailHair(p, color(i))) return chainW(p, p.x < 0 ? 0 : 1, 'Head');
  if (hood(p)) { const n = ss(p.y, 1.3, 1.48) * .3; return [['spine_03', 1 - n], ['neck_01', n]] }
  if (y > 1.34 && x < .25) { const h = ss(y, 1.36, 1.41), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
  if (y > 1.2 ? x > .1 : x > edgeX(y)) { const a = y > 1.2 ? ss(x, .1, .19) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .19, .27), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .205, .24); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
  if (y > .96) return spineW(y, H);
  if (y > .72) return hips(p);
  const k = 1 - ss(y, .42, .54), f = 1 - ss(y, .12, .19), b = ss(p.z, .03, .08) * f, h = ss(y, .62, .72) * .3; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };
const tail = s => ({ parent: 'Head', pts: [[s * .15, 1.58, -.07], [s * .21, 1.47, -.08], [s * .25, 1.34, -.09], [s * .29, 1.22, -.11], [s * .3, 1.08, -.125]], hang: i => [s * .12, -1, -.15] });

// ---------- 사슬 ----------
// 낫 고리(0) → 왼손(hi번째 점) → 추(끝). 점 사이 거리 SEG. 평소엔 손 아래로 TAIL칸이 늘어지고,
// 손이 낫에서 멀어지면(머리 위로 돌리기 등) 손이 사슬을 더 아래쪽에서 쥐어 사슬이 늘어나지 않게 함
const SEG = .045, NP = 29, TAIL = 8;
export const buildChain = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons, weight: weight_, chains: [tail(-1), tail(1)] });
  const root = D.root, B = D.bones, links = new THREE.InstancedMesh(linkGeo(), M.steel, NP - 1); links.frustumCulled = false; root.add(links, wg, weight.base);
  const P = [...Array(NP)].map(() => V(0, 0, 0)), O = P.map(() => V(0, 0, 0)), inv = P.map((_, i) => i === NP - 1 ? .25 : 1), a = V(0, 0, 0), b = V(0, 0, 0), d = V(0, 0, 0), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), R = new THREE.Matrix4(), Y = V(0, 1, 0), sc = V(1, 1, 1);
  // 왼손 손바닥 가운데 (손목에서 손가락 쪽으로)
  const palm = () => B.hand_l.localToWorld(V(0, 0, 0)).lerp(B.middle_01_l.localToWorld(V(0, 0, 0)), .55);
  let hold = 1, want = 1, hi = NP - 1 - TAIL; D.hold = k => want = k; // 1 = 왼손이 사슬을 쥠, 0 = 놓음(크게 휘두를 때). 다시 쥘 때는 천천히
  const ends = () => { sickle.tail.getWorldPosition(a); b.copy(palm()) };
  // 몸 막이: 사슬과 추가 몸·머리를 뚫지 않도록 뼈 사이에 둥근 기둥을 세우고 밖으로 밀어냄 [뼈, 뼈(또는 위로 띄울 높이), 반지름]
  const CAP = [['pelvis', 'spine_01', .15], ['spine_01', 'spine_03', .135], ['spine_03', 'neck_01', .12], ['neck_01', 'Head', .065], ['Head', .2, .115], ['thigh_l', 'calf_l', .085], ['thigh_r', 'calf_r', .085]];
  const caps = CAP.map(() => [V(0, 0, 0), V(0, 0, 0), 0]), ws = V(1, 1, 1), e = V(0, 0, 0);
  const body = () => { root.getWorldScale(ws); CAP.forEach(([p, q, r], i) => { const c = caps[i]; B[p].getWorldPosition(c[0]); if (typeof q === 'number') c[1].copy(c[0]).y += q * ws.y, c[0].y += .06 * ws.y; else B[q].getWorldPosition(c[1]); c[2] = r * ws.y }) };
  const push = (p, r) => { for (const [s, t, cr] of caps) { d.copy(t).sub(s); const k = THREE.MathUtils.clamp(e.copy(p).sub(s).dot(d) / (d.lengthSq() || 1), 0, 1); e.copy(s).addScaledVector(d, k); d.copy(p).sub(e); const l = d.length(), m = cr + r; if (l < m) { if (l < 1e-5) d.set(0, 0, 1); else d.multiplyScalar(1 / l); p.copy(e).addScaledVector(d, m) } } };
  function step(h) {
    ends(); body(); P[0].copy(a); O[0].copy(a);
    for (let i = 1; i < NP; i++) { const p = P[i], o = O[i]; d.copy(p).sub(o).multiplyScalar(.985); o.copy(p); p.add(d); p.y -= 9.8 * h * h }
    for (let it = 0; it < 12; it++) {
      for (let i = 0; i < NP - 1; i++) { const p = P[i], q = P[i + 1], wa = i === 0 ? 0 : inv[i], wb = inv[i + 1], l = p.distanceTo(q); if (l < 1e-6 || wa + wb === 0) continue; d.copy(q).sub(p).multiplyScalar((l - SEG) / l / (wa + wb)); p.addScaledVector(d, wa); q.addScaledVector(d, -wb) }
      if (hold > 0) P[hi].lerp(b, hold); P[0].copy(a);
      // 손에 쥔 자리 바로 옆은 손이 몸에 붙어도 따라가도록 막이에서 뺌
      for (let i = 1; i < NP; i++) if (hold < .5 || Math.abs(i - hi) > 1) push(P[i], i === NP - 1 ? .045 : .012);
      for (const p of P) if (p.y < .03) p.y = .03 }
  }
  function draw() {
    root.updateMatrixWorld(true); R.copy(root.matrixWorld).invert();
    for (let i = 0; i < NP - 1; i++) { a.copy(P[i]); b.copy(P[i + 1]); d.copy(b).sub(a); const l = d.length() || 1e-4; Q.setFromUnitVectors(Y, d.multiplyScalar(1 / l)); if (i % 2) Q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2)); sc.set(1, Math.min(1.25, l / SEG), 1); M4.compose(a.add(b).multiplyScalar(.5), Q, sc).premultiply(R); links.setMatrixAt(i, M4) } links.instanceMatrix.needsUpdate = true;
    // 추: 마지막 두 점이 가리키는 방향으로 매달림
    d.copy(P[NP - 1]).sub(P[NP - 2]).normalize(); Q.setFromUnitVectors(V(0, -1, 0), d); M4.compose(P[NP - 1], Q, V(1, 1, 1)).premultiply(R).decompose(wg.position, wg.quaternion, wg.scale);
    weight.base.position.copy(P[hi + 2]).applyMatrix4(R) }
  const sway0 = D.sway; let acc = 0;
  D.sway = (dt, snap, move) => { sway0(dt, snap, move); hold = want < hold ? want : Math.min(want, hold + dt * 4);
    ends(); const need = THREE.MathUtils.clamp(Math.max(NP - 1 - TAIL, Math.ceil(a.distanceTo(b) / SEG * 1.1)), 6, NP - 5); hi = snap ? need : hi + Math.sign(need - hi);
    if (snap) { ends(); for (let i = 0; i < NP; i++) { const t = Math.min(1, i / hi); P[i].lerpVectors(a, b, t); P[i].y -= Math.sin(t * Math.PI) * .2; if (i > hi) P[i].copy(b).add(V(0, -SEG * (i - hi), .02)); O[i].copy(P[i]) } for (let k = 0; k < 90; k++) step(1 / 120) }
    else { acc += Math.min(dt, .05); while (acc > 1 / 120) { step(1 / 120); acc -= 1 / 120 } }
    draw() };
  D.power = (k, dt) => sickle.power(k, dt);
  return D };
