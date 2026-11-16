// Renders the model's texture seen from the front (orthographic, matched to the design sheet by the figure's
// bounding box) and writes it next to / blended over the design, to check the two line up.
// usage: node front-overlay.mjs <model.glb> <front.png> <out-prefix> [crop x0,y0,x1,y1 in design pixels]
import { loadGlb, readPng, writePng, rasterTri, sample, figureBox } from './texlab.mjs';
const [gf, rf, outp, cropArg] = process.argv.slice(2);
const M = loadGlb(gf), tex = readPng(M.colorBytes), ref = readPng(rf);
const { pos, uv, idx } = M, N = pos.length / 3;
let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
for (let i = 0; i < N; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); }
const box = figureBox(ref);
const s = (box.y1 - box.y0) / (mxy - mny), cxM = (mnx + mxx) / 2, cxR = (box.x0 + box.x1) / 2;
const toPx = (x, y) => [cxR + (x - cxM) * s, box.y0 + (mxy - y) * s];
console.log('mesh', { mnx, mxx, mny, mxy, mnz, mxz }, 'design box', box, 'scale', s.toFixed(1), 'px/unit');
const W = ref.width, H = ref.height, depth = new Float32Array(W * H).fill(-1e9), out = new Uint8Array(W * H * 4);
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  const [ax, ay] = toPx(pos[a * 3], pos[a * 3 + 1]), [bx, by] = toPx(pos[b * 3], pos[b * 3 + 1]), [cx, cy] = toPx(pos[c * 3], pos[c * 3 + 1]);
  rasterTri(ax, ay, bx, by, cx, cy, W, H, (x, y, w0, w1, w2) => {
    const z = pos[a * 3 + 2] * w0 + pos[b * 3 + 2] * w1 + pos[c * 3 + 2] * w2, k = y * W + x;
    if (z <= depth[k]) return; depth[k] = z;
    const u = uv[a * 2] * w0 + uv[b * 2] * w1 + uv[c * 2] * w2, v = uv[a * 2 + 1] * w0 + uv[b * 2 + 1] * w1 + uv[c * 2 + 1] * w2;
    const col = sample(tex, u, v); out[k * 4] = col[0]; out[k * 4 + 1] = col[1]; out[k * 4 + 2] = col[2]; out[k * 4 + 3] = 255;
  });
}
const [x0, y0, x1, y1] = cropArg ? cropArg.split(',').map(Number) : [0, 0, W, H];
const cw = x1 - x0, chh = y1 - y0, side = new Uint8Array(cw * 3 * chh * 4);
for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
  const k = ((y + y0) * W + x + x0) * 4, r = [ref.data[k], ref.data[k + 1], ref.data[k + 2]], m = out[k + 3] ? [out[k], out[k + 1], out[k + 2]] : [40, 40, 48];
  for (let p = 0; p < 3; p++) {
    const col = p === 0 ? r : p === 1 ? m : r.map((v, c) => (v + m[c]) / 2), o = (y * cw * 3 + p * cw + x) * 4;
    side[o] = col[0]; side[o + 1] = col[1]; side[o + 2] = col[2]; side[o + 3] = 255;
  }
}
writePng(outp + '.png', cw * 3, chh, side);
console.log('wrote', outp + '.png');
