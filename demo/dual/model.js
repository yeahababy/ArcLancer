// 듀얼블레이드 3D 모델: 게임 뼈대(hero_f, 65개)에 맞춰 코드로 만든 몸·제복·머리카락
// 좌표는 T자 기본자세 그대로의 미터 단위 (+z 앞, +x 캐릭터의 왼쪽)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
export const C = { jacket: 0x3d3e4a, jacketD: 0x2c2d38, maroon: 0xa22f45, red: 0xdc3a33, redD: 0xa8262c, top: 0x57485a, pants: 0x474a5e, skirt: 0x3b3642, leather: 0x6b4d42, boot: 0x2f313a, steel: 0xc3c6d2, black: 0x25252e, hair: 0x33323c, hairD: 0x28272f, skin: 0xffe6d6, white: 0xf4f4fa };

export async function loadB64(mod) {
  const { default: b64 } = await import(mod);
  return new GLTFLoader().parseAsync(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, '');
}
const rampTex = a => { const t = new THREE.DataTexture(new Uint8Array(a), a.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t };

export async function buildDual(gltf, faceUrl) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  let body; const B = {};
  root.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isSkinnedMesh && o.name.startsWith('Superhero')) body = o });
  const bones = [...body.skeleton.bones];
  root.traverse(o => { if (o.isMesh) o.visible = false });

  // 스카프 두 갈래에 뼈를 이어 붙임 (흔들림용)
  const CH = [-1, 1].map(s => new THREE.CatmullRomCurve3([V(s * .05, 1.45, -.12), V(s * .09, 1.4, -.22), V(s * .13, 1.3, -.32), V(s * .17, 1.19, -.41), V(s * .22, 1.1, -.5)]));
  const chains = CH.map((c, k) => { const L = []; let par = B.spine_03; for (let i = 0; i < 6; i++) { const b = new THREE.Bone(); b.name = 'scarf' + k + i; par.add(b); b.position.copy(par.worldToLocal(c.getPoint(i / 5))); if (!i) b.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert()); b.updateMatrixWorld(true); B[b.name] = b; L.push(b); if (i < 5) bones.push(b); par = b } return L });
  const skel = new THREE.Skeleton(bones), ID = {}; bones.forEach((b, i) => ID[b.name] = i);

  // ---------- 뼈 가중치 ----------
  const spineW = p => { const y = p.y, k = [['pelvis', .98], ['spine_01', 1.1], ['spine_02', 1.24], ['spine_03', 1.38]]; for (let i = 0; i < 3; i++) if (y < k[i + 1][1]) { const t = ss(y, k[i][1], k[i + 1][1]); return [[k[i][0], 1 - t], [k[i + 1][0], t]] } const n = ss(y, 1.44, 1.5) * (Math.abs(p.x) < .1 ? 1 : 0); return [['spine_03', 1 - n], ['neck_01', n]] };
  const torsoW = p => { const a = ss(Math.abs(p.x), .11, .19) * ss(p.y, 1.28, 1.36) * .55, s = p.x > 0 ? 'l' : 'r'; return [...spineW(p).map(([b, w]) => [b, w * (1 - a)]), ['upperarm_' + s, a]] };
  const armW = p => { const x = Math.abs(p.x), s = p.x > 0 ? '_l' : '_r', a = ss(x, .11, .18), e = ss(x, .36, .425), h = ss(x, .625, .66); return [['clavicle' + s, 1 - a], ['upperarm' + s, a * (1 - e)], ['lowerarm' + s, e * (1 - h)], ['hand' + s, h]] };
  const legW = p => { const y = p.y, s = p.x > 0 ? '_l' : '_r', h = 1 - ss(y, .86, .99), k = 1 - ss(y, .49, .58), f = 1 - ss(y, .08, .14), b = ss(p.z, .03, .07) * f; return [['pelvis', 1 - h], ['thigh' + s, h * (1 - k)], ['calf' + s, k * (1 - f)], ['foot' + s, f * (1 - b)], ['ball' + s, b]] };
  const coatW = p => { const t = (1 - ss(p.y, .62, 1)) * .8, l = ss(p.x, -.12, .12); if (p.y > 1) return spineW(p); return [['pelvis', 1 - t], ['thigh_l', t * l], ['thigh_r', t * (1 - l)]] };

  // ---------- 한 덩어리로 모으는 그릇 ----------
  const bag = () => ({ pos: [], col: [], si: [], sw: [], idx: [], uv: [] }), cloth = bag(), hair = bag(), skin = bag(), face = bag(), glow = bag();
  const tint = new THREE.Color();
  function put(b, pts, idx, color, w, uv) {
    const o = b.pos.length / 3;
    pts.forEach((p, i) => { b.pos.push(p.x, p.y, p.z); tint.set(Array.isArray(color) ? color[i] : color); b.col.push(tint.r, tint.g, tint.b); if (uv) b.uv.push(...uv[i]);
      let k = typeof w === 'string' ? [[w, 1]] : Array.isArray(w) ? w[i] : w(p); k = k.filter(q => q[1] > .001).sort((a, c) => c[1] - a[1]).slice(0, 4); const sum = k.reduce((s, q) => s + q[1], 0);
      for (let j = 0; j < 4; j++) { b.si.push(k[j] ? ID[k[j][0]] : 0); b.sw.push(k[j] ? k[j][1] / sum : 0) } });
    idx.forEach(i => b.idx.push(i + o));
  }
  const geoPut = (b, g, color, w) => { const a = g.attributes.position, pts = []; for (let i = 0; i < a.count; i++) pts.push(V(a.getX(i), a.getY(i), a.getZ(i))); put(b, pts, g.index ? [...g.index.array] : pts.map((_, i) => i), color, w) };
  const boxAt = (b, size, at, color, w, rot = [0, 0, 0]) => { const g = new THREE.BoxGeometry(...size); g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(...at); geoPut(b, g, color, w) };
  // 고리를 쌓아 만드는 면: ring(v,u) → 점. closed=한 바퀴 이어짐
  function sheet(b, nu, nv, fn, color, w, { closed = true, flip = false, caps = false } = {}) {
    const pts = [], col = [], idx = [], n = closed ? nu : nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < n; i++) { const p = fn(i / nu, j / nv); pts.push(p); col.push(typeof color === 'function' ? color(i / nu, j / nv, p) : color) }
    const t = (a, c, d) => flip ? idx.push(a, d, c) : idx.push(a, c, d);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * n + i, c = j * n + (i + 1) % n, d = a + n, e = c + n; t(a, c, d); t(c, e, d) }
    if (caps) for (const j of [0, nv]) { const m = pts.slice(j * n, j * n + n).reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(n); pts.push(m); col.push(col[j * n]); const k = pts.length - 1; for (let i = 0; i < n; i++) { const a = j * n + i, c = j * n + (i + 1) % n; j ? t(a, c, k) : t(c, a, k) } }
    put(b, pts, idx, col, w);
  }
  const table = (rows, t) => { const f = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(f)), k = f - i; return rows[i].map((v, c) => lerp(v, rows[i + 1][c], k)) };
  // y, 좌우 반지름, 앞뒤 반지름, 중심 z
  const tube = (b, rows, nu, nv, color, w, cx = 0, o = {}) => sheet(b, nu, nv, (u, v) => { const [y, rx, rz, cz = 0, ox = 0] = table(rows, v), a = u * Math.PI * 2; return V(cx + ox + Math.sin(a) * rx, y, cz + Math.cos(a) * rz) }, color, w, { flip: rows[0][0] > rows.at(-1)[0], ...o });

  // ---------- 손 (게임 기본 몸에서 손만 가져와 피부색으로) ----------
  { const g = body.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, map = new Map(), pts = [], w = [], idx = [];
    const isHand = i => { let h = 0; for (let k = 0; k < 4; k++) if (/hand|index|middle|ring|pinky|thumb/.test(bones[si.getComponent(i, k)].name)) h += sw.getComponent(i, k); return h > .5 };
    const add = i => { if (!map.has(i)) { map.set(i, pts.length); pts.push(V(p.getX(i), p.getY(i), p.getZ(i))); w.push([0, 1, 2, 3].map(k => [bones[si.getComponent(i, k)].name, sw.getComponent(i, k)])) } return map.get(i) };
    for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)); if (t.every(isHand)) idx.push(...t.map(add)) }
    put(skin, pts, idx, C.skin, w) }

  // ---------- 바지·부츠 ----------
  for (const s of [1, -1]) {
    tube(cloth, [[.98, .088, .102, -.035], [.9, .092, .1, -.045], [.76, .085, .09, -.045], [.62, .071, .075, -.038], [.53, .064, .068, -.032], [.44, .063, .07, -.042], [.3, .056, .062, -.056]], 14, 14, C.pants, legW, s * .098);
    const bw = p => legW(V(s * .1, p.y, p.z));
    tube(cloth, [[.35, .05, .06, -.052], [.355, .076, .084, -.052], [.28, .07, .078, -.058], [.17, .06, .068, -.066], [.09, .056, .066, -.07]], 12, 8, C.boot, bw, s * .108);
    for (const y of [.31, .15]) tube(cloth, [[y + .02, .078, .088, -.058], [y - .02, .076, .086, -.06]], 12, 1, (u, v) => C.maroon, bw, s * .108);
    sheet(cloth, 12, 9, (u, v) => { const [z, rx, top] = table([[-.142, .03, .07], [-.125, .056, .11], [-.06, .062, .125], [.02, .06, .105], [.08, .062, .086], [.12, .052, .07], [.145, .022, .05]], v), a = u * Math.PI * 2, y = Math.cos(a); return V(s * .111 + Math.sin(a) * rx, y > 0 ? .02 + y * (top - .02) : .02 + y * .03, z) }, (u, v, p) => p.y < .012 ? C.black : C.boot, bw, { caps: true });
    // 허벅지 띠와 주머니
    const tw = [['thigh' + (s > 0 ? '_l' : '_r'), 1]];
    tube(cloth, [[.72, .09, .096, -.045], [.685, .088, .094, -.045]], 14, 1, C.leather, () => tw, s * .1);
    boxAt(cloth, [.055, .15, .1], [s * .205, .69, -.04], C.leather, () => tw); boxAt(cloth, [.062, .04, .107], [s * .205, .75, -.04], C.black, () => tw);
  }
  // ---------- 상의·치마·벨트 ----------
  const TORSO = [[.96, .15, .114, -.03], [1.02, .13, .102, -.025], [1.08, .114, .092, -.02], [1.16, .122, .098, -.016], [1.25, .14, .112, -.012], [1.32, .15, .112, -.016], [1.37, .155, .096, -.026], [1.41, .142, .077, -.036], [1.44, .1, .062, -.038], [1.47, .056, .054, -.036]];
  tube(cloth, TORSO, 20, 20, (u, v) => C.top, torsoW);
  tube(cloth, [[1.2, .132, .112, -.014], [1.165, .13, .11, -.016]], 18, 1, C.leather, spineW); boxAt(cloth, [.05, .04, .02], [0, 1.182, .098], C.steel, 'spine_02');
  for (const inner of [0, 1]) sheet(cloth, 36, 5, (u, v) => { const a = u * Math.PI * 2, f = 1 + Math.sin(a * 9) * .05 * v, r = v ** .8, k = inner * .006; return V(Math.sin(a) * (lerp(.142, .215, r) * f - k), lerp(1.0, .77, v), -.028 + Math.cos(a) * (lerp(.112, .19, r) * f - k)) }, (u, v) => v > .75 && v < .95 && !inner ? C.jacketD : inner ? C.black : C.skirt, coatW, { flip: !inner });
  tube(cloth, [[1.025, .146, .118, -.026], [.975, .154, .124, -.028]], 20, 1, C.leather, p => coatW(V(p.x, .98, p.z))); boxAt(cloth, [.07, .05, .022], [0, 1.0, .096], C.steel, 'pelvis');
  for (const s of [1, -1]) { boxAt(cloth, [.06, .1, .1], [s * .172, .965, -.01], C.leather, 'pelvis', [0, 0, s * .12]); boxAt(cloth, [.066, .035, .106], [s * .17, 1.005, -.01], C.black, 'pelvis', [0, 0, s * .12]); boxAt(cloth, [.024, .15, .014], [s * .07, .9, .125], s > 0 ? C.red : C.leather, p => coatW(p), [-.25, 0, 0]) }
  // ---------- 재킷 ----------
  const jac = [[1.12, .158, .13, -.02], [1.2, .162, .136, -.018], [1.28, .168, .136, -.016], [1.35, .172, .12, -.024], [1.4, .158, .096, -.034], [1.44, .115, .078, -.038], [1.47, .08, .074, -.038]];
  for (const inner of [0, 1]) sheet(cloth, 26, 12, (u, v) => { const [y, rx, rz, cz] = table(jac, v), gap = lerp(.62, .5, v), a = gap + u * (Math.PI * 2 - gap * 2), k = inner * .008; return V(Math.sin(a) * (rx - k), y, cz + Math.cos(a) * (rz - k)) }, (u, v) => inner ? C.maroon : u < .05 || u > .95 ? C.steel : v < .1 ? C.jacketD : (u < .13 || u > .87) && v > .35 && v < .5 ? C.maroon : C.jacket, torsoW, { closed: false, flip: inner });
  for (const s of [1, -1]) {
    const arm = (b, rows, nv, color, o) => sheet(b, 12, nv, (u, v) => { const [x, r, r2 = r] = table(rows, v), a = u * Math.PI * 2; return V(s * x, 1.416 + Math.sin(a) * r, -.055 + Math.cos(a) * r2) }, color, armW, { flip: s < 0, ...o });
    arm(cloth, [[.1, .055], [.14, .072], [.2, .07], [.28, .066], [.36, .064], [.4, .066]], 12, C.jacket);
    arm(cloth, [[.385, .045], [.386, .078], [.42, .08], [.455, .076], [.456, .04]], 8, C.maroon);
    arm(skin, [[.4, .044], [.5, .041], [.6, .034], [.66, .032]], 8, C.skin);
    arm(cloth, [[.575, .03], [.576, .046], [.635, .046], [.636, .03]], 4, C.black);
    boxAt(cloth, [.11, .035, .075], [s * .25, 1.492, -.055], C.jacketD, armW); boxAt(cloth, [.11, .006, .025], [s * .25, 1.512, -.055], C.red, armW);
  }
  // ---------- 스카프 ----------
  const sw1 = () => [['spine_03', .6], ['neck_01', .4]];
  for (const [y, R, r, tilt] of [[1.465, .098, .042, .12], [1.5, .084, .036, -.1]]) { const g = new THREE.TorusGeometry(R, r, 8, 20); g.rotateX(Math.PI / 2 + tilt); g.scale(1.12, 1, 1); g.translate(0, y, -.026); const a = g.attributes.position, col = []; for (let i = 0; i < a.count; i++) col.push(a.getY(i) < y - r * .45 ? C.redD : C.red); geoPut(cloth, g, col, sw1) }
  CH.forEach((c, k) => { const s = k ? 1 : -1, w2 = p => { let best = 0, bd = 9; for (let i = 0; i <= 30; i++) { const d = c.getPoint(i / 30).distanceTo(p); if (d < bd) { bd = d; best = i / 6 } } const i = Math.min(4, Math.floor(best)), f = Math.min(1, best - i); return i >= 4 ? [['scarf' + k + 4, 1]] : [['scarf' + k + i, 1 - f], ['scarf' + k + (i + 1), f]] };
    sheet(cloth, 6, 14, (u, v) => { const p = c.getPoint(v), a = u * Math.PI * 2, w = lerp(.04, .062, v) * (v > .85 ? lerp(1, .35, (v - .85) / .15) : 1); p.x += Math.sin(a) * w; p.y += Math.cos(a) * .008 + Math.sin(a) * w * .5 * s; return p }, (u, v) => k ? C.red : v > .7 ? C.redD : C.red, w2, { caps: true }) });

  tube(skin, [[1.43, .05, .05, -.034], [1.49, .04, .043, -.03], [1.57, .04, .044, -.016]], 12, 5, C.skin, p => { const h = ss(p.y, 1.5, 1.56); return [['neck_01', 1 - h], ['Head', h]] });
  // ---------- 머리·얼굴 ----------
  const HC = V(0, 1.665, -.008);
  { // 정면에서 그림과 똑같이 보이도록 앞에서 투영
    const nu = 40, nv = 30, pts = [], uv = [], idx = [], S = .00045;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu * Math.PI * 2 + Math.PI, t = j / nv * Math.PI, sy = Math.cos(t), r = Math.sin(t), low = ss(-sy, .12, 1), front = Math.max(0, Math.cos(a));
      let x = Math.sin(a) * r * .0865, z = Math.cos(a) * r * (Math.cos(a) > 0 ? .094 : .105), y = sy * .13;
      x *= 1 - low * .3 * (1 - .2 * Math.abs(Math.sin(a))); if (Math.cos(a) > 0) { z = .094 * (1 - (1 - Math.min(1, z / .094)) ** 1.35) * 1; z -= low * .006; z += low * low * .03 * front } else y += low * .03;
      const p = V(HC.x + x, HC.y + y, HC.z + z); pts.push(p);
      const back = p.z < .012; uv.push(back ? [.02, .02] : [(p.x / S + 256) / 512, 1 - (560 - (p.y - 1.535) / S) / 600]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, d = q + nu + 1; idx.push(q, d, q + 1, q + 1, d, d + 1) }
    put(face, pts, idx, 0xffffff, 'Head', uv);
    for (const s of [1, -1]) { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(.012, .027, .018); g.rotateZ(s * -.15); g.translate(s * .086, 1.64, -.005); geoPut(skin, g, C.skin, 'Head') }
  }

  // ---------- 머리카락 ----------
  // 가닥: 곡선을 따라 납작한 마름모 단면이 끝으로 갈수록 뾰족해짐
  const lock = (pts, w, t, { color = C.hair, wt = 'Head', nv = 10, from = HC, base = .55, bag: bg = hair } = {}) => {
    const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)));
    const fr = []; for (let j = 0; j <= nv; j++) { const p = c.getPoint(j / nv), T = c.getTangent(j / nv), N = p.clone().sub(from); N.addScaledVector(T, -N.dot(T)).normalize(); fr.push([p, N, T.clone().cross(N)]) }
    sheet(bg, 6, nv, (u, v) => { const [p, N, S] = fr[Math.round(v * nv)], a = u * Math.PI * 2, k = v < .35 ? lerp(base, 1, ss(v, 0, .35)) : (1 - ((v - .35) / .65) ** 1.9) + .015; return p.clone().addScaledVector(S, Math.sin(a) * w * k).addScaledVector(N, Math.cos(a) * t * k) }, typeof color === 'function' ? (u, v) => color(v) : color, typeof wt === 'function' ? wt : wt, { caps: true });
  };
  { const nu = 32, nv = 18, pts = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, t = j / nv * Math.PI * .7, fr = Math.cos(a), lim = fr > 0 ? lerp(.7, .35, ss(fr, 0, .5)) : .7, tt = t * lim / .7, r = Math.sin(tt); pts.push(V(Math.sin(a) * r * .112, HC.y + .004 + Math.cos(tt) * .155, HC.z + fr * r * (fr > 0 ? .112 : .13))) }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, d = q + nu + 1; idx.push(q, d, q + 1, q + 1, d, d + 1) } put(hair, pts, idx, C.hair, 'Head') }
  // 앞머리
  for (const [a, b, y, w, z = .108] of [[-.01, .008, 1.722, .02, .111], [.02, .034, 1.732, .018], [-.032, -.028, 1.732, .019], [-.05, -.06, 1.718, .018], [.046, .062, 1.718, .018], [-.066, -.088, 1.66, .016, .08], [.066, .088, 1.66, .016, .08]])
    lock([[a * .6, 1.812, .035], [a, 1.798, .078], [lerp(a, b, .5) * 1.1, 1.764, z], [b * 1.04, lerp(1.764, y, .55), z + .002], [b, y, z - .004]], w, .008);
  // 턱선까지 오는 단발: 겉은 검정, 안쪽은 붉은색
  for (let i = 0; i < 15; i++) { const a = .95 + i / 14 * (Math.PI * 2 - 1.9), x = Math.sin(a), z = Math.cos(a), q = i % 2, side = i === 0 || i === 14, o = side ? .02 : 0, yb = 1.515 - o * 1.5 + q * .022;
    lock([[x * .05, 1.812, -.008 + z * .06], [x * .112, 1.75, -.008 + z * .13], [x * .128, 1.65, -.008 + z * .145], [x * (.126 + q * .012), 1.57, -.008 + z * .142], [x * (.12 + q * .035), yb, -.008 + z * (.13 + q * .035)]], .034, .014, { color: q ? C.hairD : C.hair, base: .7 });
    lock([[x * .098, 1.68, -.008 + z * .115], [x * .104, 1.6, -.008 + z * .12], [x * .104, 1.545, -.008 + z * .12], [x * .1, 1.505, -.008 + z * .112]], .03, .01, { color: C.red, base: .8 }) }
  for (const s of [1, -1]) lock([[s * .05, 1.8, .07], [s * .083, 1.74, .085], [s * .092, 1.65, .082], [s * .086, 1.58, .08]], .009, .006, { color: C.red });
  for (const r of [.5, -.1]) boxAt(hair, [.055, .009, .012], [.098, 1.735, .078], C.red, 'Head', [0, .85, r]);

  // ---------- 재질 ----------
  const ramp = rampTex([150, 205, 255]), soft = rampTex([222, 240, 255]);
  const tex = await new THREE.TextureLoader().loadAsync(faceUrl); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mats = { cloth: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide }), hair: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide }), skin: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: soft }), face: new THREE.MeshToonMaterial({ map: tex, gradientMap: soft }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
  // 머리카락 윤기 띠: 위쪽을 향한 면에만 얇게
  mats.hair.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float hb = normalize(vNormal).y; outgoingLight += vec3(.10,.11,.19) * smoothstep(.34,.38,hb) * (1. - smoothstep(.52,.56,hb));\n#include <opaque_fragment>') };
  const ink = new THREE.MeshBasicMaterial({ color: 0x14162a, side: THREE.BackSide }), line = { value: .0032 };
  ink.onBeforeCompile = s => { s.uniforms.line = line; s.vertexShader = 'uniform float line;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * line;') };
  const grp = new THREE.Group(); root.add(grp);
  for (const [n, b] of Object.entries({ cloth, hair, skin, face, glow })) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); if (b.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(b.sw, 4)); g.setIndex(b.idx); g.computeVertexNormals();
    for (const m of n === 'glow' ? [mats[n]] : [mats[n], ink]) { const q = new THREE.SkinnedMesh(g, m); q.name = n + (m === ink ? '_line' : ''); q.frustumCulled = false; q.castShadow = m !== ink; grp.add(q); q.updateMatrixWorld(true); q.bind(skel, new THREE.Matrix4()) }
  }
  const tris = [cloth, hair, skin, face, glow].reduce((s, b) => s + b.idx.length / 3, 0);

  // ---------- 스카프 흔들림 ----------
  const a = V(0, 0, 0), c = V(0, 0, 0), q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const sim = chains.map(L => ({ L, pt: L.map(b => b.getWorldPosition(V(0, 0, 0))), old: L.map(b => b.getWorldPosition(V(0, 0, 0))), rest: L.map(b => b.position.clone()), rq: L.map(b => b.quaternion.clone()) }));
  let time = 0;
  function sway(dt, snap) {
    time += dt; const h = Math.min(dt, 1 / 30) * 60;
    sim.forEach(({ L, pt, old, rest, rq }, k) => { for (let i = 0; i < 5; i++) {
      const b = L[i]; b.quaternion.copy(rq[i]); b.updateMatrixWorld(true);
      b.getWorldPosition(a); c.copy(rest[i + 1]).applyMatrix4(b.matrixWorld); const len = c.distanceTo(a), p = pt[i + 1], o = old[i + 1];
      if (snap) { p.copy(c); o.copy(c) } else { const vx = (p.x - o.x) * .84, vy = (p.y - o.y) * .84, vz = (p.z - o.z) * .84; o.copy(p); p.x += vx * h + Math.sin(time * 3 + i + k * 2) * .0012 * h; p.y += vy * h + Math.sin(time * 4.1 + i * .9 + k) * .0012 * h; p.z += vz * h; p.lerp(c, Math.min(1, (.14 - i * .02) * h)) }
      p.sub(a).setLength(len).add(a);
      q.setFromUnitVectors(c.sub(a).normalize(), p.clone().sub(a).normalize()); b.getWorldQuaternion(wq).premultiply(q); b.parent.getWorldQuaternion(pq); b.quaternion.copy(pq.invert().multiply(wq)); b.updateMatrixWorld(true) } });
  }

  // ---------- 쌍검: 오른손은 바로, 왼손은 거꾸로 쥠 ----------
  const swords = ['r', 'l'].map(sd => {
    const s = sd === 'l' ? 1 : -1, g = new THREE.Group(), toon = (col, e) => new THREE.MeshToonMaterial({ color: col, gradientMap: ramp, side: THREE.DoubleSide, emissive: e || 0 });
    const plate = (pts, d, m) => { const G = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }); G.translate(0, 0, -d / 2); const M = new THREE.Mesh(G, m); g.add(M); return M };
    plate([[-.035, .1], [.04, .1], [.05, .62], [-.02, .86], [-.04, .6]], .024, toon(C.black)); plate([[.02, .1], [.058, .12], [.068, .62], [-.02, .9], [.03, .6]], .014, toon(C.white, 0x555560));
    plate([[-.016, .13], [.004, .13], [.008, .56], [-.012, .64]], .034, new THREE.MeshBasicMaterial({ color: 0xff4038 }));
    plate([[-.07, .07], [.08, .07], [.06, .11], [-.05, .11]], .05, toon(C.steel)); const h = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .2, 7), toon(C.maroon)); h.position.y = -.02; g.add(h);
    const m = new THREE.Matrix4().makeRotationX(Math.PI / 2 * (sd === 'l' ? -1 : 1)).setPosition(s * .725, 1.385, -.035), hb = B['hand_' + sd]; hb.updateWorldMatrix(true, false);
    m.premultiply(hb.matrixWorld.clone().invert()); m.decompose(g.position, g.quaternion, g.scale); hb.add(g);
    const tip = new THREE.Object3D(); tip.position.set(0, .88, 0); const base = new THREE.Object3D(); base.position.set(0, .25, 0); g.add(tip, base); return { g, tip, base } });
  return { root, bones: B, sway, swords, tris, line, mats };
}

// 동작을 좌우로 뒤집은 클립: 한 손 베기를 반대 손으로도 쓰기 위함
export function mirrorClip(root, bones, clip, rest) {
  const M = new THREE.AnimationMixer(root), act = M.clipAction(clip); rest(); root.updateMatrixWorld(true);
  const L = []; bones.pelvis.traverse(b => b.isBone && !b.name.startsWith('scarf') && L.push(b)); const other = n => /_l$/.test(n) ? n.replace(/_l$/, '_r') : n.replace(/_r$/, '_l');
  const bind = {}, Q = b => b.getWorldQuaternion(new THREE.Quaternion()); L.forEach(b => bind[b.name] = Q(b)); const pp = Q(bones.pelvis.parent), inv = bones.pelvis.parent.matrixWorld.clone().invert();
  act.play(); const n = Math.ceil(clip.duration * 30), T = [], out = {}, pos = []; L.forEach(b => out[b.name] = []);
  for (let f = 0; f <= n; f++) { const t = Math.min(clip.duration - 1e-4, f / 30); M.setTime(t); root.updateMatrixWorld(true); T.push(t);
    const w = {}; L.forEach(b => { const d = Q(b).multiply(bind[b.name].clone().invert()), o = other(b.name); if (bind[o]) w[o] = new THREE.Quaternion(d.x, -d.y, -d.z, d.w).multiply(bind[o]) });
    L.forEach(b => { const pq = b === bones.pelvis ? pp : w[b.parent.name], q = (pq.clone().invert()).multiply(w[b.name]); out[b.name].push(q.x, q.y, q.z, q.w) });
    const p = bones.pelvis.getWorldPosition(new THREE.Vector3()); p.x *= -1; p.applyMatrix4(inv); pos.push(p.x, p.y, p.z) }
  M.stopAllAction(); M.uncacheRoot(root); rest();
  return new THREE.AnimationClip(clip.name + '_M', clip.duration, [...L.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', T, out[b.name])), new THREE.VectorKeyframeTrack('pelvis.position', T, pos)]);
}
