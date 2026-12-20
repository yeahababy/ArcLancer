// demo/lancer/spear.js 의 창 모델 부분만 옮긴 것
import * as THREE from 'three';
const Y = py => (1190 - py) / 100, X = px => px / 100;
const ramp = new THREE.DataTexture(new Uint8Array([95, 165, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide });
const M = { steel: toon(0xc9cfdd), dark: toon(0x343b5e), grip: toon(0xe9e9f2), cord: toon(0x23808c), bead: toon(0x45c9b4), gold: toon(0xd8bd84) };
const glow = new THREE.MeshBasicMaterial({ color: 0x3fe6f0, side: THREE.DoubleSide }), hot = new THREE.MeshBasicMaterial({ color: 0xffffff }), edge = toon(0x3fe6f0), ink = new THREE.LineBasicMaterial({ color: 0x0b0f24 });
edge.emissive.set(0x3fe6f0); edge.emissiveIntensity = .35;

export function build() {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, p = g, line = 28) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); if (line) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, line), ink)); return m };
  // 가운데가 도톰한 날: 테두리 점마다 등줄기와 이어 앞뒤 면을 만듦
  const blade = (pts, t, mat) => { const v = [], o = pts.map(([x, y]) => [X(x), Y(y)]);
    for (const s of [1, -1]) for (const m of [1, -1]) for (let i = 0; i < o.length - 1; i++) { const [a, b] = [o[i], o[i + 1]], za = i ? t : 0; v.push(a[0] * m, a[1], 0, b[0] * m, b[1], 0, 0, b[1], t * s, a[0] * m, a[1], 0, 0, b[1], t * s, 0, a[1], za * s) }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.computeVertexNormals(); return add(q, mat, 0, 0, 0, g, 30) };
  const plate = (pts, d, mat, mirror) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(X(x) * (mirror || 1), Y(y)))); return add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), mat) };
  const sym = p => [...p, ...p.slice().reverse().filter(q => q[0]).map(([x, y]) => [-x, y])];
  blade([[0, 233], [49, 370], [62, 575], [72, 595], [80, 635], [49, 682]], .2, edge);
  blade([[0, 305], [30, 373], [39, 570], [52, 600], [60, 635], [36, 668]], .42, M.steel);
  plate(sym([[0, 437], [12, 456], [14, 515], [20, 530], [28, 690]]), .94, M.dark);
  for (const s of [1, -1]) add(new THREE.BoxGeometry(.07, .9, .04), glow, 0, Y(592), .48 * s, g, 0);
  plate(sym([[34, 684], [52, 700], [52, 772], [26, 812]]), .62, M.steel);
  plate(sym([[11, 640], [19, 662], [11, 690]]), 1.04, M.steel);
  for (const s of [1, -1]) { add(new THREE.BoxGeometry(.42, .92, .06), M.dark, 0, Y(741), .31 * s); add(new THREE.BoxGeometry(.27, .68, .08), glow, 0, Y(741), .34 * s, g, 0); add(new THREE.BoxGeometry(.1, .46, .02), hot, 0, Y(741), .39 * s, g, 0) }
  for (const s of [1, -1]) { plate([[50, 722], [72, 728], [72, 752], [50, 762]], .34, M.dark, s); plate([[76, 687], [98, 710], [109, 745], [145, 850], [93, 822], [79, 785], [62, 725]], .22, M.steel, s) }
  const cyl = (a, b, r, mat, r2 = r) => add(new THREE.CylinderGeometry(X(r), X(r2), (b - a) / 100, 10), mat, 0, Y((a + b) / 2), 0, g, 50);
  cyl(800, 1990, 22, M.dark); cyl(945, 985, 32, M.steel); cyl(1224, 1253, 29, M.steel); cyl(1253, 1530, 24, M.grip); cyl(1530, 1558, 29, M.steel); cyl(1845, 1886, 31, M.steel); cyl(1956, 2002, 37, M.steel); cyl(2002, 2040, 26, M.steel, 38);
  for (let i = 0; i < 9; i++) { const r = add(new THREE.TorusGeometry(.245, .014, 4, 12), M.dark, 0, Y(1280 + i * 28), 0, g, 0); r.rotation.set(Math.PI / 2, .3, 0) }
  const gem = add(new THREE.ConeGeometry(.37, 1, 4), glow, 0, Y(2088), 0); gem.rotation.x = Math.PI;
  // 자루의 빛나는 회로선
  for (const s of [1, -1]) for (const L of [[[0, 992], [0, 1025], [-14, 1048], [-14, 1100], [13, 1140], [13, 1208]], [[0, 1562], [0, 1640], [14, 1672], [14, 1750], [-8, 1790], [-8, 1842]]]) for (let i = 0; i < L.length - 1; i++) { const [a, b] = [L[i], L[i + 1]], dx = X(b[0] - a[0]), dy = Y(b[1]) - Y(a[1]); const m = add(new THREE.BoxGeometry(.06, Math.hypot(dx, dy) + .04, .05), glow, X(a[0] + b[0]) / 2 * s, (Y(a[1]) + Y(b[1])) / 2, .205 * s, g, 0); m.rotation.z = -Math.atan2(dx * s, dy) }
  // 매듭
  const ring = (x, y, r, sx = 1) => { const m = add(new THREE.TorusGeometry(r, .06, 5, 12), M.cord, X(x), Y(y), 0, g, 0); m.scale.set(sx, 1, 1.4) };
  for (const s of [1, -1]) { ring(52 * s, 886, .17, 1.35); ring(27 * s, 853, .12); ring(27 * s, 920, .12) }
  for (const s of [1, -1]) for (let i = -1; i <= 1; i++) for (const r of [1, -1]) { const m = add(new THREE.BoxGeometry(.09, .68, .09), M.cord, i * .13, Y(886) + i * .13 * r, .25 * s, g, 40); m.rotation.z = r * Math.PI / 4 }
  add(new THREE.BoxGeometry(.5, .5, .46), M.cord, 0, Y(886), 0).rotation.z = Math.PI / 4;
  // 술 장식
  const sway = [], tassel = (x, y, pts, gold) => { const p = new THREE.Group(); p.position.set(X(x), Y(y), 0); g.add(p); add(new THREE.SphereGeometry(gold ? .13 : .2, 8, 6), M.bead, 0, 0, 0, p, 0);
    const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(X(a - x), Y(b) - Y(y), 0))); add(new THREE.TubeGeometry(c, 10, .045, 5), M.cord, 0, 0, 0, p, 0); const e = c.getPoint(1); add(new THREE.SphereGeometry(gold ? .14 : .19, 8, 6), gold ? M.gold : M.bead, e.x, e.y, 0, p, 0);
    const k = new THREE.Group(); k.position.copy(e); p.add(k); add(new THREE.CylinderGeometry(.12, .12, .2, 6), M.steel, 0, -.25, 0, k, 0); add(new THREE.CylinderGeometry(.11, .3, 1.15, 7), M.cord, 0, -.9, 0, k, 25); sway.push([p, k]) };
  tassel(36, 962, [[36, 962], [85, 1080], [120, 1170], [126, 1275]]); tassel(36, 962, [[36, 962], [100, 1050], [150, 1120], [182, 1195]]); tassel(30, 1920, [[30, 1920], [55, 1935], [78, 1965], [94, 1995]], true);
  return { g, sway };
}
export { glow, edge };
