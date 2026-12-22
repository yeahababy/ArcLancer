// usage: node cdp.mjs <url> <script-file>  ??runs steps in a headless Edge page via CDP; on a hang, pauses and prints the stack
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const [url, stepsFile] = process.argv.slice(2);
const steps = JSON.parse(readFileSync(stepsFile, 'utf8').replace(/^﻿/, ''));
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const prof = process.env.TEMP + '/cdpprof' + Date.now();
const ed = spawn(edge, ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--remote-debugging-port=9333', '--user-data-dir=' + prof, '--window-size=' + (process.env.WIN || '1280,760'), ...(process.env.EDGE_ARGS ? process.env.EDGE_ARGS.split(' ') : []), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++) {
  try { const l = await (await fetch('http://127.0.0.1:9333/json')).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {}
  await sleep(200);
}
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; let pausedStack = null;
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  if (d.method === 'Debugger.paused') pausedStack = d.params.callFrames.slice(0, 12).map(f => `${f.functionName || '(anon)'} @${f.location.lineNumber + 1}:${f.location.columnNumber}`);
  if (d.method === 'Runtime.exceptionThrown') console.log('EXC', JSON.stringify(d.params.exceptionDetails).slice(0, 400));
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Debugger.enable');
await send('Page.navigate', { url });
// wait for the game to load
for (let i = 0; i < 150; i++) { const r = await send('Runtime.evaluate', { expression: "!!window.__arc && !document.getElementById('startBtn').disabled", returnByValue: true }); if (r.result?.result?.value) break; await sleep(200); }
for (const s of steps) {
  if (s.startsWith('SHOT:')) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    (await import('node:fs')).writeFileSync(s.slice(5), Buffer.from(r.result.data, 'base64'));
    console.log('shot', s.slice(5)); continue;
  }
  // PROFILE:<ms> — sample the page's CPU for ms and print the heaviest functions (self time)
  if (s.startsWith('PROFILE:')) {
    await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 }); await send('Profiler.start');
    await sleep(+s.slice(8)); const { result: { profile: pr } } = await send('Profiler.stop');
    const self = {}, dt = pr.timeDeltas, byId = new Map(pr.nodes.map(n => [n.id, n]));
    pr.samples.forEach((id, i) => { const f = byId.get(id).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self[k] = (self[k] || 0) + (dt[i] || 0); });
    console.log('profile (self ms):'); Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(`  ${(v / 1000).toFixed(0).padStart(6)}  ${k}`));
    continue;
  }
  const p = send('Runtime.evaluate', { expression: s, returnByValue: true, awaitPromise: true });
  const r = await Promise.race([p, sleep(+process.env.STEP_MS || 150000).then(() => null)]);
  if (!r) {
    await send('Debugger.pause'); await sleep(500);
    console.log('HANG in step:', s); console.log((pausedStack || ['(no stack)']).join('\n'));
    break;
  }
  console.log('>', s.slice(0, 60), '=>', String(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description)).slice(0, +process.env.OUT_LEN || 1500));
}
ws.close(); ed.kill(); process.exit(0);



