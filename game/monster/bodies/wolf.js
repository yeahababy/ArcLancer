// 철갑 늑대의 몸: 단면(타원)을 이어 붙인 매끈한 몸통·머리·다리 + 몸 곡면을 따라 덮는 쇠갑주.
// 픽셀 화면에서 작게 줄여 그리므로 실루엣이 먼저다: 깊은 가슴과 잘록한 허리, 긴 주둥이와 선 귀,
// 3마디 다리(앞다리 손목, 뒷다리는 뒤로 꺾인 발목), 등줄기 칼날 비늘과 칼날 꼬리.
//
// 움직임은 모두 절차로 만든다:
//   자세 = 이름 붙은 목표값(POSE) + 2차 스프링(관성·약간의 넘침 → 무게감)
//   걸음 = 걷기(4박) · 속보(대각선) · 질주(앞뒤 쌍)를 속도로 섞고, 발마다 「몸이 움직인 만큼 뒤로」 디뎌 미끄러지지 않음
//          (옆걸음·뒷걸음·제자리 회전도 그 방향으로 디딤)
//   맞으면 맞은 방향으로 스프링에 충격 · 부서진 다리는 절뚝이거나 끌고, 머리가 부서지면 턱이 늘어짐
//
// buildWolf(THREE, M, size) → { root, bones, plates, update(av, dt), measure(pose, fn), impulse(dx, dz, k, part), setBroken(part, on) }
//   M: 재질 { fur, belly, plate, claw, eye } (몬스터마다 따로 — 피격 붉은빛이 개체별)
//   av: 두뇌가 채우는 입력 { pose, vx, vz(몸 기준 m/s), yawRate, look, swipe, swipeK, swipeUp, clawSide, spinDir, actK, air, shake }
const GEO = new Map(); // 같은 모양은 한 번만 만들어 모든 늑대가 같이 쓴다(지우지 않음 → 누수 없음)

export function buildWolf(THREE, M, size = 1) {
  // ---------- 모양 도구
  // 단면을 z를 따라 이은 관. ring = [z, y, 반폭 w, 위 반높이 h, 아래 배율 b(배 쪽 처짐), x]
  // a0..a1: 위(등)에서 잰 호(갑주판은 일부만), flat: 각진 면(쇠판)
  function loft(key, rings, n = 10, o = {}) {
    const K = key + (o.flat ? 'F' : '') + (o.down ? 'D' : '');
    if (GEO.has(K)) return GEO.get(K);
    const a0 = o.a0 ?? -Math.PI, a1 = o.a1 ?? Math.PI, closed = a1 - a0 > Math.PI * 2 - 1e-6;
    if (rings[rings.length - 1][0] < rings[0][0]) rings = [...rings].reverse();
    const cols = closed ? n : n + 1, pos = [], idx = [];
    for (const [z, y, w, h, b = 1, x = 0] of rings) for (let j = 0; j < cols; j++) {
      const a = Math.PI / 2 + a0 + (a1 - a0) * j / n, s = Math.sin(a);
      pos.push(x + w * Math.cos(a), y + (s >= 0 ? h : h * b) * s, z);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const A = i * cols + j, B = i * cols + (closed ? (j + 1) % n : j + 1), C = A + cols, D = B + cols;
      idx.push(A, B, C, B, D, C);
    }
    if (closed) {
      for (const [ri, flip] of [[0, true], [rings.length - 1, false]]) {
        const [z, y, , , , x = 0] = rings[ri], c = pos.length / 3; pos.push(x, y, z);
        for (let j = 0; j < n; j++) { const A = ri * cols + j, B = ri * cols + (j + 1) % n; flip ? idx.push(c, B, A) : idx.push(c, A, B); }
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    if (o.down) g.rotateX(Math.PI / 2);      // 다리: +z로 만든 관을 아래(−y)로 세움 (단면의 y = 앞뒤 두께)
    if (o.flat) g = g.toNonIndexed();
    g.computeVertexNormals();
    GEO.set(K, g); return g;
  }
  // 납작한 칼날/가시: 밑변 폭 w, 두께 t, 길이 len (+y 방향으로 뾰족)
  const spike = (w, t, len) => { const k = `s${w},${t},${len}`; if (!GEO.has(k)) { const g = new THREE.ConeGeometry(1, 1, 4).toNonIndexed(); g.translate(0, 0.5, 0); g.scale(w, len, t); g.computeVertexNormals(); GEO.set(k, g); } return GEO.get(k); };
  const cone = (r, h, n = 5) => { const k = `c${r},${h},${n}`; if (!GEO.has(k)) GEO.set(k, new THREE.ConeGeometry(r, h, n)); return GEO.get(k); };
  const box = (w, h, l) => { const k = `b${w},${h},${l}`; if (!GEO.has(k)) GEO.set(k, new THREE.BoxGeometry(w, h, l)); return GEO.get(k); };
  const Gp = () => new THREE.Group();
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  M.plate.side = THREE.DoubleSide; // 갑주판은 열린 껍데기
  M.plate.color.setHex(0x7b8494); M.plate.roughness = 0.4; // 각진 판이 하얀 네모로 번쩍이지 않게 조금 어둡고 덜 매끈하게

  const bones = {}, plates = {};
  // root = 엔진이 위치·방향·찌그러짐(scale)을 거는 곳 · sc = 몸 크기 (그 안은 모두 크기 1 기준의 모델 단위)
  const root = Gp(), sc = Gp(), body = Gp(); root.add(sc); sc.scale.setScalar(size); sc.add(body); bones.body = body;

  // ---------- 몸통: 가슴(앞) · 엉덩이(뒤). 둘을 따로 굽혀 등줄기가 휜다
  // 비율: 실제 늑대처럼 몸길이(가슴 앞 ~ 엉덩이) ≈ 어깨높이 × 1.3, 가슴은 깊고(팔꿈치까지 내려옴) 허리는 잘록
  const chest = Gp(); chest.position.set(0, 1.3, 0.45); body.add(chest); bones.chest = chest;
  const chestM = add(chest, loft('chest', [[-0.62, 0.0, 0.31, 0.31, 0.9], [-0.3, 0.02, 0.38, 0.4, 1.22], [0.05, 0.04, 0.42, 0.43, 1.4], [0.38, 0.08, 0.39, 0.41, 1.3], [0.62, 0.13, 0.3, 0.34, 1.05], [0.76, 0.17, 0.17, 0.22, 0.9]], 12), M.fur);
  add(chest, loft('throat', [[0.15, -0.36, 0.22, 0.16, 1.1], [0.5, -0.22, 0.21, 0.17, 1.2], [0.74, 0.02, 0.12, 0.13, 1]], 9), M.belly); // 가슴 앞 털(밝은 쪽)
  const hips = Gp(); hips.position.set(0, 1.24, -0.45); body.add(hips); bones.hips = hips;
  add(hips, loft('hips', [[0.48, 0.02, 0.3, 0.31, 0.85], [0.2, 0.06, 0.27, 0.28, 0.62], [-0.12, 0.07, 0.31, 0.32, 0.85], [-0.38, 0.06, 0.32, 0.32, 0.98], [-0.55, 0.02, 0.24, 0.26, 0.9], [-0.64, -0.03, 0.11, 0.13, 0.8]], 12), M.fur);

  // 등줄기 갑주(몸통 부위): 등 곡면을 따라 겹친 쇠판 + 칼날 비늘 + 목 아래 목가리개. 가슴 쪽·엉덩이 쪽 두 묶음 (몸통이 부서지면 둘 다 떨어짐)
  const spineC = Gp(), spineH = Gp(); chest.add(spineC); hips.add(spineH); plates.spine = spineC; plates.spine2 = spineH;
  const segs = [[spineC, 0.5, 0.36, 0.38, 0.1, 0.34], [spineC, 0.2, 0.4, 0.42, 0.06, 0.4], [spineC, -0.12, 0.4, 0.42, 0.03, 0.36], [spineC, -0.42, 0.35, 0.36, 0.01, 0.3],
                [spineH, 0.18, 0.28, 0.29, 0.06, 0.25], [spineH, -0.12, 0.31, 0.32, 0.07, 0.21], [spineH, -0.4, 0.31, 0.31, 0.06, 0.16]];
  segs.forEach(([p, z, w, h, y, bl], i) => {
    add(p, loft(`sp${i}`, [[z - 0.17, y - 0.02, w * 1.06, h * 1.05], [z + 0.02, y + 0.01, w * 1.1, h * 1.1], [z + 0.14, y + 0.02, w * 1.04, h * 1.07]], 10, { a0: -0.95, a1: 0.95 }), M.plate);
    add(p, spike(0.05, 0.12, bl), M.plate, 0, y + h * 1.07, z - 0.02, -0.9);                    // 칼날 비늘: 뒤로 눕힌 가시
  });

  // ---------- 목·머리 (목은 앞 위로 솟고, 머리는 수평 가까이)
  const neck = Gp(); neck.position.set(0, 0.2, 0.58); chest.add(neck); bones.neck = neck;
  add(neck, loft('neck', [[-0.18, 0, 0.27, 0.31, 1.1], [0.16, 0.01, 0.23, 0.26, 1.1], [0.42, 0, 0.18, 0.2, 1]], 10), M.fur);
  add(spineC, loft('gorget', [[0.55, 0.12, 0.3, 0.33], [0.72, 0.2, 0.24, 0.27]], 8, { a0: -1.5, a1: 1.5, flat: true }), M.plate);   // 목가리개
  for (let i = 0; i < 9; i++) { // 목덜미·뺨 갈기: 뒤로 뻗은 털 뭉치 (실루엣이 늑대처럼 보이는 핵심)
    const a = -1.7 + i * 0.425, r = 0.29;
    add(neck, cone(0.08, 0.36, 4), M.fur, Math.sin(a) * r, Math.cos(a) * r + 0.02, 0.12 - Math.abs(Math.sin(a)) * 0.06, -2.3 + Math.abs(a) * 0.2, 0, -a * 0.55);
  }
  const head = Gp(); head.position.set(0, 0.03, 0.44); neck.add(head); bones.head = head;
  add(head, loft('skull', [[-0.2, 0.05, 0.17, 0.18, 0.9], [-0.02, 0.07, 0.22, 0.2, 0.95], [0.13, 0.04, 0.19, 0.16, 0.95], [0.27, -0.02, 0.12, 0.11, 0.95], [0.42, -0.05, 0.088, 0.08, 0.95], [0.53, -0.06, 0.06, 0.06, 0.95]], 10), M.fur);
  add(head, box(0.08, 0.06, 0.06), M.claw, 0, -0.03, 0.55);                                                  // 코
  [-1, 1].forEach(s => add(head, cone(0.07, 0.2, 4), M.fur, s * 0.2, -0.05, -0.05, 0.6, 0, s * 1.25));          // 볼 털
  const ears = [-1, 1].map(s => { const g = Gp(); g.position.set(s * 0.12, 0.2, -0.08); head.add(g); add(g, cone(0.095, 0.36, 4), M.fur, 0, 0.16, 0, 0, Math.PI / 4, 0); g.rotation.set(-0.25, 0, -s * 0.2); return g; });
  bones.earL = ears[1]; bones.earR = ears[0];
  [-1, 1].forEach(s => { const e = add(head, box(0.075, 0.032, 0.05), M.eye, s * 0.14, 0.08, 0.16, 0, s * 0.45, s * -0.18); e.castShadow = false; });
  const jaw = Gp(); jaw.position.set(0, -0.09, 0.02); head.add(jaw); bones.jaw = jaw;
  add(jaw, loft('jaw', [[0, 0, 0.14, 0.05, 1], [0.26, -0.01, 0.095, 0.045, 1], [0.48, -0.01, 0.055, 0.035, 1]], 7), M.belly);
  [-1, 1].forEach(s => add(jaw, cone(0.025, 0.1), M.claw, s * 0.05, 0.05, 0.42));                       // 아랫니
  [-1, 1].forEach(s => add(head, cone(0.03, 0.15), M.claw, s * 0.06, -0.14, 0.44, Math.PI, 0, 0));         // 송곳니
  // 머리 갑주(머리 부위): 이마에서 콧등까지 덮는 투구 + 뒤로 휜 뿔 두 개 → 부서지면 사라지고 턱이 늘어짐
  const helm = Gp(); head.add(helm); plates.helm = helm;
  add(helm, loft('helm', [[-0.18, 0.07, 0.19, 0.2], [0.0, 0.09, 0.24, 0.22], [0.15, 0.06, 0.21, 0.18], [0.3, 0.0, 0.13, 0.125], [0.42, -0.03, 0.095, 0.09]], 8, { a0: -1.3, a1: 1.3, flat: true }), M.plate);
  [-1, 1].forEach(s => add(helm, spike(0.06, 0.07, 0.5), M.plate, s * 0.13, 0.22, -0.1, -2.15, 0, s * 0.28));

  // ---------- 꼬리: 세 마디(늦게 따라오는 사슬), 끝 마디와 칼날은 꼬리 부위 → 부서지면 통째로 잘려 떨어짐
  const tail1 = Gp(); tail1.position.set(0, 0.12, -0.6); hips.add(tail1); bones.tail1 = tail1;
  add(tail1, loft('t1', [[0.02, 0, 0.11, 0.11], [-0.2, 0.0, 0.15, 0.15], [-0.4, 0, 0.16, 0.15]], 9), M.fur);
  const tail2 = Gp(); tail2.position.set(0, 0, -0.38); tail1.add(tail2); bones.tail2 = tail2;
  add(tail2, loft('t2', [[0.02, 0, 0.16, 0.15], [-0.18, 0, 0.16, 0.15], [-0.38, 0, 0.12, 0.11]], 9), M.fur);
  add(tail2, loft('t2p', [[-0.04, 0.0, 0.18, 0.17], [-0.34, 0, 0.14, 0.13]], 6, { a0: -1.1, a1: 1.1, flat: true }), M.plate);
  const tail3 = Gp(); tail3.position.set(0, 0, -0.36); tail2.add(tail3); bones.tail3 = tail3;
  const blade = Gp(); tail3.add(blade); plates.blade = blade;
  add(blade, loft('t3', [[0.02, 0, 0.12, 0.11], [-0.28, 0, 0.07, 0.07]], 8), M.fur);
  add(blade, spike(0.17, 0.05, 0.85), M.plate, 0, 0, -0.1, -Math.PI / 2);                              // 칼날
  add(blade, spike(0.06, 0.03, 0.28), M.claw, 0, 0.1, -0.4, -2.3);                                     // 등 가시
  [-1, 1].forEach(s => add(blade, spike(0.05, 0.03, 0.24), M.claw, s * 0.08, 0, -0.28, -2.0, 0, s * -0.9)); // 옆 가시
  const tip = Gp(); tip.position.set(0, 0, -0.6); blade.add(tip); bones.tailtip = tip;                   // 칼날 끝의 판정 점

  // ---------- 다리: 위(어깨/엉덩이) → 아래 → 손목/발목(meta) → 발. 앞다리는 팔꿈치가 뒤로, 뒷다리는 무릎이 앞으로·발목이 뒤로
  const legs = [];
  const LEG = {
    f: { L1: 0.46, L2: 0.52, L3: 0.2, up: [[0, 0, 0.18, 0.23], [0.22, 0.02, 0.15, 0.18], [0.46, 0, 0.105, 0.11]], lo: [[0, 0, 0.1, 0.11], [0.3, 0, 0.082, 0.088], [0.52, 0, 0.07, 0.072]], me: [[0, 0, 0.068, 0.07], [0.2, 0.015, 0.064, 0.064]] },
    b: { L1: 0.5, L2: 0.52, L3: 0.36, up: [[0, 0, 0.2, 0.3], [0.2, 0.06, 0.18, 0.26], [0.5, 0, 0.095, 0.11]], lo: [[0, 0, 0.095, 0.11], [0.28, 0, 0.07, 0.08], [0.52, 0, 0.06, 0.068]], me: [[0, 0, 0.06, 0.066], [0.36, 0, 0.056, 0.058]] }
  };
  for (const [id, parent, x, y, z] of [['fl', chest, 0.26, -0.12, 0.3], ['fr', chest, -0.26, -0.12, 0.3], ['bl', hips, 0.24, -0.02, -0.2], ['br', hips, -0.24, -0.02, -0.2]]) {
    const front = id[0] === 'f', D = LEG[front ? 'f' : 'b'], k = front ? 'f' : 'b';
    const thigh = Gp(); thigh.position.set(x, y, z); thigh.rotation.order = 'ZXY'; parent.add(thigh); bones['leg_' + id] = thigh;
    add(thigh, loft('up' + k, D.up, 8, { down: true }), M.fur);
    const shin = Gp(); shin.position.set(0, -D.L1, 0); thigh.add(shin); bones['shin_' + id] = shin;
    add(shin, loft('lo' + k, D.lo, 7, { down: true }), M.fur);
    const meta = Gp(); meta.position.set(0, -D.L2, 0); shin.add(meta); bones['meta_' + id] = meta;
    add(meta, loft('me' + k, D.me, 6, { down: true }), M.fur);
    const paw = Gp(); paw.position.set(0, -D.L3, 0); meta.add(paw); bones['paw_' + id] = paw;
    add(paw, loft('paw', [[-0.07, -0.005, 0.07, 0.045, 0.3], [0.05, -0.005, 0.085, 0.05, 0.3], [0.15, -0.015, 0.06, 0.035, 0.3]], 7), M.belly);
    for (const cx of [-0.045, 0, 0.045]) add(paw, cone(0.018, 0.09, 4), M.claw, cx, -0.02, 0.19, Math.PI / 2 + 0.3, 0, 0);
    // 다리 갑주(다리 부위마다 따로): 앞 = 어깨 견갑 + 팔뚝 판 · 뒤 = 허벅지 판
    const pl = Gp(); thigh.add(pl); plates['leg_' + id] = pl;
    const sd = Math.sign(x);
    if (front) {
      add(pl, loft('pd' + id, [[-0.02, 0.0, 0.17, 0.21, 1, sd * 0.02], [0.16, 0.02, 0.17, 0.19, 1, sd * 0.03], [0.32, 0.01, 0.13, 0.15, 1, sd * 0.02]], 5, { a0: sd > 0 ? -2.6 : 0.2, a1: sd > 0 ? -0.2 : 2.6, flat: true, down: true }), M.plate);
      add(pl, spike(0.05, 0.08, 0.28), M.plate, sd * 0.16, -0.02, -0.04, 0, 0, sd * -1.25);
      add(shin, loft('fa' + id, [[0.06, 0.02, 0.095, 0.1], [0.36, 0.02, 0.08, 0.08]], 5, { a0: -1.9, a1: 1.9, flat: true, down: true }), M.plate).name = 'guard';
    } else {
      add(pl, loft('th' + id, [[0.0, 0.0, 0.19, 0.27, 1, sd * 0.02], [0.22, 0.05, 0.17, 0.23, 1, sd * 0.02], [0.38, 0.03, 0.12, 0.15, 1, sd * 0.01]], 5, { a0: sd > 0 ? -2.7 : 0.1, a1: sd > 0 ? -0.1 : 2.7, flat: true, down: true }), M.plate);
      add(pl, spike(0.05, 0.08, 0.24), M.plate, sd * 0.17, -0.06, -0.12, 0.6, 0, sd * -1.1);
    }
    legs.push({ id, front, side: sd, thigh, shin, meta, paw, x, ...D, base: { x: 0, z: 0 }, off: 0, foot: new THREE.Vector3(), brk: 0 });
  }
  // 앞다리 팔뚝 판도 그 다리 갑주와 같이 떨어지게 묶음 안으로 옮긴다
  for (const l of legs) if (l.front) { const g = l.shin.children.find(c => c.name === 'guard'); if (g) { const w = Gp(); w.position.set(0, -l.L1, 0); plates['leg_' + l.id].add(w); l.shin.remove(g); w.add(g); l.guardWrap = w; } }

  // 그리기 호출 줄이기: 한 뼈(그룹) 안에서 같은 재질을 쓰는 조각들을 한 덩어리로 합친다 (90개 → 약 40개).
  // 합친 모양도 모든 늑대가 같이 쓴다. 숨 쉬는 가슴(chestM)과 눈(그림자 없음)은 따로 둔다
  const keep = new Set([chestM]);
  let gi = 0;
  root.traverse(o => { o.userData.gid = 'g' + gi++; });
  const groups = []; root.traverse(o => { if (o.isGroup) groups.push(o); });
  for (const grp of groups) {
    const byMat = new Map();
    for (const c of grp.children) if (c.isMesh && !keep.has(c) && c.material !== M.eye) { if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const key = 'm' + grp.userData.gid + '|' + Object.keys(M).find(k => M[k] === mat);
      let g = GEO.get(key);
      if (!g) {
        const pos = [], nor = [];
        for (const m of list) {
          m.updateMatrix();
          const src = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
          if (!src.attributes.normal) src.computeVertexNormals();
          pos.push(...src.attributes.position.array); nor.push(...src.attributes.normal.array);
          src.dispose();
        }
        g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        GEO.set(key, g);
      }
      for (const m of list) grp.remove(m);
      const one = new THREE.Mesh(g, mat); one.castShadow = true; one.receiveShadow = true; grp.add(one);
    }
  }

  // 다리 기준 위치(서 있을 때 발이 놓이는 곳, sc 기준)
  root.updateMatrixWorld(true);
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();
  for (const l of legs) { l.thigh.getWorldPosition(_v); sc.worldToLocal(_v); l.base.x = _v.x * 1.02; l.base.z = _v.z + (l.front ? 0.06 : -0.02); }

  // ---------- 자세 표: 이름 → 목표값. w = 스프링 빠르기(예고 자세는 빨리 들어가 멈추고, 빈틈은 천천히 풀린다)
  const P0 = { crouch: 0, hipDrop: 0, pitch: 0, shift: 0, lift: 0, neck: 0, headP: 0, jaw: 0.06, ear: 0, tailUp: 0.15, tailYaw: 0, twist: 0, roll: 0, rear: 0, reachF: 0, reachB: 0, spread: 0, lie: 0, tuck: 0 };
  const POSE = {
    idle:      { w: 6 },
    sit:       { lie: 1, crouch: 0.66, neck: -0.15, headP: 0.1, tailUp: -0.35, w: 2.5 },
    alert:     { neck: -0.3, ear: -0.4, tailUp: 0.55, w: 8 },
    roar:      { pitch: 0.28, shift: -0.12, neck: -0.55, headP: -0.55, jaw: 1, ear: 0.9, tailUp: 0.7, spread: 0.35, w: 10 },
    prowl:     { crouch: 0.22, neck: 0.25, headP: -0.12, ear: 0.4, tailUp: 0.05, w: 6 },
    lungeTell: { crouch: 0.32, hipDrop: 0.3, shift: -0.36, pitch: 0.06, neck: 0.38, headP: -0.32, jaw: 0.3, ear: 1, tailUp: 0.5, reachB: 0.12, w: 12 },
    lunge:     { crouch: 0.04, pitch: -0.1, shift: 0.45, lift: 0.12, neck: 0.04, headP: -0.25, jaw: 1, ear: 1, tailUp: 0.3, reachF: 0.85, reachB: -0.75, w: 30 },
    ramTell:   { crouch: 0.45, hipDrop: 0.1, shift: -0.3, neck: 0.6, headP: 0.3, ear: 1, twist: 0.28, tailUp: 0.2, w: 12 },
    ram:       { crouch: 0.2, shift: 0.45, neck: 0.55, headP: 0.32, twist: 0.38, ear: 1, reachF: 0.55, reachB: -0.6, w: 28 },
    snapTell:  { crouch: 0.15, shift: -0.18, neck: 0.05, headP: -0.18, jaw: 0.2, ear: 0.9, tailUp: 0.35, w: 14 },
    snap:      { crouch: 0.1, shift: 0.32, neck: 0.3, headP: 0.12, ear: 1, tailUp: 0.3, w: 32 },
    clawTell:  { pitch: 0.58, hipDrop: 0.18, shift: -0.26, neck: -0.3, headP: -0.12, jaw: 0.7, ear: 0.8, tailUp: 0.45, rear: 1, w: 9 },
    claw:      { pitch: 0.42, shift: 0.12, neck: -0.08, jaw: 0.6, ear: 0.8, tailUp: 0.3, rear: 0.7, w: 18 },
    spinTell:  { crouch: 0.3, neck: 0.15, ear: 0.7, tailUp: 0.5, w: 10 },
    spin:      { crouch: 0.18, tailUp: 0.32, jaw: 0.4, ear: 0.9, w: 22 },
    pounceTell:{ crouch: 0.6, hipDrop: 0.22, shift: -0.22, neck: -0.18, headP: -0.25, jaw: 0.3, ear: 1, tailUp: 0.6, w: 12 },
    pounce:    { crouch: 0.1, neck: 0.1, jaw: 0.9, ear: 1, tailUp: 0.9, tuck: 1, w: 16 },
    hop:       { crouch: 0.2, pitch: 0.15, ear: 0.6, tailUp: 0.4, tuck: 0.7, w: 18 },
    skid:      { crouch: 0.3, pitch: -0.16, shift: 0.15, neck: 0.4, headP: 0.2, jaw: 0.5, ear: 0.6, reachF: 0.35, tailUp: 0.1, w: 7 },
    recover:   { crouch: 0.25, neck: 0.45, headP: 0.2, jaw: 0.55, ear: 0.4, tailUp: -0.05, w: 5 },
    flinch:    { crouch: 0.3, pitch: 0.15, shift: -0.25, neck: -0.3, headP: -0.3, jaw: 0.8, ear: 1, tailUp: 0.2, w: 20 },
    tired:     { crouch: 0.3, neck: 0.62, headP: 0.35, jaw: 0.7, ear: 0.5, tailUp: -0.3, w: 3 },
    down:      { lie: 1, roll: 1.35, crouch: 0.7, neck: 0.3, headP: 0.3, jaw: 0.6, tailUp: -0.3, w: 6 },
    dead:      { lie: 1, roll: 1.45, crouch: 0.8, neck: 0.45, headP: 0.45, jaw: 0.45, tailUp: -0.4, w: 4 }
  };
  const X = { ...P0 }, V = {}; for (const n in P0) V[n] = 0;   // 스프링 값·속도
  const tailA = [0, 0, 0], tailV = [0, 0, 0];                   // 꼬리 마디 좌우 각(늦게 따라옴)
  let spinW = 0;                                                  // 회전 공격 중 꼬리를 수평으로 뻗는 정도(0~1)
  const broken = {};
  let phase = 0, t = 0, svx = 0, svz = 0, sw = 0, accP = 0, lastVz = 0, twitch = 0, twitchSide = 1;
  const ZETA = 0.62; // 1보다 작음 = 목표를 살짝 지나쳤다 돌아옴 → 무게감

  function target(av) {
    const T = { ...P0, ...(POSE[av.pose] || POSE.idle) };
    // 자세 안의 방향: 꼬리 회전은 감는 쪽, 할퀴기는 휘두르는 쪽으로 몸을 비튼다
    if (av.pose === 'spinTell') { T.twist = -0.75 * (av.spinDir || 1); T.tailYaw = 1.0 * (av.spinDir || 1); }
    if (av.pose === 'spin') { T.twist = 0.25 * (av.spinDir || 1); T.roll = -0.14 * (av.spinDir || 1); }
    if (av.pose === 'claw' || av.pose === 'clawTell') {
      const s = av.swipe || 0, k = av.swipeK || 0;
      T.twist = s * (0.32 - k * 0.6); T.roll = s * -0.08 * (1 - k); T.pitch -= k * 0.22; T.shift += k * 0.12;
      if (av.clawSide) T.roll += av.clawSide * -0.1;          // 한 발만 남으면 그쪽으로 몸이 기움
    }
    if (av.pose === 'snap') { const k = av.actK || 0; T.jaw = k < 0.45 ? 1 : 0.15; }
    if (av.pose === 'pounce') { const k = av.actK || 0; T.pitch = 0.35 - k * 0.7; T.reachF = 0.2 + k * 0.4; T.reachB = -0.4 + k * 0.2; }
    if (av.pose === 'lunge') { const k = av.actK || 0; T.lift = 0.14 * Math.sin(Math.min(1, k * 1.4) * Math.PI); }
    // 부서진 부위: 머리 = 턱이 늘어짐 · 꼬리 = 내려 감
    if (broken.head) T.jaw = Math.max(T.jaw, 0.32);
    if (broken.tail) T.tailUp = Math.min(T.tailUp, 0.2) - 0.1 + T.pitch * 0.8;   // 잘린 꼬리는 처지지만, 일어설 때는 땅에 끌리지 않게
    return T;
  }
  function spring(T, dt) {
    const w = T.w;
    for (let s = dt, h; s > 1e-6; s -= h) {
      h = Math.min(s, 1 / 120);
      for (const n in P0) { V[n] += ((T[n] - X[n]) * w * w - 2 * ZETA * w * V[n]) * h; X[n] += V[n] * h; }
    }
  }

  // 두 관절 IK + 손목/발목: 발(sc 기준 fx, fy, fz)과 meta 기울기 m(+ = 발이 관절보다 앞)으로 네 마디 각을 푼다
  function solve(l, fx, fy, fz, m, curl) {
    const cm = Math.cos(m), sm = Math.sin(m);
    _f.set(fx, fy, fz); sc.localToWorld(_f); l.thigh.parent.worldToLocal(_f);                       // 발
    _w.set(fx, fy + l.L3 * cm, fz - l.L3 * sm); sc.localToWorld(_w); l.thigh.parent.worldToLocal(_w); // 손목/발목
    const vx = _w.x - l.thigh.position.x, vy0 = _w.y - l.thigh.position.y, vz = _w.z - l.thigh.position.z;
    const rz = Math.atan2(vx, -vy0), vy = -Math.hypot(vx, vy0);
    const D = Math.min(Math.max(Math.hypot(vy, vz), 0.15), l.L1 + l.L2 - 0.004);
    const a = Math.atan2(vz, -vy), c = (l.L1 * l.L1 + D * D - l.L2 * l.L2) / (2 * l.L1 * D);
    const p1 = a + Math.acos(Math.max(-1, Math.min(1, c))) * (l.front ? -1 : 1);
    const kz = Math.sin(p1) * l.L1, ky = -Math.cos(p1) * l.L1;
    const p2 = Math.atan2(vz - kz, -(vy - ky));
    // meta: 손목→발 방향을 같은 평면에서
    const dx = _f.x - _w.x, dy0 = _f.y - _w.y, dz = _f.z - _w.z;
    const dy = -dx * Math.sin(rz) + dy0 * Math.cos(rz);
    const pm = Math.atan2(dz, -dy);
    l.thigh.rotation.set(-p1, 0, rz); l.shin.rotation.x = -(p2 - p1); l.meta.rotation.x = -(pm - p2);
    if (l.guardWrap) { l.guardWrap.rotation.x = l.shin.rotation.x; }
    const par = body.rotation.x + l.thigh.parent.rotation.x;   // 발바닥이 땅과 나란하게: 위쪽 마디들의 기울기를 되돌림
    l.paw.rotation.x = pm - par + (curl || 0);
  }

  function update(av, dt) {
    t += dt;
    spring(target(av), dt);
    apply(av, dt);
  }
  // 그 자세를 바로 적용했을 때의 몸으로 fn()을 재고 되돌린다 (예: 꼬리 회전 경고 반경 = 회전 자세에서 꼬리 끝까지)
  function measure(pose, fn) {
    const sx = { ...X }, sv = { ...V }, st = [...tailA], save = [phase, t, svx, svz, sw];
    const T = target({ pose }); for (const n in P0) { X[n] = T[n]; V[n] = 0; } tailA.fill(0);
    apply({ pose, measure: true }, 0); root.updateMatrixWorld(true);
    const r = fn();
    Object.assign(X, sx); Object.assign(V, sv); st.forEach((v, i) => (tailA[i] = v)); [phase, t, svx, svz, sw] = save;
    apply({ pose }, 0); root.updateMatrixWorld(true);
    return r;
  }
  // 맞은 쪽(몸 기준 dx 왼쪽+, dz 앞+)으로 밀리는 반동
  function impulse(dx, dz, k, part) {
    V.shift += dz * 2.2 * k; V.roll += -dx * 2.8 * k; V.twist += dx * 1.6 * k;
    V.crouch += 1.6 * k; V.neck -= (part === 'head' ? 6 : 2.5) * k; V.headP -= (part === 'head' ? 5 : 1.5) * k; V.ear += 6 * k;
    if (part === 'tail') tailV[1] += (Math.random() < 0.5 ? -1 : 1) * 8 * k;
  }
  function setBroken(id, on) {
    broken[id] = on;
    for (const l of legs) if ('leg_' + l.id === id) l.brk = on ? 1 : 0;
  }

  const OFF = { walk: { bl: 0, fl: 0.25, br: 0.5, fr: 0.75 }, trot: { fl: 0, br: 0, fr: 0.5, bl: 0.5 }, gallop: { bl: 0, br: 0.1, fl: 0.45, fr: 0.57 } };
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));

  function apply(av, dt) {
    const drive = /^(lunge|ram|pounce|hop|snap)$/.test(av.pose);  // 위치를 공격이 직접 끄는 동안은 걸음을 멈추고 자세로만
    const kS = dt > 0 ? 1 - Math.exp(-8 * dt) : 1;
    svx += ((drive || av.measure ? 0 : av.vx || 0) - svx) * kS; svz += ((drive || av.measure ? 0 : av.vz || 0) - svz) * kS;
    const yr = drive ? 0 : av.yawRate || 0;
    const sp = Math.hypot(svx, svz), turnSp = Math.abs(yr) * 1.4 * size, eff = Math.max(sp, turnSp);
    // 걸음 섞기: 걷기 → 속보 → 질주
    const wG = cl((eff - 3.8) / 1.0, 0, 1), wT = cl((eff - 1.7) / 0.9, 0, 1) * (1 - wG), wW = 1 - wG - wT;
    const f = eff < 0.12 ? 0 : cl(0.75 + eff * 0.3, 0.75, 2.3);
    phase = (phase + f * dt) % 1;
    sw += ((eff > 0.12 ? 1 : 0) - sw) * (dt > 0 ? 1 - Math.exp(-6 * dt) : 1);   // 걸음 세기(멈추면 발이 제자리로 모임)
    const duty = wW * 0.66 + wT * 0.5 + wG * 0.4, liftH = (wW * 0.1 + wT * 0.15 + wG * 0.22);
    // 가속 → 몸이 뒤로/앞으로 쏠림
    if (dt > 0) { const a = (svz - lastVz) / dt; accP += (cl(a * 0.012, -0.12, 0.12) - accP) * (1 - Math.exp(-5 * dt)); lastVz = svz; }

    const tw = Math.PI * 2;
    const bob = sp > 0.2 ? (-(0.012 + 0.025 * wT) * Math.cos(phase * tw * 2) * (wW + wT) + 0.07 * wG * Math.sin(phase * tw)) * sw : 0;
    const gallopP = 0.07 * wG * Math.sin(phase * tw + 1.2) * sw, flex = 0.14 * wG * Math.sin(phase * tw) * sw;
    // 부서진 다리: 그 다리가 땅을 딛는 동안 몸이 반대로 들림(절뚝), 뒷다리는 엉덩이가 그쪽으로 처짐
    let limpBob = 0, limpRoll = 0, hipRoll = 0;
    for (const l of legs) if (l.brk) {
      const p = (phase + l.off) % 1, inSt = p < duty ? Math.sin(p / duty * Math.PI) : 0;
      if (l.front) { limpBob += 0.06 * inSt * sw; limpRoll += l.side * 0.07; }
      else { hipRoll += l.side * 0.09; limpRoll += l.side * 0.03; }
    }
    const breath = Math.sin(t * (av.pose === 'tired' ? 9 : av.pose === 'roar' ? 3 : 1.7));
    const lean = cl(-yr * sp * 0.03, -0.22, 0.22);
    const shake = av.shake ? Math.sin(t * 34) * 0.03 * av.shake : 0;
    // 옆으로 쓰러질 때(기절·죽음): 몸통 옆면이 땅에 닿도록 들어 올리고 옆으로 옮긴다 (가운데로 돌면 땅속으로 파고듦)
    const ra = Math.min(1, Math.abs(X.roll) / 1.2), yLie = 0.4 - 1.2 * Math.cos(X.roll);
    body.position.set(Math.sin(X.roll) * 1.2 * ra, (-X.crouch * (0.42 + X.lie * 0.36)) * (1 - ra) + yLie * ra - bob + limpBob + (av.air || 0) / size + X.lift, X.shift);
    body.rotation.set(-X.pitch * 0.55 + accP * -1 + gallopP + (wG * 0.03), X.twist, X.roll + lean + limpRoll + shake);
    chest.rotation.set(-X.pitch * 0.5 + flex * 0.6, yr * 0.07, 0);
    hips.rotation.set(X.pitch * 0.15 + X.crouch * 0.06 - X.hipDrop * 0.45 - flex, -X.twist * 0.45 - yr * 0.05, hipRoll);
    hips.position.y = 1.24 - X.hipDrop * 0.28;
    const br = 1 + breath * (av.pose === 'tired' ? 0.035 : 0.015);
    chestM.scale.set(br, br, 1);
    // 목·머리: 바라볼 쪽으로, 몸의 출렁임은 머리가 상쇄(사냥개처럼 머리가 안정)
    const look = cl(av.look || 0, -0.8, 0.8);
    // (rotation.x: + = 아래로 숙임) 목은 앞 위로 솟고 머리는 그만큼 되돌려 수평 가까이
    neck.rotation.set(-0.62 + X.neck + bob * 1.5 - gallopP + wG * 0.35, look * 0.4, 0);
    head.rotation.set(0.6 + X.headP + (av.pose === 'tired' ? Math.sin(t * 2.4) * 0.05 : 0) - limpBob * 1.5, look * 0.45, 0);
    jaw.rotation.set(X.jaw * 0.78 + (av.pose === 'roar' ? Math.sin(t * 40) * 0.05 : 0) + (av.pose === 'tired' ? Math.max(0, breath) * 0.12 : 0), 0, broken.head ? 0.12 : 0);
    // 귀: 뒤로 젖힘(공격·위협) · 쉴 때 가끔 한쪽이 움찔
    twitch = Math.max(0, twitch - dt * 6);
    if (!av.measure && av.pose === 'sit' || av.pose === 'idle') { if (Math.random() < dt * 0.4) { twitch = 1; twitchSide = Math.random() < 0.5 ? -1 : 1; } }
    ears.forEach((g, i) => { const s = i ? 1 : -1; g.rotation.x = -0.3 + X.ear * 0.9 + (twitchSide === s ? twitch * 0.5 : 0) + (broken.head && s < 0 ? 0.6 : 0); g.rotation.z = -s * (0.22 + X.ear * 0.25); });
    // 꼬리: 마디마다 앞 마디를 늦게 따라온다 (돌 때 바깥으로 휘고, 쉴 때 천천히 흔들림)
    const sway = broken.tail ? 0 : Math.sin(t * (sp > 0.3 ? 6.5 : 1.5)) * (0.1 + Math.min(1, sp / 5) * 0.08);
    // 회전 공격: 원심력으로 꼬리가 수평으로 쭉 뻗는다 (말려 올라가면 바닥 경고 원보다 짧게 닿아 버림).
    // 빠르게 돌 때 늦게 따라오는 각도를 묶는다 (평소 ±0.6, 회전 공격 중 ±0.3)
    // (예고 때도 꼬리는 반쯤 뻗은 채 옆으로 감아 둔다: 풀리는 데 시간이 걸리면 첫 반 바퀴가 짧게 닿음)
    spinW += ((av.pose === 'spin' ? 1 : av.pose === 'spinTell' ? 0.75 : 0) - spinW) * (dt > 0 ? Math.min(1, dt * 30) : 1);
    const lim = 0.6 - spinW * 0.3, drag = Math.max(-lim, Math.min(lim, -yr * 0.16));
    for (let i = 0; i < 3; i++) {
      const goal = (i === 0 ? X.tailYaw * 0.8 + sway + drag : tailA[i - 1] * (1.05 - spinW * 0.5));
      if (dt > 0) { const w = 14 - i * 3; tailV[i] += ((goal - tailA[i]) * w * w - 2 * 0.5 * w * tailV[i]) * dt; tailA[i] += tailV[i] * dt; }
      else tailA[i] = goal;
      const b = bones['tail' + (i + 1)];
      // (rotation.x: − = 아래로) 쉴 때 꼬리는 아래로 늘어져 둥글게 휘고, tailUp이 클수록 들린다. 질주하면 뒤로 뻗음
      const rx = i === 0 ? (X.tailUp - 0.6) * 1.0 + wG * 0.3 : (X.tailUp - 0.45) * 0.3 - 0.08 + wG * 0.12;
      b.rotation.x = rx + ((i === 0 ? -0.34 : 0.02) - rx) * spinW;
      b.rotation.y = tailA[i] * (0.55 + i * 0.12);
    }

    // 다리 (몸을 이번 프레임 자세로 먼저 갱신해야 발이 한 프레임 늦게 미끄러지지 않는다)
    root.updateMatrixWorld(true);
    const plantedLie = X.lie > 0.5;
    const rolled = Math.abs(X.roll) > 0.45;
    for (const l of legs) {
      // 걸음 위상: 걸음 종류에 맞춰 다리마다 어긋남 (부드럽게 바뀜)
      let ox = 0, oz = 0;
      for (const [g, wgt] of [['walk', wW], ['trot', wT], ['gallop', wG]]) { const a = OFF[g][l.id] * tw; ox += Math.cos(a) * wgt; oz += Math.sin(a) * wgt; }
      const tgt = ((Math.atan2(oz, ox) / tw) % 1 + 1) % 1;
      let d = tgt - l.off; d -= Math.round(d); l.off = (l.off + d * (dt > 0 ? Math.min(1, dt * 3) : 1) + 1) % 1;

      if (rolled) {
        // 옆으로 쓰러짐: 다리가 허공으로 — 기절·넘어짐이면 버둥거림
        const pad = av.pose === 'down' ? Math.sin(t * 9 + (l.front ? 0 : 1.6) + l.side) * 0.35 : 0;
        l.thigh.rotation.set((l.front ? -0.7 : 0.5) + pad, 0, 0); l.shin.rotation.x = l.front ? 0.5 : -0.7 + pad * 0.5; l.meta.rotation.x = l.front ? 0.2 : 0.6; l.paw.rotation.x = 0;
        if (l.guardWrap) l.guardWrap.rotation.x = l.shin.rotation.x;
        continue;
      }
      let fx = l.base.x * (1 + X.spread * (l.front ? 0.6 : 0.2)), fy = 0.05, fz = l.base.z, m = 0.12, curl = 0;
      if (plantedLie) {
        // 엎드림: 앞발은 앞으로 뻗고, 뒷다리는 몸 밑으로 접는다
        if (l.front) { fz += 0.62 * X.lie; m = 0.9; } else { fz += 0.55 * X.lie; fx *= 1.35; m = -1.2; }
      } else {
        const p = (phase + l.off) % 1;
        // 발이 땅에 대해 움직여야 하는 거리(한 걸음) = 몸 속도 + 회전으로 그 발이 쓸리는 속도
        const fvx = (svx + yr * l.base.z * size) / size, fvz = (svz - yr * l.base.x * size) / size;
        const per = f > 0 ? 1 / f : 0;
        let stride = l.brk ? (l.front ? 0.75 : 0.55) : 1, dut = l.brk && l.front ? duty * 0.75 : duty;
        let sx = fvx * per * stride * sw, sz = fvz * per * stride * sw;
        const lim = 1.15; const sl = Math.hypot(sx, sz); if (sl > lim) { sx *= lim / sl; sz *= lim / sl; }
        if (eff > 0.12 || sw > 0.02) {
          if (p < dut) { const u = 0.5 - p / dut; fx += sx * u; fz += sz * u; }
          else {
            const s = (p - dut) / (1 - dut), u = s - 0.5, up = Math.sin(s * Math.PI);
            fx += sx * u; fz += sz * u;
            const lh = liftH * (l.brk && !l.front ? 0.25 : l.brk ? 1.4 : 1) * sw;
            fy += up * lh;
            m = l.front ? 0.12 - 1.15 * up * sw : 0.12 - 0.45 * up * sw;     // 앞발 손목이 접히고, 뒷발은 발끝을 끌어올림
            curl = l.front ? -0.5 * up * sw : 0.3 * up * sw;
          }
        }
        // 끄는 뒷다리: 발등으로 끌림
        if (l.brk && !l.front) { fz -= 0.12; fy = Math.max(fy, 0.1); m = 0.5; curl = 0.7; }
        fz += l.front ? X.reachF : X.reachB;
        // 공중: 다리를 몸 쪽으로 접는다
        if (X.tuck > 0.01 && (av.air || 0) > 0.05) { fy += X.tuck * (l.front ? 0.35 : 0.3) * Math.min(1, av.air * 1.5); m += (l.front ? -0.8 : 0.4) * X.tuck; }
        // 앞발 들기(할퀴기 전): 부서진 앞발은 들지 못하고 덜렁거린다
        if (l.front && X.rear > 0.01) {
          if (l.brk) { fy += X.rear * 0.35; fz -= 0.08; m = -0.6; curl = 0.8; }
          else { fy += X.rear * 0.72; fz += X.rear * 0.22; m = 0.12 - X.rear * 0.9; }
        }
        // 할퀴기: 들어 올린 발이 바깥 위에서 안쪽 아래로 크게 긁어 내림
        if (l.front && !l.brk && av.swipe && Math.sign(l.x) === av.swipe) {
          const k = av.swipeK || 0, u = av.swipeUp || 0;
          if (k > 0) { fx = l.base.x * (1.9 - k * 2.3); fy = 0.95 - k * 0.85; fz = l.base.z + 0.45 + k * 0.85; m = -0.5 + k * 0.8; }
          else if (u > 0) { fx = l.base.x * (1 + 0.9 * u); fy = Math.max(fy, 0.75 + 0.25 * u); fz = l.base.z + 0.3 + 0.15 * u; m = -0.9; }
        }
      }
      solve(l, fx, fy, fz, m, curl);
    }
  }
  return { root, bones, plates, update, measure, impulse, setBroken };
}
