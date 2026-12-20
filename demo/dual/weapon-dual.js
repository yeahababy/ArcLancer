// 듀얼블레이드 시그니처 쌍검: 일러스트(reference/art/dual/weapon_master.jpg, 1659 폭)의 왼쪽 검 좌표를 그대로 옮김
// 뒷면은 weapon_angles 03(코등이 뒤 네모 덮개, 손잡이 뒤 검붉은 그립), 힘 모을 때는 weapon_charge 02(코어가 하얗게, 붉은 번개)
// 원점 = 손잡이 가운데(620, 1570), 단위 = 미터. side: 날이 향하는 좌우 (1이면 그림 그대로). +z 가 앞면(보석·상아 덧판)
import * as THREE from 'three';
const S = 1 / 1480, X = x => (x - 620) * S, Y = y => (1570 - y) * S;
const ramp = new THREE.DataTexture(new Uint8Array([110, 175, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide, emissive: e });
const M = { edge: toon(0xff6a70, 0x8c1a20), body: toon(0x55555f), dark: toon(0x2f2f38), grip: toon(0x4a3c3a), ivory: toon(0xe9e2d8), steel: toon(0x7d7d8a), cloth: toon(0xb03438), wrap: toon(0x6e2630), glow: new THREE.MeshBasicMaterial({ color: 0xff4a50 }), hot: new THREE.MeshBasicMaterial({ color: 0xffb0a8 }) };
const C = { glow: new THREE.Color(0xff4a50), hot: new THREE.Color(0xffb0a8), white: new THREE.Color(0xffffff), arc: new THREE.Color(0xff5a5a) };
// 힘 모으기(0~1): 두 칼이 재질을 같이 쓰므로 한 번만 바꿈
export const charge = k => { M.glow.color.lerpColors(C.glow, C.white, k * .85); M.hot.color.lerpColors(C.hot, C.white, k); M.edge.emissiveIntensity = 1 + k * 2.2 };

export function buildBlade(side = 1) {
  const g = new THREE.Group(), x = v => X(v) * side;
  // z0 를 주면 그 높이에서 앞(+)으로만 두께를 줌
  const plate = (pts, d, m, p = g, z0) => { const q = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(x(a), Y(b)))), { depth: d, bevelEnabled: false }); q.translate(0, 0, z0 ?? -d / 2); const k = new THREE.Mesh(q, m); p.add(k); return k };
  // 붉은 칼날(한쪽 날) → 검은 칼몸 → 칼등 덮개
  plate([[657, 247], [600, 320], [560, 390], [530, 466], [517, 1115], [493, 1185], [540, 1248], [590, 1240], [600, 480], [655, 360]], .016, M.edge);
  plate([[657, 262], [645, 358], [580, 488], [566, 1108], [540, 1185], [566, 1245], [690, 1240], [705, 1205], [692, 1110], [700, 960], [686, 636]], .03, M.body);
  plate([[686, 640], [628, 695], [628, 800], [640, 1180], [700, 1180], [690, 1000], [700, 950], [700, 918], [668, 890]], .038, M.dark);
  plate([[628, 800], [607, 826], [607, 1175], [630, 1175]], .046, M.glow);
  for (let i = 0; i < 4; i++) plate([[650, 995 + i * 45], [690, 968 + i * 45], [690, 985 + i * 45], [650, 1012 + i * 45]], .042, M.cloth);
  // 코등이와 보석
  plate([[455, 1305], [510, 1285], [560, 1238], [680, 1238], [725, 1285], [778, 1305], [778, 1345], [722, 1365], [680, 1400], [555, 1400], [510, 1365], [455, 1345]], .058, M.dark);
  plate([[602, 1175], [634, 1175], [660, 1240], [576, 1240]], .06, M.steel);
  // 보석(코어)은 앞면에만, 뒷면은 나사 박힌 네모 덮개
  plate([[592, 1264], [644, 1264], [656, 1280], [656, 1358], [644, 1372], [592, 1372], [580, 1358], [580, 1280]], .036, M.glow, g, 0); plate([[602, 1288], [634, 1288], [634, 1348], [602, 1348]], .039, M.hot, g, 0);
  plate([[578, 1270], [658, 1270], [668, 1282], [668, 1356], [658, 1368], [578, 1368], [568, 1356], [568, 1282]], .006, M.steel, g, -.035);
  for (const [a, b] of [[588, 1288], [648, 1288], [588, 1350], [648, 1350]]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, .004, 6), M.dark); s.rotation.x = Math.PI / 2; s.position.set(x(a), Y(b), -.037); g.add(s) }
  // 손잡이: 앞은 상아색 덧판, 뒤는 검붉은 미끄럼 방지 그립. 끝 마개
  plate([[548, 1400], [688, 1400], [684, 1710], [554, 1710], [556, 1480]], .036, M.grip); plate([[602, 1470], [660, 1436], [686, 1440], [684, 1705], [660, 1708], [606, 1670], [610, 1560]], .022, M.ivory, g, 0);
  plate([[560, 1418], [676, 1418], [672, 1700], [566, 1700]], .004, M.wrap, g, -.022);
  plate([[545, 1712], [686, 1712], [684, 1742], [640, 1785], [590, 1785], [542, 1742]], .044, M.dark);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.041, .009, 5, 12), M.steel); ring.position.set(x(616), Y(1812), 0); g.add(ring);
  // 고리에 묶은 붉은 천: 위는 늘 아래로 처지고, 끝자락은 따로 흔들림
  const tie = new THREE.Group(), tail = new THREE.Group(); tie.position.set(x(616), Y(1850), 0); g.add(tie); tie.add(tail); tail.position.y = -.04;
  const knot = new THREE.Mesh(new THREE.BoxGeometry(.046, .05, .04), M.cloth); knot.position.y = -.015; tie.add(knot);
  const rag = pts => { const k = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2((a - 625) * S * side, (1905 - b) * S)))), M.cloth); tail.add(k); return k };
  rag([[612, 1900], [645, 1900], [655, 1990], [678, 2118], [640, 2080], [618, 2030], [600, 2060], [595, 2000]]).position.z = .006; rag([[630, 1900], [660, 1900], [715, 2010], [690, 2000], [686, 2050], [655, 1990]]).position.z = -.006;
  // 힘 모을 때 튀는 붉은 번개: 코어에서 사방으로 + 칼날 가장자리를 타고 오름
  const N = 48, arc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: C.arc }), N), O = new THREE.Object3D(), V = (a, b, c) => new THREE.Vector3(a, b, c), core = V(x(618), Y(1318), 0); arc.frustumCulled = false; arc.count = 0; g.add(arc); let wait = 0;
  const bolts = k => { let n = 0; const rnd = r => (Math.random() - .5) * r, seg = (a, b, w) => { if (n >= N) return; O.position.copy(a).add(b).multiplyScalar(.5); O.scale.set(w, a.distanceTo(b) + w, w); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.updateMatrix(); arc.setMatrixAt(n++, O.matrix) };
    for (let j = 0; j < 4; j++) { const d = Math.random() * 6.28; let p = core.clone(); for (let i = 0; i < 4; i++) { const q = p.clone().add(V(Math.cos(d) * .04 * k + rnd(.03), Math.sin(d) * .03 * k + rnd(.03), rnd(.02))); seg(p, q, .007 - i * .0012); p = q } }
    for (let j = 0; j < 4; j++) { const s = j % 2 ? 1 : -1; let p = V(x(s > 0 ? 700 : 520), Y(1200 - Math.random() * 400), rnd(.02)); for (let i = 0; i < 5; i++) { const q = p.clone().add(V(rnd(.04) + s * side * .012, .045 + rnd(.02), rnd(.02))); seg(p, q, .006 - i * .001); p = q } }
    arc.count = n; arc.instanceMatrix.needsUpdate = true };
  const power = (k, dt) => { wait -= dt; if (k <= 0) arc.count = 0; else if (wait <= 0) { wait = .05; bolts(.6 + k) } };
  return { g, sway: [[tie, tail]], power };
}
