// Shared helpers for fixing a VARCO texture against its 2D design sheet: GLB reading, PNG I/O, a small software
// rasterizer (screen space and UV space), and the front orthographic camera that matches the design's front view.
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
export function loadGlb(file) {
  const buf = readFileSync(file);
  const jl = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  const bl = buf.readUInt32LE(20 + jl), bin = buf.subarray(28 + jl, 28 + jl + bl);
  const read = ai => {
    const a = j.accessors[ai], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type];
    const off = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new T(bin.buffer.slice(off, off + a.count * n * T.BYTES_PER_ELEMENT));
  };
  const prim = j.meshes[0].primitives[0], mat = j.materials[prim.material || 0];
  const img = i => { const bv = j.bufferViews[j.images[i].bufferView]; return bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength); };
  const colorImg = j.textures[mat.pbrMetallicRoughness.baseColorTexture.index].source;
  return { j, bin, pos: read(prim.attributes.POSITION), nrm: read(prim.attributes.NORMAL), uv: read(prim.attributes.TEXCOORD_0),
    idx: Uint32Array.from(read(prim.indices)), colorImg, colorBytes: img(colorImg) };
}
export const readPng = f => PNG.sync.read(typeof f === 'string' ? readFileSync(f) : f);
export function writePng(file, w, h, rgba) { const p = new PNG({ width: w, height: h }); p.data = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength); writeFileSync(file, PNG.sync.write(p)); }
// fills a triangle given in pixel coordinates; fn(x, y, w0, w1, w2) with barycentric weights
export function rasterTri(ax, ay, bx, by, cx, cy, W, H, fn) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
  const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-12) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d, w0 = 1 - w1 - w2;
    if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
    fn(x, y, w0, w1, w2);
  }
}
export function sample(img, u, v) { // bilinear, u,v in [0,1], v down
  const x = Math.min(img.width - 1.001, Math.max(0, u * img.width - 0.5)), y = Math.min(img.height - 1.001, Math.max(0, v * img.height - 0.5));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const g = (xx, yy) => img.data[(yy * img.width + xx) * 4 + c];
    o[c] = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  }
  return o;
}
// bounding box of the figure on a flat background (colour taken from the corners)
export function figureBox(img, tol = 22) {
  const bg = [0, 1, 2].map(c => img.data[c]);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const o = (y * img.width + x) * 4;
    if (Math.abs(img.data[o] - bg[0]) + Math.abs(img.data[o + 1] - bg[1]) + Math.abs(img.data[o + 2] - bg[2]) > tol) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1 };
}
