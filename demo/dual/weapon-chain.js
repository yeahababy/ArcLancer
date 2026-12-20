// 체인서 시그니처 사슬낫: 일러스트(reference/art/chain/weapon_master.jpg, 1659 폭 기준)의 좌표를 그대로 옮김
// 그림 속 낫은 비스듬히 누워 있어서, 자루 축(꼬리 고리 515,1600 → 회전축 나사 1110,540)이 세로가 되게 돌려서 씀
// 원점 = 오른손이 쥐는 자리(코어 바로 아래, 650,1320), 단위 = 미터, +y = 낫머리 쪽, +z = 앞면(코어 보석)
// 사슬과 추는 손에 붙이지 않고 chain.js 에서 줄 흔들림으로 따로 움직임 (weapon_carry 02: 왼손이 사슬을 잡고 추가 늘어짐)
import * as THREE from 'three';
// 12/21 게임에서 너무 짧아 보여서 키움: 그림 배율 1/2200 → 1/1800, 자루를 EXT만큼 늘림(코어·낫머리를 위로 밀어 올림)
const S = 1 / 1800, AX = [.489, -.872], U0 = 650, V0 = 1320, EXT = .26, HEAD_V = 1200;
// 그림 좌표 → 무기 좌표 (코어 아래 HEAD_V보다 위쪽 = 낫머리·코어는 자루 연장만큼 위로)
export const at = (u, v) => [((u - U0) * -AX[1] + (v - V0) * AX[0]) * S, ((u - U0) * AX[0] + (v - V0) * AX[1]) * S + (v < HEAD_V ? EXT : 0)];
const ramp = new THREE.DataTexture(new Uint8Array([110, 175, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide, emissive: e });
export const M = { edge: toon(0xc58cff, 0x5a1aa0), body: toon(0x4a4a55), dark: toon(0x2c2c34), steel: toon(0x8c8c98), gold: toon(0xb39256), braid: toon(0x9a5ce0, 0x2a0a50), glow: new THREE.MeshBasicMaterial({ color: 0xa65cff }), hot: new THREE.MeshBasicMaterial({ color: 0xe2c4ff }) };
const C = { glow: new THREE.Color(0xa65cff), hot: new THREE.Color(0xe2c4ff), white: new THREE.Color(0xffffff) };
export const ARC = new THREE.Color(0xd9a8ff);

export function buildSickle() {
  const g = new THREE.Group(), V = (a, b, c) => new THREE.Vector3(a, b, c);
  const plate = (pts, d, m, z0) => { const q = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(...at(u, v)))), { depth: d, bevelEnabled: false }); q.translate(0, 0, z0 ?? -d / 2); const k = new THREE.Mesh(q, m); g.add(k); return k };
  // 낫머리: 보라 날(바깥 윤곽) 위에 검은 몸판. 왼쪽으로 크게 휜 갈고리 + 오른쪽 아래로 휜 뒤쪽 가시 + 톱니 달린 목
  plate([[345, 445], [470, 370], [620, 315], [780, 288], [850, 285], [870, 300], [890, 290], [910, 315], [935, 300], [950, 325], [975, 312], [995, 335], [1060, 370], [1145, 405], [1160, 470], [1125, 525], [1060, 565], [1000, 575], [930, 520], [820, 462], [680, 428], [520, 422]], .012, M.edge);
  plate([[470, 386], [620, 332], [780, 302], [850, 298], [870, 314], [890, 304], [910, 328], [935, 314], [950, 338], [975, 326], [995, 348], [1060, 384], [1130, 425], [1135, 480], [1100, 515], [1040, 538], [980, 520], [880, 470], [760, 432], [620, 405]], .022, M.body);
  plate([[1150, 450], [1210, 470], [1280, 530], [1340, 630], [1370, 740], [1378, 840], [1330, 770], [1270, 712], [1210, 682], [1180, 642], [1160, 600]], .012, M.edge);
  plate([[1160, 462], [1215, 482], [1280, 546], [1328, 640], [1350, 730], [1330, 742], [1280, 692], [1222, 662], [1186, 620]], .022, M.body);
  plate([[1060, 560], [1130, 560], [1160, 600], [1120, 650], [1090, 700], [1075, 760], [1050, 780], [1040, 820], [1010, 840], [990, 880], [960, 905], [850, 892], [858, 830], [880, 770], [898, 740], [880, 720], [910, 690], [935, 640], [990, 600]], .012, M.edge);
  plate([[1060, 572], [1120, 578], [1108, 640], [1072, 700], [1042, 772], [1002, 842], [962, 896], [876, 888], [888, 820], [918, 732], [958, 652], [1010, 606]], .026, M.dark);
  // 회전축 나사와 이음 막대
  plate([[960, 405], [1000, 395], [1130, 520], [1100, 555]], .03, M.steel);
  const piv = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .036, 12), M.steel); piv.rotation.x = Math.PI / 2; piv.position.set(...at(1110, 540), 0); g.add(piv);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(.03, .005, .04), M.dark); slot.position.copy(piv.position); slot.rotation.z = .5; g.add(slot);
  // 금테 → 네모난 코어 상자(앞면 보라 보석, 뒷면은 매끈한 덮개) → 양옆 보라 땋은 손잡이 고리
  const [cx, cy] = at(830, 1045), box = new THREE.Group(); box.position.set(cx, cy, 0); g.add(box);
  const bx = (w, h, d, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); box.add(k); return k };
  bx(.1, .124, .05, M.steel); bx(.088, .112, .052, M.body); bx(.058, .082, .008, M.glow, 0, 0, .024); bx(.034, .052, .006, M.hot, 0, 0, .029); bx(.07, .094, .004, M.steel, 0, 0, -.027);
  bx(.06, .014, .042, M.gold, 0, .068); bx(.056, .014, .04, M.gold, 0, -.068);
  for (const s of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(.04, .007, 6, 12, Math.PI), M.braid); loop.rotation.z = -s * Math.PI / 2; loop.scale.set(1, .45, 1); loop.position.x = s * .05; box.add(loop) }
  // 자루: 검은 손잡이에 보라 실선, 위아래 쇠 마개, 끝에 사슬 고리
  const [px, py] = at(515, 1560), gt = cy - .07, gb = py + .02, grip = new THREE.Mesh(new THREE.CylinderGeometry(.019, .021, gt - gb, 10), M.dark); grip.position.set(0, (gt + gb) / 2, 0); g.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.027, .027, .04, 10), M.steel); cap.position.set(px, py, 0); g.add(cap);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.016, .03, 8), M.steel); cone.rotation.x = Math.PI; cone.position.set(px, py - .035, 0); g.add(cone);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .02, 10), M.gold); top.position.set(0, cy - .078, 0); g.add(top);
  for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.TorusGeometry(.0205, .0022, 4, 12), M.braid); w.rotation.x = Math.PI / 2 + .35; w.position.set(0, -.02 - i * .035, 0); g.add(w) }
  const eye = new THREE.Mesh(new THREE.TorusGeometry(.016, .005, 6, 12), M.steel); eye.position.set(px, py - .07, 0); g.add(eye);
  // 사슬이 매달리는 고리 위치
  const tail = new THREE.Object3D(); tail.position.copy(eye.position).add(V(0, -.014, 0)); g.add(tail);
  // 힘 모으기 번개: 코어에서 사방 + 갈고리 날을 타고 흐름
  const N = 56, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: ARC }), N), O = new THREE.Object3D(); arc.frustumCulled = false; arc.count = 0; g.add(arc); let wait = 0;
  const hook = [[400, 430], [520, 410], [660, 420], [800, 455], [920, 515], [1010, 570], [1150, 470], [1260, 560], [1340, 700]].map(([u, v]) => V(...at(u, v), 0));
  const bolts = k => { let n = 0; const rnd = r => (Math.random() - .5) * r, seg = (a, b, w) => { if (n >= N) return; O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) };
    for (let j = 0; j < 5; j++) { const d = Math.random() * 6.28; let p = V(cx, cy, .03); for (let i = 0; i < 4; i++) { const q = p.clone().add(V(Math.cos(d) * .05 * k + rnd(.03), Math.sin(d) * .05 * k + rnd(.03), rnd(.02))); seg(p, q, .008 - i * .0014); p = q } }
    for (let j = 0; j < 3; j++) { const s = Math.random() * (hook.length - 3) | 0; let p = hook[s].clone(); for (let i = 1; i < 4; i++) { const q = hook[s + i].clone().add(V(rnd(.05), rnd(.05), rnd(.02))); seg(p, q, .006); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  const power = (k, dt) => { M.glow.color.lerpColors(C.glow, C.white, k * .85); M.hot.color.lerpColors(C.hot, C.white, k); M.edge.emissiveIntensity = 1 + k * 2.2; wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.6 + k) } };
  // 칼날 궤적: 갈고리 끝 ~ 회전축
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.set(...at(345, 445), 0); base.position.set(...at(1060, 560), 0); g.add(tip, base);
  return { g, tail, tip, base, power };
}

// 사슬 고리 하나 (길이 방향 y) 와 원통 추 (위쪽 고리가 원점, 아래로 늘어짐)
export const linkGeo = () => { const t = new THREE.TorusGeometry(.012, .0042, 5, 10); t.scale(1, 1.55, 1); return t };
export function buildWeight() {
  const g = new THREE.Group(), add = (geo, m, y) => { const k = new THREE.Mesh(geo, m); k.position.y = y; g.add(k); return k };
  add(new THREE.TorusGeometry(.012, .0045, 5, 10), M.steel, -.012).rotation.y = Math.PI / 2;
  add(new THREE.CylinderGeometry(.018, .03, .03, 10), M.steel, -.035);
  add(new THREE.CylinderGeometry(.034, .034, .15, 12), M.body, -.125);
  for (const y of [-.055, -.195]) add(new THREE.CylinderGeometry(.036, .036, .014, 12), M.steel, y);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(.0352, .0352, .006, 12), M.dark, -.08 - i * .022);
  add(new THREE.SphereGeometry(.034, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.steel, -.2);
  return g;
}
