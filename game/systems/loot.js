// 바닥 전리품: 부위를 부수면 그 자리에서, 토벌하면 몸에서 소재가 튀어나와 바닥에 떨어진다.
// 플레이어가 직접 걸어가야 주워진다(가까이 가면 빨려 들어옴). 등급은 빛으로 구분:
//   일반(1) 낮은 흰 빛 · 고급(2) 푸른 빛기둥 · 희귀(3) 금빛 높은 빛기둥 + 반짝임
import { G } from '../bridge.js';
import { MATERIALS } from '../data/materials.js';

export const DROPS = [];
const PICK_R = 1.25, GRAV = 18;
let GEO = null; const GEM = {}, RANKM = {};
const RANK = { 1: { col: [0.9, 0.95, 1.1], beam: 0.6, name: '' }, 2: { col: [0.35, 0.75, 1.8], beam: 1.6, name: '고급' }, 3: { col: [2.2, 1.5, 0.35], beam: 3.2, name: '희귀' } };

function geos() {
  if (GEO) return GEO;
  const T = G.THREE;
  GEO = {
    gem: new T.OctahedronGeometry(0.2, 0),
    beam: new T.CylinderGeometry(0.05, 0.13, 1, 6, 1, true).translate(0, 0.5, 0),
    ring: new T.RingGeometry(0.28, 0.4, 16).rotateX(-Math.PI / 2)
  };
  return GEO;
}
// 재질은 소재·등급마다 하나씩만 만들어 계속 쓴다(종류 수만큼만 → 누수 없음)
function gemMat(id) {
  const T = G.THREE, M = MATERIALS[id];
  return GEM[id] ||= new T.MeshStandardMaterial({ color: new T.Color(M.col), emissive: new T.Color(M.col), emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4, flatShading: true });
}
function rankMat(r) {
  const T = G.THREE, c = RANK[r].col;
  return RANKM[r] ||= {
    beam: new T.MeshBasicMaterial({ color: new T.Color(...c), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }),
    ring: new T.MeshBasicMaterial({ color: new T.Color(...c), transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  };
}

// 소재 하나를 at에서 튀어나오게. why: 결과 화면에 남는 사유(「머리 파괴」·「토벌」)
export function spawnDrop(id, at, why) {
  const T = G.THREE, M = MATERIALS[id]; if (!M) return null;
  const r = Math.min(3, Math.max(1, M.rank || 1)), g = geos();
  const root = new T.Group(); root.position.set(at.x, Math.max(0.4, at.y), at.z);
  const gem = new T.Mesh(g.gem, gemMat(id)); gem.castShadow = true; root.add(gem);
  if (r === 3) gem.scale.setScalar(1.35);
  let beam = null, ring = null;
  if (RANK[r].beam) {
    const m = rankMat(r);
    beam = new T.Mesh(g.beam, m.beam); beam.scale.set(1, 0.01, 1); beam.visible = false; G.scene.add(beam);
    ring = new T.Mesh(g.ring, m.ring); ring.visible = false; G.scene.add(ring);
  }
  G.scene.add(root);
  const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 2.5;
  const d = { id, rank: r, why, root, gem, beam, ring, vel: new T.Vector3(Math.sin(a) * s, 5.5 + Math.random() * 2, Math.cos(a) * s), t: 0, landed: false, bounce: 0, pull: 0 };
  DROPS.push(d);
  return d;
}

// 매 프레임: 튀기·떨어지기·통통 튀어 멈춤 → 제자리에서 돌며 빛남 → 가까이 오면 빨려 들어와 주워짐
export function updateDrops(dt, onPick) {
  const P = G.P;
  for (let i = DROPS.length - 1; i >= 0; i--) {
    const d = DROPS[i], p = d.root.position; d.t += dt;
    if (!d.landed) {
      d.vel.y -= GRAV * dt; p.addScaledVector(d.vel, dt);
      G.confine?.(p, 0.6, false);
      if (p.y <= 0.32 && d.vel.y < 0) {
        p.y = 0.32;
        if (d.bounce++ < 1) { d.vel.y *= -0.35; d.vel.x *= 0.5; d.vel.z *= 0.5; G.Snd.play?.('step', 0.12, 1.6); }
        else { d.landed = true; d.vel.set(0, 0, 0); if (d.rank >= 2) landFX(d); }
      }
    } else if (!d.pull) {
      p.y = 0.36 + Math.sin(d.t * 3 + i) * 0.06;
      if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < PICK_R && P.state !== 'dead' && d.t > 0.3) d.pull = 1e-3;
    }
    d.gem.rotation.y += dt * (d.rank === 3 ? 3.2 : 2);
    d.gem.rotation.x = 0.35;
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
      const k = Math.min(1, d.pull / 0.16);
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
  const M = MATERIALS[d.id], p = d.root.position.clone();
  remove(d);
  G.Snd.play('ok', d.rank >= 3 ? 0.55 : 0.3, d.rank >= 3 ? 1.4 : d.rank === 2 ? 1.2 : 1.05) || G.Snd.chime?.(d.rank - 1);
  if (d.rank >= 2) G.burst(p, null, d.rank === 3 ? 30 : 12, 3, 0.8, 2, 0.4, 0.5);
  G.dmgNumber({ pos: G.P.pos, scale: 0.9 }, 0, d.rank >= 3, `+${M.name}`);
  onPick?.(d);
}
function remove(d) { G.scene.remove(d.root); if (d.beam) { G.scene.remove(d.beam); G.scene.remove(d.ring); } }
export function clearDrops() { for (const d of DROPS) remove(d); DROPS.length = 0; }
export const rankName = r => RANK[r]?.name || '';
