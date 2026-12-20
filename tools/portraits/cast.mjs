// 표정 시트 5장(reference/art/<직업>/expressions.jpg, 3칸×6줄) → 도트 초상화 모음 demo/cast/<직업>.png (한 칸 344×212, 순서는 시트 그대로)
// 흰 옷깃과 배경색이 거의 같아서 배경은 지우지 않고 밝은 액자 그림으로 씀
// 실행: SHARP=<sharp 폴더> node tools/portraits/cast.mjs [직업]   (또는 tools 에서 npm i sharp)
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import { mkdirSync } from 'fs';
const sharp = createRequire(import.meta.url)(process.env.SHARP || 'sharp');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'demo/cast'); mkdirSync(out, { recursive: true });
const K = 1728 / 1659, W = 344, H = 212, pad = 5;
// 칸 안쪽 왼쪽 x 세 개, 폭, 위쪽 y 여섯 개, 높이 (1659 폭 기준)
const SHEET = {
  spear: [[51, 581, 1111], 497, [51, 410, 771, 1131, 1491, 1851], 303], dual: [[64, 582, 1100], 495, [66, 423, 780, 1137, 1494, 1852], 306],
  chain: [[54, 581, 1107], 498, [54, 414, 773, 1134, 1493, 1853], 306], crusher: [[36, 573, 1112], 511, [45, 408, 769, 1131, 1492, 1854], 307], cutter: [[70, 588, 1106], 483, [55, 414, 773, 1133, 1492, 1851], 304] };
// 직업 이름을 주면 그 직업만 다시 만듦: node cast.mjs spear
for (const [id, [xs, cw, ys, ch]] of Object.entries(SHEET)) { if (process.argv[2] && id !== process.argv[2]) continue;
  const src = path.join(root, 'reference/art', id, 'expressions.jpg'), tiles = [];
  for (let n = 0; n < 18; n++) tiles.push({ left: n % 3 * W, top: (n / 3 | 0) * H, input: await sharp(src).extract({ left: Math.round((xs[n % 3] + pad) * K), top: Math.round((ys[n / 3 | 0] + pad) * K), width: Math.round((cw - pad * 2) * K), height: Math.round((ch - pad * 2) * K) }).resize(W, H, { fit: 'fill', kernel: 'lanczos3' }).sharpen({ sigma: .6 }).png().toBuffer() });
  await sharp({ create: { width: W * 3, height: H * 6, channels: 3, background: '#ededed' } }).composite(tiles).png({ palette: true, colours: 96, dither: 0, effort: 10 }).toFile(path.join(out, id + '.png'));
}
