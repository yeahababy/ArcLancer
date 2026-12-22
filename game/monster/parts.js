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

// 부위가 멀쩡한가 / 그 기능이 남았는가 (brain·attacks·몸이 묻는다)
export const intact = (e, id) => !e.partSt[id] || !e.partSt[id].broken;
export const lost = (e, what) => Object.entries(e.def.parts).some(([id, P]) => e.partSt[id].broken && P.lose && P.lose[what]);
// 부서진 부위들의 효과를 곱해 한 값으로 (move·lunge·guard·stam…)
export function lossMul(e, what) {
  let m = 1;
  for (const [id, P] of Object.entries(e.def.parts)) if (e.partSt[id].broken && P.lose && typeof P.lose[what] === 'number') m *= P.lose[what];
  return m;
}
// 부위 내구도 남은 비율 0..1
export const durability = (e, id) => { const P = e.def.parts[id], st = e.partSt[id]; return st.broken ? 0 : Math.max(0, 1 - st.dmg / P.hp); };

// 부위 파괴: 그 부위 갑주가 실제로 떨어져 나가고, 데이터의 lose가 기능을 빼앗고, 그 자리에서 전리품이 튄다
export function breakPart(e, id) {
  const P = e.def.parts[id], st = e.partSt[id]; if (st.broken) return;
  st.broken = true; st.dmg = P.hp; e.broken = (e.broken || 0) + 1;
  const T = G.THREE, L = P.lose || {}, pl = e.body.plates;
  const at = new T.Vector3(); partCenter(e, id, at);
  for (const name of P.plates || []) {
    const g = pl[name]; if (!g || !g.visible) continue;
    g.getWorldPosition(at); g.visible = false;
    dropPiece(e, g, at); // 떨어진 갑주는 바닥에 모양만 남는다 (전리품은 따로 튐)
  }
  if (P.cut) for (const sp of e.sph) if (P.cut.includes(sp.boneName)) sp.cut = true;
  if (L.stun) e.stunAt *= L.stun;
  if (L.topple) e.toppleAt *= L.topple;
  if (L.stam) e.stam = Math.min(e.stam, e.def.stamina.max * lossMul(e, 'stam'));
  e.body.setBroken?.(id, true);   // 몸 애니메이션: 절뚝임·끌기·턱 늘어짐·꼬리 내림
  // 연출: 파편·불티·짧은 정지·소리 + 부위 이름과 잃은 기능
  G.chunksFX(at.clone(), 14, 1.0); G.burst(at.clone(), null, 60, 9, 0.7, 3, 0.8);
  G.addHitstop(0.12); G.addShake(0.45); G.setSlowmo(0.25);
  G.Snd.shatter(); G.Snd.play('ring', 0.45, 0.75) || G.Snd.metal(0.8); G.Snd.play('gore', 0.3, 0.8);
  G.dmgNumber(e, 0, true, `${P.name} 파괴`);
  G.banner(`${P.name} 파괴`, P.loseText || '');
  G.onPartBroken?.(e, id, at.clone());   // 사냥 모듈: 부위 전리품을 바닥에 떨어뜨림
  // 파괴는 큰 경직 (넘어진 중이면 그대로)
  e.brain.flinch(e, 1.1);
}
function dropPiece(e, g, at) {
  const piece = g.clone(true); piece.visible = true;
  G.scene.add(piece); piece.position.copy(at).setY(0.15); piece.rotation.set(Math.random() * 0.6, Math.random() * 6, Math.random() * 0.6);
  piece.scale.setScalar(e.def.size || 1);
  (e.debris ||= []).push(piece);
}

// 무기 피해 → 체력·부위. 부위 내구도와 몬스터 체력은 따로 깎인다. 돌려주는 값: 몬스터 체력에서 깎을 피해
export function hitPart(e, dmg, id, power) {
  const P = e.def.parts[id] || e.def.parts.body, st = e.partSt[id] || e.partSt.body;
  dmg *= P.mul * lossMul(e, 'guard');   // 몸통 갑주가 벗겨지면 어디를 맞아도 더 아프다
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
