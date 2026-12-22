// tools/regress.mjs가 페이지 안에서 실행하는 회귀 테스트 본문. [이름, 통과?, 정보] 목록을 돌려준다.
async () => {
  const A = window.__arc, out = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, cond, info) => out.push([name, !!cond, info]);
  const fwdOf = f => ({ x: Math.sin(f), z: Math.cos(f) });
  const startRun = async () => {
    A.toTitle(); await wait(50);
    A.start();
    for (let i = 0; i < 200 && !document.getElementById('overlay').hidden; i++) await wait(50);
    A.tick(5);
  };
  const ahead = (d) => { const f = fwdOf(A.P.facing); return [A.P.pos.x + f.x * d, A.P.pos.z + f.z * d]; };

  // 1 · 다섯 직업: 몸 불러오기 · 연타가 실제로 닿음 · 구르기 무적 · Q/E/R
  for (const id of ['spear', 'dual', 'chain', 'crusher', 'cutter']) {
    A.pickClass(id); await A.loadClassBody(id); A.pickClass(id);
    ok(`직업 ${id} 몸`, A.CLASS_READY[id]);
    await startRun();
    A.P.hp = A.P.maxHp = 1e6;
    const [x, z] = ahead(1.4);
    const e = A.spawnEnemy('brute', x, z); A.tick(70);
    const hp0 = e.hp, combo0 = A.hitCombo;
    for (let i = 0; i < 40 && !e.dead; i++) {
      const [ex, ez] = ahead(1.3); e.pos.set(ex, 0, ez); e.prev.copy(e.pos);
      A.act('light'); A.tick(8);
    }
    ok(`직업 ${id} 연타 적중`, e.hp < hp0 || e.dead, `hp ${hp0}→${Math.round(e.hp)}`);
    A.tick(60);
    A.act('dash'); A.tick(1);
    ok(`직업 ${id} 구르기 무적`, A.P.state === 'dash' && A.P.inv > 0, `state ${A.P.state} inv ${A.P.inv.toFixed(2)}`);
    A.tick(40);
    for (const s of [0, 1, 2]) { A.skillDown(s); A.tick(40); A.skillUp(s); A.tick(90); }
    ok(`직업 ${id} 스킬 Q/E/R 실행`, A.P.state !== 'dead');
  }

  // 2 · 성채 토벌(던전): 방 6개 · 보스 방 · 방 정리
  await startRun();
  const R = A.RUN;
  ok('던전 방 생성', R && R.list.length >= 6, R && R.list.length);
  ok('던전 보스 방', R && R.list.some(r => r.boss || r.kind === 'boss' || r.type === 'boss'));
  const room2 = R.list[1];
  A.enterRoom(room2.key, null); A.tick(240);
  ok('던전 중간 보스 등장', A.enemies.length > 0, A.enemies.length);
  A.P.hp = A.P.maxHp = 1e6;
  // 중간 보스는 2페이즈: 문턱에서 한 번 멈추므로 몇 번 나눠 때림
  for (let k = 0; k < 6; k++) { for (const en of [...A.enemies]) if (!en.dead) A.damageEnemy(en, 1e7, new A.THREE.Vector3(0, 0, 1), 1); A.tick(150); }
  A.tick(200);
  ok('던전 방 정리', A.raid.clear, `clear ${A.raid.clear}`);
  ok('증강 카드 숨김(헌팅 리워크 중)', !A.cardOpen);

  // 3 · 지역 4종
  for (const rid of ['keep', 'snow', 'canyon', 'coast']) {
    A.pickRegion(rid); await startRun(); A.tick(30);
    ok(`지역 ${rid}`, A.RUN && A.RUN.region === rid);
  }

  // 4 · 플레이어 피격
  await startRun(); A.P.inv = 0; const h0 = A.P.hp;
  A.hurtPlayer(10, new A.THREE.Vector3(1, 0, 0));
  ok('플레이어 피격', A.P.hp < h0, `${h0}→${A.P.hp}`);

  // 5 · 저장 v1
  let save = null; try { save = JSON.parse(localStorage.getItem('arcLancerSave')); } catch (e) {}
  ok('저장 v1', save && save.v >= 1, save ? `v${save.v}` : '없음');

  // 6 · 메모리: 적 10마리를 만들고 없앤 뒤 지오메트리·텍스처 수가 늘지 않는지
  if (A.gpuMem) {
    await startRun(); A.tick(30);
    const m0 = { ...A.gpuMem };
    for (let i = 0; i < 10; i++) { const [x, z] = ahead(3); const e = A.spawnEnemy(i % 2 ? 'brute' : 'sword', x, z); A.tick(60); A.damageEnemy(e, 1e7, new A.THREE.Vector3(0, 0, 1), 1); A.tick(60); }
    A.tick(300);
    const m1 = A.gpuMem;
    ok('메모리(적 10마리 뒤)', m1.geometries - m0.geometries <= 4 && m1.textures - m0.textures <= 2, `geo ${m0.geometries}→${m1.geometries} tex ${m0.textures}→${m1.textures}`);
  } else ok('메모리 훅', false, '__arc.gpuMem 없음');

  A.toTitle();
  return out;
}
