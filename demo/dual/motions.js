// 듀얼블레이드 전용 동작: 손 위치와 칼 방향을 각도로 적어 두고, 팔다리를 역으로 풀어(IK) 클립으로 굽는다.
// 각도 기준: 0 = 정면, + = 캐릭터의 왼쪽. 손 [방향, 높이각, 가슴에서 거리, 칼 방향, 칼 높이각], 발 [x, z, 방향, 들림]
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const dir = (a, e) => V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), rot = (ax, a) => Q().setFromAxisAngle(ax, a);

const idle = { hip: [0, -.1, 0], yaw: -.45, lean: .16, twist: .3, spin: 0, R: [-1.05, -.7, .42, -.75, -.4], L: [.25, -.12, .36, 1.45, -.45], FL: [.12, .2, .1, 0], FR: [-.17, -.2, -.65, 0] };
const k = (t, o) => ({ ...idle, ...o, t });
export const MOVES = {
  Idle2: { loop: true, keys: [k(0), k(.8, { hip: [0, -.125, 0], lean: .2, R: [-1.05, -.74, .42, -.72, -.46], L: [.25, -.17, .36, 1.45, -.5] }), k(1.6)] },
  // 평소 서 있기: 곧게 서서 두 칼을 편하게 내림
  Stand: { loop: true, keys: [0, 1.3, 2.6].map((t, i) => { const b = i % 2; return k(t, { hip: [.018, -.012 - b * .006, 0], yaw: -.22, lean: .02 + b * .015, twist: .12, R: [-.95, -1.12 + b * .03, .42, -.55, -.8 + b * .03], L: [1, -1.1 + b * .03, .41, 2.5, -.7], FL: [.1, .07, .15, 0], FR: [-.09, -.05, -.4, 0] }) }) },
  // 5연격 (사용자 영상 "듀얼블레이드 5연격" 따라 만듦, 12/21)
  // 1타: 낮게 웅크린 자세에서 오른칼을 오른쪽 뒤 위에서 앞으로 뻗으며 벰
  Cut1: { keys: [k(0, { hip: [0, -.18, 0], yaw: -.2, lean: .35, twist: -.5, R: [-2, .35, .38, -2.3, .6], L: [.6, -.3, .34, 1.6, -.4] }), k(.06, { hip: [0, -.18, 0], yaw: -.25, lean: .35, twist: -.62, R: [-2.1, .45, .38, -2.5, .6], L: [.6, -.3, .34, 1.6, -.4] }),
    k(.16, { hip: [0, -.16, .14], yaw: .15, lean: .3, twist: .5, R: [-.05, -.05, .52, .25, -.1], L: [1.3, -.4, .38, 2.2, -.3], FL: [.13, .36, .1, 0], FR: [-.15, -.26, -.5, 0] }),
    k(.26, { hip: [0, -.16, .14], yaw: .18, lean: .3, twist: .6, R: [.25, -.15, .5, .8, -.2], L: [1.35, -.45, .38, 2.3, -.3], FL: [.13, .36, .1, 0], FR: [-.15, -.26, -.5, 0] }), k(.45)], cut: [.06, .22], on: [1, 0], len: .38 },
  // 2타: 왼칼을 몸 오른쪽에서 왼쪽으로 크게 휘두르며 양팔을 벌리고 낮게 주저앉음
  Cut2: { keys: [k(0, { yaw: .15, lean: .3, twist: .5, R: [.2, -.15, .5, .8, -.2], L: [-.5, .05, .36, -1, 0] }), k(.06, { hip: [0, -.14, .02], yaw: .2, lean: .3, twist: .62, R: [.1, -.2, .48, .6, -.2], L: [-.8, .1, .36, -1.3, .05] }),
    k(.18, { hip: [0, -.3, .06], yaw: -.25, lean: .4, twist: -.6, R: [-1.6, .15, .46, -2.3, 0], L: [1.7, .2, .5, 2.4, .1], FL: [.16, .22, .3, 0], FR: [-.18, -.2, -.6, 0] }),
    k(.28, { hip: [0, -.33, .06], yaw: -.3, lean: .42, twist: -.7, R: [-1.7, .1, .46, -2.4, -.1], L: [1.9, .15, .5, 2.7, 0], FL: [.16, .22, .3, 0], FR: [-.18, -.2, -.6, 0] }), k(.48, { hip: [0, -.2, 0], lean: .3 })], cut: [.06, .24], on: [0, 1], len: .42 },
  // 3타: 무릎을 차올리며 뛰어 두 칼을 치켜들고 → 다리를 앞뒤로 벌린 채 날아가며 내려벰 → 착지
  Cut3: { keys: [k(0, { hip: [0, -.3, 0], lean: .38, R: [-1.6, .1, .46, -2.3, 0], L: [1.6, .1, .46, 2.3, 0] }),
    k(.12, { hip: [0, .18, .05], yaw: 0, lean: .05, twist: 0, fly: .7, R: [-.9, .9, .36, -.4, 1.3], L: [.9, .9, .36, .4, 1.3], FL: [.1, .25, .1, .45], FR: [-.12, -.15, -.2, .1] }),
    k(.26, { hip: [0, .15, .2], yaw: 0, lean: .3, twist: 0, fly: .8, R: [-.25, -.35, .5, .2, -.6], L: [.25, -.35, .5, -.2, -.6], FL: [.12, .5, .1, .3], FR: [-.12, -.45, -.1, .35] }),
    k(.4, { hip: [0, -.3, .2], yaw: 0, lean: .45, twist: 0, R: [-.35, -.55, .48, .3, -.7], L: [.35, -.55, .48, -.3, -.7], FL: [.13, .42, .1, 0], FR: [-.15, -.32, -.5, 0] }), k(.62)], cut: [.16, .36], on: [1, 1], len: .52 },
  // 4타: 착지하며 몸을 숙였다가 양팔을 벌리고 한 바퀴 돌아 벰
  Cut4: { keys: [k(0, { twist: -.4, R: [-1.3, -.2, .41, -1.8, -.1], L: [1, -.1, .4, 1.9, -.1] }), k(.08, { hip: [0, -.22, 0], yaw: -.5, lean: .25, twist: -.5, spin: -.25, R: [-1.5, -.1, .42, -1.9, 0], L: [1.2, -.05, .42, 2, 0], FL: [.12, .14, .1, 0], FR: [-.15, -.14, -.5, 0] }),
    k(.26, { hip: [0, .04, .04], yaw: 0, lean: .12, twist: .1, spin: 3.3, R: [-1.45, .08, .43, -1.7, .05], L: [1.45, .08, .43, 1.9, .05], FL: [.08, .06, 0, .16], FR: [-.08, -.1, 0, .12] }),
    k(.42, { hip: [0, -.22, .05], yaw: .1, lean: .25, twist: .2, spin: 6.1, R: [-1.2, -.1, .43, -1.2, -.1], L: [1.5, -.05, .43, 2.2, -.1], FL: [.16, .2, .2, 0], FR: [-.18, -.18, -.5, 0] }),
    k(.5, { hip: [0, -.2, .05], yaw: .05, lean: .25, twist: .2, spin: Math.PI * 2, R: [-1.1, -.3, .42, -.9, -.2], L: [1.5, -.2, .42, 2.3, -.2], FL: [.16, .2, .2, 0], FR: [-.18, -.18, -.5, 0] }), k(.68, { spin: Math.PI * 2 })], cut: [.08, .44], on: [1, 1], len: .5, lin: [1, 3] },
  // 5타: 몸을 숙였다가 옆돌기 한 바퀴 → 웅크려 착지 → 두 칼을 위로 걷어 올리며 일어섬
  Cut5: { keys: [k(0, { hip: [0, -.22, 0], lean: .5, R: [-1, -.6, .42, -1.4, -.5], L: [1, -.6, .42, 1.4, -.5] }),
    k(.1, { hip: [0, -.25, 0], yaw: 0, lean: .3, twist: 0, roll: [0, -.6], fly: .5, R: [-.4, 1.2, .5, -.4, 1.4], L: [.4, 1.2, .5, .4, 1.4], FL: [.25, 0, .1, 0], FR: [-.2, 0, -.2, .15] }),
    k(.22, { hip: [0, -.1, 0], yaw: 0, lean: 0, twist: 0, roll: [0, -1.6], fly: 1, R: [-.3, 1.3, .52, -.3, 1.4], L: [.3, 1.3, .52, .3, 1.4], FL: [.35, 0, 0, 0], FR: [-.35, 0, 0, 0] }),
    k(.34, { hip: [0, .12, 0], yaw: 0, lean: 0, twist: 0, roll: [0, -3.14], fly: 1, R: [-.3, 1.3, .52, -.3, 1.4], L: [.3, 1.3, .52, .3, 1.4], FL: [.38, 0, 0, 0], FR: [-.38, 0, 0, 0] }),
    k(.46, { hip: [0, -.1, 0], yaw: 0, lean: 0, twist: 0, roll: [0, -4.7], fly: 1, R: [-.3, 1.3, .52, -.3, 1.4], L: [.3, 1.3, .52, .3, 1.4], FL: [.35, 0, 0, 0], FR: [-.35, 0, 0, 0] }),
    k(.56, { hip: [0, -.3, 0], yaw: 0, lean: .45, twist: 0, roll: [0, -Math.PI * 2], fly: .3, R: [-1.2, -.8, .4, -1.6, -.8], L: [1.2, -.8, .4, 1.6, -.8], FL: [.15, .15, .1, 0], FR: [-.15, -.15, -.4, 0] }),
    k(.68, { hip: [0, -.1, .08], yaw: 0, lean: -.1, twist: .3, roll: [0, -Math.PI * 2], R: [-.6, .6, .46, -.3, 1.2], L: [.9, .5, .46, 1.4, 1] }),
    k(.78, { hip: [0, -.1, .08], yaw: 0, lean: -.1, twist: .32, roll: [0, -Math.PI * 2], R: [-.5, .7, .44, -.2, 1.3], L: [.9, .6, .44, 1.3, 1.1] }), k(.98, { roll: [0, -Math.PI * 2] })], cut: [.58, .74], on: [1, 1], len: .86, lin: [1, 5] },
  // (예전 4타) 두 칼을 치켜들었다가 X자로 내려침 — 힘 모으기 뒤 내지르기(Burst)가 이어 씀
  Slam: { keys: [k(0, { hip: [0, -.05, 0], lean: 0, R: [-1, .5, .4, -2, .8], L: [1, .5, .4, 2, .8] }), k(.14, { hip: [0, .06, .02], yaw: -.1, lean: -.16, twist: 0, R: [-1.05, 1, .42, -2.7, .9], L: [1.05, 1, .42, 2.7, .9], FL: [.1, .12, .1, .12], FR: [-.12, -.1, -.3, .03] }),
    k(.26, { hip: [0, -.27, .16], yaw: 0, lean: .5, twist: 0, R: [.45, -.5, .42, .75, -.4], L: [-.45, -.4, .4, -.75, -.35], FL: [.14, .44, .1, 0], FR: [-.16, -.24, -.4, 0] }),
    k(.44, { hip: [0, -.28, .16], yaw: 0, lean: .52, twist: 0, R: [.75, -.7, .41, 1.4, -.45], L: [-.75, -.6, .39, -1.4, -.4], FL: [.14, .44, .1, 0], FR: [-.16, -.24, -.4, 0] }), k(.72)], cut: [.13, .32], on: [1, 1], len: .6 },
  // 돌진: 뒷다리를 쭉 뻗고 몸을 앞으로 던져 땅에 스치듯 날아감. 왼손 역수 칼은 앞, 오른손 칼은 뒤로
  Dash2: { keys: [k(0, { hip: [0, -.08, 0], lean: .35 }), k(.03, { hip: [0, -.06, .1], yaw: -.3, lean: .8, twist: .15, R: [-1.95, -.6, .41, -2.1, -.25], L: [.15, -.1, .36, 1.3, -.15], FL: [.08, .34, 0, .14], FR: [-.09, -.52, -.1, .24] }),
    k(.12, { hip: [0, -.05, .12], yaw: -.35, lean: .88, twist: .15, R: [-2.05, -.55, .41, -2.2, -.2], L: [.1, -.08, .36, 1.25, -.1], FL: [.08, .3, 0, .18], FR: [-.09, -.54, -.1, .3] }), k(.19, { hip: [0, -.04, .02], yaw: -.25, lean: .25, twist: .1, R: [-1.2, -.95, .42, -.9, -.6], L: [.8, -.8, .4, 2.1, -.5], FL: [.1, .2, .1, 0], FR: [-.1, -.2, -.4, .03] }), k(.27, { hip: [0, -.02, 0], yaw: -.22, lean: .08, twist: .12, R: [-.95, -1.1, .42, -.55, -.8], L: [1, -1.08, .41, 2.5, -.7], FL: [.1, .12, .15, 0], FR: [-.09, -.1, -.4, 0] })], cut: [0, 0], on: [0, 0] },
  // 달리기: 다리는 기존 달리기, 상체를 숙이고 두 칼을 뒤로 젖힘
  Run2: { loop: true, base: 'Jog', lean: .3, R: [-2.2, -.6, .41, -2.6, -.35], L: [2.2, -.6, .41, 2.6, -.35] },
  // 힘 모으기(weapon_charge 02 시안): 왼발을 앞에 두고 몸을 숙여 두 칼을 몸 양옆 뒤로 낮게 당김 → 풀리면 4타처럼 X자로 내리베며 돌진
  Charge: { loop: true, keys: [0, .12, .24].map((t, i) => k(t, { hip: [(i % 2) * .005, -.15, -.04], yaw: 0, lean: .34, twist: 0, R: [-2.45, -.8, .36, -2.7, -.55 + (i % 2) * .03], L: [2.45, -.8, .36, 2.7, -.55], FL: [.11, .3, .15, 0], FR: [-.13, -.26, -.45, 0] })), cut: [0, 0], on: [0, 0] },
};
MOVES.Burst = { ...MOVES.Slam, keys: [k(0, { hip: [0, -.15, -.04], yaw: 0, lean: .34, twist: 0, R: [-2.45, -.8, .36, -2.7, -.55], L: [2.45, -.8, .36, 2.7, -.55], FL: [.11, .3, .15, 0], FR: [-.13, -.26, -.45, 0] }), ...MOVES.Slam.keys.slice(1)] };

export function bakeMotions(D, C, MV = MOVES) {
  const { root, bones: B, swords } = D, list = []; root.traverse(o => o.isBone && !o.name.startsWith('scarf') && list.push(o));
  const snap = list.map(o => [o, o.position.clone(), o.quaternion.clone()]), rest = () => { snap.forEach(([o, p, q]) => { o.position.copy(p); o.quaternion.copy(q) }); root.updateMatrixWorld(true) };
  rest(); const W = {}; list.forEach(o => W[o.name] = { p: o.getWorldPosition(V(0, 0, 0)), q: o.getWorldQuaternion(Q()) });
  const wp = o => o.getWorldPosition(V(0, 0, 0)), setW = (b, q) => { b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q)); b.updateMatrixWorld(true) };
  const basis = (d, pole) => { const z = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, z, d.clone().cross(z))) };
  // 두 마디 IK: 길이는 뼈대에서, 꺾이는 방향은 pole
  function limb(a, b, c, target, pole, restPole) {
    const A = wp(B[a]), l1 = W[a].p.distanceTo(W[b].p), l2 = W[b].p.distanceTo(W[c].p), d = target.clone().sub(A), L = Math.min(d.length(), (l1 + l2) * .995); d.normalize();
    const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), ca = THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), M = A.clone().addScaledVector(d, l1 * ca).addScaledVector(n, l1 * Math.sqrt(1 - ca * ca)), T = A.clone().addScaledVector(d, L);
    const turn = (n0, p0, p1, q0, q1) => { const r = basis(p1.clone().sub(p0).normalize(), restPole), w = basis(q1.clone().sub(q0).normalize(), n); setW(B[n0], w.multiply(r.invert()).multiply(W[n0].q)) };
    turn(a, W[a].p, W[b].p, A, M); turn(b, W[b].p, W[c].p, M, T) }
  // 칼을 쥔 손가락 모양은 기존 전투 자세에서 가져옴
  const mx = new THREE.AnimationMixer(root), grab = (clip, t) => { mx.stopAllAction(); mx.clipAction(clip).play(); mx.setTime(t); root.updateMatrixWorld(true) };
  grab(C.CombatIdle, 0); const grip = list.filter(o => /index|middle|ring|pinky|thumb/.test(o.name)).map(o => [o, B[o.name.replace(/_l$/, '_r')].quaternion.clone(), /_l$/.test(o.name)]).filter(g => !g[2]); mx.stopAllAction(); rest();
  const mir = {}; grip.forEach(([o, q]) => { // 오른손 모양을 왼손에 좌우로 뒤집어 옮김
    const l = B[o.name.replace(/_r$/, '_l')], par = W[o.parent.name].q, d = par.clone().multiply(q).multiply(W[o.name].q.clone().invert()), m = new THREE.Quaternion(d.x, -d.y, -d.z, d.w); if (l) mir[l.name] = W[l.parent.name].q.clone().invert().multiply(m).multiply(W[l.name].q) });
  const free = swords.length === 1; let open = false; const hold = () => { grip.forEach(([o, q]) => o.quaternion.copy(q)); if (!open) for (const n in mir) B[n].quaternion.copy(mir[n]) };
  const swordY = swords.map(s => Y.clone().applyQuaternion(s.g.quaternion));
  // 긴 무기 하나: 오른손이 잡은 자루 위로 왼손을 올림. L이 숫자면 오른손에서 창끝 쪽으로 떨어진 거리(m), 배열이면 왼손은 빈손
  const gripAt = swords[0].g.position.clone().applyQuaternion(W.hand_r.q), palm = V(-gripAt.x, gripAt.y, gripAt.z);
  function polearm(p, S) {
    const c = wp(B.spine_03).add(V(0, .06, 0)), h = p.R; limb('upperarm_r', 'lowerarm_r', 'hand_r', c.clone().addScaledVector(dir(h[0], h[1]).applyQuaternion(S), h[2]), V(-.7, -.7, -.45).applyQuaternion(S), V(0, 0, -1));
    const fore = s => B['lowerarm_' + s].getWorldQuaternion(Q()).multiply(W['lowerarm_' + s].q.clone().invert()), ax = dir(h[3], h[4]).applyQuaternion(S);
    const turn = (s, d) => { const f = fore(s), z = V(0, 0, 1).applyQuaternion(f); return Q().setFromUnitVectors(z, d).multiply(f) };
    const rq = turn('r', ax); setW(B.hand_r, rq.clone().multiply(W.hand_r.q));
    if (Array.isArray(p.L)) { const l = p.L; limb('upperarm_l', 'lowerarm_l', 'hand_l', c.clone().addScaledVector(dir(l[0], l[1]).applyQuaternion(S), l[2]), V(.7, -.7, -.45).applyQuaternion(S), V(0, 0, -1)); setW(B.hand_l, fore('l').multiply(W.hand_l.q)); return }
    // 무기에 왼손 자리(lgrip)가 있으면(절단사 가위) 그 자리를 바로 쥠
    const lg = swords[0].lgrip; if (lg) { let off = palm.clone(); for (let n = 0; n < 3; n++) { limb('upperarm_l', 'lowerarm_l', 'hand_l', lg.getWorldPosition(V(0, 0, 0)).sub(off), V(.6, -.8, -.2).applyQuaternion(S), V(0, 0, -1)); const z = V(0, 0, 1).applyQuaternion(fore('l')), lq = turn('l', z.dot(ax) < 0 ? ax.clone().negate() : ax); off = palm.clone().applyQuaternion(lq); setW(B.hand_l, lq.multiply(W.hand_l.q)) } return }
    const mid = wp(B.hand_r).add(gripAt.clone().applyQuaternion(rq)), sh = wp(B.upperarm_l), reach = (W.upperarm_l.p.distanceTo(W.lowerarm_l.p) + W.lowerarm_l.p.distanceTo(W.hand_l.p)) * .985; let off = palm.clone();
    // 팔이 닿는 자리까지 자루를 따라 미끄러뜨림
    for (let n = 0; n < 4; n++) { let best = null, bd = 1e9; for (let q = 0; q <= 60; q++) { const u = p.L - q * .01, t = mid.clone().addScaledVector(ax, u).sub(off), over = Math.max(0, t.distanceTo(sh) - reach); const cost = over * 50 + q * .01 + (Math.abs(u) < .1 ? 1 : 0); if (cost < bd) { bd = cost; best = t } }
      limb('upperarm_l', 'lowerarm_l', 'hand_l', best, V(.6, -.8, -.2).applyQuaternion(S), V(0, 0, -1)); const z = V(0, 0, 1).applyQuaternion(fore('l')), lq = turn('l', z.dot(ax) < 0 ? ax.clone().negate() : ax); off = palm.clone().applyQuaternion(lq); setW(B.hand_l, lq.multiply(W.hand_l.q)) } }
  function arms(p, S) {
    if (swords.length === 1) return polearm(p, S);
    ['r', 'l'].forEach((s, i) => { const h = p[i ? 'L' : 'R'], sg = i ? 1 : -1, c = wp(B.spine_03).add(V(0, .06, 0)), t = c.addScaledVector(dir(h[0], h[1]).applyQuaternion(S), h[2]);
      limb('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, t, V(sg * .7, -.7, -.45).applyQuaternion(S), V(0, 0, -1));
      const b = B['hand_' + s], f = B['lowerarm_' + s].getWorldQuaternion(Q()).multiply(W['lowerarm_' + s].q.clone().invert()).multiply(W['hand_' + s].q), cur = swordY[i].clone().applyQuaternion(f);
      setW(b, Q().setFromUnitVectors(cur, dir(h[3], h[4]).applyQuaternion(S)).multiply(f)) }) }
  function pose(p) {
    // roll = 몸 전체를 골반 중심으로 [앞으로 숙임(+), 오른쪽으로 기울임(+)] — 구르기·쓰러짐·누움. 0이면 예전과 같음
    // fly = 발 위치 기준: 0 = 바닥에 고정, 1 = 몸에 붙어 같이 돎(공중·누운 자세). head = 머리만 [숙임(+), 왼쪽으로 돌림(+)]
    rest(); const S = rot(Y, p.spin), G = S.clone().multiply(rot(X, p.roll[0])).multiply(rot(Z, p.roll[1])), lean = a => rot(X, a);
    const P0 = V(p.hip[0], W.pelvis.p.y + p.hip[1], W.pelvis.p.z + p.hip[2]), hp = P0.clone().applyQuaternion(S); B.pelvis.position.copy(B.pelvis.parent.worldToLocal(hp)); B.pelvis.updateMatrixWorld(true);
    setW(B.pelvis, G.clone().multiply(lean(p.lean * .35)).multiply(rot(Y, p.yaw)).multiply(W.pelvis.q));
    ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => setW(B[n], G.clone().multiply(lean(p.lean * (.55 + i * .22))).multiply(rot(Y, p.yaw + p.twist * (i + 1) / 3)).multiply(W[n].q)));
    const hy = (p.yaw + p.twist) * .35; setW(B.neck_01, G.clone().multiply(rot(Y, hy)).multiply(lean(p.lean * .3 + p.head[0] * .4)).multiply(W.neck_01.q)); setW(B.Head, G.clone().multiply(rot(Y, hy * .7 + p.head[1])).multiply(lean(-.28 + p.head[0])).multiply(W.Head.q));
    arms(p, G);
    // 다리: 발이 몸 뒤로 멀리 가면(런지 뒷발) 발볼을 바닥에 둔 채 뒤꿈치를 들어 올림 (평평하게 두면 정강이가 발등 쪽으로 너무 숙어 발목이 뭉개지고, 다리가 모자라서)
    for (const [s, f, sg] of [['l', p.FL, 1], ['r', p.FR, -1]]) { const fw = V(Math.sin(f[2]) + sg * .12, .05, Math.cos(f[2])).applyQuaternion(G), Fq = G.clone().multiply(rot(Y, f[2])).multiply(rot(X, f[3] * 4 * (1 - p.fly))), F0 = V(f[0], W.foot_l.p.y + f[3], f[1]), T0 = F0.clone().applyQuaternion(S).lerp(F0.sub(V(0, W.pelvis.p.y, W.pelvis.p.z)).applyQuaternion(G).add(hp), p.fly);
      const bb = B['ball_' + s], toe = bb && W['ball_' + s].p.clone().sub(W['foot_' + s].p), ball = toe && T0.clone().add(toe.clone().applyQuaternion(Fq)), fwd = a => V(0, 0, 1).applyQuaternion(Fq.clone().multiply(rot(X, a))); let a = 0;
      for (; ; a += .08) { const T = toe && a ? ball.clone().sub(toe.clone().applyQuaternion(Fq.clone().multiply(rot(X, a)))) : T0; limb('thigh_' + s, 'calf_' + s, 'foot_' + s, T, fw, V(0, 0, 1));
        const ft = wp(B['foot_' + s]), shin = wp(B['calf_' + s]).sub(ft).normalize(); if (!toe || f[3] > .03 || a >= 1.1 || (ft.distanceTo(T) < .01 && shin.dot(fwd(a)) < .5)) break }
      setW(B['foot_' + s], Fq.clone().multiply(rot(X, a)).multiply(W['foot_' + s].q)); if (a && bb) setW(bb, Fq.clone().multiply(W['ball_' + s].q)) }
    hold() }
  const mixv = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t), F = ['hip', 'yaw', 'lean', 'twist', 'spin', 'R', 'L', 'FL', 'FR', 'roll', 'fly', 'head'], DEF = { roll: [0, 0], fly: 0, head: [0, 0] }, val = (k, x) => k[x] ?? DEF[x];
  const out = {};
  for (const [name, m] of Object.entries(MV)) {
    open = free && Array.isArray(m.L || m.keys[0].L); const dur = m.base ? C[m.base].duration : m.keys.at(-1).t, n = Math.round(dur * 60), T = [], R = {}, P = []; list.forEach(b => R[b.name] = []);
    for (let f = 0; f <= n; f++) { const t = Math.min(dur, f / n * dur); T.push(t);
      if (m.base) { rest(); grab(C[m.base], Math.min(t, dur - 1e-4)); const sp = B.spine_01.getWorldQuaternion(Q()); setW(B.spine_01, rot(X, m.lean).multiply(sp)); setW(B.neck_01, rot(X, .1).multiply(W.neck_01.q)); setW(B.Head, rot(X, -.28).multiply(W.Head.q)); const b = Math.sin(t / dur * Math.PI * 4) * .07; const bob = h => Array.isArray(h) ? h.map((v, i) => i === 1 ? v + b : v) : h; arms({ R: bob(m.R), L: bob(m.L) }, Q()); hold() }
      else { let i = 0; while (i < m.keys.length - 2 && t > m.keys[i + 1].t) i++; const a = m.keys[i], b = m.keys[i + 1], u = (t - a.t) / (b.t - a.t), e = m.lin && i >= m.lin[0] && i < m.lin[1] ? u : u * u * (3 - 2 * u), p = {}; F.forEach(x => p[x] = mixv(val(a, x), val(b, x), e)); pose(p) }
      list.forEach(b => { const r = R[b.name], q = b.quaternion.clone(), j = r.length; if (j && r[j - 4] * q.x + r[j - 3] * q.y + r[j - 2] * q.z + r[j - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); r.push(q.x, q.y, q.z, q.w) }); P.push(...B.pelvis.position.toArray()) }
    mx.stopAllAction(); out[name] = new THREE.AnimationClip(name, dur, [...list.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', T, R[b.name])), new THREE.VectorKeyframeTrack('pelvis.position', T, P)]) }
  mx.uncacheRoot(root); rest(); return out;
}
