// 파쇄자 3D 모델 설정: 몸(crusher-body.js) + 시그니처 대형 해머(weapon-crusher.js)
// 해머는 창처럼 두 손으로 쥐는 긴 무기: 오른손이 손잡이 아래쪽, 왼손이 손잡이 위쪽(동작의 L = 오른손에서 머리 쪽으로 떨어진 거리)
import * as THREE from 'three';
import { buildBody, spineW } from './model.js';
import { buildHammer } from './weapon-crusher.js';
const ss = THREE.MathUtils.smoothstep, H = [.85, .93, 1.02, 1.11];

// 몸에서 잰 관절 위치 (키 1.7m로 맞춤, 왼쪽 기준·오른쪽은 좌우 대칭). 머리가 크고 몸통이 짧은 체형
const J = { pelvis: [0, .85, 0], spine_01: [0, .93, 0], spine_02: [0, 1.02, 0], spine_03: [0, 1.11, -.005], neck_01: [0, 1.265, -.01], Head: [0, 1.315, -.01] };
const JL = { clavicle: [.03, 1.23, -.01], upperarm: [.145, 1.225, -.02], lowerarm: [.27, 1.01, -.025], hand: [.38, .83, -.01], thigh: [.095, .8, 0], calf: [.125, .47, -.01], foot: [.155, .12, -.03], ball: [.16, .03, .08], ball_leaf: [.16, .03, .15] };

// 해머: 오른손에 붙이고, 머리의 긴 축이 앞뒤가 아니라 옆을 향하도록 자루 축으로 돌림
export let ROLL = Math.PI / 2;
let hammer, q0;
const weapons = B => { hammer = buildHammer(); const g = hammer.g, hb = B.hand_r; hb.updateWorldMatrix(true, false);
  new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.725, 1.385, -.035).premultiply(hb.matrixWorld.clone().invert()).decompose(g.position, g.quaternion, g.scale); hb.add(g);
  q0 = g.quaternion.clone(); g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ROLL));
  return [{ g, tip: hammer.tip, base: hammer.base }] };

// 공격 중에는 때리는 면(머리의 긴 축 양 끝)이 휘두르는 방향을 보게 자루 축으로 돌림 (12/21 사용자: 옆면이 아니라 면으로 때려야)
// 휘두르는 면 = 자루를 품은 수직면. 그 안에서 자루와 직각인 방향이 때리는 면의 방향
// 가로로 휘두르는 동작(FLAT)은 수평면 안에서 자루와 직각 = 휘두르는 쪽을 보게
const SWING = new Set(['Cut1', 'Cut2', 'Cut3', 'Charge', 'Burst']), FLAT = new Set(['Cut1']);
const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _pq = new THREE.Quaternion(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let roll = ROLL, mix = 0;
function faceTheSwing(name, dt) {
  const g = hammer.g; mix += ((SWING.has(name) ? 1 : 0) - mix) * Math.min(1, dt * 16);
  g.parent.getWorldQuaternion(_pq); _q.copy(_pq).multiply(q0); // 돌리기 전 자루의 방향 (자루 = y)
  _h.set(0, 1, 0).applyQuaternion(_q);
  if (FLAT.has(name)) _d.crossVectors(UP, _h); else _d.copy(UP).addScaledVector(_h, -_h.y); // 수평면 / 수직면 안에서 자루와 직각
  let want = roll; // 자루가 거의 수직(머리 위로 곧게)이면 지금 각도 유지
  if (_d.lengthSq() > .04) { _d.normalize().applyQuaternion(_q.invert()); want = Math.atan2(-_d.z, _d.x) }
  if (Math.abs(wrap(want + Math.PI - roll)) < Math.abs(wrap(want - roll))) want = wrap(want + Math.PI); // 양 끝이 다 때리는 면: 가까운 쪽으로
  const target = ROLL + wrap(want - ROLL) * mix;
  roll = mix < .01 ? ROLL : roll + wrap(target - roll) * Math.min(1, dt * 30);
  g.quaternion.copy(q0).multiply(_q.setFromAxisAngle(UP, roll));
}

// 몸통(재킷 앞판)과 소매를 가르는 경계 (높이별 x): 높이별 단면에서 잼
const EDGE = [[1.18, .15], [1.07, .145], [1, .155], [.94, .205], [.88, .21], [.82, .28], [.72, .3]];
const edgeX = y => { if (y >= 1.18) return .15; for (let i = 0; i < EDGE.length - 1; i++) if (y >= EDGE[i + 1][0]) { const a = EDGE[i], b = EDGE[i + 1]; return a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]) } return 9 };
// 주름치마·재킷 아랫단: 다리를 들어도 반쯤만 따라가게
const hips = p => { const t = (1 - ss(p.y, .7, .95)) * .55, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };
// 주황 머리카락 (넥타이도 주황이라 높이로 가름)
const orange = c => c[0] > 190 && c[0] - c[1] > 60 && c[2] < 130;
const weight = ({ along, fing, color }) => (p, i) => {
  const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
  if (y > 1.27 && orange(color(i))) return [['Head', 1]];
  if (y > 1.24 && x < .14) { if (p.z < -.06 && y < 1.33) return [['spine_03', 1]]; const h = ss(y, 1.285, 1.325), m = 1 - h; return [['Head', h], ['neck_01', m * .5], ['spine_03', m * .5]] }
  if (y > 1.18 ? x > .13 : x > edgeX(y)) { const a = y > 1.18 ? ss(x, .13, .21) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .2, .28), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .19, .225); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
  if (y > .95) return spineW(y, H);
  if (y > .7) return hips(p);
  const k = 1 - ss(y, .41, .53), f = 1 - ss(y, .13, .2), b = ss(p.z, .03, .08) * f, h = ss(y, .62, .7) * .3; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };

export const buildCrusher = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons, weight, chains: [] });
  D.power = (k, dt) => hammer.power(k, dt);
  D.pre = (name, t, dt) => { faceTheSwing(name, dt); hammer.g.updateMatrixWorld(true) };
  return D };
