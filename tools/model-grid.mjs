// Front render of the model's texture (design-sheet pixel space, see front-overlay.mjs), zoomed, with a grid every
// 10 design pixels (bold every 50) - for reading landmark positions.  usage: node model-grid.mjs <glb> <front.png> <out.png> x0,y0,x1,y1 [zoom=4]
import { loadGlb, readPng, writePng, rasterTri, sample, figureBox } from './texlab.mjs';
const [gf, rf, outp, crop, zArg] = process.argv.slice(2);
const Z = +(zArg || 4), [x0, y0, x1, y1] = crop.split(',').map(Number), W = (x1 - x0) * Z, H = (y1 - y0) * Z;
const M = loadGlb(gf), tex = readPng(M.colorBytes), ref = readPng(rf), { pos, uv, idx } = M, N = pos.length / 3;
let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
for (let i = 0; i < N; i++) { mnx = Math.min(mnx, pos[i * 3]); mxx = Math.max(mxx, pos[i * 3]); mny = Math.min(mny, pos[i * 3 + 1]); mxy = Math.max(mxy, pos[i * 3 + 1]); }
const box = figureBox(ref), s = (box.y1 - box.y0) / (mxy - mny), cxM = (mnx + mxx) / 2, cxR = (box.x0 + box.x1) / 2;
const toPx = (x, y) => [(cxR + (x - cxM) * s - x0) * Z, (box.y0 + (mxy - y) * s - y0) * Z];
const depth = new Float32Array(W * H).fill(-1e9), out = new Uint8Array(W * H * 4).fill(40);
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]], p = v.map(k => toPx(pos[k * 3], pos[k * 3 + 1]));
  rasterTri(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], W, H, (x, y, w0, w1, w2) => {
    const z = pos[v[0] * 3 + 2] * w0 + pos[v[1] * 3 + 2] * w1 + pos[v[2] * 3 + 2] * w2, k = y * W + x;
    if (z <= depth[k]) return; depth[k] = z;
    const c = sample(tex, uv[v[0] * 2] * w0 + uv[v[1] * 2] * w1 + uv[v[2] * 2] * w2, uv[v[0] * 2 + 1] * w0 + uv[v[1] * 2 + 1] * w1 + uv[v[2] * 2 + 1] * w2);
    out.set([c[0], c[1], c[2], 255], k * 4);
  });
}
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const gx = x0 + x / Z, gy = y0 + y / Z;
  if ((x % Z === 0 && gx % 10 === 0) || (y % Z === 0 && gy % 10 === 0)) out.set(gx % 50 === 0 && x % Z === 0 || gy % 50 === 0 && y % Z === 0 ? [0, 160, 255, 255] : [120, 200, 255, 255], (y * W + x) * 4);
}
writePng(outp, W, H, out);
