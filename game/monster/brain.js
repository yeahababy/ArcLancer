// 몬스터 행동 상태 기계.
//   대기(idle) → 배회(roam) → 발견(notice: 돌아보고 포효) → 추적(chase) → 전투(fight: 거리 유지·옆걸음·물러나기·기회 보기)
//   → 공격(attack) · 경직(flinch) · 기절/넘어짐(down) · 피로(tired) · 물러나 숨 고르기(withdraw) · 분노(rage, 전투 중 겹침) → 사망(dead)
// 계속 들이받지 않는다: 공격마다 쿨타임, 공격 뒤 빈틈, 공격 거리 밖에서는 선회하며 틈을 본다.
import { G } from '../bridge.js';
import { startAttack, updateAttack, endAttack, usable } from './attacks.js';
import { intact, lost, lossMul } from './parts.js';

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const rand = (a, b) => a + Math.random() * (b - a);
function turn(e, to, rate, dt) { const d = angDiff(e.facing, to); e.facing += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
function moveToward(e, x, z, speed, dt, face = true) {
  const dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz); if (d < 0.05) return d;
  const s = Math.min(d, speed * dt); e.pos.x += dx / d * s; e.pos.z += dz / d * s;
  if (face) turn(e, Math.atan2(dx, dz), 5, dt);
  return d;
}
function setMS(e, s) { e.ms = s; e.mt = 0; }

export function initBrain(e) {
  const D = e.def;
  setMS(e, 'idle'); e.idleFor = rand(3, 6);
  e.aware = false; e.roared = false; e.stam = D.stamina.max; e.rageAcc = 0; e.rageT = 0; e.cdOf = {};
  e.stunAcc = 0; e.stunAt = D.stun.at; e.toppleAcc = 0; e.toppleAt = D.topple.at;
  e.speedMul = 1; e.biteMul = 1; e.withdrawn = 0; e.strafe = Math.random() < 0.5 ? 1 : -1; e.strafeT = rand(1.5, 3); e.decideT = rand(0.6, 1.2);
  e.raging = () => e.rageT > 0;
  e.atkMul = () => (e.raging() ? D.rage.atkMul : 1);
  e.tellMul = () => (e.raging() ? D.rage.tellMul : 1) * (e.ms === 'tired' ? D.stamina.tiredTell : 1);
  // 이동 배율: 부서진 다리마다 느려진다(lose.move). 피로·분노가 겹친다
  e.spd = () => e.speedMul * lossMul(e, 'move') * (e.raging() ? D.rage.speedMul : 1) * (e.ms === 'tired' ? D.stamina.tiredSpeed : 1);
  e.stamMax = () => D.stamina.max * lossMul(e, 'stam');
  e.brain = { flinch, down, notice: wake };
  e.hopCd = 2;
}

// 맞았을 때(parts.js·entity.js가 부름)
export function onHurt(e, dmg) {
  if (e.ms === 'dead') return;
  wake(e, true);
  if (!e.raging()) {
    e.rageAcc += dmg;
    if (e.rageAcc >= e.def.rage.gauge && e.ms !== 'down') enrage(e);
  }
  // 물러나기: 체력 문턱마다 한 번
  const W = e.def.withdraw, k = e.hp / e.maxHp;
  if (e.withdrawn < W.hpAt.length && k <= W.hpAt[e.withdrawn] && e.ms !== 'down') { e.withdrawn++; e.wantWithdraw = true; }
}

function wake(e, hurt) {
  if (e.aware || e.ms === 'dead') return;
  e.aware = true;
  if (e.atk) endAttack(e);
  setMS(e, 'notice'); e.noticeHurt = !!hurt;
}

function enrage(e) {
  e.rageT = e.def.rage.dur; e.rageAcc = 0;
  if (e.atk) endAttack(e);
  setMS(e, 'roar'); e.roarFor = 1.5; e.roarRage = true;
  // 포효하는 동안 벌집 방어막: 맞을수록 달아오르다 깨진다. 그동안 공격은 튕긴다(entity.js damageMonster)
  e.shieldT = e.roarFor; G.shieldFX?.(e, { dur: e.roarFor, r: e.radius * 1.75, h: 2.4 });
  G.banner(`${e.def.name} 분노`, '더 빠르고 강해집니다 · 뛰어올라 내려찍기를 씁니다');
}

export function flinch(e, dur) {
  if (e.ms === 'dead' || e.ms === 'down' || e.air) return;
  if (e.atk) endAttack(e);
  setMS(e, 'flinch'); e.flinchFor = dur;
  G.Snd.play('gore', 0.25, 0.7);
}
export function down(e, dur, why) {
  if (e.ms === 'dead' || e.air) return;
  if (e.atk) endAttack(e);
  setMS(e, 'down'); e.downFor = dur;
  G.dmgNumber(e, 0, true, why); G.addShake(0.4); G.Snd.thud?.(1); G.smokeFX(e.pos.clone().setY(0.3), 6, 1.2, 1.4);
  G.banner(`${e.def.name} ${why}`, '지금이 공격할 기회입니다');
}

// 플레이어를 알아챘는가: 보이는 거리·시야각, 가까우면 소리, 달리기·공격 소리는 더 멀리
function senses(e, dist, ang) {
  const S = e.def.detect, P = G.P;
  if (dist < S.see && Math.abs(ang) < S.fov / 2) return true;
  if (dist < S.hear) return true;
  const loud = P.sprint || (P.state !== 'idle' && P.state !== 'dead' && P.state !== 'nod');
  return loud && dist < S.hearLoud;
}

function roamPoint(e) {
  const r = G.RUN && G.RUN.room, hw = r ? r.hw - 3 : 10, hd = r ? r.hd - 3 : 10;
  return { x: rand(-hw, hw) * 0.8, z: rand(-hd, hd * 0.2) };
}

// 쓸 수 있는 공격 중 거리·각도가 맞는 것을 무게대로 고른다. 파괴된 부위로 하는 공격은 아예 후보에 없다(usable)
export function pickAttack(e, dist, ang) {
  const L = [];
  for (const [id, A] of Object.entries(e.def.attacks)) {
    if ((e.cdOf[id] || 0) > 0) continue;
    if (!usable(e, id)) continue;
    if (e.ms === 'tired' && (A.stam || 0) > 14) continue;     // 지치면 큰 공격을 못 한다
    if (dist < A.range[0] || dist > A.range[1]) continue;
    if (A.behind) { if (Math.abs(ang) < 1.0 && dist > 2.4) continue; }  // 꼬리: 옆·뒤나 아주 가까울 때
    else if (Math.abs(ang) > 1.3 && id !== 'pounce') continue;  // 앞 공격은 대충 앞을 보고 있을 때
    // 남은 무기에 더 기댄다: 앞발이 하나 부서지면 물기를, 머리가 부서지면 할퀴기를 더 자주
    let w = A.weight * (A.behind && Math.abs(ang) > 1.2 ? 2 : 1);
    if ((id === 'snap' || id === 'lunge') && (!intact(e, 'leg_fl') || !intact(e, 'leg_fr'))) w *= 1.5;
    if (id === 'clawX3' && !intact(e, 'head')) w *= 1.6;
    L.push([id, w]);
  }
  if (!L.length) return null;
  let x = Math.random() * L.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of L) { if ((x -= w) <= 0) return id; }
  return L[0][0];
}

// 한 프레임. d = 플레이어 쪽 벡터(xz), dist, tYaw = 플레이어 방향
export function think(e, dt, dist, tYaw) {
  const D = e.def, P = G.P, sp = D.speed;
  e.mt += dt; if (e.shieldT > 0) e.shieldT -= dt;
  for (const k in e.cdOf) e.cdOf[k] -= dt;
  if (e.rageT > 0) { e.rageT -= dt; if (e.rageT <= 0) G.banner(`${D.name} 진정`, '분노가 가라앉았습니다'); }
  e.rageAcc = Math.max(0, e.rageAcc - dt * D.rage.gauge / D.rage.window);
  const ang = angDiff(e.facing, tYaw), playerDown = P.state === 'dead';
  e.av.look = e.aware && !playerDown ? ang : 0; e.av.shake = 0; e.av.swipeK = e.atk ? e.av.swipeK : 0;
  if (playerDown && e.aware && e.ms !== 'dead') { e.aware = false; if (e.atk) endAttack(e); setMS(e, 'roam'); e.roamTo = roamPoint(e); }

  switch (e.ms) {
    case 'idle': {
      e.av.pose = 'sit';
      if (senses(e, dist, ang)) { wake(e); break; }
      if (e.mt > e.idleFor) { setMS(e, 'roam'); e.roamTo = roamPoint(e); }
      break;
    }
    case 'roam': {
      e.av.pose = 'idle';
      if (!playerDown && senses(e, dist, ang)) { wake(e); break; }
      const left = moveToward(e, e.roamTo.x, e.roamTo.z, sp.walk, dt);
      if (left < 0.6 || e.mt > 9) { setMS(e, 'idle'); e.idleFor = rand(2.5, 5); }
      break;
    }
    case 'notice': { // 돌아보고 → (처음엔) 포효
      e.av.pose = 'alert'; turn(e, tYaw, 4.5, dt);
      if (e.mt > (e.noticeHurt ? 0.25 : 0.55)) {
        if (!e.roared) { e.roared = true; setMS(e, 'roar'); e.roarFor = 1.4; e.roarRage = false; G.onDiscover(e); }
        else setMS(e, 'fight');
      }
      break;
    }
    case 'roar': {
      e.av.pose = 'roar'; e.av.shake = 1; turn(e, tYaw, 3, dt);
      if (e.mt < dt * 1.5) { G.Snd.play('roar', 0.6, e.roarRage ? 0.8 : 0.95) || G.Snd.boom(); G.addShake(0.6); G.smokeFX(e.body.bones.head.getWorldPosition(new G.THREE.Vector3()), 5, 0.6, 1.2); }
      if (e.mt > e.roarFor) setMS(e, 'fight');
      break;
    }
    case 'flinch': {
      e.av.pose = 'flinch';
      if (e.mt > e.flinchFor) setMS(e, e.stam <= 0 ? 'tired' : 'fight');
      break;
    }
    case 'hop': { // 뒤로 껑충 (뒷다리가 둘 다 멀쩡할 때만): 낮게 웅크렸다가 포물선으로
      const H = e.def.hop, k = Math.min(1, e.mt / H.dur);
      e.av.pose = 'hop'; e.av.actK = k;
      if (e.mt < dt * 1.5) { e.hopFrom = e.pos.clone(); e.hopDir = { x: -Math.sin(e.facing), z: -Math.cos(e.facing) }; G.Snd.whoosh?.(0, 0.2, 700, 300, 0.2); }
      const s = 1 - (1 - k) * (1 - k);
      e.pos.x = e.hopFrom.x + e.hopDir.x * H.dist * s; e.pos.z = e.hopFrom.z + e.hopDir.z * H.dist * s;
      e.av.air = Math.sin(k * Math.PI) * 0.9; e.air = k < 0.95;
      turn(e, tYaw, 3, dt);
      if (k >= 1) { e.air = false; e.av.air = 0; G.smokeFX(e.pos.clone().setY(0.2), 3, 0.6, 0.8); setMS(e, 'fight'); e.decideT = Math.min(e.decideT, 0.35); }
      break;
    }
    case 'down': {
      e.av.pose = 'down';
      if (Math.random() < dt * 3) { const h = e.body.bones.head.getWorldPosition(new G.THREE.Vector3()); G.emitSpark(h.x, h.y + 0.5, h.z, rand(-1, 1), 1.5, rand(-1, 1), 0.6, 0.6); }
      if (e.mt > e.downFor) { setMS(e, 'fight'); e.decideT = 0.5; G.Snd.play('roar', 0.3, 1.2); }
      break;
    }
    case 'withdraw': { // 플레이어 반대편 가장자리로 물러나 숨을 고른다 (도주 상태의 사냥터 판)
      e.av.pose = 'idle';
      const r = G.RUN && G.RUN.room, hw = r ? r.hw - 2.5 : 10, hd = r ? r.hd - 2.5 : 10;
      e.wTo ||= { x: -Math.sign(P.pos.x || 1) * hw * 0.85, z: -Math.sign(P.pos.z || 1) * hd * 0.85 };
      const left = moveToward(e, e.wTo.x, e.wTo.z, sp.run * 0.9 * e.spd(), dt);
      if (left < 1 || e.mt > D.withdraw.dur) { e.wTo = null; e.stam = Math.min(e.stamMax(), e.stam + 40); setMS(e, 'roar'); e.roarFor = 1.0; e.roarRage = false; }
      break;
    }
    case 'attack': {
      // 공격 뒤에는 한동안 거리를 재며 돈다 (분노 중엔 더 짧게) — 쉴 새 없이 몰아치지 않게
      if (!updateAttack(e, dt)) { setMS(e, e.stam <= 0 ? 'tired' : 'fight'); e.decideT = rand(1.0, 2.0) / (e.raging() ? 1.5 : 1); }
      break;
    }
    case 'tired': case 'fight': {
      if (e.wantWithdraw) { e.wantWithdraw = false; setMS(e, 'withdraw'); G.banner(`${D.name} 후퇴`, '상처를 입고 물러납니다'); break; }
      const tired = e.ms === 'tired';
      if (tired && e.mt > D.stamina.tiredDur) { e.stam = e.stamMax(); setMS(e, 'fight'); break; }
      if (!tired && e.stam <= 0) { setMS(e, 'tired'); G.dmgNumber(e, 0, false, '지침'); break; }
      e.av.pose = tired ? 'tired' : e.raging() ? 'prowl' : 'idle';
      const [near, far] = D.keep, spd = e.spd();
      // 돌기: 꼬리를 잃으면 뒤를 지킬 수단이 없어 몸을 더 빨리 돌려 정면으로 맞선다. 부서진 다리는 회전을 굼뜨게 한다
      const legsLost = ['leg_fl', 'leg_fr', 'leg_bl', 'leg_br'].filter(p => !intact(e, p)).length;
      const tr = (sp.turn || 3.8) * (e.raging() ? 1.3 : 1) * (tired ? 0.6 : 1) * (1 - 0.12 * legsLost) * (lost(e, 'tail') && Math.abs(ang) > 1.2 ? 1.5 : 1);
      turn(e, tYaw, tr, dt);
      e.decideT -= dt; e.strafeT -= dt; e.hopCd -= dt;
      // 너무 붙으면 뒤로 껑충 — 뒷다리가 부서지면 못 하고 뒷걸음질만 한다
      if (dist < near - 1.2 && e.hopCd <= 0 && !tired && e.def.hop && e.def.hop.needs.every(p => intact(e, p)) && Math.abs(ang) < 1.0 && Math.random() < dt * 1.5) {
        e.hopCd = e.def.hop.cd; setMS(e, 'hop'); break;
      }
      if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = rand(1.2, 2.8); }
      // 공격 기회: 쿨타임이 끝난 공격 중 거리·각도가 맞는 것
      if (e.decideT <= 0) {
        const id = pickAttack(e, dist, ang);
        if (id) { setMS(e, 'attack'); startAttack(e, id); break; }
        e.decideT = rand(0.3, 0.7);
      }
      // 움직임: 멀면 쫓고(추적), 너무 붙으면 물러나고, 사이에서는 옆으로 돈다
      const fx = Math.sin(tYaw), fz = Math.cos(tYaw);
      if (dist > far + 2) { moveToward(e, P.pos.x, P.pos.z, sp.run * spd, dt); e.chasing = true; }
      else if (dist < near - 0.6) { e.pos.x -= fx * sp.strafe * spd * dt * 0.9; e.pos.z -= fz * sp.strafe * spd * dt * 0.9; e.chasing = false; }
      else {
        e.chasing = false;
        const s = sp.strafe * spd * 0.75, toward = dist > (near + far) / 2 ? 0.35 : -0.15;
        e.pos.x += (fz * e.strafe + fx * toward) * s * dt; e.pos.z += (-fx * e.strafe + fz * toward) * s * dt;
      }
      break;
    }
    case 'dead': e.av.pose = 'dead'; break;
  }
  e.av.speed = e.mv.length();
}
