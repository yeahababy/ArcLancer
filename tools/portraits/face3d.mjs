// 3D 얼굴에 입힐 그림: 상반신 일러스트에서 눈·코·입만 떼어 머리카락 없는 살색 바탕에 얹음
// usage: node tools/portraits/face3d.mjs   (playwright 필요, PW=모듈 경로, CHROME=크롬 경로)  ->  demo/dual/face.png
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = await import(process.env.PW || 'playwright');
const root = new URL('../../', import.meta.url);
const src = 'data:image/png;base64,' + readFileSync(new URL('assets/source/design/' + (process.argv[2] || 'dual/bust.png'), root)).toString('base64');
const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage();
const out = await p.evaluate(async ([src, big]) => {
  const im = new Image(); im.src = src; await im.decode();
  const mk = () => Object.assign(document.createElement('canvas'), { width: 512, height: 600 });
  const c = mk(), g = c.getContext('2d'), OX = 606, OY = 481; // 원본에서 잘라낸 위치
  g.fillStyle = '#fee9da'; g.fillRect(0, 0, 512, 600);
  const q = (pts, blur, s) => { const m = mk(), k = m.getContext('2d'); k.filter = `blur(${blur}px)`; k.beginPath(); pts.forEach(([x, y]) => k.lineTo(x + 600 - OX, y + 660 - OY)); k.fill(); k.filter = 'none'; k.globalCompositeOperation = 'source-in'; k.drawImage(im, -OX, -OY); if (s) { const [x, y] = s; g.save(); g.translate(x, y); g.scale(big, big); g.translate(-x, -y); g.drawImage(m, 0, 0); g.restore() } else g.drawImage(m, 0, 0) };
  const eye = [[42, 103], [60, 98], [88, 78], [130, 76], [170, 82], [204, 108], [204, 128], [194, 160], [176, 171], [108, 170], [92, 150], [82, 120], [72, 109]];
  // 볼 홍조
  for (const x of [112, 400]) { const r = g.createRadialGradient(x, 395, 4, x, 395, 52); r.addColorStop(0, '#f7b3a455'); r.addColorStop(1, '#f7b3a400'); g.fillStyle = r; g.fillRect(x - 60, 335, 120, 120) }
  q(eye, 1.2, [146, 320]); q(eye.map(([x, y]) => [525 - x, y]), 1.2, [367, 320]);
  q([[244, 178], [280, 178], [280, 232], [244, 232]], 3); q([[222, 274], [304, 274], [304, 296], [222, 296]], 3);
  // 쌍꺼풀과 눈썹은 머리카락에 가려져 있어 새로 그림
  g.lineCap = 'round';
  for (const s of [1, -1]) { const X = x => 256 + s * (x - 256);
    g.strokeStyle = '#8f5a52'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(98), 244); g.quadraticCurveTo(X(140), 232, X(184), 250); g.stroke();
    g.fillStyle = '#2b2a3c'; g.beginPath(); g.moveTo(X(66), 208); g.quadraticCurveTo(X(120), 188, X(196), 219); g.quadraticCurveTo(X(120), 198, X(66), 208); g.fill() }
  return c.toDataURL();
}, [src, +(process.argv[4] || 1.35)]);
writeFileSync(new URL((process.argv[3] || 'demo/dual/face.png'), root), Buffer.from(out.split(',')[1], 'base64')); await b.close();
