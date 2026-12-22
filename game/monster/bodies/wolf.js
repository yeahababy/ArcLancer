// 철갑 늑대의 몸: 코드로 조립한 각진 덩어리 + 절차 애니메이션.
// 픽셀 화면에서 작게 줄여 그리므로 세부보다 실루엣(쇠비늘 등줄기·칼날 꼬리·투구 뿔)이 읽히게 만든다.
// 다리는 발을 땅에 고정하는 두 관절 IK, 꼬리·목은 늦게 따라오는 사슬, 공격은 핵심 자세를 확실히 멈췄다 휘두른다.
//
// buildWolf(THREE, M) → { root, bones, plates, update(av, dt) }
//   M: 재질 { fur, belly, plate, claw, eye } (몬스터마다 따로 — 피격 번쩍임이 개체별)
//   av: 두뇌(brain)가 채우는 애니메이션 입력 { speed, pose, look, yawRate, swipe, swipeK, air, spin }
const GEO = new Map(); // 같은 크기 상자는 한 번만 만들어 모든 늑대가 같이 쓴다(지우지 않음 → 누수 없음)
export function buildWolf(THREE, M, size = 1) {
  const box = (w, h, l) => { const k = `b${w},${h},${l}`; if (!GEO.has(k)) GEO.set(k, new THREE.BoxGeometry(w, h, l)); return GEO.get(k); };
  const cone = (r, h, n = 4) => { const k = `c${r},${h},${n}`; if (!GEO.has(k)) GEO.set(k, new THREE.ConeGeometry(r, h, n)); return GEO.get(k); };
  const G = () => new THREE.Group();
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const bones = {}, plates = {};
  // root = 엔진이 위치·방향·찌그러짐(scale)을 거는 곳 · sc = 몸 크기 (그 안은 모두 크기 1 기준의 모델 단위)
  const root = G(), sc = G(), body = G(); root.add(sc); sc.scale.setScalar(size); sc.add(body); bones.body = body;

  // ---- 몸통: 가슴(앞) · 엉덩이(뒤). 둘을 따로 기울여 등줄기가 휜다
  const chest = G(); chest.position.set(0, 1.28, 0.62); body.add(chest); bones.chest = chest;
  add(chest, box(0.92, 0.86, 1.15), M.fur, 0, 0, 0);
  add(chest, box(0.7, 0.3, 1.0), M.belly, 0, -0.42, 0.02);
  add(chest, box(1.0, 0.5, 0.5), M.fur, 0, 0.18, 0.5, -0.2);           // 어깨 갈기
  const hips = G(); hips.position.set(0, 1.18, -0.72); body.add(hips); bones.hips = hips;
  add(hips, box(0.78, 0.72, 1.0), M.fur, 0, 0, 0);
  add(hips, box(0.56, 0.26, 0.8), M.belly, 0, -0.36, 0.1);
  // 쇠비늘 등줄기: 실루엣의 핵심 (앞에서 뒤로 작아지는 판)
  [[chest, 0.55, 0.42, 0.34], [chest, 0.15, 0.45, 0.4], [chest, -0.3, 0.44, 0.36], [hips, 0.3, 0.38, 0.32], [hips, -0.1, 0.36, 0.28], [hips, -0.45, 0.32, 0.22]]
    .forEach(([p, z, y, h], i) => add(p, box(0.1, h, 0.34), M.plate, 0, y + h * 0.35, z, -0.5));
  [[-1], [1]].forEach(([s]) => {                                        // 옆구리 비늘판
    add(chest, box(0.08, 0.5, 0.8), M.plate, s * 0.49, 0.1, 0.05, 0, 0, s * 0.12);
    add(hips, box(0.08, 0.4, 0.6), M.plate, s * 0.42, 0.08, 0, 0, 0, s * 0.12);
  });

  // ---- 목·머리
  const neck = G(); neck.position.set(0, 0.22, 0.55); chest.add(neck); bones.neck = neck;
  add(neck, box(0.56, 0.56, 0.62), M.fur, 0, 0.05, 0.22, -0.45);
  const head = G(); head.position.set(0, 0.3, 0.55); neck.add(head); bones.head = head;
  add(head, box(0.56, 0.48, 0.55), M.fur, 0, 0, 0);
  add(head, box(0.36, 0.28, 0.5), M.fur, 0, -0.07, 0.48);              // 주둥이
  add(head, box(0.2, 0.12, 0.12), M.claw, 0, -0.02, 0.74);              // 코끝
  [-1, 1].forEach(s => add(head, cone(0.09, 0.32), M.fur, s * 0.19, 0.36, -0.1, -0.2, 0, s * -0.25)); // 귀
  [-1, 1].forEach(s => { const e = add(head, box(0.1, 0.06, 0.05), M.eye, s * 0.17, 0.08, 0.27); e.castShadow = false; });
  const jaw = G(); jaw.position.set(0, -0.2, 0.28); head.add(jaw); bones.jaw = jaw;
  add(jaw, box(0.32, 0.12, 0.46), M.belly, 0, -0.04, 0.2);
  [-1, 1].forEach(s => add(jaw, cone(0.035, 0.14), M.claw, s * 0.11, 0.06, 0.38, 0, 0, Math.PI)); // 아랫니
  [-1, 1].forEach(s => add(head, cone(0.04, 0.16), M.claw, s * 0.12, -0.26, 0.62, Math.PI, 0, 0)); // 송곳니
  // 머리 갑주(부위 파괴 대상): 이마판 + 뿔 두 개 → 부서지면 사라지고 송곳니가 드러남
  const helm = G(); head.add(helm); plates.helm = helm;
  add(helm, box(0.62, 0.14, 0.62), M.plate, 0, 0.3, 0.05, 0.08);
  add(helm, box(0.4, 0.1, 0.42), M.plate, 0, 0.12, 0.45, 0.25);
  [-1, 1].forEach(s => add(helm, cone(0.07, 0.5, 4), M.plate, s * 0.2, 0.45, -0.22, -1.0, 0, s * -0.3));

  // ---- 꼬리: 세 마디, 끝은 칼날 (꼬리 절단 대상)
  let tp = hips; const tl = [0.55, 0.5, 0.62];
  for (let i = 0; i < 3; i++) {
    const t = G(); t.position.set(0, i ? 0 : 0.18, i ? tl[i - 1] * -1 : -0.5); tp.add(t); bones['tail' + (i + 1)] = t;
    if (i < 2) add(t, box(0.3 - i * 0.08, 0.28 - i * 0.07, tl[i]), M.fur, 0, 0, -tl[i] / 2);
    tp = t;
  }
  const blade = G(); bones.tail3.add(blade); plates.blade = blade;
  add(blade, box(0.1, 0.26, 0.7), M.plate, 0, 0, -0.32);
  add(blade, box(0.06, 0.12, 0.3), M.claw, 0, 0.16, -0.5, 0.35);
  add(blade, cone(0.08, 0.3, 4), M.claw, 0, 0, -0.78, -Math.PI / 2);
  const tip = G(); tip.position.set(0, 0, -0.62); blade.add(tip); bones.tailtip = tip; // 칼날 끝의 판정 점 (꼬리를 자르면 같이 사라짐)

  // ---- 다리: 허벅지 → 정강이 → 발. 앞다리에는 갑주판(부위 파괴 대상)
  const L1 = 0.62, L2 = 0.6;
  const legs = [];
  for (const [id, parent, x, y, z] of [['fl', chest, 0.33, -0.2, 0.2], ['fr', chest, -0.33, -0.2, 0.2], ['bl', hips, 0.3, -0.12, -0.05], ['br', hips, -0.3, -0.12, -0.05]]) {
    const front = id[0] === 'f';
    const thigh = G(); thigh.position.set(x, y, z); parent.add(thigh); bones['leg_' + id] = thigh;
    add(thigh, box(front ? 0.26 : 0.32, L1, front ? 0.3 : 0.4), M.fur, 0, -L1 / 2, 0);
    const shin = G(); shin.position.set(0, -L1, 0); thigh.add(shin); bones['shin_' + id] = shin;
    add(shin, box(0.18, L2, 0.2), M.fur, 0, -L2 / 2, 0);
    const paw = G(); paw.position.set(0, -L2, 0); shin.add(paw); bones['paw_' + id] = paw;
    add(paw, box(0.26, 0.12, 0.34), M.belly, 0, 0.04, 0.06);
    for (const cx of [-0.08, 0, 0.08]) add(paw, cone(0.03, 0.14), M.claw, cx, 0.02, 0.26, Math.PI / 2, 0, 0);
    if (front) {
      const pl = G(); thigh.add(pl); plates['leg_' + id] = pl;
      add(pl, box(0.32, 0.36, 0.36), M.plate, 0, -0.16, 0.02);
      add(pl, cone(0.06, 0.22, 4), M.plate, Math.sign(x) * 0.17, -0.05, -0.05, 0, 0, Math.sign(x) * -1.2);
      add(pl, box(0.22, 0.28, 0.1), M.plate, 0, -0.32, 0.14, 0.2);    // 정강이 앞판
    }
    legs.push({ id, front, thigh, shin, paw, x, base: new THREE.Vector3(), foot: new THREE.Vector3(), ph: id === 'fl' || id === 'br' ? 0 : 0.5 });
  }

  // 다리 기준 위치(서 있을 때 발이 놓이는 곳, root 기준)
  root.updateMatrixWorld(true);
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  for (const l of legs) { l.thigh.getWorldPosition(_v); sc.worldToLocal(_v); l.base.set(_v.x * 1.05, 0, _v.z + (l.front ? 0.08 : -0.05)); }

  // 자세 표: 두뇌가 고른 pose 이름 → 목표값. 자세마다 「얼마나 빨리 그 자세로 가는지」(k)가 다르다:
  // 예고 자세는 빠르게 들어가 멈추고(k 높음), 빈틈은 천천히 풀린다.
  const P0 = { crouch: 0, pitch: 0, shift: 0, neck: 0, headP: 0, jaw: 0.05, tailUp: 0.15, tailYaw: 0, rear: 0, reachF: 0, reachB: 0, twist: 0, roll: 0, lift: 0, limp: 0, k: 7 };
  const POSE = {
    idle:     {},
    sit:      { crouch: 0.55, pitch: 0.28, neck: -0.1, tailUp: -0.1, k: 3 },
    alert:    { neck: -0.35, headP: 0.1, tailUp: 0.5, k: 9 },
    roar:     { pitch: 0.35, neck: -0.7, headP: -0.45, jaw: 1, tailUp: 0.7, k: 14 },
    prowl:    { crouch: 0.2, neck: 0.2, headP: -0.15, tailUp: 0.05, k: 6 },
    lungeTell:{ crouch: 0.55, shift: -0.4, neck: 0.4, headP: -0.35, jaw: 0.35, tailUp: 0.45, reachB: -0.15, k: 16 },
    lunge:    { crouch: 0.05, pitch: -0.12, shift: 0.35, neck: -0.05, headP: -0.2, jaw: 1, tailUp: 0.3, reachF: 0.75, reachB: -0.65, k: 34 },
    clawTell: { pitch: 0.62, shift: -0.25, neck: -0.35, headP: -0.2, jaw: 0.7, tailUp: 0.4, rear: 1, k: 15 },
    claw:     { pitch: 0.42, shift: 0.15, neck: -0.1, headP: 0.1, jaw: 0.6, tailUp: 0.3, rear: 0.7, k: 26 },
    spinTell: { crouch: 0.35, twist: 0.75, neck: 0.15, headP: 0.1, tailUp: 0.55, tailYaw: 0.9, k: 14 },
    spin:     { crouch: 0.25, twist: -0.25, tailUp: 0.85, tailYaw: -0.25, jaw: 0.4, k: 30 },
    pounceTell:{ crouch: 0.7, shift: -0.2, neck: 0.25, headP: -0.3, jaw: 0.3, tailUp: 0.6, k: 15 },
    pounce:   { crouch: 0.15, pitch: -0.25, neck: 0.15, jaw: 0.9, tailUp: 0.9, reachF: 0.5, reachB: -0.5, k: 22 },
    recover:  { crouch: 0.3, neck: 0.45, headP: 0.2, jaw: 0.55, tailUp: -0.05, k: 6 },
    flinch:   { crouch: 0.3, pitch: 0.15, shift: -0.25, neck: -0.3, headP: -0.3, jaw: 0.8, tailUp: 0.2, k: 30 },
    tired:    { crouch: 0.35, neck: 0.6, headP: 0.35, jaw: 0.7, tailUp: -0.25, k: 3 },
    down:     { crouch: 0.75, roll: 1.25, neck: 0.25, headP: 0.3, jaw: 0.6, tailUp: -0.3, k: 9 },
    dead:     { crouch: 0.85, roll: 1.4, neck: 0.4, headP: 0.4, jaw: 0.45, tailUp: -0.4, k: 5 }
  };
  const cur = { ...P0 };
  let gait = 0, t = 0;

  function leg(l, fx, fy, fz) {
    // 발 목표(root 기준)를 허벅지 부모의 좌표로 옮겨 두 관절을 푼다. 무릎은 뒤로 굽는다
    _w.set(fx, fy, fz); sc.localToWorld(_w); l.thigh.parent.worldToLocal(_w);
    const vy = _w.y - l.thigh.position.y, vz = _w.z - l.thigh.position.z;
    const D = Math.min(Math.max(Math.hypot(vy, vz), 0.2), L1 + L2 - 0.005);
    const a = Math.atan2(vz, -vy), c = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D);
    const p1 = a - Math.acos(Math.max(-1, Math.min(1, c))) * (l.front ? 1 : -1);
    const kz = Math.sin(p1) * L1, ky = -Math.cos(p1) * L1;
    const p2 = Math.atan2(vz - kz, -(vy - ky));
    l.thigh.rotation.x = -p1; l.shin.rotation.x = -(p2 - p1); l.paw.rotation.x = p2;
  }

  function update(av, dt) {
    t += dt;
    const T = { ...P0, ...(POSE[av.pose] || POSE.idle) };
    const k = 1 - Math.exp(-T.k * dt);
    for (const n in P0) if (n !== 'k') cur[n] += (T[n] - cur[n]) * k;
    cur.limp += ((av.limp ? 1 : 0) - cur.limp) * k;
    apply(av, dt);
  }
  // 그 자세를 바로 적용했을 때의 몸으로 fn()을 재고 되돌린다 (예: 꼬리 회전의 경고 반경 = 회전 자세에서 꼬리 끝까지)
  function measure(pose, fn) {
    const saved = { ...cur }, savedG = gait, savedT = t;
    Object.assign(cur, P0, POSE[pose] || {}, { limp: saved.limp });
    apply({ pose, speed: 0 }, 0); root.updateMatrixWorld(true);
    const r = fn();
    Object.assign(cur, saved); gait = savedG; t = savedT;
    apply({ pose, speed: 0 }, 0); root.updateMatrixWorld(true);
    return r;
  }
  function apply(av, dt) {
    const sp = av.speed || 0, run = Math.min(1, sp / 5);
    // 걸음: 대각선 다리가 짝(fl+br / fr+bl). 보폭은 속도에 비례, 디딤 비율은 걸음 0.62 → 달리기 0.45
    // 보폭은 실제 미터(strideW)로 정해 걸음 주기를 맞추고, 모델 단위(stride)로 바꿔 발을 놓는다 → 발이 미끄러지지 않음
    const strideW = Math.min(2.6, 0.35 + sp * 0.46), stride = strideW / size, duty = 0.62 - run * 0.17;
    gait = (gait + dt * sp / Math.max(0.5, strideW) * (sp > 0.15 ? 1 : 0)) % 1;
    const planted = av.pose === 'down' || av.pose === 'dead';
    // 몸: 낮추기·기울이기·앞뒤로 밀기·옆으로 눕기, 달릴 때 위아래 출렁임
    const bob = sp > 0.3 ? Math.abs(Math.sin(gait * Math.PI * 2)) * (0.04 + run * 0.08) : Math.sin(t * 1.8) * 0.012;
    body.position.set(0, -cur.crouch * 0.42 - bob + (av.air || 0) / size + cur.lift, cur.shift);
    body.rotation.set(-cur.pitch * 0.55 + run * 0.04, cur.twist, cur.roll + Math.sin(t * 34) * 0.035 * (av.shake || 0));
    chest.rotation.x = -cur.pitch * 0.5; hips.rotation.x = cur.pitch * 0.15 + cur.crouch * 0.08;
    hips.rotation.y = -cur.twist * 0.4;
    // 목·머리: 바라볼 쪽으로 (몸 방향 기준 ±0.7)
    const look = Math.max(-0.7, Math.min(0.7, av.look || 0));
    neck.rotation.set(0.35 + cur.neck, look * 0.45, 0);
    head.rotation.set(cur.headP - 0.15 + (av.pose === 'tired' ? Math.sin(t * 2.2) * 0.06 : 0), look * 0.5, 0);
    jaw.rotation.x = cur.jaw * 0.75 + (av.pose === 'roar' ? Math.sin(t * 40) * 0.05 : 0);
    // 꼬리: 마디마다 늦게 따라온다 (돌 때 반대로 휘고, 쉴 때 천천히 흔들림)
    const sway = Math.sin(t * (sp > 0.3 ? 7 : 1.6)) * (0.12 + run * 0.1);
    for (let i = 1; i <= 3; i++) {
      const b = bones['tail' + i];
      b.rotation.x = -(cur.tailUp - 0.35) * (i === 1 ? 0.9 : 0.35) + (i > 1 ? 0.08 : 0);
      b.rotation.y = (cur.tailYaw + sway - (av.yawRate || 0) * 0.12) * (0.55 + i * 0.15);
    }
    // 다리
    for (const l of legs) {
      let fx = l.base.x, fy = 0, fz = l.base.z;
      if (!planted) {
        const p = (gait + l.ph) % 1;
        if (sp > 0.15) {
          if (p < duty) fz += stride * (0.5 - p / duty);                    // 딛고 뒤로 밀기(발은 땅에 고정)
          else { const s = (p - duty) / (1 - duty); fz += stride * (s - 0.5); fy = Math.sin(s * Math.PI) * (0.16 + run * 0.18); }
        }
        fz += l.front ? cur.reachF : cur.reachB;
        if (l.front && cur.rear > 0.01) { fy += cur.rear * 0.75; fz += cur.rear * 0.25; }
        // 앞발 할퀴기: 한쪽 앞발이 바깥 위에서 안쪽 아래로 크게 긁어 내림
        if (l.front && av.swipeK > 0 && Math.sign(l.x) === av.swipe) {
          const s = av.swipeK; fx = l.base.x * (1.9 - s * 2.3); fy = 0.95 - s * 0.85; fz = l.base.z + 0.45 + s * 0.85;
        }
        if (l.front && cur.limp > 0.01 && l.id === 'fl') fy += cur.limp * 0.12 * (0.5 + 0.5 * Math.sin(gait * Math.PI * 2));
      }
      if (planted) { l.thigh.rotation.x = l.front ? -0.9 : 0.9; l.shin.rotation.x = l.front ? 0.6 : -0.6; l.paw.rotation.x = 0; }
      else leg(l, fx, fy, fz);
    }
  }
  return { root, bones, plates, update, measure };
}
