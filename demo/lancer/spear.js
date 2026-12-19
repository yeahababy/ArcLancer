// 창술사 창 3D 시안: 일러스트(weapon_master)의 좌표를 그대로 옮겨 만든 모델 + 코어 색·효과
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
export const CORES = [
  ['none', '기본', 0x3fe6f0, '코어를 끼우지 않은 원래 색'],
  ['fire', '화염', 0xff6a1f, '5번 때리면 쌓인 불이 폭발'],
  ['ice', '서리', 0x9fdcff, '얼어붙은 적을 강타하면 깨짐'],
  ['bolt', '번개', 0xffe14a, '옆에 있는 적에게 옮겨붙음'],
  ['wind', '바람', 0x6df0a0, '적을 끌어모으고 회피가 빨라짐'],
  ['blood', '피', 0xff2f4e, '체력을 써서 강해지고, 처치하면 회복'],
  ['void', '공허', 0xa46bff, '같은 공격이 잠시 뒤 한 번 더']];
const Y = py => (1190 - py) / 100, X = px => px / 100;
const ramp = new THREE.DataTexture(new Uint8Array([95, 165, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, side: THREE.DoubleSide });
const M = { steel: toon(0xc9cfdd), dark: toon(0x343b5e), grip: toon(0xe9e9f2), cord: toon(0x23808c), bead: toon(0x45c9b4), gold: toon(0xd8bd84) };
const glow = new THREE.MeshBasicMaterial({ color: 0x3fe6f0, side: THREE.DoubleSide }), hot = new THREE.MeshBasicMaterial({ color: 0xffffff }), edge = toon(0x3fe6f0), ink = new THREE.LineBasicMaterial({ color: 0x0b0f24 });
edge.emissive.set(0x3fe6f0); edge.emissiveIntensity = .35;

function build() {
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

export function start(canvas) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 50), rig = new THREE.Group(), tilt = new THREE.Group();
  scene.add(tilt); tilt.add(rig); const { g, sway } = build(); rig.add(g);
  scene.add(new THREE.AmbientLight(0xbfc8ff, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-4, 6, 8); scene.add(sun);
  // 공허: 뒤따라오는 잔상 / 공용 입자 / 번개 줄기
  const ghost = g.clone(); const gm = new THREE.MeshBasicMaterial({ color: 0xa46bff, transparent: true, opacity: .28, depthWrite: false }); ghost.traverse(o => { if (o.isMesh) o.material = gm; else if (o.isLine) o.visible = false }); rig.add(ghost); ghost.visible = false;
  const N = 46, pm = new THREE.MeshBasicMaterial({ color: 0xffffff }), P = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pm, N), O = new THREE.Object3D(); P.frustumCulled = false; tilt.add(P);
  const seed = [...Array(N)].map(() => [Math.random(), Math.random(), Math.random()]);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 72), 3)); const bolts = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xfff6b0 })); bolts.frustumCulled = false; tilt.add(bolts);
  let core = CORES[0], ang = -.45, spin = true, hit = -9, t = 0, on = false, last = 0, boltAt = 0;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const s = 2, W = Math.ceil(w / s), H = Math.ceil(h / s); R.setSize(W, H, false); const wide = w > h; tilt.rotation.z = wide ? -1.2 : -.35; const need = wide ? Math.max(10.5, 22.5 * H / W) : Math.max(21, 11 * H / W); cam.top = need / 2; cam.bottom = -need / 2; cam.right = need * W / H / 2; cam.left = -cam.right; cam.updateProjectionMatrix() }
  new ResizeObserver(size).observe(canvas);
  function parts(k) { const c = new THREE.Color(core[2]), id = core[0]; P.visible = id !== 'none'; if (!P.visible) return;
    for (let i = 0; i < N; i++) { const [a, b, d] = seed[i]; let x, y, z = (d - .5) * 2, s = .09, f = (t * (.35 + b * .5) + a) % 1; const y0 = 4.8 + b * 4.6, w = .9 * (1 - (y0 - 4.8) / 5.4) + .1;
      const sx = (d * 2 - 1) * w;
      if (id === 'fire') { x = sx + Math.sin(t * 5 + i) * .12; y = y0 + f * 1.6; s = .2 * (1 - f); c.set(f < .3 ? 0xffe27a : f < .65 ? 0xff8a26 : 0xd8361a) }
      else if (id === 'ice') { x = sx * 1.7; y = y0 - f * 1.1; s = .13 * Math.sin(f * Math.PI); c.set(i % 3 ? 0xbfe9ff : 0xffffff) }
      else if (id === 'bolt') { x = sx * 2; y = y0; s = f < .15 ? .1 : 0; c.set(0xfff3a0) }
      else if (id === 'wind') { const q = t * 3 + a * 6.28, r = .5 + b * .9; x = Math.cos(q) * r; z = Math.sin(q) * r; y = 2.5 + ((a + t * .25) % 1) * 6.5; s = .1; c.set(i % 2 ? 0x8ff5b8 : 0xe2fff0) }
      else if (id === 'blood') { x = sx; y = y0 - f * f * 3; s = .13 * (1 - f * .6); c.set(i % 3 ? 0xd3163a : 0xff5f78) }
      else { const q = a * 6.28 + t, r = (1 - f) * 2; x = Math.cos(q) * r; z = Math.sin(q) * r; y = 4.5 + Math.sin(q * 2) * r * .7; s = .13 * (1 - f) + .03; c.set(i % 2 ? 0xc79bff : 0x6a35d0) }
      s *= 1 + k * 1.6; O.position.set(x * (1 + k * 1.2), y, z); O.rotation.set(0, 0, id === 'ice' ? .78 : 0); O.scale.set(s, s * (id === 'wind' ? 2.4 : 1), s); O.updateMatrix(); P.setMatrixAt(i, O.matrix); P.setColorAt(i, c) }
    P.instanceMatrix.needsUpdate = true; P.instanceColor.needsUpdate = true }
  function bolt() { const a = bg.attributes.position, v = a.array; let n = 0; for (let j = 0; j < 6; j++) { let x = (Math.random() - .5) * .8, y = 4 + Math.random() * 4; const d = Math.random() * 6.28; for (let i = 0; i < 6; i++) { v[n++] = x; v[n++] = y; v[n++] = 1.2; x += Math.cos(d) * .3 + (Math.random() - .5) * .45; y += Math.sin(d) * .3 + (Math.random() - .5) * .45; v[n++] = x; v[n++] = y; v[n++] = 1.2 } } a.needsUpdate = true }
  function frame(now) { if (!on) return; requestAnimationFrame(frame); if (now - last < 33) return; const dt = Math.min(.06, (now - last) / 1000); last = now; t += still ? 0 : dt; if (spin && !still) ang += dt * .55;
    const h = (now - hit) / 1000, k = h < .75 ? Math.max(0, 1 - h / .75) : 0, push = h < .09 ? -h / .09 * .9 : h < .17 ? -.9 + (h - .09) / .08 * 3.2 : h < .75 ? 2.3 * (1 - (h - .17) / .58) ** 2 : 0;
    rig.rotation.y = ang; rig.position.y = push + Math.sin(t * 1.6) * .08; P.position.y = bolts.position.y = push;
    sway.forEach(([p, q], i) => { p.rotation.z = -tilt.rotation.z * Math.cos(ang) * .55 + Math.sin(t * 2 + i) * .09 - k * .7; q.rotation.z = -tilt.rotation.z * Math.cos(ang) * .35 + Math.sin(t * 2.3 + i + 1) * .16 - k * .5 });
    const pulse = .85 + Math.sin(t * 4) * .15; glow.color.set(core[2]).multiplyScalar(pulse + k * .5); edge.color.set(core[2]); edge.emissive.set(core[2]);
    ghost.visible = core[0] === 'void'; if (ghost.visible) { const q = h - .22, pg = q > 0 && q < .6 ? 2.6 * (1 - q / .6) : 0; ghost.position.set(-.35, -.35 - push + pg, -.5) }
    parts(k); bolts.visible = core[0] === 'bolt' && (k > .2 || Math.sin(t * 9) > -.2); if (now - boltAt > 90) { boltAt = now; bolt() }
    R.render(scene, cam) }
  let px = null; canvas.addEventListener('pointerdown', e => { px = e.clientX; spin = false; canvas.setPointerCapture(e.pointerId) }); canvas.addEventListener('pointermove', e => { if (px !== null) { ang += (e.clientX - px) * .012; px = e.clientX } }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { px = null; spin = true });
  return { core: id => core = CORES.find(c => c[0] === id), thrust: () => hit = performance.now(), run: v => { const was = on; on = v; if (v && !was) { size(); last = 0; requestAnimationFrame(frame) } }, pose: a => { ang = a; spin = false } };
}
