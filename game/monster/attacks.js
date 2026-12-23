// 공격 실행기: 예고(자세 + 바닥 경고) → 판정(실제로 휘두르는 뼈의 구) → 빈틈.
// 경고 크기는 판정 구의 경로에서 계산한다: 붉은 칸 밖에 있으면 맞지 않는다.
//
// 바닥 경고는 빨강 한 색, 투명도만으로 「언제」를 알려 준다 (색 바뀜·깜빡임·몸 번쩍임 없음):
//   준비  아주 옅게 (0.05 → 0.18)          ← 몬스터가 아직 겨누는 중: 지금 피하면 따라온다
//   임박  마지막 IMM초 동안 점점 진해짐 (0.18 → 0.9)  ← 겨누기가 멈춤. 거의 불투명해질 때(≈0.7, 타격 0.1초 전) 구르면 피한다
//   타격  완전히 선명 (1.0) + 타격 효과
//   끝    FADE초 동안 부드럽게 사라짐
// 임박 구간은 모든 공격이 같은 길이라서, 한 번 익히면 어떤 공격이든 같은 리듬으로 피한다.
import { G } from '../bridge.js';
import { intact, lossMul } from './parts.js';

export const IMM = 0.4, FADE = 0.32;
const PLAYER_R = 0.4, PLAYER_H = 1.8;
const _v = () => new G.THREE.Vector3();

// 남은 시간 r(초)에서의 경고 진하기. tell = 예고 전체 길이
export function tellOp(r, tell) {
  if (r >= IMM) { const prep = Math.max(1e-3, tell - IMM), k = Math.min(1, Math.max(0, 1 - (r - IMM) / prep)); return 0.05 + 0.13 * k; }
  const k = 1 - Math.max(0, r) / IMM; return 0.18 + 0.72 * Math.pow(k, 1.15);
}

// ---- 바닥 경고 메시 (공유 지오메트리, 재질은 경고마다 하나 — 채움과 테두리가 같은 재질 = 같은 색)
let GEO = null;
function geos() {
  if (GEO) return GEO;
  const T = G.THREE;
  GEO = {
    line: new T.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2),   // 길이 1(+z) · 폭 1
    disc: new T.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    ring: new T.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2)
  };
  return GEO;
}
const secGeo = {};
// 부채꼴: 앞(+z) 기준 a0(오른쪽 −) ~ a1(왼쪽 +) 라디안. 원판 (cosθ, sinθ) → 눕히면 (cosθ, 0, −sinθ): 앞은 θ = −π/2, 왼쪽(+x)은 θ = 0
function sectorGeo(a0, a1) {
  const k = a0.toFixed(2) + ',' + a1.toFixed(2);
  return secGeo[k] ||= new G.THREE.CircleGeometry(1, 28, -Math.PI / 2 + a0, a1 - a0).rotateX(-Math.PI / 2);
}
function makeWarn(kind, size) {
  const T = G.THREE, g = new T.Group(), mat = G.dangerMat();
  mat.side = T.DoubleSide;
  const gg = geos(), ms = [];
  if (kind === 'line') { const a = new T.Mesh(gg.line, mat); a.scale.set(size.w * 2, 1, size.len); ms.push(a); }
  else if (kind === 'sector') { const a = new T.Mesh(sectorGeo(size.a0, size.a1), mat); a.scale.setScalar(size.r); ms.push(a); }
  else { const a = new T.Mesh(gg.disc, mat), b = new T.Mesh(gg.ring, mat); a.scale.setScalar(size.r); b.scale.setScalar(size.r); b.position.y = 0.005; ms.push(a, b); }
  for (const m of ms) { m.position.y += 0.035; m.renderOrder = 2; g.add(m); }
  G.scene.add(g);
  const w = { g, kind, op: 0, set(op) { w.op = op; mat.opacity = op; g.visible = op > 0.004; }, dispose() { G.scene.remove(g); mat.dispose(); } };
  w.set(0);
  return w;
}
// 공격이 끝난 경고는 바로 지우지 않고 FADE초 동안 사라지게 둔다
const FADING = [];
function fadeOut(w) { if (w) FADING.push({ w, o: w.op, t: 0 }); }
export function tickWarnings(dt) {
  for (let i = FADING.length - 1; i >= 0; i--) {
    const f = FADING[i]; f.t += dt;
    const k = Math.min(1, f.t / FADE);
    f.w.set(f.o * (1 - k) * (1 - k));
    if (k >= 1) { f.w.dispose(); FADING.splice(i, 1); }
  }
}
export function clearWarnings() { for (const f of FADING) f.w.dispose(); FADING.length = 0; }
export const fadingWarnings = () => FADING.length; // 회귀 테스트: 방을 옮긴 뒤 남은 경고 수

// ---- 판정: 공격 뼈의 구 vs 플레이어(원기둥). 구르기 무적이면 「완벽 회피」 한 번
// sweep: 이번 프레임에 몸이 돈 각(라디안). 빨리 도는 공격은 구가 한 프레임에 1m 넘게 건너뛰므로 그 사이를 잘게 나눠 본다
function testHit(e, atk, list, dmg, power, sweep = 0) {
  // 구르기로 한 번 흘린 공격은 그 휘두름이 끝날 때까지 다시 맞지 않는다 (무적이 끝난 뒤 같은 돌진에 뒤늦게 맞는 일 없음).
  // 연속 할퀴기는 한 번 긁을 때마다 hitDone·dodged가 초기화돼서, 매번 따로 피해야 한다
  const P = G.P; if (atk.hitDone || atk.dodged || P.state === 'dead') return false;
  const size = e.def.size || 1;
  for (const [bone, r0] of list) {
    const r = r0 * size;
    const sp = e.sph.find(s => s.boneName === bone);
    if (sp && sp.cut) continue;
    const p = sp ? sp.p : e.body.bones[bone].getWorldPosition(atk._t ||= _v());
    const dy = p.y < 0 ? -p.y : p.y > PLAYER_H ? p.y - PLAYER_H : 0;
    // 구 위치(지난 프레임 자세)를 몸 중심으로 0 → sweep만큼 돌려 가며 본다
    const ox = p.x - e.pos.x, oz = p.z - e.pos.z, n = sweep ? Math.ceil(Math.abs(sweep) / 0.12) : 0;
    let touch = false;
    for (let i = n ? 1 : 0; i <= n && !touch; i++) {
      const q = n ? sweep * i / n : 0, c = Math.cos(q), s = Math.sin(q);
      const x = e.pos.x + ox * c + oz * s, z = e.pos.z - ox * s + oz * c;
      touch = Math.hypot(Math.max(0, Math.hypot(x - P.pos.x, z - P.pos.z) - PLAYER_R), dy) <= r;
    }
    if (!touch) continue;
    if (P.inv > 0) {
      if (P.state === 'dash' && !atk.dodged) { atk.dodged = true; G.onPerfectDodge(e); }
      return false;
    }
    atk.hitDone = true;
    const dir = new G.THREE.Vector3(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z); if (dir.lengthSq() < 1e-4) dir.set(Math.sin(e.facing), 0, Math.cos(e.facing)); dir.normalize();
    G.hurtPlayer(dmg * e.atkMul(), dir);
    G.addShake(power === 'heavy' ? 0.35 : 0.15);
    return true;
  }
  return false;
}

// 공격 뼈가 몸 중심에서 닿는 가장 먼 거리(바닥 기준) + 구 반지름 + 플레이어 반지름
function reachOf(e, list) {
  let m = 0;
  for (const [bone, r] of list) {
    const sp = e.sph.find(s => s.boneName === bone); if (sp && sp.cut) continue;
    const p = e.body.bones[bone].getWorldPosition(_v());
    m = Math.max(m, Math.hypot(p.x - e.root.position.x, p.z - e.root.position.z) + r * (e.def.size || 1));
  }
  return m + PLAYER_R;
}

const fwd = y => ({ x: Math.sin(y), z: Math.cos(y) });
const angTo = (e, p) => Math.atan2(p.x - e.pos.x, p.z - e.pos.z);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function turn(e, to, rate, dt) { const d = angDiff(e.facing, to); e.facing += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
const place = (e, a) => { if (a.warn) { a.warn.g.position.set(e.pos.x, 0, e.pos.z); a.warn.g.rotation.y = e.facing; } };
const red = () => new G.THREE.Color(1.4, 0.3, 0.2), hot = () => new G.THREE.Color(1.6, 1.4, 1.2), pale = () => new G.THREE.Color(1.2, 1.25, 1.35);

// 이 공격을 지금 쓸 수 있나: 쓰는 부위가 멀쩡한가 (파괴된 부위로는 공격하지 않는다)
export function usable(e, id) {
  const A = e.def.attacks[id];
  if (A.rageOnly && !e.raging()) return false;
  if (A.needs && !A.needs.every(p => intact(e, p))) return false;
  if (A.needsAny && !A.needsAny.some(p => intact(e, p))) return false;
  if (A.onlyIf && !A.onlyIf.every(p => !intact(e, p))) return false;
  return true;
}

// 일직선 돌진 (물기·박치기 공용): 길이 = 돌진 거리 + 앞으로 나온 몸 · 폭 = 가장 넓은 판정 구 + 플레이어
function rush(pose) {
  return {
    start(e, a) {
      const A = a.A, s = e.def.size || 1;
      a.dist = A.dist * lossMul(e, 'lunge');          // 앞다리가 부서지면 짧게 덮친다
      a.len = a.dist + 2.0 * s; a.w = Math.max(...A.hit.map(h => h[1])) * s + PLAYER_R;
    },
    tell(e, a, dt, r) {
      e.av.pose = pose + 'Tell';
      if (r > IMM) turn(e, angTo(e, G.P.pos), 5, dt);  // 임박 구간부터는 방향을 고정한다
      a.warn ||= makeWarn('line', { len: a.len, w: a.w }); place(e, a);
    },
    go(e, a) {
      a.from = e.pos.clone(); a.dir = fwd(e.facing);
      G.Snd.play('dash', 0.5, 0.7) || G.Snd.whoosh(0, 0.25, 300, 1400, 0.3); G.Snd.play('roar', 0.25, pose === 'lunge' ? 1.5 : 1.1);
      const f = new G.THREE.Vector3(a.dir.x, 0, a.dir.z);
      G.streakFX(e.pos.clone().setY(0.9 * (e.def.size || 1)), f, a.len, 0.5, 0.3, red(), hot());
      G.smokeFX(e.pos.clone().setY(0.2), 4, 0.6, 0.9);
    },
    act(e, a, dt, k) {
      e.av.pose = pose; e.av.actK = k;
      const s = 1 - (1 - k) * (1 - k);
      e.pos.x = a.from.x + a.dir.x * a.dist * s; e.pos.z = a.from.z + a.dir.z * a.dist * s;
      testHit(e, a, a.A.hit, a.A.dmg, a.A.power);
    }
  };
}

export const RUN = {
  lunge: rush('lunge'),
  ram: rush('ram'),
  snap: {
    start(e, a) { const s = e.def.size || 1; a.r = e.body.measure('snap', () => reachOf(e, a.A.hit)) + (a.A.reach || 0) * s * 0.5; a.half = a.A.half; },
    tell(e, a, dt, r) {
      e.av.pose = 'snapTell'; if (r > IMM) turn(e, angTo(e, G.P.pos), 6, dt);
      a.warn ||= makeWarn('sector', { r: a.r, a0: -a.half, a1: a.half }); place(e, a);
    },
    go(e, a) { G.Snd.play('gore', 0.3, 1.3); G.Snd.whoosh(0, 0.12, 800, 2000, 0.25); },
    act(e, a, dt, k) {
      e.av.pose = 'snap'; e.av.actK = k;
      const f = fwd(e.facing); e.pos.x += f.x * dt * (a.A.reach || 1) / a.A.dur; e.pos.z += f.z * dt * (a.A.reach || 1) / a.A.dur;
      testHit(e, a, a.A.hit, a.A.dmg, a.A.power);
    }
  },
  clawX3: {
    // 남은 앞발로만: 둘 다 멀쩡하면 왼·오·왼, 한쪽만 남으면 그 발로 두 번
    start(e, a) {
      const L = intact(e, 'leg_fl'), R = intact(e, 'leg_fr');
      a.seq = L && R ? ['leg_fl', 'leg_fr', 'leg_fl'] : L ? ['leg_fl', 'leg_fl'] : ['leg_fr', 'leg_fr'];
      e.av.clawSide = L && R ? 0 : L ? 1 : -1;            // 한 발로 설 때 몸이 기우는 쪽
      const [w, s, f] = a.A.swipe; a.P = w + s + f;         // 한 번 = 바람(들어올림) + 타격 + 마무리
      a.dur = a.seq.length * a.P - w;                        // 첫 할퀴기의 바람은 예고 자세가 대신함
      const size = e.def.size || 1; a.r = 2.35 * size + 0.6 * size + PLAYER_R;
      a.warns = {};
    },
    side(id) { return id === 'leg_fl' ? 1 : -1; },
    // 부채꼴: 그 발이 바깥 위에서 안쪽으로 긁어 내리는 범위 (몸 가운데를 조금 넘어감)
    warn(a, id) {
      if (a.warns[id]) return a.warns[id];
      const s = this.side(id);
      return a.warns[id] = makeWarn('sector', { r: a.r, a0: s > 0 ? -0.3 : -1.0, a1: s > 0 ? 1.0 : 0.3 });
    },
    // 할퀴기마다 진하기: 들어올림(옅게→진하게) → 타격(선명) → 마무리(사라짐).
    // 할퀴기 i의 타격 시작 = i × P (판정 단계 기준), 들어올림은 그 w초 앞. tAct = null이면 예고 중
    ops(e, a, tAct) {
      const [w, s] = a.A.swipe, out = {};
      for (const id of new Set(a.seq)) out[id] = 0;
      a.seq.forEach((id, i) => {
        const ts = i * a.P, tw = ts - w;
        let o;
        if (tAct == null) o = i === 0 ? 0 : 0.05;           // 예고 중: 첫 발은 tellOp(아래 tell), 나머지는 아주 옅게 미리 보임
        else if (tAct < tw) o = 0.05;
        else if (tAct < ts) o = 0.15 + 0.75 * Math.pow((tAct - tw) / w, 1.15);
        else if (tAct < ts + s) o = 1;
        else o = Math.max(0, 1 - (tAct - ts - s) / FADE);
        out[id] = Math.max(out[id], o);
      });
      return out;
    },
    tell(e, a, dt, r) {
      e.av.pose = 'clawTell'; if (r > IMM) turn(e, angTo(e, G.P.pos), 6, dt);
      const o = this.ops(e, a, null), first = a.seq[0];
      for (const id in o) { const w = this.warn(a, id); w.g.position.set(e.pos.x, 0, e.pos.z); w.g.rotation.y = e.facing; w.set(id === first ? tellOp(r, a.tell) : o[id]); }
      e.av.swipe = this.side(first); e.av.swipeK = 0; e.av.swipeUp = Math.min(1, 1 - r / a.tell + 0.2);
    },
    go(e, a) { a.sw = -1; },
    act(e, a, dt, k, t) {
      const [w, s] = a.A.swipe;
      const i = Math.min(a.seq.length - 1, Math.max(0, Math.floor((t + w) / a.P))), ts = i * a.P, id = a.seq[i];
      if (i !== a.sw) { a.sw = i; a.hitDone = false; a.dodged = false; a.fx = false; }
      // 자세: 들어올림 → 긁기 → 마무리
      e.av.pose = 'claw'; e.av.swipe = this.side(id);
      e.av.swipeUp = t < ts ? (t - (ts - w)) / w : 1; e.av.swipeK = t < ts ? 0 : Math.min(1, (t - ts) / (s + 0.06));
      if (t < ts) turn(e, angTo(e, G.P.pos), 4, dt);      // 들어올리는 동안만 다시 겨눔
      const f = fwd(e.facing); e.pos.x += f.x * dt * 1.6; e.pos.z += f.z * dt * 1.6;
      const o = this.ops(e, a, t);
      for (const pid in o) { const ww = this.warn(a, pid); ww.g.position.set(e.pos.x, 0, e.pos.z); ww.g.rotation.y = e.facing; ww.set(o[pid]); }
      if (t >= ts && t < ts + s) {
        if (!a.fx) {
          a.fx = true; G.Snd.whoosh(0, 0.16, 900, 2600, 0.28); G.Snd.play('swing', 0.3, 0.8);
          const sz = e.def.size || 1, sd = this.side(id);
          G.arcFX({ pos: e.pos.clone().setY(0.9 * sz), yaw: e.facing, mode: 'flat', r0: 1.2 * sz, r1: 2.6 * sz, a0: sd > 0 ? 1.0 : -0.3, a1: sd > 0 ? -0.3 : 1.0, sweep: 0.08, dur: 0.22, tilt: sd * 0.5, col: pale(), hot: hot(), fringe: pale(), fade: 0.7 });
        }
        testHit(e, a, [a.A.hit[id]], a.A.dmg, a.A.power);
      }
    },
    finish(e, a) { for (const id in a.warns) fadeOut(a.warns[id]); a.warns = {}; e.av.swipeK = 0; e.av.swipeUp = 0; e.av.clawSide = 0; }
  },
  tailSpin: {
    start(e, a) { a.dirS = Math.random() < 0.5 ? 1 : -1; e.av.spinDir = a.dirS; },
    tell(e, a, dt, r) {
      e.av.pose = 'spinTell';
      // 반경 = 회전 자세에서 꼬리 판정 구가 닿는 가장 먼 곳
      if (!a.warn) { a.r = e.body.measure('spin', () => reachOf(e, a.A.hit)); a.warn = makeWarn('ring', { r: a.r }); }
      a.warn.g.position.set(e.pos.x, 0, e.pos.z);
    },
    go(e, a) {
      a.y0 = e.facing; G.Snd.whoosh(0, 0.5, 400, 2400, 0.36);
      G.arcFX({ pos: e.pos.clone().setY(0.7), yaw: e.facing + Math.PI, mode: 'flat', r0: a.r * 0.45, r1: a.r - PLAYER_R, a0: 0, a1: a.dirS * Math.PI * 2, sweep: a.A.dur * 0.5, dur: a.A.dur + 0.15, col: pale(), hot: hot(), fringe: pale(), fade: 0.6 });
    },
    act(e, a, dt, k) {
      e.av.pose = 'spin';
      // 처음이 빠르다(0.15초에 ~270°): 어디 서 있든 「경고가 선명해진 직후」에 맞는다 → 같은 리듬으로 피함
      const y = a.y0 + a.dirS * Math.PI * 2 * (1 - (1 - k) ** 4), sweep = y - e.facing;
      e.facing = y;
      a.warn.g.position.set(e.pos.x, 0, e.pos.z);
      testHit(e, a, a.A.hit, a.A.dmg, a.A.power, sweep);
    }
  },
  pounce: {
    // 맞는 순간 = 착지. 그래서 예고는 체공 시간까지 이어서 진해진다
    preHit: true,
    start(e, a) { a.target = G.P.pos.clone(); },
    tell(e, a, dt, r) {
      e.av.pose = 'pounceTell'; turn(e, angTo(e, G.P.pos), 6, dt);
      if (r > IMM) a.target.lerp(G.P.pos, 1 - Math.exp(-10 * dt));   // 원이 플레이어를 따라오다 임박 구간에 멈춘다
      G.confine(a.target, 1.2, false);
      a.warn ||= makeWarn('circle', { r: a.A.land + PLAYER_R });
      a.warn.g.position.set(a.target.x, 0, a.target.z);
    },
    go(e, a) { a.from = e.pos.clone(); e.facing = angTo(e, a.target); e.air = true; G.Snd.whoosh(0, 0.3, 500, 1600, 0.3); },
    act(e, a, dt, k) {
      e.av.pose = 'pounce'; e.av.actK = k;
      e.pos.lerpVectors(a.from, a.target, k); e.av.air = Math.sin(k * Math.PI) * 3.2;
      if (k >= 1 && !a.landed) {
        a.landed = true; e.air = false; e.av.air = 0; a.warn.set(1);
        const c = a.target.clone().setY(0.1);
        G.arcFX({ pos: c.clone().setY(0.06), yaw: 0, mode: 'flat', r0: 0.4, r1: a.A.land * 0.5, a0: 0, a1: Math.PI * 2, sweep: 0.04, dur: 0.4, grow: 2.2, fade: 0.55 });
        G.smokeFX(c, 6, 1.2, 1.4); G.burst(c, new G.THREE.Vector3(0, 1, 0), 40, 7, 0.9, 2, 0.6);
        G.addShake(0.5); G.Snd.boom(); G.Snd.thud?.(0.9);
        const P = G.P, d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
        if (d < a.A.land + PLAYER_R && P.state !== 'dead') {
          if (P.inv > 0) { if (P.state === 'dash') G.onPerfectDodge(e); }
          else { const dir = new G.THREE.Vector3(P.pos.x - c.x, 0, P.pos.z - c.z); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize(); G.hurtPlayer(a.A.dmg * e.atkMul(), dir); }
        }
      }
    },
    end(e) { e.air = false; e.av.air = 0; }
  }
};

export function startAttack(e, id) {
  if (e.atk) endAttack(e); // 겹쳐 시작하면 앞 공격의 경고부터 지운다
  const A = e.def.attacks[id];
  // 앞다리가 부서지면 돌진 준비가 굼떠진다
  const tell = A.tell * e.tellMul() * (id === 'lunge' || id === 'ram' ? 1 / Math.max(0.5, lossMul(e, 'lunge')) ** 0.35 : 1);
  const a = { id, A, ph: 'tell', t: 0, tell, hitDone: false, dodged: false, warn: null };
  e.atk = a; e.cdOf[id] = A.cd; e.stam = Math.max(0, e.stam - (A.stam || 0));
  e.state = 'tell'; e.t = 0; e.windDur = tell; // (엔진의 'windup' 흰 깜빡임은 몬스터에 쓰지 않는다 — 예고는 바닥 경고의 투명도로만)
  RUN[id].start(e, a);
  a.dur = a.dur || A.dur;
  G.Snd.servo?.(0, 0.5, 1.2);
}

// 한 프레임. 끝나면 false
export function updateAttack(e, dt) {
  const a = e.atk; if (!a) return false;
  const R = RUN[a.id];
  a.t += dt;
  if (a.ph === 'tell') {
    const r = Math.max(0, a.tell - a.t) + (R.preHit ? a.dur : 0);
    R.tell(e, a, dt, Math.max(0, a.tell - a.t));
    if (a.warn) a.warn.set(tellOp(r, a.tell + (R.preHit ? a.dur : 0)));
    if (a.t >= a.tell) { a.ph = 'act'; a.t = 0; e.state = 'strike'; e.t = 0; R.go(e, a); if (a.warn && !R.preHit) a.warn.set(1); }
  } else if (a.ph === 'act') {
    const k = Math.min(1, a.t / a.dur);
    R.act(e, a, dt, k, a.t);
    if (R.preHit && a.warn && !a.landed) a.warn.set(tellOp(a.dur * (1 - k), a.tell + a.dur));
    if (a.t >= a.dur) { a.ph = 'rec'; a.t = 0; e.state = 'recover'; e.t = 0; finish(e, a); }
  } else {
    e.av.pose = a.id === 'lunge' || a.id === 'ram' ? 'skid' : 'recover';
    if (a.t >= a.A.recover) { endAttack(e); return false; }
  }
  return true;
}
function finish(e, a) {
  const R = RUN[a.id];
  R.end?.(e, a); R.finish?.(e, a);
  if (a.warn) { fadeOut(a.warn); a.warn = null; }
}

// 끊기(경직·기절·죽음): 경고는 부드럽게 사라지고, 공중이면 내려놓는다
export function endAttack(e) {
  const a = e.atk; if (!a) return;
  if (a.ph !== 'rec') finish(e, a);
  e.atk = null; e.state = 'walk'; e.av.swipeK = 0; e.av.swipeUp = 0; e.av.actK = 0;
}
