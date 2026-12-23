// 몬스터 한 마리 = 기존 적 객체와 같은 모양(pos·radius·hp·dead·root·mats·flash…) + 부위·두뇌·몸.
// 엔진의 enemies[]에 들어가 밀어내기·벽 안 가두기·몸 흰 깜빡임(예고)·히트스톱을 그대로 같이 쓴다.
import { G } from '../bridge.js';
import { MONSTERS } from '../data/monsters.js';
import { buildWolf } from './bodies/wolf.js';
import { initParts, updateSpheres, hitPart, nearestPart } from './parts.js';
import { initBrain, think, onHurt } from './brain.js';
import { endAttack } from './attacks.js';

const BODIES = { wolf: buildWolf };
const CRIT_CHANCE = 0.15, CRIT_MULT = 1.8; // 엔진과 같은 값

export function makeMonster(id, x, z) {
  const T = G.THREE, D = MONSTERS[id];
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, emissive: new T.Color(0, 0, 0), emissiveIntensity: 1, roughness: 0.6, metalness: 0.2, ...o });
  const M = {
    plate: std(0x8c96a6, { roughness: 0.32, metalness: 0.85, envMapIntensity: 0.7 }),
    fur: std(0x4b505c, { roughness: 0.85, metalness: 0.05 }),
    belly: std(0x2c2e35, { roughness: 0.9, metalness: 0.05 }),
    claw: std(0xdfe4ec, { roughness: 0.25, metalness: 0.9 }),
    eye: new T.MeshBasicMaterial({ color: new T.Color(3.2, 0.4, 0.15), toneMapped: false })
  };
  const body = BODIES[D.body](T, M, D.size || 1);
  body.root.position.set(x, 0, z); G.scene.add(body.root);
  const e = {
    kind: 'monster', type: 'monster', id, def: D, name: D.name, body, root: body.root,
    mats: [M.plate, M.fur, M.belly, M.claw], eye: M.eye,
    hp: D.hp, maxHp: D.hp, radius: D.radius, scale: D.scale, big: true,
    pos: new T.Vector3(x, 0, z), prev: new T.Vector3(x, 0, z), mv: new T.Vector3(), kv: new T.Vector3(),
    facing: Math.random() * Math.PI * 2, state: 'walk', t: 0, cd: 0, flash: 0, heat: 0, stagger: 0, hitId: 0, phase: 0, moving: 0,
    windDur: 1, av: { pose: 'sit', speed: 0 }, loot: [], debris: [], hits: 0
  };
  initParts(e); initBrain(e);
  e.dispose = () => disposeMonster(e);
  G.enemies.push(e);
  return e;
}

// 엔진 updateEnemies가 부름 (밀어내기·벽 처리 전)
export function monsterAI(e, dt, dist, tYaw) {
  e._dt = dt;
  const before = e.facing, px = e.pos.x, pz = e.pos.z;
  think(e, dt, dist, tYaw);
  e.av.yawRate = dt > 0 ? Math.atan2(Math.sin(e.facing - before), Math.cos(e.facing - before)) / dt : 0;
  // 몸 기준 이동 속도(옆걸음·뒷걸음을 발이 제대로 디디게): 앞 = +z, 왼쪽 = +x
  if (dt > 0) {
    const vx = (e.pos.x - px) / dt, vz = (e.pos.z - pz) / dt, c = Math.cos(e.facing), s = Math.sin(e.facing);
    e.av.vx = vx * c - vz * s; e.av.vz = vx * s + vz * c;
  }
}

// 엔진 animAny가 부름 (위치가 정해진 뒤): 몸 자세 → 판정 구 갱신 → 색(피격 붉은빛·예고 흰빛·분노)
export function animMonster(e) {
  const dt = e._dt || 1 / 60;
  e.body.update(e.av, dt);
  updateSpheres(e);
  // 분노: 눈이 더 밝게, 몸에 붉은 열기. 피로: 눈이 흐려짐
  const rage = e.raging && e.raging(), dead = e.ms === 'dead';
  e.eye.color.setRGB(dead ? 0.2 : rage ? 5 : e.ms === 'tired' ? 1.2 : 3.2, dead ? 0.02 : rage ? 0.5 : 0.35, dead ? 0.02 : 0.15);
  if (rage && !dead) e.heat = Math.max(e.heat, 0.1 + 0.06 * Math.sin(G.time * 6)); // 은은하게: 몸 전체가 달아오르면 형태가 안 읽힘
  if (rage && !dead && Math.random() < dt * 4) { const h = e.body.bones.head.getWorldPosition(new G.THREE.Vector3()); G.smokeFX(h, 1, 0.2, 0.8, 0x6a2a20, false); }
  if (e.ms === 'tired' && Math.random() < dt * 2) { const h = e.body.bones.jaw.getWorldPosition(new G.THREE.Vector3()); G.emitSpark(h.x, h.y, h.z, 0, -1, 0, 0.5, 0.15); }
  if (!dead) G.applyHeat(e, 0); // 예고 중에도 몸 색은 그대로 (예고는 바닥 경고의 투명도로만)
  else e.mats.forEach(m => { m.emissive.setRGB(0, 0, 0); });
}

// 엔진 damageEnemy가 몬스터면 여기로 넘긴다. part: 무기가 닿은 부위(없으면 맞은 쪽에서 가장 가까운 부위)
export function damageMonster(e, dmg, dir, power, part, prefer) {
  if (e.ms === 'dead') return false;
  if (e.shieldT > 0) { e.shield?.hit(dir); G.glance?.(dir); return false; } // 분노 포효 중 방어막: 튕긴다
  if (!part) {
    // 플레이어 쪽에서 몸으로 들어가는 지점 (높이 1 m)
    const P = G.P, toE = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z), k = Math.max(0, toE - e.radius * 0.6);
    part = nearestPart(e, new G.THREE.Vector3(P.pos.x + dir.x * k, 1.0, P.pos.z + dir.z * k), prefer);
  }
  dmg *= G.CLS.dmg * G.atkMul();
  const crit = Math.random() < CRIT_CHANCE; if (crit) dmg *= CRIT_MULT;
  const dealt = hitPart(e, dmg, part, power);
  G.dmgNumber(e, dealt, crit);
  e.hp -= dealt; e.flash = crit ? 0.13 : 0.09; e.hitId++; e.hits++; e.lastPart = part;
  e.heat = Math.min(0.7, e.heat + 0.06 + power * 0.012); // 기사보다 약하게: 연타에 몸 전체가 달아오르면 형태가 안 읽힘
  e.sq = Math.max(e.sq || 0, Math.min(0.12, 0.04 + power * 0.008)); e.sqV = 0;
  e.kv.addScaledVector(dir, power * 0.12);
  // 몸이 맞은 쪽에서 밀리는 반동 (몸 기준 방향 + 부위) → 몸 애니메이션의 스프링에 충격으로
  { const c = Math.cos(e.facing), s = Math.sin(e.facing); e.body.impulse?.(dir.x * c - dir.z * s, dir.x * s + dir.z * c, Math.min(1, 0.25 + power * 0.06), part); }
  G.onMonsterHit(e, part, dealt);
  if (e.hp <= 0) { e.hp = 0; G.killEnemy(e, dir); return true; }
  onHurt(e, dealt);
  return true;
}

// 엔진 killEnemy가 몬스터면 여기로: 몸은 남는다(갈무리). 연출은 크게
export function killMonster(e, dir) {
  if (e.atk) endAttack(e);
  e.ms = 'dead'; e.mt = 0; e.av.pose = 'dead'; e.av.air = 0; e.air = false; e.rageT = 0; e.heat = 0;
  const T = G.THREE, c = e.pos.clone().setY(1.3);
  G.addHitstop(0.25); G.setSlowmo(1.0); G.addShake(0.8);
  G.flareFX(c, 2.6, 0.6, 0.05, new T.Color(5, 1.2, 0.5));
  G.burst(c, null, 140, 12, 0.6, 3, 1.0); G.burst(c, dir, 60, 14, 0.4, 2, 0.8);
  G.chunksFX(c, 10, 1.2); G.smokeFX(c, 6, 0.8, 1.8);
  G.Snd.boom(1); G.Snd.play('dieBoss', 0.45) || G.Snd.shatter(); G.Snd.play('roar', 0.35, 0.6);
  G.onMonsterKilled(e);
}

// 시체가 쓰러지는 동안에도 몸은 움직인다 (엔진 배열에서 빠진 뒤): 사냥 모듈이 매 프레임 부름
export function animCorpse(e, dt) {
  e._dt = dt; e.av.speed = 0; e.body.update(e.av, dt);
  // 피격 붉은빛·열기가 남지 않게 (엔진 배열에서 빠져 applyHeat가 더는 안 불림)
  if (!e.coldDone) { e.coldDone = true; e.mats.forEach(m => m.emissive.setRGB(0, 0, 0)); e.eye.color.setRGB(0.2, 0.02, 0.02); }
}

export function disposeMonster(e) {
  if (e.atk) endAttack(e);
  G.scene.remove(e.root);
  for (const d of e.debris) G.scene.remove(d);
  e.mats.forEach(m => m.dispose()); e.eye.dispose();
  e.disposed = true;
}
