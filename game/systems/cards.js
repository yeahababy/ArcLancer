// 월드 증강 카드 — 로그라이크 2단계(12/23). 증강은 메뉴가 아니라 방 안에 실물로 나타나는 카드 3장이다.
// 플레이어가 걸어가서 살펴보고(가까이 = 설명), 충분히 가까이에서 상호작용(G · 모바일 「획득」 버튼)하면 얻는다.
//   중간 보스 방  : 처치 후 3장 → 하나 고르면 나머지 둘은 사라짐
//   상점          : 3장 진열 → 코인을 내고 원하는 만큼 삼 (산 카드만 사라짐) · 상점을 나가면 남은 진열은 사라짐
//   비밀방        : 특별한 3장 → 하나 무료 · 나머지 둘은 사라짐
// 카드 상태는 방(room.offer)에 적어 둔다: 나갔다 와도 같은 카드가 같은 자리에 (다시 굴리지 않고, 두 번 만들지 않음).
// GPU: 지오메트리는 모듈이 한 번 만들고, 재질은 등급마다 · 그림(텍스처)은 카드 종류마다 하나씩만 만들어 계속 쓴다.
// 카드 오브젝트는 방 그룹이 아니라 장면에 직접 두고(방을 치울 때 공유 지오메트리가 해제되지 않게) clearCards가 뺀다.
import { G } from '../bridge.js';
import { AUGMENTS, GRADES, PRICE, descOf, nameAt, fxLines } from '../data/augments.js';
import { ART, shadeHex, icon } from '../ui/icons.js';
import { statsOf, rollOffer, addAugment, spendCoins, canTake } from './run.js';

export const NEAR_R = 3.2;   // 이 안이면 설명이 뜸 (가장 가까운 카드 하나)
export const PICK_R = 1.7;   // 이 안이면 상호작용으로 얻음 (모든 카드 · 모든 방 같은 기준)
const KEEP_R = NEAR_R + 0.4, SWITCH = 0.35; // 설명이 카드 사이에서 깜빡이지 않게: 다른 카드가 0.35m 이상 더 가까워야 넘어감
const CARD_Y = 1.1, GAP = 3.0;

export const LIVE = [];       // 지금 방에 있는 카드 오브젝트
let focus = null, LAYER = null, PANEL = null, panelKey = '', onGain = null, notify = null;

/* ---------------- 모양 (공유) ---------------- */
let GEO = null; const MAT = {}, FACE = {};
function geos() {
  if (GEO) return GEO;
  const T = G.THREE;
  GEO = {
    slab: new T.BoxGeometry(0.96, 1.36, 0.06),
    face: new T.PlaneGeometry(0.87, 1.23),
    ring: new T.RingGeometry(0.5, 0.64, 28).rotateX(-Math.PI / 2),
    disk: new T.CircleGeometry(0.5, 28).rotateX(-Math.PI / 2),
    beam: new T.CylinderGeometry(0.16, 0.34, 1, 10, 1, true).translate(0, 0.5, 0),
    plinth: new T.BoxGeometry(1.05, 0.32, 0.72),
    cap: new T.BoxGeometry(1.15, 0.06, 0.82)
  };
  return GEO;
}
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function gradeMat(g) {
  const T = G.THREE, D = GRADES[g], c = new T.Color(D.col);
  return MAT[g] ||= {
    frame: new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: D.glow * 0.6, roughness: 0.35, metalness: 0.55, flatShading: true }),
    ring: new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.4), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
    disk: new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.5), transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
    beam: new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.2), transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide })
  };
}
function stoneMat() {
  const T = G.THREE;
  return MAT.stone ||= new T.MeshStandardMaterial({ color: 0x3e424c, roughness: 0.85, metalness: 0.15, flatShading: true });
}
// 카드 앞면: 40×56 도트 그림 (등급 테두리 · 배경 빛 · 8×8 아이콘 ×3 · 등급 점). 종류마다 한 번만 그림
function faceMat(id) {
  if (FACE[id]) return FACE[id];
  const T = G.THREE, a = AUGMENTS[id], D = GRADES[a.grade], W = 40, H = 56;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), [r, gg, b] = rgb(D.col);
  g.fillStyle = '#0b0d12'; g.fillRect(0, 0, W, H);
  // 등급색 빛: 위에서 아래로 옅어지는 4단 도트
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const k = 1 - y / H, d = ((x & 1) + (y & 1) * 2) / 4;
    if (k * 0.55 > d * 0.6 + 0.12) { g.fillStyle = `rgba(${r * 255 | 0},${gg * 255 | 0},${b * 255 | 0},${(0.1 + k * 0.22).toFixed(2)})`; g.fillRect(x, y, 1, 1); }
  }
  // 테두리: 프리즘은 무지개 칸, 나머지는 등급색 + 안쪽 어두운 선
  const rainbow = ['#ff5a6a', '#ffb340', '#ffe07a', '#6fd08c', '#5aa8ff', '#b27aff'];
  for (let i = 0; i < 2 * (W + H); i++) {
    const p = i < W ? [i, 0] : i < W + H ? [W - 1, i - W] : i < 2 * W + H ? [W - 1 - (i - W - H), H - 1] : [0, H - 1 - (i - 2 * W - H)];
    g.fillStyle = D.prism ? rainbow[(i >> 2) % 6] : D.col; g.fillRect(p[0], p[1], 1, 1);
    g.fillRect(p[0] + (p[0] === 0 ? 1 : p[0] === W - 1 ? -1 : 0), p[1] + (p[1] === 0 ? 1 : p[1] === H - 1 ? -1 : 0), 1, 1);
  }
  g.strokeStyle = shadeHex(D.col); g.lineWidth = 1; g.strokeRect(2.5, 2.5, W - 5, H - 5);
  // 아이콘
  const art = ART[a.icon] || ART.scale, S = 3, ox = (W - 8 * S) / 2, oy = 12;
  art.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; g.fillStyle = c === '+' ? a.col : shadeHex(a.col); g.fillRect(ox + x * S, oy + y * S, S, S); }));
  // 등급 점 (1~6개)
  const n = a.grade, px = (W - (n * 3 - 1)) / 2;
  for (let i = 0; i < n; i++) { g.fillStyle = D.prism ? rainbow[i] : D.col; g.fillRect(px + i * 3, H - 9, 2, 2); }
  // 단계 카드 표시: 오른쪽 위 작은 막대 3개
  if (a.levels) for (let i = 0; i < a.levels.length; i++) { g.fillStyle = D.col; g.fillRect(W - 8, 6 + i * 3, 3, 2); }
  const tex = new T.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = T.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = T.SRGBColorSpace;
  return FACE[id] = new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new T.Color(1, 1, 1), emissiveIntensity: 0.6, roughness: 0.55, metalness: 0.1 });
}
// 테스트가 모든 카드 그림을 먼저 만들어 둘 때 (카드 종류 수만큼만 생김)
export function prewarm() { for (const id in AUGMENTS) faceMat(id); for (const g in GRADES) gradeMat(+g); stoneMat(); geos(); }

/* ---------------- 방의 카드 묶음 ---------------- */
// 방에 카드 3장을 연다 (처음 한 번만 굴림). src = 'midboss' | 'shop' | 'secret'
export function openOffer(room, src, build, o = {}) {
  if (!room.offer) {
    const ids = rollOffer(build, src, 3, { cls: G.classId });
    room.offer = { src, ids, gone: ids.map(() => false), done: !ids.length, price: ids.map(id => (src === 'shop' ? PRICE[AUGMENTS[id].grade] : 0)) };
  }
  showOffer(room, o);
  return room.offer;
}
// 방에 들어올 때(방이 지어진 뒤): 남은 카드를 그 자리에 다시 놓는다 (새로 굴리지 않음 · 이미 있으면 다시 만들지 않음)
export function showOffer(room, o = {}) {
  const of = room.offer; if (!of || of.done) return;
  const at = layout(room, of.ids.length);
  of.ids.forEach((id, i) => {
    if (of.gone[i] || LIVE.some(c => c.room === room && c.i === i)) return;
    // o.after = 등장 전에 기다리는 초 (중간 보스: 「격파」 문구가 사라지기 시작할 때 솟아오름 — 문구와 겹치지 않게, 12/25)
    LIVE.push(makeCard(room, of, i, at[i], (o.fresh ? 0.35 + i * 0.22 : 0.05 + i * 0.08) + (o.after || 0), !!o.fresh));
  });
}
// 방을 떠날 때: 상점은 남은 진열이 사라진다 (돌아와도 없음). 중간 보스·비밀방 카드는 고를 때까지 남는다
export function leaveOffer(room) {
  if (room && room.offer && room.offer.src === 'shop') room.offer.done = true;
}
// 카드 놓는 자리: 방 가운데 한 줄 (문 앞 · 벽에서 떨어져 있고, 부딪히는 몸이 없어 누구의 길도 막지 않음)
function layout(room, n) {
  const z = room.type === 'shop' ? -1.0 : room.type === 'secret' ? -0.6 : 0;
  const gap = Math.min(GAP, ((room.hw || 6) - 2) * 2 / Math.max(1, n - 1));
  return Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * gap, z }));
}

function makeCard(room, of, i, at, delay, fresh) {
  const T = G.THREE, g = geos(), id = of.ids[i], a = AUGMENTS[id], M = gradeMat(a.grade);
  const root = new T.Group(); root.position.set(at.x, 0, at.z);
  const card = new T.Group(); card.position.y = CARD_Y; root.add(card);
  const slab = new T.Mesh(g.slab, M.frame); slab.castShadow = true; card.add(slab);
  const face = new T.Mesh(g.face, faceMat(id)); face.position.z = 0.032; card.add(face);
  const back = new T.Mesh(g.face, M.frame); back.position.z = -0.032; back.rotation.y = Math.PI; card.add(back);
  const ring = new T.Mesh(g.ring, M.ring); ring.position.y = 0.03; root.add(ring);
  const disk = new T.Mesh(g.disk, M.disk); disk.position.y = 0.025; root.add(disk);
  let beam = null;
  if (GRADES[a.grade].beam) { beam = new T.Mesh(g.beam, M.beam); beam.position.y = 0.02; beam.scale.set(1, 0.01, 1); root.add(beam); }
  if (of.src === 'shop') { // 상점: 돌 진열대 위
    const p = new T.Mesh(g.plinth, stoneMat()); p.position.y = 0.16; p.castShadow = p.receiveShadow = true; root.add(p);
    const c = new T.Mesh(g.cap, M.frame); c.position.y = 0.34; root.add(c);
    card.position.y = CARD_Y + 0.25;
  }
  G.scene.add(root);
  const chip = document.createElement('div'); chip.className = 'achip'; chip.style.setProperty('--gc', GRADES[a.grade].col);
  if (GRADES[a.grade].prism) chip.classList.add('prism');
  // 멀리서 보이는 표식: 등급(+상점 가격) 아래에 카드 이름 (12/25 · 3장을 걸어 다니지 않고 비교) · 단계 카드는 얻게 될 단계로
  const bld = G.RUN && G.RUN.build, nextN = ((bld && bld.stacks[id]) || 0) + 1;
  chip.innerHTML = `<span class="ac-g"><b>${GRADES[a.grade].name}</b>${of.src === 'shop' ? `<i>${icon('coin', '#ffc847', 11)}${of.price[i]}</i>` : ''}</span><em>${nameAt(a, nextN)}</em>`;
  layer().appendChild(chip);
  const c = { room, of, i, id, a, root, card, ring, disk, beam, chip, t: 0, delay, state: 'rise', fresh, k: 0, baseY: card.position.y, lit: 0 };
  root.visible = false;
  return c;
}

/* ---------------- 매 프레임 ---------------- */
const ease = k => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2); // 살짝 넘쳤다 돌아오는 상승
let prismHue = 0;
export function updateCards(dt) {
  if (!LIVE.length) { hidePanel(); return; }
  const P = G.P, cam = G.camera, T = G.THREE;
  prismHue = (prismHue + dt * 0.25) % 1;
  if (MAT[6]) { const c = new T.Color().setHSL(prismHue, 0.85, 0.62); MAT[6].frame.emissive.copy(c); MAT[6].frame.color.copy(c); MAT[6].ring.color.copy(c).multiplyScalar(1.4); MAT[6].beam.color.copy(c); }
  // 설명을 띄울 카드 고르기: 가장 가까운 카드 · 기준보다 확실히 더 가까울 때만 넘어감
  let best = null, bd = 1e9;
  for (const c of LIVE) {
    c.dist = Math.hypot(P.pos.x - c.root.position.x, P.pos.z - c.root.position.z);
    if (c.state === 'idle' && c.dist < bd) { best = c; bd = c.dist; }
  }
  if (focus && (focus.state !== 'idle' || !LIVE.includes(focus) || focus.dist > KEEP_R)) focus = null;
  if (best && best.dist < NEAR_R && (!focus || (best !== focus && best.dist < focus.dist - SWITCH))) focus = best;
  if (P.state === 'dead') focus = null;

  for (let j = LIVE.length - 1; j >= 0; j--) {
    const c = LIVE[j], D = GRADES[c.a.grade], p = c.root.position; c.t += dt;
    if (c.state === 'rise') {
      if (c.t < c.delay) { // 모이는 빛 (희귀부터): 바닥에서 등급색 불꽃이 피어오름
        if (c.fresh && D.spark && Math.random() < dt * D.spark * 3) spark(D, p.x + rnd(0.5), 0.1, p.z + rnd(0.5), 0, 1.6, 0, 0.5);
        continue;
      }
      c.root.visible = true;
      const k = Math.min(1, (c.t - c.delay) / (c.fresh ? D.rise : 0.25)), e = ease(k);
      c.card.position.y = c.baseY - 0.6 + 0.6 * e; c.card.scale.setScalar(Math.max(0.01, e));
      c.ring.scale.setScalar(0.3 + 0.7 * k); c.disk.scale.setScalar(k);
      if (k >= 1) { c.state = 'idle'; if (c.fresh) landFX(c); }
    } else if (c.state === 'idle') {
      const f = c === focus ? 1 : 0; c.lit += (f - c.lit) * Math.min(1, dt * 10);
      c.card.position.y = c.baseY + Math.sin(c.t * 2 + c.i) * 0.06 + c.lit * 0.14;
      c.card.scale.setScalar(1 + c.lit * 0.1);
      c.ring.scale.setScalar(1 + c.lit * 0.25 + Math.sin(c.t * 3 + c.i) * 0.04);
      if (D.spark && Math.random() < dt * D.spark) spark(D, p.x + rnd(0.45), CARD_Y + rnd(0.6), p.z + rnd(0.3), 0, 0.7, 0, 0.7);
    } else if (c.state === 'take') { // 고른 카드: 플레이어에게 날아와 빛으로 흩어짐
      const k = Math.min(1, c.t / 0.32);
      c.card.position.x += (P.pos.x - p.x - c.card.position.x) * k * 0.5; c.card.position.z += (P.pos.z - p.z - c.card.position.z) * k * 0.5;
      c.card.position.y += (1.2 - c.card.position.y) * k * 0.4; c.card.scale.setScalar(Math.max(0.01, 1.15 - k));
      if (k >= 1) { removeCard(c); LIVE.splice(j, 1); continue; }
    } else if (c.state === 'fade') { // 고르지 않은 카드: 가라앉으며 연기로
      const k = Math.min(1, c.t / 0.5);
      c.card.scale.setScalar(Math.max(0.01, 1 - k)); c.card.position.y = c.baseY - k * 0.5; c.ring.scale.setScalar(1 - k * 0.9); c.disk.scale.setScalar(1 - k);
      if (k >= 1) { removeCard(c); LIVE.splice(j, 1); continue; }
    }
    // 늘 카메라를 보도록(아이소 카메라에서 앞면이 보이게) + 살짝 흔들림
    if (cam) c.card.rotation.set(-0.12, Math.atan2(cam.position.x - p.x, cam.position.z - p.z) + Math.sin(c.t * 0.9 + c.i) * 0.1, 0);
    if (c.beam) c.beam.scale.set(1 + c.lit * 0.2, Math.max(0.01, D.beam * Math.min(1, c.t * 2) * (0.85 + 0.15 * Math.sin(c.t * 4 + c.i))), 1 + c.lit * 0.2);
  }
  placeUI();
}
const rnd = s => (Math.random() - 0.5) * 2 * s;
const touchUI = () => { const t = document.getElementById('touch'); return !!t && !t.hidden; }; // 터치 화면이면 키 글자 대신 버튼
function spark(D, x, y, z, vx, vy, vz, life) {
  const [r, g, b] = D.prism ? hsl(Math.random()) : rgb(D.col);
  G.sparkTint?.({ x: r * 2.2, y: g * 2.2, z: b * 2.2 });
  G.emitSpark(x, y, z, vx + rnd(0.3), vy, vz + rnd(0.3), life, 0.6);
  G.sparkTint?.(null);
}
const hsl = h => { const c = new G.THREE.Color().setHSL(h, 0.9, 0.6); return [c.r, c.g, c.b]; };
function burstAt(D, pos, n, speed, life) {
  const [r, g, b] = D.prism ? hsl(Math.random()) : rgb(D.col);
  G.sparkTint?.({ x: r * 2.4, y: g * 2.4, z: b * 2.4 });
  G.burst(pos, null, n, speed, 0.6, 2, life, 0.6);
  G.sparkTint?.(null);
}
function landFX(c) { // 등장: 등급이 높을수록 크게 (빛 · 불꽃 · 흔들림 · 소리)
  const g = c.a.grade, D = GRADES[g], T = G.THREE, p = c.root.position, at = new T.Vector3(p.x, CARD_Y, p.z);
  burstAt(D, at, 6 + g * 6, 2 + g * 0.6, 0.5 + g * 0.06);
  if (D.prism) for (let k = 0; k < 3; k++) burstAt(D, at, 14, 4, 0.8);
  if (g >= 3) G.flareFX?.(at, 0.6 + g * 0.25, 0.25 + g * 0.05, 0.05, new T.Color(D.col).multiplyScalar(3));
  if (D.shake) G.addShake?.(D.shake);
  G.Snd.play?.('ok', 0.18 + g * 0.05, 0.9 + g * 0.1);
  if (g >= 4) G.Snd.chime?.(Math.min(3, g - 3));
}
function takeFX(c) { // 획득: 고른 카드가 터지며 빛 기둥 (등급이 높을수록 크고 길게)
  const g = c.a.grade, D = GRADES[g], T = G.THREE, P = G.P, at = new T.Vector3(P.pos.x, 1.1, P.pos.z);
  burstAt(D, at, 10 + g * 8, 3 + g * 0.7, 0.6 + g * 0.08);
  if (g >= 4) for (let k = 0; k < g - 3; k++) burstAt(D, at, 16, 5, 0.9);
  G.flareFX?.(at, 0.8 + g * 0.3, 0.3 + g * 0.06, 0.05, new T.Color(D.col).multiplyScalar(3));
  G.addShake?.(0.05 + (D.shake || 0));
  G.Snd.play?.('ok', 0.35 + g * 0.05, 1.0 + g * 0.08);
  G.Snd.chime?.(Math.min(3, Math.max(0, g - 2)));
}
function removeCard(c) {
  G.scene.remove(c.root); c.chip.remove();
  if (focus === c) focus = null;
}
// 장면에 남은 카드 몸 수 (테스트: 방을 떠난 뒤 0이어야 함)
export function sceneCount() { let n = 0; if (GEO) G.scene.traverse(o => { if (o.geometry === GEO.slab) n++; }); return n; }
export function clearCards() { for (const c of LIVE) removeCard(c); LIVE.length = 0; focus = null; hidePanel(); }

/* ---------------- 얻기 ---------------- */
// 가장 가까운(설명이 떠 있는) 카드가 손 닿는 거리면 얻는다. 돌려줌: 'take' | 'buy' | 'poor' | 'max' | null
export function interact() {
  const c = focus, b = G.RUN && G.RUN.build;
  if (!c || c.state !== 'idle' || c.dist > PICK_R || !b || b.over || !G.running || G.P.state === 'dead') return null;
  const of = c.of, shop = of.src === 'shop', price = of.price[c.i];
  if (!canTake(b, c.id)) { G.toast?.(`${c.a.name} · 더 겹칠 수 없습니다`); return 'max'; }
  if (shop && !spendCoins(b, price)) { G.toast?.(`코인이 부족합니다 · ${b.coins}/${price}`); G.Snd.play?.('step', 0.25, 0.6); c.lit = -0.4; return 'poor'; }
  const before = statsOf(b.stacks), n = addAugment(b, c.id);
  of.gone[c.i] = true;
  c.state = 'take'; c.t = 0; takeFX(c);
  if (!shop) { // 하나 고르면 나머지는 사라짐
    of.done = true;
    for (const o of LIVE) if (o !== c && o.room === c.room && o.state !== 'take') { o.state = 'fade'; o.t = 0; G.smokeFX?.(new G.THREE.Vector3(o.root.position.x, 0.8, o.root.position.z), 2, 0.3, 0.9, 0x5a5e68); }
  } else if (of.gone.every(Boolean)) of.done = true;
  onGain?.(c.id, n, before, statsOf(b.stacks));
  notify?.(c.id, n);
  focus = null;
  return shop ? 'buy' : 'take';
}
// 모바일 버튼 글자 (손 닿는 카드가 있을 때만): '획득' · '구매' · null
export function actLabel() {
  const c = focus; if (!c || c.state !== 'idle' || c.dist > PICK_R) return null;
  return c.of.src === 'shop' ? '구매' : '획득';
}
export const focused = () => focus;
export function initCards(o) { onGain = o.onGain; notify = o.notify; }

/* ---------------- 설명 (작은 월드 UI) ---------------- */
function layer() {
  if (!LAYER) {
    LAYER = document.createElement('div'); LAYER.className = 'alayer'; document.body.appendChild(LAYER);
    PANEL = document.createElement('div'); PANEL.className = 'apanel'; PANEL.hidden = true; LAYER.appendChild(PANEL);
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  }
  return LAYER;
}
function hidePanel() { if (PANEL && !PANEL.hidden) PANEL.hidden = true; panelKey = ''; }
function placeUI() {
  const show = G.running && !G.paused, b = G.RUN && G.RUN.build;
  for (const c of LIVE) {
    const on = show && c.state === 'idle' && c !== focus;
    c.chip.hidden = !on; if (!on || !G.toScreen) continue;
    const s = G.toScreen(c.root.position.x, 0.05, c.root.position.z);
    c.chip.style.transform = `translate(${s.x | 0}px,${s.y | 0}px) translate(-50%,4px)`;
  }
  const c = focus;
  if (!show || !c || !b || !G.toScreen) { hidePanel(); return; }
  const n = b.stacks[c.id] || 0, near = c.dist <= PICK_R, price = c.of.price[c.i];
  const key = [c.id, c.i, n, b.ver, near, b.coins >= price, touchUI() ? 1 : 0].join('|');
  if (key !== panelKey) { panelKey = key; PANEL.innerHTML = panelHtml(c, b, n, near, price); PANEL.style.setProperty('--gc', GRADES[c.a.grade].col); PANEL.classList.toggle('prism', !!GRADES[c.a.grade].prism); }
  PANEL.hidden = false;
  // 자리 후보: 카드 위(기본) · 카드 아래 · 카드 오른쪽 · 왼쪽 · 위쪽 HUD 바로 아래. 가리는 넓이(가중)가 가장 작은 곳 (같으면 앞 순서).
  //   터치 버튼(조이스틱·버튼 묶음 · 「획득」 버튼)은 가리면 조작이 안 보이므로 ×10, HUD(체력·원정 목표·점수·지도) ×1,
  //   카드 몸(살피는 카드 ×0.6 · 다른 카드 ×0.3 — 3장을 비교하며 볼 수 있게) (12/25: 360px 세로 화면에서 목표 안내를 덮던 것)
  const p = c.root.position, top = G.toScreen(p.x, c.baseY + 1.1, p.z), bot = G.toScreen(p.x, 0, p.z), w = PANEL.offsetWidth, h = PANEL.offsetHeight;
  const keep = keepOut().concat(LIVE.filter(o => o.state === 'idle').map(o => cardRect(o, o === c ? 0.6 : 0.3)));
  const cx = v => Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, v)), cy = v => Math.min(innerHeight - h - 8, Math.max(8, v));
  const hudBot = Math.max(8, ...keep.filter(r => r.wt === 1 && r.top < innerHeight * 0.4 && r.bottom < innerHeight * 0.6).map(r => r.bottom + 6));
  const midY = (top.y + bot.y) / 2 - h / 2, half = Math.abs(bot.y - top.y) * 0.35 + 14;
  const cand = [[cx(top.x), cy(top.y - 6 - h)], [cx(top.x), cy(bot.y + 22)], [cx(top.x + half + w / 2), cy(midY)], [cx(top.x - half - w / 2), cy(midY)], [cx(top.x), cy(hudBot)]];
  const hit = ([x, y]) => keep.reduce((t, r) => t + r.wt * Math.max(0, Math.min(x + w / 2, r.right) - Math.max(x - w / 2, r.left)) * Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top)), 0);
  let best = cand[0], bh = hit(best);
  for (const q of cand.slice(1)) { if (bh === 0) break; const v = hit(q); if (v < bh - 1) { best = q; bh = v; } }
  // 그래도 조금 겹치면 그 자리 근처(±80px)로 살짝 밀어 본다 (가로 화면에서 「획득」 버튼 모서리에 걸리던 것)
  if (bh > 0) {
    const [bx, by] = best;
    for (let dy = -60; dy <= 60; dy += 20) for (let dx = -80; dx <= 80; dx += 20) {
      const q = [cx(bx + dx), cy(by + dy)], v = hit(q);
      if (v < bh - 1) { best = q; bh = v; }
    }
  }
  PANEL.style.transform = `translate(${(best[0] - w / 2) | 0}px,${best[1] | 0}px)`;
}
// 카드 몸이 화면에서 차지하는 네모 (바닥 고리 ~ 카드 위)
function cardRect(o, wt) {
  const p = o.root.position, t = G.toScreen(p.x, o.baseY + 0.8, p.z), b = G.toScreen(p.x, 0, p.z), hw = Math.max(18, Math.abs(b.y - t.y) * 0.4);
  return { left: t.x - hw, right: t.x + hw, top: t.y - 6, bottom: b.y + 6, wt };
}
// 설명창이 피해야 할 화면 요소 (보이는 것만). 0.25초마다 다시 잼
let keepT = 0, keepR = [];
const KEEP_SEL = '.runhud,.hud.tl,.hud.tr,#minimap,#bossbar,#touch .pads,#joy,#mute,#pauseBtn';
function keepOut() {
  const now = performance.now(); if (now - keepT < 250) return keepR; keepT = now;
  keepR = [...document.querySelectorAll(KEEP_SEL)].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed' && !e.hidden)
    .map(e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, wt: e.closest('#touch') ? 10 : 1 }; }).filter(r => r.right > r.left && r.bottom > r.top);
  return keepR;
}
// 얻었을 때 바뀌는 「합계」 능력치 (상한 · 단계 · 공명까지 run.js 계산 그대로)
const SHOW = [
  ['atk', '공격력', s => pct(s - 1)], ['hp', '최대 체력', s => sgnN(s)], ['move', '이동 속도', s => pct(s - 1)], ['aspd', '공격 속도', s => pct(s - 1)],
  ['def', '받는 피해', s => pct(s - 1)], ['critC', '치명타 확률', s => pp(s)], ['critM', '치명타 피해', s => pct(s)], ['dodgeAtk', '구르기 후 공격력', s => pct(s)],
  ['dodgeDur', '구르기 효과 지속', s => `+${s}초`], ['healKill', '처치 시 체력', s => sgnN(s)], ['bossDmg', '보스 피해', s => pct(s - 1)], ['cd', '스킬 쿨다운', s => pct(s - 1)]
];
const pct = v => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 1000) / 10)}%`, pp = v => `+${Math.round(v * 1000) / 10}%p`, sgnN = v => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}`;
export function changeLines(stacks, id) {
  const a = statsOf(stacks), b = statsOf({ ...stacks, [id]: (stacks[id] || 0) + 1 }), out = [];
  for (const [k, name, f] of SHOW) if (Math.abs(a[k] - b[k]) > 1e-6) out.push({ name, from: f(a[k]), to: f(b[k]) });
  return out;
}
function panelHtml(c, b, n, near, price) {
  const a = c.a, D = GRADES[a.grade], shop = c.of.src === 'shop', next = n + 1;
  const title = nameAt(a, next), lines = a.levels ? fxLines(a.levels[Math.min(next, a.levels.length) - 1]) : descOf(a);
  const chg = changeLines(b.stacks, c.id);
  const own = n ? (a.levels ? `보유 ${n}단계 → ${next}단계` : `보유 ×${n} → ×${next}`) : '처음 얻는 증강';
  const cap = a.max > 1 ? ` · 최대 ${a.max}${a.levels ? '단계' : '장'}` : ' · 한 번만';
  const poor = shop && b.coins < price;
  const act = shop ? (poor ? `<span class="poor">코인 부족 · ${b.coins}/${price}</span>` : `${touchUI() ? '' : '<kbd>G</kbd>'}구매 · ${icon('coin', '#ffc847', 12)}${price}`) : `${touchUI() ? '' : '<kbd>G</kbd>'}획득`;
  return `<div class="ap-head">${icon(a.icon, a.col, 26)}<div><small>${D.name}${a.src ? ' · 비밀' : ''}${a.tags ? ' · ' + a.tags.join('·') : ''}</small><b>${title}</b></div></div>
    <ul class="ap-fx">${lines.map(l => `<li>${l}</li>`).join('')}${a.note ? `<li class="note">${a.note}</li>` : ''}</ul>
    <div class="ap-own">${own}${cap}</div>
    <div class="ap-chg">${chg.length ? chg.map(x => `<span>${x.name} <s>${x.from}</s> → <b>${x.to}</b></span>`).join('') : `<span>${a.special ? '지금은 변화 없음 · 다른 증강을 모을수록 강해집니다' : '능력치 변화 없음 (상한에 닿음)'}</span>`}</div>
    <div class="ap-act${near ? ' on' : ''}">${near ? act : '더 가까이 가면 ' + (shop ? '구매' : '획득')}</div>`;
}
const CSS = `
.alayer{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:4}
.achip{position:absolute;left:0;top:0;display:grid;justify-items:center;gap:0;padding:1px 6px 2px;font-family:var(--f-mono);font-size:10px;letter-spacing:.12em;color:var(--gc);background:rgba(9,10,14,.78);border:1px solid var(--gc);white-space:nowrap;will-change:transform}
.ac-g{display:flex;gap:6px;align-items:center}
.achip b{font-weight:600}.achip i{display:flex;gap:3px;align-items:center;font-style:normal;color:#ffd27a;letter-spacing:.04em}
.achip em{font-style:normal;font-family:var(--f-body);font-size:11px;font-weight:600;letter-spacing:0;color:var(--ink);line-height:1.15}
@media (max-width:480px){.achip{font-size:9px;padding:0 4px 1px;letter-spacing:.06em}.achip em{font-size:10px;max-width:5.6em;white-space:normal;text-align:center;word-break:keep-all}}
.achip.prism,.apanel.prism{border-image:linear-gradient(90deg,#ff5a6a,#ffb340,#ffe07a,#6fd08c,#5aa8ff,#b27aff) 1}
.apanel{position:absolute;left:0;top:0;z-index:1;width:min(232px,64vw);display:grid;gap:5px;padding:8px 10px 9px;background:rgba(9,10,14,.9);border:1px solid var(--gc);border-top-width:2px;text-transform:none;letter-spacing:.02em;will-change:transform}
.ap-head{display:grid;grid-template-columns:auto 1fr;gap:8px;align-items:center}
.ap-head small{display:block;font-family:var(--f-mono);font-size:10px;letter-spacing:.14em;color:var(--gc)}
.ap-head b{display:block;font-family:var(--f-display);font-weight:700;font-size:17px;line-height:1.1;color:var(--ink)}
.ap-fx{margin:0;padding:0;list-style:none;display:grid;gap:1px;font-size:12px;color:#e6e0d4}
.ap-fx li::before{content:'▸ ';color:var(--gc)}.ap-fx li.note{color:var(--dim);font-size:11px}.ap-fx li.note::before{content:'※ ';color:var(--dim)}
.ap-own{font-family:var(--f-mono);font-size:10px;letter-spacing:.08em;color:var(--dim)}
.ap-chg{display:grid;gap:1px;font-size:11px;color:#c9c3b8;border-left:2px solid var(--gc);padding-left:6px}
.ap-chg s{color:var(--dim);text-decoration:none}.ap-chg b{color:var(--ink);font-weight:600}
.ap-act{font-family:var(--f-mono);font-size:11px;letter-spacing:.1em;color:var(--dim);display:flex;gap:5px;align-items:center}
.ap-act.on{color:#ffd27a}.ap-act kbd{font-family:var(--f-mono);font-size:11px;border:1px solid #ffd27a;padding:0 4px}
.ap-act .poor{color:#ff6a5a}
@media (max-width:480px){.apanel{width:min(214px,62vw);padding:6px 8px 7px;gap:3px}.ap-head b{font-size:15px}.ap-head .px-ico{width:20px;height:20px}.ap-fx{font-size:11px}.ap-chg{font-size:10px}}
@media (max-height:520px){.apanel{width:min(220px,40vw);padding:6px 8px;gap:3px}.ap-head b{font-size:15px}.ap-fx{font-size:11px}.ap-chg{font-size:10px}}
body.editing .alayer,body.camping .alayer{display:none}
`;
