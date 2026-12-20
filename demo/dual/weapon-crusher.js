// 파쇄자 시그니처 대형 해머: 일러스트(reference/art/crusher/weapon_master.jpg, 1659 폭 기준)의 좌표를 옮김
// 원점 = 오른손이 쥐는 자리(검은 손잡이 아래쪽, 828,1600), 단위 = 미터, +y = 머리 쪽, 머리의 긴 축 = x, +z = 앞면(네모 코어)
import * as THREE from 'three';
const S = 1 / 1310, U0 = 828, V0 = 1600, Y = v => (V0 - v) * S;
const ramp = new THREE.DataTexture(new Uint8Array([110, 175, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide, emissive: e });
export const M = { steel: toon(0x9a9da4), body: toon(0x63666e), dark: toon(0x2f2d2b), gold: toon(0xc98f2c), glow: new THREE.MeshBasicMaterial({ color: 0xffa21f }), hot: new THREE.MeshBasicMaterial({ color: 0xffe9a8 }) };
const C = { glow: new THREE.Color(0xffa21f), hot: new THREE.Color(0xffe9a8), white: new THREE.Color(0xffffff) };
export const ARC = new THREE.Color(0xffe08a);

export function buildHammer() {
  const g = new THREE.Group(), V = (a, b, c) => new THREE.Vector3(a, b, c), add = (geo, m, x = 0, y = 0, z = 0, par = g) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); par.add(k); return k };
  // 팔각 기둥 (축 = x): 납작한 면이 위아래·앞뒤를 보게
  const oct = (r, len, m, x, par) => { const q = new THREE.CylinderGeometry(r, r, len, 8); q.rotateY(Math.PI / 8); q.rotateZ(Math.PI / 2); return add(q, m, x, 0, 0, par) };
  const hy = Y(475), head = new THREE.Group(); head.position.y = hy; g.add(head);
  // 양쪽 타격 머리: 회색 팔각 덩어리 + 안쪽 가장자리를 두른 주황 발광 띠 + 바깥 면의 동심원
  for (const s of [-1, 1]) {
    oct(.158, .16, M.steel, s * .21, head); oct(.15, .17, M.body, s * .21, head);
    oct(.1605, .013, M.glow, s * .175, head);
    const f = new THREE.Group(); f.position.x = s * .2905; f.rotation.y = s * Math.PI / 2; head.add(f);
    add(new THREE.CylinderGeometry(.11, .11, .006, 24).rotateX(Math.PI / 2), M.dark, 0, 0, 0, f);
    add(new THREE.TorusGeometry(.095, .009, 6, 28), M.glow, 0, 0, .004, f); add(new THREE.TorusGeometry(.06, .005, 6, 24), M.body, 0, 0, .004, f);
    add(new THREE.CylinderGeometry(.036, .036, .008, 18).rotateX(Math.PI / 2), M.hot, 0, 0, .004, f);
    // 공명 코일: 코어와 머리 사이 검은 원통에 주황 줄
    oct(.118, .045, M.dark, s * .11, head); for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(.112, .004, 4, 20).rotateY(Math.PI / 2), M.glow, s * (.096 + i * .014), 0, 0, head);
  }
  // 가운데 코어: 모서리 깎은 쇠 상자, 앞면 네모 발광창, 위아래 주황 환기 줄, 뒷면은 나사 박힌 판
  add(new THREE.BoxGeometry(.18, .3, .22), M.steel, 0, 0, 0, head); add(new THREE.BoxGeometry(.19, .26, .26), M.body, 0, 0, 0, head); add(new THREE.BoxGeometry(.14, .34, .18), M.body, 0, 0, 0, head);
  add(new THREE.BoxGeometry(.1, .16, .01), M.dark, 0, 0, .131, head); add(new THREE.BoxGeometry(.08, .135, .01), M.glow, 0, 0, .135, head); add(new THREE.BoxGeometry(.045, .085, .01), M.hot, 0, 0, .139, head);
  for (const t of [-1, 1]) for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(.07, .006, .01), M.glow, 0, t * (.128 + i * .013), .121, head);
  add(new THREE.BoxGeometry(.12, .2, .01), M.steel, 0, 0, -.132, head);
  // 머리 밑 U자 호스 두 가닥 + 금색 이음쇠
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * .08, hy - .15, 0), V(s * .105, hy - .2, 0), V(s * .095, Y(760), 0), V(s * .055, Y(780), 0)]); add(new THREE.TubeGeometry(c, 12, .011, 6), M.dark); add(new THREE.CylinderGeometry(.016, .016, .02, 8), M.gold, s * .08, hy - .152, 0) }
  // 목: 네모 쇠 덩어리(앞에 세로 발광창) → 둥근 띠(나사)
  add(new THREE.BoxGeometry(.11, Y(670) - Y(830), .1), M.steel, 0, (Y(670) + Y(830)) / 2, 0); add(new THREE.BoxGeometry(.03, .075, .01), M.glow, 0, Y(750), .052);
  add(new THREE.CylinderGeometry(.052, .052, Y(830) - Y(905), 8), M.body, 0, (Y(830) + Y(905)) / 2, 0); add(new THREE.CylinderGeometry(.009, .009, .01, 8).rotateX(Math.PI / 2), M.steel, .02, Y(880), .05);
  // 자루: 쇠 대롱(주황 회로 줄) → 금테 → 검은 감은 손잡이 → 금테 → 쇠 꼭지 → 주황 끝마개
  add(new THREE.CylinderGeometry(.034, .034, Y(905) - Y(1170), 12), M.steel, 0, (Y(905) + Y(1170)) / 2, 0);
  const line = (a, b) => { const k = add(new THREE.BoxGeometry(.008, 1, .006), M.glow); k.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .034); k.scale.y = Math.hypot(b[0] - a[0], b[1] - a[1]); k.rotation.z = Math.atan2(-(b[0] - a[0]), b[1] - a[1]) };
  line([.018, Y(910)], [.018, Y(990)]); line([.018, Y(990)], [-.012, Y(1060)]); line([-.012, Y(1060)], [-.012, Y(1170)]);
  add(new THREE.CylinderGeometry(.045, .045, Y(1170) - Y(1230), 12), M.gold, 0, (Y(1170) + Y(1230)) / 2, 0);
  add(new THREE.CylinderGeometry(.039, .039, Y(1230) - Y(1680), 12), M.dark, 0, (Y(1230) + Y(1680)) / 2, 0);
  for (let v = 1260; v < 1660; v += 55) { const w = add(new THREE.TorusGeometry(.039, .004, 4, 14), M.body, 0, Y(v), 0); w.rotation.x = Math.PI / 2 + .45 }
  add(new THREE.CylinderGeometry(.046, .046, Y(1680) - Y(1760), 12), M.gold, 0, (Y(1680) + Y(1760)) / 2, 0);
  add(new THREE.CylinderGeometry(.044, .04, Y(1760) - Y(1980), 8), M.steel, 0, (Y(1760) + Y(1980)) / 2, 0); add(new THREE.BoxGeometry(.02, .08, .012), M.gold, .012, Y(1880), .043);
  add(new THREE.CylinderGeometry(.034, .03, Y(1980) - Y(2030), 12), M.glow, 0, (Y(1980) + Y(2030)) / 2, 0);
  // 힘 모으기: 양 끝 면 앞에 떠 있는 발광 고리 + 머리 전체를 타고 튀는 번개
  const rings = [-1, 1].map(s => { const r = new THREE.Mesh(new THREE.TorusGeometry(.17, .01, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffc04a, transparent: true, opacity: 0 })); r.position.x = s * .36; r.rotation.y = Math.PI / 2; head.add(r); return r });
  const N = 60, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: ARC }), N), O = new THREE.Object3D(); arc.frustumCulled = false; arc.count = 0; head.add(arc); let wait = 0, t = 0;
  const bolts = k => { let n = 0; const rnd = r => (Math.random() - .5) * r, seg = (a, b, w) => { if (n >= N) return; O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) };
    for (let j = 0; j < 8; j++) { let p = V(rnd(.5), rnd(.25), .13 * (Math.random() < .5 ? 1 : -1)); const d = Math.random() * 6.28; for (let i = 0; i < 5; i++) { const q = p.clone().add(V(Math.cos(d) * .06 * k + rnd(.05), Math.sin(d) * .06 * k + rnd(.05), rnd(.04))); seg(p, q, .01 - i * .0016); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  const power = (k, dt) => { t += dt; M.glow.color.lerpColors(C.glow, C.white, k * .7); M.hot.color.lerpColors(C.hot, C.white, k);
    rings.forEach((r, i) => { r.material.opacity = k * (.55 + .25 * Math.sin(t * 20 + i * 2)); r.scale.setScalar(.8 + k * .4 + .05 * Math.sin(t * 13 + i)) });
    wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.6 + k) } };
  // 궤적: 머리 아래 ~ 머리 위
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.y = hy + .15; base.position.y = hy - .15; g.add(tip, base);
  return { g, tip, base, power, head };
}
