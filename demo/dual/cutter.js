// 절단사 3D 모델 설정: 몸(cutter-body.js) + 시그니처 대형 가위(weapon-cutter.js)
// 가위는 두 손으로 양쪽 고리의 바깥 손잡이를 쥠: 오른손이 무기 원점, 왼손은 무기의 lgrip 자리(motions.js polearm)
import * as THREE from 'three';
import { buildBody, spineW } from './model.js';
import { buildScissors } from './weapon-cutter.js';
import { CUT_MOVES } from './cutter-motions.js';
const ss = THREE.MathUtils.smoothstep, H = [.865, .97, 1.07, 1.18];

// 몸에서 잰 관절 위치 (키 1.7m, 왼쪽 기준·오른쪽은 좌우 대칭). 쌍검사와 비슷한 체형
const J = { pelvis: [0, .865, .01], spine_01: [0, .97, .015], spine_02: [0, 1.07, .02], spine_03: [0, 1.18, .015], neck_01: [0, 1.365, -.005], Head: [0, 1.43, 0] };
const JL = { clavicle: [.03, 1.33, .005], upperarm: [.15, 1.315, -.005], lowerarm: [.23, 1.06, -.01], hand: [.265, .85, 0], thigh: [.075, .82, .01], calf: [.075, .5, .01], foot: [.072, .11, -.005], ball: [.072, .03, .09], ball_leaf: [.072, .03, .14] };

// 가위: 오른손에 붙이고, 손잡이 두 개가 나란히 놓이는 면이 몸 앞을 가로지르게 손 축으로 돌림
export const opt = { roll: Math.PI / 2 };
let sc;
const weapons = B => { sc = buildScissors(); const g = sc.g, hb = B.hand_r; hb.updateWorldMatrix(true, false);
  new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-.725, 1.385, -.035).premultiply(hb.matrixWorld.clone().invert()).decompose(g.position, g.quaternion, g.scale); hb.add(g);
  g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opt.roll));
  return [{ g, tip: sc.tip, base: sc.base, lgrip: sc.lgrip }] };

// 몸통과 팔을 가르는 경계 (높이별 x). 손은 치마 바깥에 붙어 있어 아래로 갈수록 넓어짐
const EDGE = [[1.18, .125], [1.1, .115], [1.02, .135], [.95, .15], [.88, .195], [.82, .21], [.76, .25], [.69, .25]];
const edgeX = y => { if (y >= 1.18) return .13; for (let i = 0; i < EDGE.length - 1; i++) if (y >= EDGE[i + 1][0]) { const a = EDGE[i], b = EDGE[i + 1]; return a[1] + (b[1] - a[1]) * (a[0] - y) / (a[0] - b[0]) } return 9 };
// 허리 아래 팔: 아래팔~손끝 선에서 가까운 점만 (x 경계로 고르면 옆으로 퍼진 코트 자락까지 팔에 붙어 늘어남)
const ARM = [[.23, 1.06, -.01], [.265, .85, 0], [.3, .71, .01]], seg = (x, y, z, a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(x - a[0] - d[0] * u, y - a[1] - d[1] * u, z - a[2] - d[2] * u) };
const onArm = (x, y, z) => y > 1.06 ? (y > 1.18 ? x > .13 : x > edgeX(y)) : Math.min(seg(x, y, z, ARM[0], ARM[1]), seg(x, y, z, ARM[1], ARM[2])) < (y > .84 ? .078 : x > .27 ? .1 : .052);
// 손이 닿아 있던 코트 옆구리의 장갑색 얼룩 (model.js patch): 아래팔~손 선 가까이, 빨강이 아닌 색
const patch = { near: p => p.y > .74 && p.y < .92 && seg(Math.abs(p.x), p.y, p.z, ARM[0], ARM[1]) < .13 || p.y > .74 && p.y < .92 && seg(Math.abs(p.x), p.y, p.z, ARM[1], ARM[2]) < .13, stain: c => !(c[0] > c[1] * 1.9 && c[0] > c[2] * 1.5) };
// 치마·코트 앞자락: 다리를 들어도 반쯤만 따라감
const hips = p => { const t = (1 - ss(p.y, .7, .95)) * .55, l = ss(p.x, -.08, .08); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };
// 은발 (머리카락이 어깨 위까지 내려옴)
const silver = c => c[0] > 150 && c[1] > 150 && c[2] > 150 && Math.abs(c[0] - c[2]) < 45;
const weight = ({ along, fing, color }) => (p, i) => {
  const x = Math.abs(p.x), y = p.y, s = p.x > 0 ? '_l' : '_r';
  if (y > 1.35 && x < .17) { if (silver(color(i)) && !(p.z > .02 && x < .08 && y < 1.4)) return [['Head', 1]]; const h = ss(y, 1.37, 1.42), m = 1 - h; return [['Head', h], ['neck_01', m * .6], ['spine_03', m * .4]] }
  if (onArm(x, y, p.z)) { const a = y > 1.18 ? ss(x, .13, .21) : 1, e = ss(along(p, 'upperarm' + s, 'lowerarm' + s), .22, .29), h = ss(along(p, 'lowerarm' + s, 'hand' + s), .19, .225); return [['spine_03', (1 - a) * .6], ['clavicle' + s, (1 - a) * .4], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, a * e * (1 - h)], ...fing(p, s).map(([b, q]) => [b, q * a * e * h])] }
  if (y > .95) return spineW(y, H);
  if (y > .7) return hips(p);
  // 무릎 위: 다리 단면 바깥은 치마·연미복 뒷자락 (뒷자락은 골반에 거의 붙임). 부츠는 빼야 함: 발끝이 단면 밖이라 골반에 붙어 뒷발 끝이 바닥에 길게 늘어났음
  if (y > .3 && Math.hypot((x - .075) / .075, (p.z - .01) / .085) > 1.25) { if (p.z < -.07) { const l = ss(p.x, -.08, .08); return [['pelvis', .75], ['thigh_l', .25 * l], ['thigh_r', .25 * (1 - l)]] } return hips(p) }
  const k = 1 - ss(y, .44, .56), f = 1 - ss(y, .1, .17), b = ss(p.z, .04, .09) * f, h = ss(y, .62, .7) * .3; return [['pelvis', h], ['thigh' + s, (1 - h) * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };

export const buildCutter = async (gltf, data) => { const D = await buildBody(gltf, data, { J, JL, weapons, weight, chains: [], tear: 1.06, patch });
  D.power = (k, dt) => sc.power(k, dt);
  // 날 벌림: 동작의 open = [[시간, 벌림], ...]. 힘 모으는 동안은 크게 벌리고 떨림
  let cur = .04;
  // now = 지금 재생 중인 동작 (평소 자세처럼 open 이 숫자 하나면 그 값으로 벌려 둠)
  D.pre = (name, t, dt, _p, now) => { const m = CUT_MOVES[typeof CUT_MOVES[now]?.open === 'number' ? now : name], o = m?.open; let a = .04;
    if (name === 'Charge') a = .3 + Math.sin(t * 40) * .015;
    else if (typeof o === 'number') a = o;
    else if (o) { if (t <= o[0][0]) a = o[0][1]; else if (t >= o.at(-1)[0]) a = o.at(-1)[1]; else for (let i = 0; i < o.length - 1; i++) if (t < o[i + 1][0]) { const u = (t - o[i][0]) / (o[i + 1][0] - o[i][0]); a = o[i][1] + (o[i + 1][1] - o[i][1]) * u; break } }
    cur += (a - cur) * Math.min(1, dt * 40); sc.open(cur) };
  return D };
