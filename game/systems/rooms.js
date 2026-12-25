// 던전 방 유형 — 로그라이크 1단계(12/23), 2단계(12/23)에서 증강 카드 중심으로 바꿈.
// 엔진 genDungeon이 격자 위에 방을 키우고(입구·보스 자리까지 정함) assignRooms로 나머지 방의 유형을 정한다.
//   'fight'   일반 전투방: 일반 적 3~6마리를 2웨이브로. 보상 없음(체력 회복만) — 일반 적은 재화를 떨어뜨리지 않음
//   'elite'   중간 보스방: 기존 MINIS 방 보스(엔진 makeLancer mini) 하나. 처치하면 코인(상점용) + 증강 카드 3장이 방 안에 나타남
//   'shop'    상점: 적 없음. 증강 카드 3장이 진열대 위에 → 코인으로 구매. 중간 보스를 잡기 전에는 봉인, 나가면 진열이 사라짐
//   'secret'  비밀방(0~1개): 전투방 벽 뒤에 숨어 있음. 금 간 벽을 공격하면 열림. 특별한 카드 3장 중 하나 무료
//   'boss'    최종 보스방: 기존 3페이즈 흑창 기사단장. 전투방·중간 보스방을 모두 정리해야 봉인이 풀림
// 1단계의 'treasure'(보물방 · 받침대 위 바닥 아이템)는 2단계에서 없앴다 (증강 카드 · 비밀방으로 대체).
import { G } from '../bridge.js';
import { spawnCoins } from './loot.js';
import { addCoins } from './run.js';
import { openOffer, showOffer, leaveOffer } from './cards.js';
import { MIDBOSS_COINS } from '../data/augments.js';

export const ROOM_N = [8, 9];            // 한 판의 방 수(입구·보스 포함, 비밀방 제외) → 비밀방까지 8~10
export const SECRET_P = 0.65;            // 비밀방이 생길 확률
export const TYPE_NAME = { start: '입구', fight: '전투 방', elite: '중간 보스 방', shop: '상점', secret: '비밀 방', boss: '보스 방' };
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export const roomCount = () => ri(ROOM_N[0], ROOM_N[1]);

// list[0] = 입구('start'), 보스방('boss')은 이미 정해진 상태. 나머지(6~7개)를 나눈다:
//   중간 보스 1 · 상점 1 · 일반 전투 4~5.
// 입구 바로 옆(깊이 1)은 늘 일반 전투방. 상점은 막다른 방(뒤에 다른 방이 없음 → 중간 보스 전에 봉인돼도 길을 막지 않음).
// 12/25 중간 보스를 앞으로: 깊이 2~3(MID_DEPTH). 지도는 나무 모양(방마다 부모 문 하나)이고 방은 정리해야 문이 열리므로,
//   중간 보스 방 「뒤쪽」(그 방을 지나야 닿는 방)은 반드시 중간 보스 다음이다. 그래서
//   앞쪽 전투방(중간 보스 방 뒤쪽이 아닌 전투방) = PRE_FIGHTS(1~2)개 · 뒤쪽 전투방 + 상점(봉인이라 늘 뒤) = POST_MIN(3) 이상.
//   맞는 자리가 없으면 false → 엔진이 지도를 다시 만든다 (genDungeon 300번 안에서)
export const MID_DEPTH = [2, 3], PRE_FIGHTS = [1, 2], POST_MIN = 3;
const behind = (r, byKey) => { // r 뒤쪽(r을 지나야 닿는) 방들
  const out = [], q = [r];
  while (q.length) { const x = q.shift(); for (const s in x.doors) { const o = byKey[x.doors[s]]; if (o && o.depth === x.depth + 1) { out.push(o); q.push(o); } } }
  return out;
};
export function assignRooms(list) {
  const rest = list.filter(r => r.type !== 'start' && r.type !== 'boss');
  for (const r of rest) r.type = 'fight';
  const byKey = Object.fromEntries(list.map(r => [r.key, r]));
  const leaf = r => Object.keys(r.doors).length === 1;
  const pairs = [];
  for (const e of rest) {
    if (e.depth < MID_DEPTH[0] || e.depth > MID_DEPTH[1]) continue;
    const back = new Set(behind(e, byKey));
    for (const s of rest) {
      if (s === e || s.depth < 2 || !leaf(s)) continue;
      const fights = rest.filter(r => r !== e && r !== s), post = fights.filter(r => back.has(r)).length, pre = fights.length - post;
      if (fights.length >= 4 && pre >= PRE_FIGHTS[0] && pre <= PRE_FIGHTS[1] && post + 1 >= POST_MIN) pairs.push([e, s]);
    }
  }
  if (!pairs.length) return false;
  const [e, s] = pairs[Math.floor(Math.random() * pairs.length)];
  e.type = 'elite';
  Object.assign(s, { type: 'shop', cleared: true, offer: null });
  return true;
}
// 비밀방: 전투방 하나의 빈 벽 너머 칸에 붙인다 (그 칸 주변에 다른 방이 없어야 함 · 지도엔 찾기 전까지 안 보임).
// 엔진 genDungeon이 assignRooms 다음에 부른다. add = 엔진의 방 추가 함수(문 연결까지)
export function placeSecret(rooms, list, add, DIRS, K) {
  if (Math.random() >= SECRET_P) return null;
  const hosts = list.filter(r => r.type === 'fight' && Object.keys(r.doors).length < 3).sort(() => Math.random() - 0.5);
  for (const p of hosts) for (const dir of Object.keys(DIRS).sort(() => Math.random() - 0.5)) {
    if (p.doors[dir]) continue;
    const nx = p.x + DIRS[dir][0], ny = p.y + DIRS[dir][1];
    if (rooms[K(nx, ny)]) continue;
    if (Object.values(DIRS).filter(([a, b]) => rooms[K(nx + a, ny + b)]).length > 1) continue;
    const r = add(nx, ny, p, dir);
    Object.assign(r, { type: 'secret', cleared: true, found: false, offer: null });
    p.secretDir = dir;
    return r;
  }
  return null;
}

// 일반 전투방 웨이브 구성: 깊을수록 많고 단단하다. 총 3~6마리를 1웨이브(절반 이상) + 2웨이브로
export function wavesFor(room) {
  const d = room.depth;
  const total = Math.min(6, Math.max(3, 3 + Math.floor((d - 1) * 0.75) + (Math.random() < 0.4 ? 1 : 0)));
  const n1 = Math.ceil(total / 2), n2 = total - n1;
  const w1 = Array(n1).fill('sword'), w2 = Array(n2).fill('sword');
  if (d >= 3) w1[0] = 'lancer';
  if (d >= 2) w2[0] = 'brute';
  const hpMul = 1 + 0.12 * Math.max(0, d - 1);
  return [w1, w2].map(w => w.map(type => ({ type, hpMul })));
}

// 중간 보스 카드가 솟기 전 기다림(초): 「중간 보스 격파」 문구(1.5초, 1.1초부터 사라짐)와 겹치지 않게 (12/25)
export const MIDBOSS_CARD_WAIT = 1.1;
// 방을 정리했을 때 보상. 일반 전투방 = 없음. 중간 보스방 = 코인(바로 지급, 동전이 플레이어에게 날아오는 연출) + 카드 3장
export function roomReward(room, build) {
  if (room.type !== 'elite' || !build) { room.rewarded = { coins: 0, cards: 0 }; return room.rewarded; }
  addCoins(build, MIDBOSS_COINS);
  spawnCoins(10, { x: 0, y: 1.2, z: 0 }, { value: 0, homing: true }); // 보이는 동전 (값은 위에서 이미 줌)
  const of = openOffer(room, 'midboss', build, { fresh: true, after: MIDBOSS_CARD_WAIT });
  room.rewarded = { coins: MIDBOSS_COINS, cards: of.ids.length };
  return room.rewarded;
}

// 방을 나갈 때 (엔진 clearArena가 바닥을 비우기 직전): 상점 진열은 여기서 끝
export function leaveRoom(room) { leaveOffer(room); }
// 방에 들어온 뒤(방이 지어진 다음): 상점·비밀방은 처음 들어올 때 카드를 정하고, 남은 카드를 그 자리에 다시 놓는다
export function enterRoom(room, build) {
  if (!build) return;
  if ((room.type === 'shop' || room.type === 'secret') && !room.offer) openOffer(room, room.type, build, { fresh: true });
  else showOffer(room);
}
export const offerLeft = room => !!(room && room.offer && !room.offer.done && room.offer.gone.some(g => !g));

/* ---------------- 비밀방 찾기 ----------------
   비밀방이 붙은 전투방을 정리하면, 그 벽에 금이 보이고 먼지가 샌다(정리 직후 힌트 문구 한 번 · 목표 안내에도). 그 앞(2.6m 안)에서
   공격하거나 구르면 벽이 무너지며 문이 열린다 (12/25: 구르기로 부딪혀도 열림 — 같은 거리 판정에 구르기 상태만 더함) */
const SECRET_R = 2.6, IDLE = new Set(['idle', 'dead', 'getup', 'nod']);
export const SECRET_HINT = '어딘가 벽에서 바람이 새어 나옵니다.';
let dustT = 0;
export const secretHint = room => { const R = G.RUN, s = room && room.secretDir && R && R.rooms[room.doors[room.secretDir]]; return !!(s && !s.found && room.cleared); };
export function secretDoorAt(room) {
  const s = room && room.secretDir; if (!s) return null;
  const [dx, dz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[s];
  return { s, x: dx * (room.hw - 0.4), z: dz * (room.hd - 0.4) };
}
export function updateSecret(dt) {
  const R = G.RUN, r = R && R.room; if (!r || !r.secretDir || !r.cleared) return;
  const sec = R.rooms[r.doors[r.secretDir]]; if (!sec || sec.found) return;
  const at = secretDoorAt(r), P = G.P, d = Math.hypot(P.pos.x - at.x, P.pos.z - at.z);
  // 힌트: 정리 1.4초 뒤(「방 정리」 문구가 지나간 다음) 한 번
  if (!r.hinted && (r.hintT = (r.hintT || 0) + dt) > 1.4) { r.hinted = true; G.toast?.(SECRET_HINT); }
  // 먼지: 더 자주 · 더 밝게 · 벽 따라 퍼지게 (예전 0.5~1.3초마다 1개, 어두운 색)
  if ((dustT -= dt) <= 0) {
    dustT = 0.22 + Math.random() * 0.35;
    const horiz = r.secretDir === 'N' || r.secretDir === 'S', u = (Math.random() - 0.5) * 1.6;
    G.smokeFX?.(new G.THREE.Vector3(at.x + (horiz ? u : 0), 0.3 + Math.random() * 1.2, at.z + (horiz ? 0 : u)), 2, 0.55, 1.4, 0xb8ad96);
  }
  if (d < SECRET_R && !IDLE.has(P.state) && G.running) {
    sec.found = true; sec.seen = true;
    G.chunksFX?.(new G.THREE.Vector3(at.x, 0.6, at.z), 14, 1);
    G.smokeFX?.(new G.THREE.Vector3(at.x, 0.5, at.z), 6, 1, 1.6, 0x6a6258);
    G.addShake?.(0.35); G.Snd.thud?.(1); G.Snd.play?.('door', 0.5, 0.7);
    G.rebuildRoom?.(); G.renderMinimap?.();
    G.toast?.('숨겨진 방을 찾았습니다');
  }
}

/* 방 유형마다 바닥 꾸밈: 상점 = 진열 앞 금빛 테두리, 비밀방 = 보랏빛 문양, 중간 보스방 = 바닥의 붉은 문장, 비밀방이 붙은 벽 = 금 간 자국.
   지오메트리는 방 그룹에 들어가 엔진 clearRoom이 해제하고, 재질은 종류마다 하나만 만들어 계속 쓴다(빛은 은은하게) */
const MAT = {};
function mats() {
  const T = G.THREE;
  if (!MAT.stone) Object.assign(MAT, {
    stone: new T.MeshStandardMaterial({ color: 0x4a4e58, roughness: 0.8, metalness: 0.2 }),
    // 12/25 균열을 더 밝고 진하게 (예전 0x9a8f7c · 0.55): 바닥보다 확실히 밝은 흙빛 + 안쪽 어두운 틈
    crack: new T.MeshBasicMaterial({ color: new T.Color(1.25, 1.1, 0.82), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
    crackDark: new T.MeshBasicMaterial({ color: 0x0c0b0a, transparent: true, opacity: 0.85, depthWrite: false }),
    rubble: new T.MeshStandardMaterial({ color: 0x8a8272, roughness: 0.75, metalness: 0.05, emissive: 0x2a2418, flatShading: true }),
    goldLine: new T.MeshBasicMaterial({ color: new T.Color(1.1, 0.78, 0.3), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }),
    violetLine: new T.MeshBasicMaterial({ color: new T.Color(0.7, 0.35, 1.2), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }),
    redLine: new T.MeshBasicMaterial({ color: new T.Color(0.9, 0.12, 0.06), transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false })
  });
  return MAT;
}
export function dressRoom(room, group) {
  const T = G.THREE, M = mats();
  const add = (geo, mat, x, y, z, ry = 0) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; group.add(o); return o; };
  const flatRing = (r0, r1, seg, mat, y = 0.03) => add(new T.RingGeometry(r0, r1, seg).rotateX(-Math.PI / 2), mat, 0, y, 0);
  if (room.type === 'shop') {
    // 진열대 앞 금빛 테두리 (네모)
    for (const z of [0.4, -2.4]) add(new T.PlaneGeometry(8.4, 0.06).rotateX(-Math.PI / 2), M.goldLine, 0, 0.03, z);
    for (const x of [-4.2, 4.2]) add(new T.PlaneGeometry(0.06, 2.86).rotateX(-Math.PI / 2), M.goldLine, x, 0.03, -1.0);
  } else if (room.type === 'secret') {
    flatRing(2.9, 3.0, 40, M.violetLine); flatRing(3.5, 3.54, 48, M.violetLine);
    for (let i = 0; i < 6; i++) add(new T.BoxGeometry(0.06, 0.02, 2.2).translate(0, 0, 2.6), M.violetLine, 0, 0.031, -0.6, i * Math.PI / 3);
  } else if (room.type === 'elite') {
    flatRing(2.6, 2.75, 40, M.redLine); flatRing(3.3, 3.36, 48, M.redLine);
    for (let i = 0; i < 4; i++) add(new T.BoxGeometry(0.08, 0.02, 3.7), M.redLine, 0, 0.031, 0, i * Math.PI / 4 + Math.PI / 8);
  }
  // 비밀방이 붙은 벽: 바닥에 벽으로 이어지는 금(갈라진 자국)과 부서진 돌 몇 개 (찾으면 문이 생기며 사라짐)
  const sec = room.secretDir && G.RUN && G.RUN.rooms[room.doors[room.secretDir]];
  if (sec && !sec.found) {
    const at = secretDoorAt(room), horiz = room.secretDir === 'N' || room.secretDir === 'S', ry = horiz ? 0 : Math.PI / 2;
    const inX = horiz ? 0 : -Math.sign(at.x), inZ = horiz ? -Math.sign(at.z) : 0;
    // 12/25 더 크게: 벽에서 부채꼴로 뻗는 금 7줄(길이 1.0~2.2m · 폭 0.14) + 가운데 어두운 틈, 돌 조각 8개(더 크고 밝게)
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) * 0.36, len = 1.0 + Math.random() * 1.2, w = 0.14 - Math.abs(i - 3) * 0.015;
      const o = add(new T.PlaneGeometry(w, len).rotateX(-Math.PI / 2), M.crack, at.x + (horiz ? u : inX * len * 0.45), 0.034, at.z + (horiz ? inZ * len * 0.45 : u), ry + (i - 3) * 0.16 + (Math.random() - 0.5) * 0.3);
      o.renderOrder = 2;
      const d = add(new T.PlaneGeometry(w * 0.4, len * 0.8).rotateX(-Math.PI / 2), M.crackDark, o.position.x, 0.036, o.position.z, o.rotation.y);
      d.renderOrder = 3;
    }
    for (let i = 0; i < 8; i++) {
      const s = 0.16 + Math.random() * 0.16, rock = add(new T.DodecahedronGeometry(s, 0), M.rubble, at.x + (horiz ? (Math.random() - 0.5) * 2.6 : inX * (0.3 + Math.random() * 0.9)), s * 0.6, at.z + (horiz ? inZ * (0.3 + Math.random() * 0.9) : (Math.random() - 0.5) * 2.6));
      rock.rotation.set(Math.random() * 3, Math.random() * 3, 0); rock.castShadow = true;
    }
  }
}
