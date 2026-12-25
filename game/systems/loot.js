// 바닥 전리품: 바닥에 떨어진 것을 플레이어가 직접 걸어가야 주워진다(가까이 가면 빨려 들어옴). 등급은 빛으로 구분:
//   일반(1) 낮은 흰 빛 · 고급(2) 푸른 빛기둥 · 희귀(3) 금빛 높은 빛기둥 + 반짝임
// 두 종류(kind):
//   'mat'  사냥 소재 (보관 코드 · 부위를 부수거나 토벌하면 튀어나옴) — 예전 그대로
//   'coin' 런 재화 — 조금 멀리서도 끌려옴. homing = 중간 보스 보상 연출(어디서든 날아옴, 값은 미리 지급)
// 로그라이크 1단계의 바닥 패시브 아이템('item')은 2단계에서 증강 카드(systems/cards.js · data/augments.js)로 바뀌어 지웠다.
import { G } from '../bridge.js';
import { MATERIALS } from '../data/materials.js';

export const DROPS = [];
const PICK_R = 1.25, COIN_R = 2.4, GRAV = 18;
let GEO = null; const GEM = {}, RANKM = {};
const RANK = { 1: { col: [0.9, 0.95, 1.1], beam: 0.6, name: '' }, 2: { col: [0.35, 0.75, 1.8], beam: 1.6, name: '고급' }, 3: { col: [2.2, 1.5, 0.35], beam: 3.2, name: '희귀' } };

// 지오메트리는 모듈이 한 번 만들어 계속 쓴다(방에 속하지 않음 → 방을 치울 때 해제되지 않고, 판마다 새로 생기지도 않음)
function geos() {
  if (GEO) return GEO;
  const T = G.THREE;
  GEO = {
    gem: new T.OctahedronGeometry(0.2, 0),
    beam: new T.CylinderGeometry(0.05, 0.13, 1, 6, 1, true).translate(0, 0.5, 0),
    ring: new T.RingGeometry(0.28, 0.4, 16).rotateX(-Math.PI / 2),
    coin: new T.CylinderGeometry(0.11, 0.11, 0.035, 10).rotateX(Math.PI / 2)
  };
  return GEO;
}
// 재질은 소재·등급마다 하나씩만 만들어 계속 쓴다(종류 수만큼만 → 누수 없음)
function gemMat(key, hex, glow = 0.6) {
  const T = G.THREE;
  return GEM[key] ||= new T.MeshStandardMaterial({ color: new T.Color(hex), emissive: new T.Color(hex), emissiveIntensity: glow, roughness: 0.3, metalness: 0.4, flatShading: true });
}
function rankMat(r) {
  const T = G.THREE, c = RANK[r].col;
  return RANKM[r] ||= {
    beam: new T.MeshBasicMaterial({ color: new T.Color(...c), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }),
    ring: new T.MeshBasicMaterial({ color: new T.Color(...c), transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  };
}

function make(kind, id, rank, geo, mat, at, o = {}) {
  const T = G.THREE, g = geos();
  const root = new T.Group(); root.position.set(at.x, Math.max(0.4, at.y ?? 1), at.z);
  const gem = new T.Mesh(geo, mat); gem.castShadow = true; root.add(gem);
  let beam = null, ring = null;
  if (kind !== 'coin' && RANK[rank].beam) {
    const m = rankMat(rank);
    beam = new T.Mesh(g.beam, m.beam); beam.scale.set(1, 0.01, 1); beam.visible = false; G.scene.add(beam);
    ring = new T.Mesh(g.ring, m.ring); ring.visible = false; G.scene.add(ring);
  }
  G.scene.add(root);
  const a = Math.random() * Math.PI * 2, s = o.spread ?? (2 + Math.random() * 2.5);
  const d = { kind, id, rank, why: o.why, root, gem, beam, ring, value: o.value ?? 1, homing: !!o.homing, baseY: kind === 'coin' ? 0.22 : 0.36,
    vel: new T.Vector3(Math.sin(a) * s, 5.5 + Math.random() * 2, Math.cos(a) * s), t: 0, landed: false, bounce: 0, pull: 0, tag: null };
  if (o.placed) { d.landed = true; d.vel.set(0, 0, 0); if (o.y != null) d.baseY = o.y; root.position.y = d.baseY; d.t = 0.6; }
  DROPS.push(d);
  return d;
}

// 소재 하나를 at에서 튀어나오게. why: 결과 화면에 남는 사유(「머리 파괴」·「토벌」)
export function spawnDrop(id, at, why) {
  const M = MATERIALS[id]; if (!M) return null;
  const r = Math.min(3, Math.max(1, M.rank || 1));
  const d = make('mat', id, r, geos().gem, gemMat('m:' + id, M.col), at, { why });
  if (r === 3) d.gem.scale.setScalar(1.35);
  return d;
}
// 코인 n개(각각 따로 튀어나옴)
export function spawnCoins(n, at, o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(make('coin', 'coin', 1, geos().coin, gemMat('coin', '#ffc847', 0.55), at, { spread: 1.5 + Math.random() * 2.2, ...o }));
  return out;
}

// 매 프레임: 튀기·떨어지기·통통 튀어 멈춤 → 제자리에서 돌며 빛남 → 가까이 오면 빨려 들어와 주워짐
export function updateDrops(dt, onPick) {
  const P = G.P;
  for (let i = DROPS.length - 1; i >= 0; i--) {
    const d = DROPS[i], p = d.root.position; d.t += dt;
    const dist = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    if (!d.landed) {
      d.vel.y -= GRAV * dt; p.addScaledVector(d.vel, dt);
      G.confine?.(p, 0.6, false);
      if (p.y <= d.baseY - 0.04 && d.vel.y < 0) {
        p.y = d.baseY - 0.04;
        if (d.bounce++ < 1) { d.vel.y *= -0.35; d.vel.x *= 0.5; d.vel.z *= 0.5; G.Snd.play?.(d.kind === 'coin' ? 'ok' : 'step', d.kind === 'coin' ? 0.05 : 0.12, d.kind === 'coin' ? 2.4 : 1.6); }
        else { d.landed = true; d.vel.set(0, 0, 0); if (d.rank >= 2 && d.kind !== 'coin') landFX(d); }
      }
    } else if (!d.pull) {
      p.y = d.baseY + Math.sin(d.t * 3 + i) * (d.kind === 'coin' ? 0.03 : 0.06);
      const R = d.kind === 'coin' ? COIN_R : PICK_R, wait = 0.3;
      if ((dist < R || d.homing) && P.state !== 'dead' && d.t > wait) d.pull = 1e-3; // homing = 중간 보스 보상 동전: 어디서든 날아옴
    }
    if (d.kind === 'coin') d.gem.rotation.y += dt * 4;
    else { d.gem.rotation.y += dt * (d.rank === 3 ? 3.2 : 2); d.gem.rotation.x = 0.35; }
    if (d.beam) {
      d.beam.visible = d.ring.visible = d.landed;
      if (d.landed) {
        const h = RANK[d.rank].beam * Math.min(1, (d.t - 0.05) * 4);
        d.beam.position.set(p.x, 0.05, p.z); d.beam.scale.set(1, Math.max(0.01, h), 1);
        d.ring.position.set(p.x, 0.04, p.z); d.ring.scale.setScalar(1 + 0.12 * Math.sin(d.t * 4));
        if (d.rank === 3 && Math.random() < dt * 10) G.emitSpark(p.x + (Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 1.6, p.z + (Math.random() - 0.5) * 0.4, 0, 0.8, 0, 0.6, 0.4);
      }
    }
    if (d.pull) {
      d.pull += dt;
      const k = Math.min(1, d.pull / (d.kind === 'coin' ? 0.12 : 0.16));
      p.x += (P.pos.x - p.x) * k; p.z += (P.pos.z - p.z) * k; p.y += (1.0 - p.y) * k;
      if (k >= 1) { collect(d, onPick); DROPS.splice(i, 1); }
    }
  }
}
function landFX(d) {
  const p = d.root.position;
  G.burst(new G.THREE.Vector3(p.x, 0.3, p.z), new G.THREE.Vector3(0, 1, 0), d.rank === 3 ? 26 : 10, 3, 0.6, 2, 0.5, 0.4);
  if (d.rank === 3) G.Snd.play?.('ok', 0.35, 1.5);
}
function collect(d, onPick) {
  const p = d.root.position.clone();
  remove(d);
  if (d.kind === 'coin') { G.Snd.play?.('ok', 0.12, 2.2); onPick?.(d); return; }
  G.Snd.play('ok', d.rank >= 3 ? 0.55 : 0.3, d.rank >= 3 ? 1.4 : d.rank === 2 ? 1.2 : 1.05) || G.Snd.chime?.(d.rank - 1);
  if (d.rank >= 2) G.burst(p, null, d.rank === 3 ? 30 : 14, 3, 0.8, 2, 0.4, 0.5);
  const name = MATERIALS[d.id].name;
  G.dmgNumber({ pos: G.P.pos, scale: 0.9 }, 0, d.rank >= 3, `+${name}`);
  onPick?.(d);
}
function remove(d) { G.scene.remove(d.root); if (d.beam) { G.scene.remove(d.beam); G.scene.remove(d.ring); } }
export function clearDrops() { for (const d of DROPS) remove(d); DROPS.length = 0; }
export const rankName = r => RANK[r]?.name || '';
