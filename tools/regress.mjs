// 회귀 테스트: node tools/regress.mjs [url]   (저장소 루트에서 npx serve -l 3000 . 먼저)
// 헤드리스 Edge에서 #test 훅(__arc)으로 다섯 직업·던전·지역·저장·메모리를 확인하고 PASS/FAIL을 찍는다.
// ONLY=run = 로그라이크 0단계(런 시작·종료·거점·방 왕복·저장)만, ONLY=hunt = 보관 코드(늑대 부위·공격·AI)만.
// 테스트 본문은 tools/regress-page.js (페이지 안에서 실행).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const url = process.argv[2] || 'http://localhost:3000/#test';
const body = readFileSync(new URL('./regress-page.js', import.meta.url), 'utf8');
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const prof = process.env.TEMP + '/regprof' + Date.now();
const port = +(process.env.PORT || 9334); // 다른 세션 브라우저가 9334를 쓰면 PORT=9344 처럼 바꿔서
const ed = spawn(edge, ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1280,760', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {}
  await sleep(200);
}
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errors = [];
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  if (d.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300));
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
await send('Page.navigate', { url });
for (let i = 0; i < 150; i++) { const r = await send('Runtime.evaluate', { expression: "!!window.__arc && !document.getElementById('startBtn').disabled", returnByValue: true }); if (r.result?.result?.value) break; await sleep(200); }
if (process.env.ONLY) await send('Runtime.evaluate', { expression: `window.__regOnly = ${JSON.stringify(process.env.ONLY)}` });
const t0 = Date.now();
const r = await Promise.race([send('Runtime.evaluate', { expression: `(${body})()`, returnByValue: true, awaitPromise: true }), sleep(540000).then(() => null)]);
let fail = 0;
if (!r) {
  console.log('FAIL 테스트가 끝나지 않음 (540초) · 마지막 단계:');
  const p = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__regLog||[])', returnByValue: true });
  for (const l of JSON.parse(p.result?.result?.value || '[]')) console.log('  ' + l);
  fail++;
}
else if (r.result?.exceptionDetails) {
  // 예외로 멈추면 그 전까지 통과·실패한 항목도 보여 준다 (예전엔 예외 한 줄만 나와 어디까지 됐는지 몰랐음)
  const p = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__regLog||[])', returnByValue: true });
  for (const l of JSON.parse(p.result?.result?.value || '[]')) console.log('  ' + l);
  console.log('FAIL 테스트 예외', r.result.exceptionDetails.exception?.description); fail++;
}
else for (const [name, ok, info] of r.result.result.value) { console.log(ok ? 'PASS' : 'FAIL', name, info ?? ''); if (!ok) fail++; }
console.log(`(${Math.round((Date.now() - t0) / 1000)}초)`);
// 로딩 중 경고(소리·텍스처 대체)는 빼고 진짜 오류만
const real = errors.filter(e => !/not loaded|load failed|favicon/i.test(e));
for (const e of real) console.log('ERR', e);
console.log(fail || real.length ? `\n실패 ${fail}건 · 오류 ${real.length}건` : '\n모두 통과');
ws.close(); ed.kill(); process.exit(fail || real.length ? 1 : 0);
