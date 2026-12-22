// 공격 실행기: 예고(자세 + 몸 흰 깜빡임 + 바닥 경고) → 판정(실제로 휘두르는 뼈의 구) → 빈틈.
// 경고 크기는 판정 구의 경로에서 계산한다: 붉은 칸 밖에 있으면 맞지 않는다.
import { G } from '../bridge.js';

const PLAYER_R = 0.4, PLAYER_H = 1.8;
const _v = () => new G.THREE.Vector3();

// 바닥 경고 메시 (공유 지오메트리, 재질만 공격마다). 돌려주는 객체의 set(k)로 차오름을 그린다
let GEO = null;
function geos() {
  if (GEO) return GEO;
  const T = G.THREE;
  GEO = {
    line: new T.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2),            // 길이 1(+z) · 폭 1 (아래를 보므로 재질은 양면)
    disc: new T.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    ring: new T.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2)
  };
  return GEO;
}
const coneGeo = {};
function sectorGeo(half) {
  const k = half.toFixed(2);
  // 원판 (cosθ, sinθ) → 눕히면 (cosθ, 0, -sinθ): 앞(+z)은 θ = -π/2
  return coneGeo[k] ||= new G.THREE.CircleGeometry(1, 24, -Math.PI / 2 - half, half * 2).rotateX(-Math.PI / 2);
}
function makeWarn(kind, size) {
  const T = G.THREE, g = new T.Group(), fill = G.dangerMat(), rim = G.dangerMat();
  fill.side = rim.side = T.DoubleSide;
  const gg = geos();
  let a, b;
  if (kind === 'line') { a = new T.Mesh(gg.line, fill); a.scale.set(size.w * 2, 1, size.len); b = null; }
  else if (kind === 'cone') { a = new T.Mesh(sectorGeo(size.half), fill); a.scale.setScalar(size.r); a.rotation.y = 0; b = null; }
  else { a = new T.Mesh(gg.disc, fill); b = new T.Mesh(gg.ring, rim); a.scale.setScalar(size.r); b.scale.setScalar(size.r); }
  a.position.y = 0.035; g.add(a); if (b) { b.position.y = 0.04; g.add(b); }
  G.scene.add(g);
  return {
    g, kind,
    set(k, pulse) { fill.opacity = 0.14 + 0.36 * k + (pulse ? 0.12 * Math.sin(G.time * 50) : 0); rim.opacity = 0.5 + 0.5 * k; if (kind === 'circle' || kind === 'ring') a.scale.setScalar(size.r * Math.max(0.05, kind === 'ring' ? 1 : k)); },
    dispose() { G.scene.remove(g); fill.dispose(); rim.dispose(); }
  };
}

// 판정: 공격 뼈의 구 vs 플레이어(원기둥). 구르기 무적이면 「완벽 회피」 한 번
function testHit(e, atk, list, dmg, power) {
  const P = G.P; if (atk.hitDone || P.state === 'dead') return false;
  const size = e.def.size || 1;
  for (const [bone, r0] of list) {
    const r = r0 * size;
    const sp = e.sph.find(s => s.boneName === bone);
    if (sp && sp.cut) continue;
    // 판정 구가 없는 뼈(발)도 지난 프레임 애니메이션이 끝난 위치를 쓴다 (updateSpheres가 행렬을 갱신해 둠)
    const p = sp ? sp.p : e.body.bones[bone].getWorldPosition(atk._t ||= _v());
    const dy = p.y < 0 ? -p.y : p.y > PLAYER_H ? p.y - PLAYER_H : 0;
    const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
    if (Math.hypot(Math.max(0, d - PLAYER_R), dy) > r) continue;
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
    const p = e.body.bones[bone].getWorldPosition(_v()); // 지금 몸의 뼈 위치 (measure로 자세를 바꿔 잴 수 있게)
    m = Math.max(m, Math.hypot(p.x - e.root.position.x, p.z - e.root.position.z) + r * (e.def.size || 1));
  }
  return m + PLAYER_R;
}

const fwd = y => ({ x: Math.sin(y), z: Math.cos(y) });
const angTo = (e, p) => Math.atan2(p.x - e.pos.x, p.z - e.pos.z);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function turn(e, to, rate, dt) { const d = angDiff(e.facing, to); e.facing += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }

// 공격마다: start(예고 시작), tell(예고 중), go(판정 시작), act(판정 중), end
export const RUN = {
  lunge: {
    // 길이 = 돌진 거리 + 머리가 몸 중심보다 앞에 있는 만큼 · 폭 = 가장 넓은 판정 구(가슴) + 플레이어
    start(e, a) { const A = a.A, s = e.def.size || 1; a.len = A.dist + 2.0 * s; a.w = Math.max(...A.hit.map(h => h[1])) * s + PLAYER_R; },
    tell(e, a, dt, k) {
      e.av.pose = 'lungeTell'; if (k < 0.7) turn(e, angTo(e, G.P.pos), 5, dt);
      if (!a.warn) a.warn = makeWarn('line', { len: a.len, w: a.w });
      a.warn.g.position.set(e.pos.x, 0, e.pos.z); a.warn.g.rotation.y = e.facing; a.warn.set(k, k > 0.8);
    },
    go(e, a) { a.from = e.pos.clone(); a.dir = fwd(e.facing); G.Snd.play('dash', 0.5, 0.7) || G.Snd.whoosh(0, 0.25, 300, 1400, 0.3); G.Snd.play('roar', 0.25, 1.5); },
    act(e, a, dt, k) {
      e.av.pose = 'lunge';
      const s = 1 - (1 - k) * (1 - k);
      e.pos.x = a.from.x + a.dir.x * a.A.dist * s; e.pos.z = a.from.z + a.dir.z * a.A.dist * s;
      if (a.warn) a.warn.set(1 - k, false);
      testHit(e, a, a.A.hit, a.A.dmg * e.biteMul, a.A.power);
    }
  },
  clawX3: {
    // 앞발이 가장 멀리 긁는 곳(모델 약 2.35) + 발 구 + 플레이어. 몸이 앞으로 걸어 나오므로 경고도 같이 따라간다
    start(e, a) { const s = e.def.size || 1; a.r = 2.35 * s + a.A.hit[0][1] * s + PLAYER_R; a.half = 0.95; },
    tell(e, a, dt, k) {
      e.av.pose = 'clawTell'; turn(e, angTo(e, G.P.pos), 6, dt);
      if (!a.warn) a.warn = makeWarn('cone', { r: a.r, half: a.half });
      a.warn.g.position.set(e.pos.x, 0, e.pos.z); a.warn.g.rotation.y = e.facing; a.warn.set(k, k > 0.8);
    },
    go(e, a) { a.sw = -1; },
    act(e, a, dt, k) {
      const n = a.A.swipes, i = Math.min(n - 1, Math.floor(k * n)), sk = k * n - i;
      if (i !== a.sw) { // 새 할퀴기: 판정 새로, 앞으로 반걸음, 몸을 다시 플레이어 쪽으로
        a.sw = i; a.hitDone = false; a.dodged = false;
        G.Snd.whoosh(0, 0.16, 900, 2600, 0.28); G.Snd.play('swing', 0.3, 0.8);
      }
      if (sk < 0.35) turn(e, angTo(e, G.P.pos), 3.5, dt);
      const f = fwd(e.facing); e.pos.x += f.x * dt * 2.2; e.pos.z += f.z * dt * 2.2;
      e.av.pose = 'claw'; e.av.swipe = i % 2 ? -1 : 1; e.av.swipeK = Math.min(1, sk / 0.55);
      if (a.warn) { a.warn.g.position.set(e.pos.x, 0, e.pos.z); a.warn.g.rotation.y = e.facing; a.warn.set(i === n - 1 ? 1 - sk : 0.7, false); }
      if (sk > 0.15 && sk < 0.6) testHit(e, a, [a.A.hit[i % 2 ? 1 : 0]], a.A.dmg, a.A.power);
    },
    end(e) { e.av.swipeK = 0; }
  },
  tailSpin: {
    start(e, a) { a.dirS = Math.random() < 0.5 ? 1 : -1; },
    tell(e, a, dt, k) {
      e.av.pose = 'spinTell';
      // 반경 = 회전 자세에서 살아 있는 꼬리 판정 구가 닿는 가장 먼 곳 (꼬리를 자르면 실제로 줄어듦)
      if (!a.warn) { a.r = e.body.measure('spin', () => reachOf(e, a.A.hit)); a.warn = makeWarn('ring', { r: a.r }); }
      a.warn.g.position.set(e.pos.x, 0, e.pos.z); a.warn.set(k, k > 0.8);
    },
    go(e, a) { a.y0 = e.facing; G.Snd.whoosh(0, 0.5, 400, 2400, 0.36); },
    act(e, a, dt, k) {
      e.av.pose = 'spin';
      e.facing = a.y0 + a.dirS * Math.PI * 2 * (1 - (1 - k) * (1 - k));
      if (a.warn) a.warn.set(1 - k * 0.6, false);
      testHit(e, a, a.A.hit, a.A.dmg * (e.spinMul || 1), a.A.power);
    }
  },
  pounce: {
    start(e, a) { a.target = G.P.pos.clone(); },
    tell(e, a, dt, k) {
      e.av.pose = 'pounceTell'; turn(e, angTo(e, G.P.pos), 6, dt);
      if (k < 0.75) a.target.lerp(G.P.pos, 1 - Math.exp(-10 * dt)); // 원이 플레이어를 따라오다 멈춘다
      G.confine(a.target, 1.2, false);
      if (!a.warn) a.warn = makeWarn('circle', { r: a.A.land + PLAYER_R });
      a.warn.g.position.set(a.target.x, 0, a.target.z); a.warn.set(Math.min(1, k * 0.7), k > 0.75);
    },
    go(e, a) { a.from = e.pos.clone(); e.facing = angTo(e, a.target); e.air = true; G.Snd.whoosh(0, 0.3, 500, 1600, 0.3); },
    act(e, a, dt, k) {
      e.av.pose = 'pounce';
      e.pos.lerpVectors(a.from, a.target, k); e.av.air = Math.sin(k * Math.PI) * 3.2;
      if (a.warn) a.warn.set(0.7 + 0.3 * k, k > 0.6);
      if (k >= 1 && !a.landed) {
        a.landed = true; e.air = false; e.av.air = 0;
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
  const tell = A.tell * e.tellMul();
  const a = { id, A, ph: 'tell', t: 0, tell, hitDone: false, dodged: false, warn: null };
  e.atk = a; e.cdOf[id] = A.cd; e.stam = Math.max(0, e.stam - (A.stam || 0));
  e.state = 'windup'; e.t = 0; e.windDur = tell; // 엔진의 몸 흰 깜빡임(FEEL.TELL_AT)이 그대로 걸린다
  RUN[id].start(e, a);
  G.Snd.servo?.(0, 0.5, 1.2);
}

// 한 프레임. 끝나면 false
export function updateAttack(e, dt) {
  const a = e.atk; if (!a) return false;
  const R = RUN[a.id], A = a.A;
  a.t += dt;
  if (a.ph === 'tell') {
    R.tell(e, a, dt, Math.min(1, a.t / a.tell));
    if (a.t >= a.tell) { a.ph = 'act'; a.t = 0; e.state = 'strike'; e.t = 0; R.go(e, a); }
  } else if (a.ph === 'act') {
    R.act(e, a, dt, Math.min(1, a.t / A.dur));
    if (a.t >= A.dur) { a.ph = 'rec'; a.t = 0; e.state = 'recover'; e.t = 0; R.end?.(e, a); if (a.warn) { a.warn.dispose(); a.warn = null; } }
  } else {
    e.av.pose = 'recover';
    if (a.t >= A.recover) { endAttack(e); return false; }
  }
  return true;
}

// 끊기(경직·기절·죽음): 경고를 지우고 공중이면 내려놓는다
export function endAttack(e) {
  const a = e.atk; if (!a) return;
  if (a.warn) a.warn.dispose();
  RUN[a.id].end?.(e, a);
  e.atk = null; e.state = 'walk'; e.av.swipeK = 0;
}
