// 부위: 판정 구의 위치 갱신, 무기가 닿은 부위 찾기, 부위 피해·경직·기절·넘어짐·파괴.
import { G } from '../bridge.js';

// 몸 애니메이션이 끝난 뒤 매 프레임: 부위 구의 월드 위치를 갱신 (잘린 뼈의 구는 빠진다)
export function updateSpheres(e) {
  e.root.updateMatrixWorld(true);
  for (const s of e.sph) { if (s.cut) continue; s.bone.getWorldPosition(s.p); }
}

export function initParts(e) {
  const T = G.THREE;
  e.sph = []; e.partSt = {};
  for (const [id, P] of Object.entries(e.def.parts)) {
    e.partSt[id] = { dmg: 0, flinch: 0, broken: false, hits: 0 };
    for (const [bone, r] of P.spheres) e.sph.push({ part: id, boneName: bone, bone: e.body.bones[bone], r: r * (e.def.size || 1), p: new T.Vector3(), cut: false });
  }
}

const _p = { x: 0, y: 0, z: 0 };
// 무기 한 자루(손잡이 g → 끝 t, 지난 프레임 pg → pt)를 쓸어 닿은 첫 부위. prefer(락온한 부위)는 조금 넉넉하게 잡는다
export function sweepContact(e, o, prefer) {
  for (let k = 1; k <= 4; k++) {
    const f = k / 4;
    const ax = o.pg.x + (o.g.x - o.pg.x) * f, ay = o.pg.y + (o.g.y - o.pg.y) * f, az = o.pg.z + (o.g.z - o.pg.z) * f;
    const bx = o.pt.x + (o.t.x - o.pt.x) * f, by = o.pt.y + (o.t.y - o.pt.y) * f, bz = o.pt.z + (o.t.z - o.pt.z) * f;
    let best = null, bd = Infinity;
    for (const s of [1, 0.8, 0.6, 0.4]) {
      _p.x = ax + (bx - ax) * s; _p.y = ay + (by - ay) * s; _p.z = az + (bz - az) * s;
      if (_p.y < -0.4) continue;
      for (const sp of e.sph) {
        if (sp.cut) continue;
        const d = Math.hypot(_p.x - sp.p.x, _p.y - sp.p.y, _p.z - sp.p.z), pad = sp.part === prefer ? 0.3 : 0.18;
        const m = d - sp.r - pad;
        if (m < 0 && m - (sp.part === prefer ? 0.25 : 0) < bd) { bd = m - (sp.part === prefer ? 0.25 : 0); best = { at: new G.THREE.Vector3(_p.x, _p.y, _p.z), part: sp.part }; }
      }
    }
    if (best) return best;
  }
  return null;
}

// 부채꼴·직선·바닥 충격처럼 점으로 맞는 공격: 맞은 지점에서 가장 가까운 부위 (락온 부위가 비슷하게 가까우면 그쪽)
export function nearestPart(e, pt, prefer) {
  let best = 'body', bd = Infinity, pd = Infinity;
  for (const sp of e.sph) {
    if (sp.cut) continue;
    const d = Math.hypot(pt.x - sp.p.x, (pt.y ?? 1) - sp.p.y, pt.z - sp.p.z) - sp.r;
    if (d < bd) { bd = d; best = sp.part; }
    if (sp.part === prefer && d < pd) pd = d;
  }
  return prefer && pd < bd + 0.9 ? prefer : best;
}

// 부위 판정 구들의 중심 (락온 표시·조준용)
export function partCenter(e, id, out) {
  let n = 0; out.set(0, 0, 0);
  for (const sp of e.sph) if (sp.part === id && !sp.cut) { out.add(sp.p); n++; }
  if (!n) return null;
  return out.divideScalar(n);
}

// 부위 파괴: 그 부위 모양이 실제로 바뀌고(판·칼날이 떨어져 나감), 데이터의 brk가 행동 수치를 바꾼다
export function breakPart(e, id) {
  const P = e.def.parts[id], st = e.partSt[id]; if (st.broken) return;
  st.broken = true; e.broken = (e.broken || 0) + 1;
  const T = G.THREE, b = P.brk || {}, pl = e.body.plates;
  const groups = id === 'head' ? [pl.helm] : id === 'foreleg' ? [pl.leg_fl, pl.leg_fr] : id === 'tail' ? [pl.blade] : [];
  const at = new T.Vector3();
  for (const g of groups) {
    if (!g || !g.visible) continue;
    g.getWorldPosition(at); g.visible = false;
    // 떨어진 조각: 같은 모양을 바닥에 남긴다 (꼬리 칼날은 갈무리 대상이 아니라 보상으로 바로 들어오고, 모양만 남음)
    if (id === 'tail') dropPiece(e, g, at);
  }
  if (!groups.length) partCenter(e, id, at);
  if (b.cut) for (const sp of e.sph) if (sp.boneName === b.cut) sp.cut = true;
  if (b.speed) e.speedMul *= b.speed;
  if (b.limp) e.av.limp = true;
  if (b.stunAt) e.stunAt *= b.stunAt;
  if (b.toppleAt) e.toppleAt *= b.toppleAt;
  if (b.bite) e.biteMul *= b.bite;
  if (b.spinDmg) e.spinMul = (e.spinMul || 1) * b.spinDmg;
  // 연출: 파편·불티·번쩍임·짧은 정지·소리 + 부위 이름
  G.chunksFX(at.clone(), 14, 1.0); G.burst(at.clone(), null, 60, 9, 0.7, 3, 0.8); G.flareFX(at.clone(), 1.6, 0.3, 0.03);
  G.addHitstop(0.12); G.addShake(0.45); G.setSlowmo(0.25);
  G.Snd.shatter(); G.Snd.play('ring', 0.45, 0.75) || G.Snd.metal(0.8); G.Snd.play('gore', 0.3, 0.8);
  G.dmgNumber(e, 0, true, b.name || `${P.name} 파괴`);
  G.banner(`${P.name} 파괴`, breakText(id, b));
  if (P.reward) (e.loot ||= []).push({ id: P.reward[0], n: P.reward[1], why: `${P.name} 파괴` });
  // 파괴는 큰 경직
  e.brain.flinch(e, 1.1);
}
function breakText(id, b) {
  const t = [];
  if (b.bite) t.push('물기 피해 감소'); if (b.stunAt) t.push('기절이 쉬워짐');
  if (b.speed) t.push('움직임이 느려짐'); if (b.toppleAt) t.push('잘 넘어짐');
  if (b.cut) t.push(b.spinDmg ? '꼬리 회전이 짧고 약해짐' : '꼬리 회전 공격이 짧아짐');
  return t.join(' · ');
}
function dropPiece(e, g, at) {
  const piece = g.clone(true); piece.visible = true;
  G.scene.add(piece); piece.position.copy(at).setY(0.12); piece.rotation.set(Math.PI / 2, Math.random() * 6, 0);
  (e.debris ||= []).push(piece);
}

// 무기 피해 → 체력·부위. 돌려주는 값: 실제 피해
export function hitPart(e, dmg, id, power) {
  const P = e.def.parts[id] || e.def.parts.body, st = e.partSt[id] || e.partSt.body;
  dmg *= P.mul;
  st.hits++;
  if (P.hp > 0 && !st.broken) { st.dmg += dmg; if (st.dmg >= P.hp) breakPart(e, id); }
  // 짧은 경직: 한 부위에 쌓인 피해 (강타일수록 많이)
  st.flinch += dmg * (power >= 8 ? 1.6 : 1);
  if (st.flinch >= e.def.flinch.at) { st.flinch = 0; e.brain.flinch(e, e.def.flinch.dur); }
  // 기절(머리)·넘어짐(앞다리)
  if (P.stun) { e.stunAcc += dmg * (power >= 8 ? 1.5 : 1); if (e.stunAcc >= e.stunAt) { e.stunAcc = 0; e.stunAt *= e.def.stun.grow; e.brain.down(e, e.def.stun.dur, '기절'); } }
  if (P.topple) { e.toppleAcc += dmg; if (e.toppleAcc >= e.toppleAt) { e.toppleAcc = 0; e.toppleAt *= e.def.topple.grow; e.brain.down(e, e.def.topple.dur, '넘어짐'); } }
  return dmg;
}
