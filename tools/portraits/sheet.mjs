// 표정 시트(제미나이 일러스트) → 배경 지우기 → 254×224 도트 얼굴 8장
// 실행: SHARP=<sharp 폴더> node tools/portraits/sheet.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const sharp = createRequire(import.meta.url)(process.env.SHARP || 'sharp');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = path.join(root, 'assets/source/design/spear/expressions.png'), out = path.join(root, 'demo/lancer');
const K = 1728 / 1659, W = 254, H = 224;
// [이름, 머리 가운데 x, 칸 위쪽 y] (1659 폭 기준)
const CELLS = [['base', 298, 53], ['smile', 828, 53], ['angry', 1350, 53], ['surprised', 298, 413], ['closed', 828, 413], ['talk', 1342, 413]];
const faces = [];
for (const [n, cx, y0] of CELLS) {
  const w = Math.round(340 * K), h = Math.round(300 * K);
  const { data: d } = await sharp(src).extract({ left: Math.round((cx - 121) * K), top: Math.round(y0 * K), width: w, height: h }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const N = w * h, bgc = [0, 1, 2].map(c => d[(5 * w + 5) * 4 + c]);
  const near = (i, t) => Math.max(...[0, 1, 2].map(c => Math.abs(d[i * 4 + c] - bgc[c]))) < t;
  const bg = new Uint8Array(N), flood = (seed, t) => { const q = [seed], got = [seed]; bg[seed] = 1; while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !bg[j] && near(j, t)) { bg[j] = 1; q.push(j); got.push(j) } } return got };
  for (let x = 0; x < w; x++) if (!bg[x] && near(x, 16)) flood(x, 16);
  for (let y = 0; y < h; y++) for (const i of [y * w, y * w + w - 1]) if (!bg[i] && near(i, 16)) flood(i, 16);
  // 머리카락 사이에 갇힌 배경: 목 양옆과 포니테일 쪽만 (눈 흰자·옷깃은 건드리지 않음)
  const ok = i => { const x = i % w / w, y = (i / w | 0) / h; return (y > .57 && y < .715) || (x > .59 && y > .32) };
  for (let i = 0; i < N; i++) if (!bg[i] && ok(i) && near(i, 9)) { const g = flood(i, 14); if (g.length < 5 || g.some(j => (j / w | 0) / h > .8 && j % w / w < .58)) g.forEach(j => bg[j] = 0) }
  // 배경과 섞인 밝은 테두리 깎기
  for (let t = 0; t < 2; t++) { const hit = []; for (let i = w; i < N - w; i++) if (!bg[i] && (bg[i - 1] || bg[i + 1] || bg[i - w] || bg[i + w]) && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 105) hit.push(i); hit.forEach(i => bg[i] = 1) }
  // 가장 큰 덩어리만 남김 (놀람 선 같은 만화 기호 제거)
  const lab = new Int32Array(N); let best = 0, bn = 0, k = 0;
  for (let s = 0; s < N; s++) if (!bg[s] && !lab[s]) { k++; let c = 0; const q = [s]; lab[s] = k; while (q.length) { const i = q.pop(), x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !bg[j] && !lab[j]) { lab[j] = k; q.push(j) } } if (c > bn) { bn = c; best = k } }
  for (let i = 0; i < N; i++) if (lab[i] !== best) d[i * 4 + 3] = 0;
  const r = await sharp(d, { raw: { width: w, height: h, channels: 4 } }).resize(W, H, { fit: 'fill', kernel: 'lanczos3' }).sharpen({ sigma: .6 }).raw().toBuffer();
  for (let i = 0; i < W * H; i++) r[i * 4 + 3] = r[i * 4 + 3] > 140 ? 255 : 0;
  faces.push([n, r]);
}
// 눈 깜빡임·입 벌림: 기본 얼굴에 눈 감은 얼굴의 눈, 놀란 얼굴의 입만 옮겨 붙임
const get = n => faces.find(f => f[0] === n)[1];
function patch(to, from, x0, y0, w, h, dx, dy) { const a = Buffer.from(to); for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * W + x) * 4, j = ((y + dy) * W + x + dx) * 4; for (let c = 0; c < 4; c++) a[i + c] = from[j + c] } return a }
let blink = patch(get('base'), get('closed'), 59, 101, 25, 18, 0, 3); blink = patch(blink, get('closed'), 98, 101, 25, 18, 2, 3);
faces.push(['blink', blink], ['open', patch(get('base'), get('surprised'), 80, 125, 22, 17, 0, 1)]);
// 여덟 장이 같은 색을 쓰도록 한꺼번에 색 수를 줄임
const all = await sharp(Buffer.concat(faces.map(f => f[1])), { raw: { width: W, height: H * faces.length, channels: 4 } }).png({ palette: true, colours: 56, dither: 0, effort: 10 }).toBuffer();
for (let i = 0; i < faces.length; i++) await sharp(all).extract({ left: 0, top: i * H, width: W, height: H }).png({ palette: true, colours: 64, dither: 0 }).toFile(path.join(out, faces[i][0] + '.png'));
