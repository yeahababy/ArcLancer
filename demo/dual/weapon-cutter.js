// 절단사 시그니처 대형 가위: 일러스트(reference/art/cutter/weapon_master.jpg, 1659 폭으로 볼 때)의 좌표를 옮김
// 원점 = 오른손이 쥐는 자리(그림 왼쪽 고리의 감은 손잡이 가운데, 545,1715), 단위 = 미터(1344px = 1m), +y = 날 끝 쪽,
// +x = 왼손 손잡이(리본 달린 고리) 쪽, +z = 앞면(네모 발광 코어)
import * as THREE from 'three';
const S = 1 / 1344, U0 = 545, V0 = 1715, X = u => (u - U0) * S, Y = v => (V0 - v) * S, MID = 830;
const ramp = new THREE.DataTexture(new Uint8Array([120, 185, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide });
export const M = { white: toon(0xe9edf2), plate: toon(0xc9ced8), steel: toon(0x9ba3b0), dark: toon(0x4a5060), gold: toon(0xc79a45), wrap: toon(0x4e1a22), ribbon: toon(0x8e2238),
  glow: new THREE.MeshBasicMaterial({ color: 0x8fe4ff }), hot: new THREE.MeshBasicMaterial({ color: 0xf0fcff }) };
const C = { glow: new THREE.Color(0x8fe4ff), white: new THREE.Color(0xffffff) };
export const ARC = new THREE.Color(0xc8f4ff);

export function buildScissors() {
  const g = new THREE.Group(), V = (a, b, c) => new THREE.Vector3(a, b, c), add = (geo, m, x = 0, y = 0, z = 0, par = g) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); par.add(k); return k };
  const shape = (pts, d) => { const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(X(u), Y(v)))); const q = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); q.translate(0, 0, -d / 2); return q };
  const bar = (a, b, r, m, par = g, seg = 8) => { const A = V(X(a[0]), Y(a[1]), 0), B = V(X(b[0]), Y(b[1]), 0), k = add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg), m, 0, 0, 0, par); k.position.copy(A).add(B).multiplyScalar(.5); k.quaternion.setFromUnitVectors(V(0, 1, 0), B.sub(A).normalize()); return k };
  const screw = (u, v, z, par = g, r = .011) => add(new THREE.CylinderGeometry(r, r, .006, 10).rotateX(Math.PI / 2), M.gold, X(u), Y(v), z, par);
  const mir = ([u, v]) => [2 * MID - u, v];
  const pv = [MID, 1150], piv = V(X(pv[0]), Y(pv[1]), 0);
  // 날 두 장: 축(코어 가운데)을 중심으로 벌어짐. 안쪽 날은 푸른 발광 줄, 가운데는 푸른 창, 바깥 아래쪽엔 홈 4줄
  const blades = [1, -1].map(s => { const f = s > 0 ? p => p : mir, bg = new THREE.Group(); bg.position.copy(piv); g.add(bg); const o = new THREE.Group(); o.position.copy(piv).negate(); bg.add(o);
    add(shape([[757, 230], [818, 330], [834, 1100], [748, 1110], [700, 1060], [682, 1010], [662, 330]].map(f), .02), M.white, 0, 0, 0, o);
    add(shape([[757, 250], [800, 330], [812, 1040], [796, 1040], [782, 340]].map(f), .024), M.glow, 0, 0, 0, o);
    add(shape([[700, 430], [770, 470], [780, 900], [735, 960], [700, 900]].map(f), .023), M.plate, 0, 0, 0, o);
    add(shape([[712, 480], [752, 505], [758, 880], [712, 860]].map(f), .025), M.glow, 0, 0, 0, o);
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.03, .01, .026), M.dark, X(f([655, 0])[0]), Y(880 + i * 38), 0, o);
    screw(...f([785, 1050]), .012, o); screw(...f([785, 1050]), -.012, o);
    return bg });
  // 코어: 육각 판 + 앞면 흰 발광창 + 금속 장식
  add(shape([[745, 1085], [915, 1085], [915, 1250], [868, 1300], [792, 1300], [745, 1250]], .034), M.white);
  add(new THREE.BoxGeometry(65 * S, 90 * S, .006), M.plate, X(810), Y(1195), .02); add(new THREE.BoxGeometry(50 * S, 72 * S, .006), M.hot, X(810), Y(1195), .023);
  add(new THREE.BoxGeometry(60 * S, 22 * S, .004), M.gold, X(785), Y(1120), .019); add(new THREE.BoxGeometry(50 * S, 18 * S, .004), M.steel, X(860), Y(1270), .019);
  add(new THREE.BoxGeometry(120 * S, 120 * S, .006), M.plate, X(MID), Y(1195), -.02);
  // 축 아래: 연결판 → 쇠막대 두 줄 → 고리 위 연결판 (양쪽)
  for (const f of [p => p, mir]) {
    const l1 = f([722, 1330]); add(new THREE.BoxGeometry(95 * S, 72 * S, .03), M.white, X(l1[0]), Y(l1[1]), 0); screw(l1[0], l1[1], .016);
    for (const u of [700, 758]) { const a = f([u, 1365]), b = f([u, 1480]); bar(a, b, .009, M.steel); add(new THREE.CylinderGeometry(.012, .012, .012, 10), M.gold, X(a[0]), Y(1372), 0); add(new THREE.CylinderGeometry(.012, .012, .012, 10), M.gold, X(a[0]), Y(1472), 0) }
    const l2 = f([700, 1515]); const k = add(new THREE.BoxGeometry(100 * S, 80 * S, .03), M.white, X(l2[0]), Y(l2[1]), 0); k.rotation.z = f === mir ? .35 : -.35; screw(l2[0], l2[1], .016);
    // 고리 손잡이: 바깥쪽 세로 막대를 감은 손잡이로 잡음
    const ring = [[700, 1500], [612, 1556], [548, 1622], [548, 1812], [598, 1862], [706, 1864], [722, 1792], [722, 1560]].map(f).map(([u, v]) => V(X(u), Y(v), 0));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true, 'catmullrom', .15), 48, .017, 8, true), M.white);
    const w = f([548, 1717]); add(new THREE.CylinderGeometry(.024, .024, 180 * S, 12), M.wrap, X(w[0]), Y(1717), 0);
    for (let v = 1640; v < 1800; v += 22) { const q = add(new THREE.TorusGeometry(.024, .003, 4, 12), M.dark, X(w[0]), Y(v), 0); q.rotation.x = Math.PI / 2 + .5 }
    for (const v of [1622, 1812]) add(new THREE.CylinderGeometry(.027, .027, .014, 12), M.gold, X(w[0]), Y(v), 0);
  }
  // 왼손 고리 아래 리본
  const rb = new THREE.Group(); rb.position.set(X(mir([600, 1868])[0]), Y(1868), .02); g.add(rb);
  for (const s of [-1, 1]) { const lp = add(new THREE.TorusGeometry(.03, .011, 6, 14), M.ribbon, s * .03, .005, 0, rb); lp.scale.set(1.2, .7, .5); const t = add(new THREE.BoxGeometry(.022, .09, .004), M.ribbon, s * .022, -.05, 0, rb); t.rotation.z = s * .35 }
  add(new THREE.SphereGeometry(.014, 8, 6), M.ribbon, 0, 0, 0, rb);
  // 힘 모으기: 날 위쪽을 두르는 발광 고리 + 날을 타고 튀는 번개
  const halo = new THREE.Group(); halo.position.set(X(MID), Y(480), 0); g.add(halo);
  const rings = [.16, .24].map(r => { const q = new THREE.Mesh(new THREE.TorusGeometry(r, .006, 6, 40), new THREE.MeshBasicMaterial({ color: 0xbdf2ff, transparent: true, opacity: 0, depthWrite: false })); q.rotation.x = Math.PI / 2; halo.add(q); return q });
  const N = 60, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: ARC }), N), O = new THREE.Object3D(); arc.frustumCulled = false; arc.count = 0; g.add(arc); let wait = 0, t = 0;
  const bolts = k => { let n = 0; const rnd = r => (Math.random() - .5) * r, seg = (a, b, w) => { if (n >= N) return; O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) };
    for (let j = 0; j < 8; j++) { let p = V(X(MID) + rnd(.24), Y(1050) + Math.random() * (Y(300) - Y(1050)), rnd(.05)); const d = Math.random() * 6.28; for (let i = 0; i < 5; i++) { const q = p.clone().add(V(Math.cos(d) * .05 * k + rnd(.04), Math.sin(d) * .05 * k + rnd(.04), rnd(.03))); seg(p, q, .008 - i * .0013); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  const power = (k, dt) => { t += dt; M.glow.color.lerpColors(C.glow, C.white, k * .7);
    rings.forEach((r, i) => { r.material.opacity = k * (.6 + .3 * Math.sin(t * 18 + i * 2)); r.scale.setScalar(.85 + k * .35 + .06 * Math.sin(t * 11 + i * 3)) }); halo.rotation.y += dt * 3;
    wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.6 + k) } };
  // 날 벌림 (라디안, 한쪽 날 기준). 그림의 기본 상태는 살짝 벌어짐
  const open = a => { blades[0].rotation.z = a; blades[1].rotation.z = -a };
  open(.04);
  // 궤적: 날 가운데 ~ 날 끝, 왼손 손잡이 자리
  const tip = new THREE.Object3D(), base = new THREE.Object3D(), lgrip = new THREE.Object3D(); tip.position.set(X(MID), Y(250), 0); base.position.set(X(MID), Y(760), 0); lgrip.position.set(X(2 * MID - 548), 0, 0); g.add(tip, base, lgrip);
  return { g, tip, base, lgrip, power, open };
}
