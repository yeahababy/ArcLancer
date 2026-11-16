// Texture-only clean-up that needs no design sheet: removes stray gold/yellow/orange specks (the silver-and-navy
// palette has no warm saturated colour except skin, which is far less saturated), fills them from the surrounding
// texels of the same UV island, then pads every island so seams never pick up the background.
// usage: node tex-clean.mjs <model.glb> <out.png>
import { loadGlb, readPng, writePng, rasterTri } from './texlab.mjs';
const [gf, outp] = process.argv.slice(2);
const M = loadGlb(gf), tex = readPng(M.colorBytes), { uv, idx } = M, TW = tex.width, TH = tex.height, T = TW * TH, D = tex.data;
const cover = new Uint8Array(T);
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]];
  rasterTri(uv[v[0] * 2] * TW, uv[v[0] * 2 + 1] * TH, uv[v[1] * 2] * TW, uv[v[1] * 2 + 1] * TH, uv[v[2] * 2] * TW, uv[v[2] * 2 + 1] * TH, TW, TH, (x, y) => { cover[y * TW + x] = 1; });
}
// hue 25..70 degrees (orange to yellow), clearly saturated: gold specks. Skin sits near hue 15-25 with low saturation.
const bad = new Uint8Array(T); let n = 0;
for (let k = 0; k < T; k++) {
  if (!cover[k]) continue;
  const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = (mx - mn) / (mx || 1);
  if (mx !== r || s < 0.13 || mx < 90) continue;
  const h = 60 * ((g - b) / (mx - mn || 1)); // red is max
  // strong gold anywhere from hue 25; faint beige only from hue 30 (skin highlights reach about 25)
  if ((s >= 0.35 && h >= 25 && h <= 70) || (h >= 30 && h <= 70)) { bad[k] = 1; n++; }
}
// grow by 3 texels to take the anti-aliased rim
for (let p = 0; p < 3; p++) { const add = []; for (let k = TW; k < T - TW; k++) if (!bad[k] && cover[k] && (bad[k - 1] || bad[k + 1] || bad[k - TW] || bad[k + TW])) add.push(k); for (const k of add) { bad[k] = 1; n++; } }
console.log('gold texels', n);
for (let it = 0; it < 400; it++) {
  const done = [];
  for (let k = TW + 1; k < T - TW - 1; k++) {
    if (!bad[k]) continue;
    let r = 0, g = 0, b = 0, c = 0;
    for (const o of [-1, 1, -TW, TW, -TW - 1, -TW + 1, TW - 1, TW + 1]) { const q = k + o; if (!bad[q] && cover[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; c++; } }
    if (c >= 2) done.push([k, r / c, g / c, b / c]);
  }
  if (!done.length) break;
  for (const [k, r, g, b] of done) { D[k * 4] = r; D[k * 4 + 1] = g; D[k * 4 + 2] = b; bad[k] = 0; }
}
const filled = Uint8Array.from(cover);
for (let p = 0; p < 12; p++) {
  const add = [];
  for (let k = TW + 1; k < T - TW - 1; k++) {
    if (filled[k]) continue; let r = 0, g = 0, b = 0, c = 0;
    for (const o of [-1, 1, -TW, TW]) { const q = k + o; if (filled[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; c++; } }
    if (c) add.push([k, r / c, g / c, b / c]);
  }
  for (const [k, r, g, b] of add) { D[k * 4] = r; D[k * 4 + 1] = g; D[k * 4 + 2] = b; D[k * 4 + 3] = 255; filled[k] = 1; }
}
writePng(outp, TW, TH, D); console.log('wrote', outp);
