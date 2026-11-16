// Scores painted candidates against shape renders: IoU of the figure masks (pixels off the flat background),
// plus the IoU of their edges (outline agreement). usage: node match-silhouette.mjs <shapeDir> <candidateDir>
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { readPng } from './texlab.mjs';
const [sd, cd] = process.argv.slice(2);
const mask = img => { const bg = [0, 1, 2].map(c => img.data[c]), m = new Uint8Array(img.width * img.height);
  for (let i = 0; i < m.length; i++) { const d = Math.abs(img.data[i * 4] - bg[0]) + Math.abs(img.data[i * 4 + 1] - bg[1]) + Math.abs(img.data[i * 4 + 2] - bg[2]); m[i] = d > 30 ? 1 : 0; } return m; };
const edge = (m, W) => { const e = new Uint8Array(m.length); for (let i = W; i < m.length - W; i++) if (m[i] && (!m[i - 1] || !m[i + 1] || !m[i - W] || !m[i + W])) e[i] = 1; return e; };
const grow = (e, W, r) => { const o = new Uint8Array(e.length); for (let i = 0; i < e.length; i++) if (e[i]) { const x = i % W, y = (i / W) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const j = (y + dy) * W + x + dx; if (j >= 0 && j < o.length) o[j] = 1; } } return o; };
const shapes = readdirSync(sd).filter(f => f.endsWith('.png')).map(f => { const im = readPng(path.join(sd, f)), m = mask(im); return { f, m, W: im.width, e: edge(m, im.width) }; });
for (const s of shapes) s.eg = grow(s.e, s.W, 3);
for (const f of readdirSync(cd).filter(f => f.endsWith('.png')).sort()) {
  const im = readPng(path.join(cd, f)); if (im.width !== shapes[0].W) { console.log(f, 'size', im.width, im.height); continue; }
  const m = mask(im), e = edge(m, im.width), row = [];
  for (const s of shapes) {
    let i = 0, u = 0, eh = 0, et = 0; for (let k = 0; k < m.length; k++) { if (m[k] && s.m[k]) i++; if (m[k] || s.m[k]) u++; if (e[k]) { et++; if (s.eg[k]) eh++; } }
    row.push([s.f.replace(/shape_\d_|\.png/g, ''), (i / u).toFixed(3), (eh / et).toFixed(3)]);
  }
  row.sort((a, b) => b[1] - a[1]);
  console.log(f.slice(0, 60).padEnd(60), row[0].join(' iou='), ' edge=', row[0][2], ' | next', row[1][0], row[1][1]);
}
