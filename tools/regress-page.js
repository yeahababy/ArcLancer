// tools/regress.mjs가 페이지 안에서 실행하는 회귀 테스트 본문. [이름, 통과?, 정보] 목록을 돌려준다.
async () => {
  const A = window.__arc, out = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const T0 = performance.now(); window.__regLog = [];
  const ok = (name, cond, info) => { out.push([name, !!cond, info]); window.__regLog.push(`${((performance.now() - T0) / 1000).toFixed(0)}s ${name}`); };
  const fwdOf = f => ({ x: Math.sin(f), z: Math.cos(f) });
  const startRun = async () => {
    A.toTitle(); await wait(50);
    A.start();
    for (let i = 0; i < 200 && !document.getElementById('overlay').hidden; i++) await wait(50);
    A.tick(5);
  };
  const ahead = (d) => { const f = fwdOf(A.P.facing); return [A.P.pos.x + f.x * d, A.P.pos.z + f.z * d]; };

  // ONLY=hunt 로 돌리면 사냥 부분만 (개발 중 빠른 확인용)
  const only = window.__regOnly;
  if (!only) {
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
  } // !only

  // 7 · 첫 사냥(철갑 늑대): 사용자 완성도 기준 8개
  if (A.GAME) {
    const V = (x, z) => new A.THREE.Vector3(x, 0, z);
    const AT = await import('/game/monster/attacks.js'), LK = await import('/game/systems/lockon.js'), HU = await import('/game/hunt.js');
    A.pickClass('crusher'); await A.loadClassBody('crusher'); A.pickClass('crusher');
    await A.GAME.G.startHunt('wolf_arena'); A.tick(60);
    let m = A.enemies.find(e => e.kind === 'monster');
    ok('사냥 시작 · 늑대 등장', m && m.ms === 'idle', m && m.ms);
    // 1 인식: 멀리서 가만히 있으면 모르고, 가까이 가면 알아챔
    A.P.hp = A.P.maxHp = 1e6; A.tick(120);
    const farOk = !m.aware;
    A.P.pos.set(m.pos.x + 3, 0, m.pos.z + 4); A.tick(40);
    ok('기준1 몬스터가 플레이어를 인식', farOk && m.aware, `멀리 ${!farOk ? '알아챔(X)' : '모름'} → 가까이 ${m.aware ? '알아챔' : '모름'}`);
    A.tick(120); // 포효가 끝날 때까지
    // 2 추적: 멀리 떨어지면 따라옴
    A.P.pos.set(m.pos.x, 0, m.pos.z + 15); m.ms = 'fight'; m.decideT = 99; m.mt = 0; const d0 = m.pos.distanceTo(A.P.pos);
    A.tick(60); const d1 = m.pos.distanceTo(A.P.pos);
    ok('기준2 몬스터가 플레이어를 추적', d1 < d0 - 2, `${d0.toFixed(1)}m → ${d1.toFixed(1)}m`);
    // 3 위험 신호: 예고 중 바닥 경고 + 몸 흰 깜빡임, 경고 크기 = 판정
    m.pos.set(0, 0, -4); m.facing = 0; A.P.pos.set(0, 0, 2); A.P.inv = 0; m.ms = 'attack'; AT.startAttack(m, 'lunge'); A.tick(33);
    const warnOn = !!(m.atk && m.atk.warn && m.atk.warn.g.parent), white = m.mats[1].emissive.r > 0.5 && m.mats[1].emissive.b > 0.4;
    ok('기준3 공격 전 위험 신호', m.state === 'windup' && warnOn && white, `state ${m.state} 경고 ${warnOn} 흰빛 ${white}`);
    // 4 회피: 같은 돌진을 구르기로 흘리면 무피해, 서 있으면 맞음
    const hp0 = A.P.hp; A.P.state = 'idle'; A.tick(16); // 판정 시작 직전
    A.act('dash'); A.tick(30);
    const dodgedHp = A.P.hp, dodged = m.atk ? m.atk.dodged : null; A.tick(90);
    A.P.pos.set(0, 0, 2); m.pos.set(0, 0, -4); m.facing = 0; m.ms = 'attack'; A.P.inv = 0; AT.startAttack(m, 'lunge'); A.tick(80);
    ok('기준4 공격을 회피할 수 있음', dodgedHp === hp0 && A.P.hp < hp0, `구르기: 피해 ${hp0 - dodgedHp} · 서 있기: 피해 ${Math.round(hp0 - A.P.hp)}`);
    A.tick(90);
    // 5 부위 집중: Tab 락온 → 머리. 공격이 머리에 들어감
    LK.release(); LK.cycleLock(); const lockedHead = LK.LOCK.part === 'head';
    m.ms = 'down'; m.downFor = 99; m.mt = 0; if (m.atk) AT.endAttack(m); m.av.pose = 'idle'; m.pos.set(0, 0, 0); m.facing = 0; A.tick(30); m.ms = 'fight'; m.decideT = 99; m.speedMul = 0.0001; m.av.pose = 'idle';
    const h0 = m.partSt.head.hits, b0 = m.partSt.body.hits;
    for (let i = 0; i < 24; i++) { A.P.pos.set(0, 0, 3.2); A.P.state === 'idle' && A.act('light'); A.tick(10); m.pos.set(0, 0, 0); m.facing = 0; }
    ok('기준5 특정 부위 집중 공격', lockedHead && m.partSt.head.hits > h0, `락온 ${LK.LOCK.part} · 머리 ${m.partSt.head.hits - h0}회 · 몸통 ${m.partSt.body.hits - b0}회`);
    m.speedMul = 1;
    // 6 부위 파괴 → 행동 변화: 꼬리 회전 경고 반경, 앞다리 속도, 머리 물기 피해
    const ringOf = () => { m.ms = 'attack'; AT.startAttack(m, 'tailSpin'); A.tick(4); const r = m.atk && m.atk.r; AT.endAttack(m); m.ms = 'fight'; return r; };
    const r0 = ringOf(), sp0 = m.speedMul, bite0 = m.biteMul;
    for (const pid of ['tail', 'foreleg', 'head']) for (let i = 0; i < 30 && !m.partSt[pid].broken; i++) { A.GAME.damageMonster(m, 25, V(0, 1).normalize(), 5, pid); A.tick(2); }
    A.tick(60); m.ms = 'fight';
    const r1 = ringOf();
    ok('기준6 부위 파괴 → 행동이 달라짐', r1 < r0 * 0.85 && (m.spinMul || 1) < 1 && m.speedMul < sp0 && m.biteMul < bite0,
      `꼬리 회전 반경 ${r0?.toFixed(2)}→${r1?.toFixed(2)}m·피해 ×${(m.spinMul || 1).toFixed(2)} · 속도 ×${m.speedMul.toFixed(2)} · 물기 ×${m.biteMul.toFixed(2)} · 꼬리 칼날 ${m.body.plates.blade.visible ? '붙어 있음' : '떨어짐'}`);
    // 7 소재: 쓰러뜨리고 갈무리 3번 → 결과에 소재
    for (let i = 0; i < 80 && !m.dead; i++) { A.GAME.damageMonster(m, 200, V(0, 1).normalize(), 5, 'body'); A.tick(2); }
    A.tick(120);
    const carveState = HU.HUNT.state;
    for (let i = 0; i < 3; i++) { A.P.pos.set(m.pos.x + 1.5, 0, m.pos.z + 1.5); A.P.state = 'idle'; HU.tryCarve(); A.tick(70); }
    A.tick(200);
    const sv = A.GAME.save, mats = Object.entries(sv.inv).map(([k, n]) => `${k}×${n}`).join(' ');
    ok('기준7 잡으면 소재가 나옴', carveState === 'carve' && !HU.HUNT.on && Object.keys(sv.inv).length > 0 && sv.money > 0, `${carveState} · ${mats} · ${sv.money}G`);
    const resShown = !!document.querySelector('.hb [data-hub]');
    ok('결과 화면', resShown);
    // 8 제작: 소재로 장비 → 장착하면 공격력 반영 (모자란 소재는 시험용으로 채움)
    const CR = await import('/game/systems/craft.js'), INV = await import('/game/systems/inventory.js');
    const lack0 = CR.check(sv, 'crusher_wolf');
    for (const [k, n] of Object.entries({ wolf_claw: 2, wolf_scale: 3, wolf_fang: 1 })) if (INV.count(sv, k) < n) INV.add(sv, k, n - INV.count(sv, k));
    sv.money = Math.max(sv.money, 600);
    const atk0 = A.GAME.atkMul();
    document.querySelector('.hb [data-hub]').click(); await wait(50);
    document.querySelector('.hb [data-tab="forge"]').click(); await wait(50);
    const btn = document.querySelector('.hb [data-craft="crusher_wolf"]'), enabled = btn && !btn.disabled; btn && btn.click(); await wait(50);
    const atk1 = A.GAME.atkMul();
    ok('기준8 소재로 장비 제작 · 장착', enabled && INV.weaponOf(sv, 'crusher') === 'crusher_wolf' && atk1 > atk0, `처음 ${lack0.ok ? '바로 가능' : '잠김(' + lack0.why + ')'} · 공격력 ×${atk0.toFixed(2)}→×${atk1.toFixed(2)}`);
    const saved = JSON.parse(localStorage.getItem('arcLancerSave'));
    ok('제작 결과 저장', saved.gear.some(g => g.id === 'crusher_wolf'));
    // 모든 거점 탭이 열리고 비어 있지 않음
    const tabs = [];
    for (const t of ['quest', 'forge', 'equip', 'items', 'book']) { document.querySelector(`.hb [data-tab="${t}"]`).click(); await wait(30); tabs.push(t + ':' + (document.querySelector('.hb-body').textContent.trim().length > 20)); }
    ok('거점 탭 5개', tabs.every(s => s.endsWith('true')), tabs.join(' '));
    document.querySelector('.hb [data-act="close"]').click();
    // 몬스터 10마리를 만들고 없앤 뒤 메모리
    const EN = await import('/game/monster/entity.js');
    await A.GAME.G.startHunt('wolf_arena'); A.tick(30); const g0 = A.gpuMem;
    for (let i = 0; i < 10; i++) { const w = EN.makeMonster('ironwolf', 3, 3); A.tick(20); A.GAME.damageMonster(w, 1e6, V(0, 1).normalize(), 5, 'body'); A.tick(20); w.dispose(); A.tick(5); }
    A.tick(60); const g1 = A.gpuMem;
    ok('메모리(늑대 10마리 뒤)', g1.geometries - g0.geometries <= 6 && g1.textures - g0.textures <= 2, `geo ${g0.geometries}→${g1.geometries} tex ${g0.textures}→${g1.textures}`);
  } else ok('game/ 모듈', false, 'GAME 없음');

  A.toTitle();
  return out;
}
