// Cleans a VARCO colour texture using its front design sheet as the reference.
//  1. red smears: the crimson streak exists only where the design shows it. Model texels that are red but whose
//     front projection lands away from red in the design are smears (the streak bled onto collar, jacket, cheek):
//     they are filled from the surrounding non-red texels of the same UV island.
//  2. (optional) face: texels on the front of the face take the colour of a high-res face portrait, aligned by
//     landmarks (see face.json). Skin pixels are taken even at grazing angles (flat colour stretches cleanly),
//     hair/eye pixels only where the surface faces the viewer.
// usage: node fix-texture.mjs <model.glb> <front.png> <out.png> [face.json]
import { readFileSync } from 'node:fs';
import { loadGlb, readPng, writePng, rasterTri, figureBox, sample } from './texlab.mjs';
const [gf, rf, outp, faceArg] = process.argv.slice(2);
const M = loadGlb(gf), tex = readPng(M.colorBytes), ref = readPng(rf);
const { pos, nrm, uv, idx } = M, N = pos.length / 3, TW = tex.width, TH = tex.height;
// ---- design-sheet camera (same fit as front-overlay.mjs) ----
let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
for (let i = 0; i < N; i++) { mnx = Math.min(mnx, pos[i * 3]); mxx = Math.max(mxx, pos[i * 3]); mny = Math.min(mny, pos[i * 3 + 1]); mxy = Math.max(mxy, pos[i * 3 + 1]); }
const box = figureBox(ref), s = (box.y1 - box.y0) / (mxy - mny), cxM = (mnx + mxx) / 2, cxR = (box.x0 + box.x1) / 2;
const toRef = (x, y) => [cxR + (x - cxM) * s, box.y0 + (mxy - y) * s];
// ---- front depth (design pixel grid, 2x for precision) ----
const DS = 2, DW = ref.width * DS, DH = ref.height * DS, depth = new Float32Array(DW * DH).fill(-1e9);
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]], p = v.map(k => toRef(pos[k * 3], pos[k * 3 + 1]).map(c => c * DS));
  rasterTri(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], DW, DH, (x, y, w0, w1, w2) => {
    const z = pos[v[0] * 3 + 2] * w0 + pos[v[1] * 3 + 2] * w1 + pos[v[2] * 3 + 2] * w2, k = y * DW + x;
    if (z > depth[k]) depth[k] = z;
  });
}
// ---- UV raster: every covered texel gets its bind-pose position and normal ----
const T = TW * TH, P = new Float32Array(T * 3), NZ = new Float32Array(T), cover = new Uint8Array(T);
for (let t = 0; t < idx.length; t += 3) {
  const v = [idx[t], idx[t + 1], idx[t + 2]];
  rasterTri(uv[v[0] * 2] * TW, uv[v[0] * 2 + 1] * TH, uv[v[1] * 2] * TW, uv[v[1] * 2 + 1] * TH, uv[v[2] * 2] * TW, uv[v[2] * 2 + 1] * TH, TW, TH, (x, y, w0, w1, w2) => {
    const k = y * TW + x, w = [w0, w1, w2]; cover[k] = 1;
    for (let c = 0; c < 3; c++) P[k * 3 + c] = pos[v[0] * 3 + c] * w0 + pos[v[1] * 3 + c] * w1 + pos[v[2] * 3 + c] * w2;
    let nz = 0, nl = 0; for (let c = 0; c < 3; c++) { const n = nrm[v[0] * 3 + c] * w0 + nrm[v[1] * 3 + c] * w1 + nrm[v[2] * 3 + c] * w2; nl += n * n; if (c === 2) nz = n; }
    NZ[k] = nz / Math.sqrt(nl || 1);
  });
}
const visible = k => { const [x, y] = toRef(P[k * 3], P[k * 3 + 1]); const xi = Math.round(x * DS), yi = Math.round(y * DS); if (xi < 0 || yi < 0 || xi >= DW || yi >= DH) return false; return P[k * 3 + 2] > depth[yi * DW + xi] - 0.006; };
const D = tex.data, isRed = (r, g, b) => r > 90 && r > g * 1.8 && r > b * 1.6 && (r - Math.min(g, b)) / (r + 1) > 0.45;
// ---- 1. red smears ----
// design red mask, grown a few pixels (the 3D streak is slightly wider than the drawing)
const RW = ref.width, RH = ref.height, red = new Uint8Array(RW * RH);
for (let i = 0; i < RW * RH; i++) if (isRed(ref.data[i * 4], ref.data[i * 4 + 1], ref.data[i * 4 + 2])) red[i] = 1;
const grow = (m, r) => { const o = new Uint8Array(m.length); for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) if (m[y * RW + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < RW && yy < RH) o[yy * RW + xx] = 1; } return o; };
const redNear = grow(red, 5);
let redLow = 0; for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) if (red[y * RW + x]) redLow = Math.max(redLow, y);
const bad = new Uint8Array(T); let nBad = 0;
for (let k = 0; k < T; k++) {
  if (!cover[k] || !isRed(D[k * 4], D[k * 4 + 1], D[k * 4 + 2])) continue;
  const [x, y] = toRef(P[k * 3], P[k * 3 + 1]), xi = Math.round(x), yi = Math.round(y);
  const inside = xi >= 0 && yi >= 0 && xi < RW && yi < RH && redNear[yi * RW + xi] && yi <= redLow + 6;
  // the streak lies on the hair's front and sides; anything red below the design streak's end or off its column is a smear
  if (!inside) { bad[k] = 1; nBad++; }
}
// grow the smear mask by 2 texels (anti-aliased pink fringes) inside covered area
for (let pass = 0; pass < 2; pass++) {
  const add = [];
  for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
    const k = y * TW + x; if (bad[k] || !cover[k]) continue;
    if (bad[k - 1] || bad[k + 1] || bad[k - TW] || bad[k + TW]) { const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2]; if (r > g + 12 && r > b + 8) add.push(k); }
  }
  for (const k of add) { bad[k] = 1; nBad++; }
}
console.log('red smear texels', nBad);
// fill: repeatedly average known covered neighbours (UV islands keep their own material colour)
function inpaint(mask) {
  let left = 0; for (let k = 0; k < T; k++) if (mask[k]) left++;
  for (let it = 0; left && it < 400; it++) {
    const done = [];
    for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
      const k = y * TW + x; if (!mask[k]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const o of [-1, 1, -TW, TW, -TW - 1, -TW + 1, TW - 1, TW + 1]) { const q = k + o; if (!mask[q] && cover[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; n++; } }
      if (n >= 2) done.push([k, r / n, g / n, b / n]);
    }
    if (!done.length) break;
    for (const [k, r, g, b] of done) { D[k * 4] = r; D[k * 4 + 1] = g; D[k * 4 + 2] = b; mask[k] = 0; left--; }
  }
  return left;
}
console.log('unfilled', inpaint(bad));
// ---- 1b. pink wash on the hair: the streak's red also tinted the silver hair around it at low strength.
// Above the mouth line, outside the design's streak, a pale pinkish texel is hair: take its colour out.
const mouthY = faceArg ? JSON.parse(readFileSync(faceArg, 'utf8')).sheet[3][1] : 0;
let nPink = 0;
if (mouthY) for (let k = 0; k < T; k++) {
  if (!cover[k]) continue;
  const [x, y] = toRef(P[k * 3], P[k * 3 + 1]), xi = Math.round(x), yi = Math.round(y);
  if (yi > mouthY || (xi >= 0 && yi >= 0 && xi < RW && yi < RH && redNear[yi * RW + xi])) continue;
  const r = D[k * 4], g = D[k * 4 + 1], b = D[k * 4 + 2], L = (r + g + b) / 3;
  if (L < 110 || r - g < 10 || r - b < 8) continue;
  // fade the tint out (strongest pinks fully), keeping lightness; silver hair is slightly cool
  const f = Math.min(1, (r - Math.min(g, b)) / 40);
  D[k * 4] = r + (L - 2 - r) * f; D[k * 4 + 1] = g + (L - g) * f; D[k * 4 + 2] = b + (L + 4 - b) * f; nPink++;
}
console.log('pink hair texels', nPink);
// ---- 2. face from a high-res portrait ----
if (faceArg) {
  const F = JSON.parse(readFileSync(faceArg, 'utf8')), face = readPng(F.image);
  // affine from design-sheet pixels to portrait pixels, solved from landmark pairs (least squares)
  const solve = (src, dst) => { // dst = A * [x y 1]
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    src.forEach(([x, y], i) => { const r = [x, y, 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += r[a] * r[b]; bx[a] += r[a] * dst[i][0]; by[a] += r[a] * dst[i][1]; } });
    const inv = m => { const [a, b, c] = m[0], [d, e, f] = m[1], [g, h, i] = m[2], det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); return [[(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det], [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det], [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]]; };
    const Ai = inv(A), mul = v => Ai.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    return [mul(bx), mul(by)];
  };
  const [ax, ay] = solve(F.sheet, F.portrait);
  const fx = (x, y) => [ax[0] * x + ax[1] * y + ax[2], ay[0] * x + ay[1] * y + ay[2]];
  const [cx, cy, rx, ry] = F.region; // face ellipse in design pixels: centre, radii
  let n = 0;
  for (let k = 0; k < T; k++) {
    if (!cover[k] || NZ[k] < 0.05 || !visible(k)) continue;
    const [x, y] = toRef(P[k * 3], P[k * 3 + 1]);
    const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (e > 1) continue;
    const [u, v] = fx(x, y); if (u < 0 || v < 0 || u >= face.width || v >= face.height) continue;
    const c = sample(face, u / face.width, v / face.height);
    const L = (c[0] + c[1] + c[2]) / 3, skin = c[0] > c[2] + 12 && c[0] > 150 && L > 140;
    // skin stretches cleanly at any angle; detail (eyes, lines, hair) only where the surface faces us
    const facing = Math.min(1, Math.max(0, (NZ[k] - 0.35) / 0.3));
    const w = Math.min(1, Math.max(0, (1 - e) / 0.15)) * (skin ? 1 : facing);
    if (w <= 0) continue;
    for (let ch = 0; ch < 3; ch++) D[k * 4 + ch] = D[k * 4 + ch] * (1 - w) + c[ch] * w;
    n++;
  }
  console.log('face texels', n);
}
// ---- 3. padding: grow every UV island 12 texels into the empty space with its own edge colour, so filtering and
// mipmaps never pull the black background into the seams (dark specks along hair and cloth edges)
{
  const filled = Uint8Array.from(cover);
  for (let pass = 0; pass < 12; pass++) {
    const add = [];
    for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
      const k = y * TW + x; if (filled[k]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const o of [-1, 1, -TW, TW, -TW - 1, -TW + 1, TW - 1, TW + 1]) { const q = k + o; if (filled[q]) { r += D[q * 4]; g += D[q * 4 + 1]; b += D[q * 4 + 2]; n++; } }
      if (n) add.push([k, r / n, g / n, b / n]);
    }
    for (const [k, r, g, b] of add) { D[k * 4] = r; D[k * 4 + 1] = g; D[k * 4 + 2] = b; D[k * 4 + 3] = 255; filled[k] = 1; }
  }
}
writePng(outp, TW, TH, D);
console.log('wrote', outp);
