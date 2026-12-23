// tools/regress.mjs가 페이지 안에서 실행하는 회귀 테스트 본문. [이름, 통과?, 정보] 목록을 돌려준다.
async () => {
  const A = window.__arc, out = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const T0 = performance.now(); window.__regLog = [];
  const ok = (name, cond, info) => { out.push([name, !!cond, info]); window.__regLog.push(`${((performance.now() - T0) / 1000).toFixed(0)}s ${cond ? 'PASS' : 'FAIL'} ${name} ${info ?? ''}`); };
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

  // 6b · 로그라이크 0단계(12/23): 런 시작·종료 통일 정리 · 거점 반복 · 방 20회 왕복 · 보스전 · 저장 보존
  // 메모리는 renderer 수치만 보지 않고 만든 수(id 카운터)와 해제한 수(dispose)를 같이 센다: 살아 있는 수 = 만든 수 − 해제한 수
  if (!only || only === 'run') {
    const T3 = A.THREE, LT = await import('/game/systems/loot.js'), AT = await import('/game/monster/attacks.js'), EN = await import('/game/monster/entity.js');
    const SV = await import('/game/systems/save.js'), CT = await import('/game/data/content.js');
    const freed = { geo: 0, mat: 0, tex: 0 };
    for (const [C, k] of [[T3.BufferGeometry, 'geo'], [T3.Material, 'mat'], [T3.Texture, 'tex']]) {
      const od = C.prototype.dispose;
      C.prototype.dispose = function () { if (!this.__freed) { this.__freed = 1; freed[k]++; } return od.call(this); };
    }
    // 판정은 GPU에 올라가 아직 살아 있는 것: renderer의 지오메트리·텍스처 수 + 셰이더를 쓰는 재질 수(programs.usedTimes 합).
    // 만든 수·해제한 수(id 카운터·dispose)는 함께 적는다 — 잠깐 만들고 버린 임시 객체는 GC가 거두므로 그 차이만으로 누수라 하지 않는다
    const made = C => { const o = new C(); const id = o.id; o.dispose(); return id + 1; };
    const live = () => { A.draw(); const g = A.gpuMem; return { geo: g.geometries, tex: g.textures, mat: g.matUses,
      mk: { geo: made(T3.BufferGeometry), mat: made(T3.Material) }, fr: { geo: freed.geo, mat: freed.mat } }; };
    const sg = v => (v >= 0 ? '+' : '') + v;
    const dl = (a, b) => `GPU geo ${a.geo}→${b.geo} · tex ${a.tex}→${b.tex} · 재질 ${a.mat}→${b.mat} | 만든 geo ${sg(b.mk.geo - a.mk.geo)}·해제 ${sg(b.fr.geo - a.fr.geo)} · 만든 재질 ${sg(b.mk.mat - a.mk.mat)}·해제 ${sg(b.fr.mat - a.fr.mat)}`;
    const small = (a, b, g = 4, m = 4, t = 2) => b.geo - a.geo <= g && b.mat - a.mat <= m && b.tex - a.tex <= t;
    const clean = () => { const L = A.leftovers; return L.enemies === 0 && L.spawnQueue === 0 && L.fx === 0 && !L.cardOpen && !L.wheel && LT.DROPS.length === 0 && AT.fadingWarnings() === 0; };
    const leftTxt = () => { const L = A.leftovers; return `적 ${L.enemies} · 이펙트 ${L.fx} · 드롭 ${LT.DROPS.length} · 경고 ${AT.fadingWarnings()} · 방 물건 ${L.room} · 방 재질 ${L.roomMats} · 카드 ${L.cardOpen} · 야영지 ${L.camp}`; };

    ok('사냥 콘텐츠 꺼짐 · 타이틀 버튼은 「거점」', !CT.CONTENT.hunt && document.getElementById('hubBtn')?.textContent === '거점', document.getElementById('hubBtn')?.textContent);

    // 기존 사용자 저장: 사냥 소재·보상금이 있는 v1 저장 → 이 단계의 어떤 흐름을 돌아도 그대로여야 한다
    const sv = A.GAME.save;
    sv.inv.wolf_claw = (sv.inv.wolf_claw || 0) + 7; sv.inv.wolf_fang = (sv.inv.wolf_fang || 0) + 2; sv.money += 1234; sv.mastery.crusher = (sv.mastery.crusher || 0) + 3;
    A.GAME.persist();
    const pick = s => JSON.stringify({ v: s.v, money: s.money, inv: s.inv, gear: s.gear, equip: s.equip, mastery: s.mastery, hunts: s.hunts, book: s.book, quests: s.quests });
    const saved0 = pick(JSON.parse(localStorage.getItem('arcLancerSave')));

    // 런 시작·종료 10번: 시작마다 새 빈 build, 끝나면 이전 판 물건이 안 남음 (타이틀 · 사망 번갈아)
    A.pickClass('spear'); await A.loadClassBody('spear'); A.pickClass('spear');
    await startRun(); A.toTitle(); A.tick(5);
    let r0 = live(), buildsOk = true, cleanOk = true, ends = [], prevN = 0;
    for (let i = 0; i < 10; i++) {
      if (i === 2) { A.toTitle(); A.tick(5); r0 = live(); } // 처음 두 판은 직업 몸·적·늑대·드롭이 GPU에 처음 올라가는 몫
      await startRun();
      const b = A.RUN.build;
      if (!b || A.RUN.kind !== 'dungeon' || b.items.length || Object.keys(b.stacks).length || b.coins || b.active || b.over || b.n <= prevN) buildsOk = false;
      prevN = b ? b.n : prevN;
      // 남을 만한 것들을 일부러 만든다: 적 · 바닥 드롭 · 사라지는 중인 경고
      const [x, z] = ahead(3); A.spawnEnemy('brute', x, z); A.tick(20);
      LT.spawnDrop('wolf_claw', new T3.Vector3(1, 1, 1), '테스트');
      const m = EN.makeMonster('ironwolf', -3, -3); A.tick(2); m.ms = 'attack'; AT.startAttack(m, 'lunge'); A.tick(10); A.draw();
      if (i % 2) { A.P.inv = 0; A.P.hp = 1; A.hurtPlayer(50, new T3.Vector3(1, 0, 0)); for (let k = 0; k < 400 && document.getElementById('overlay').hidden; k++) A.tick(1); }
      else A.toTitle();
      ends.push(b.over);
      if (!(LT.DROPS.length === 0 && AT.fadingWarnings() === 0 && !A.leftovers.cardOpen)) cleanOk = false;
      if (i % 2 === 0 && !(clean() && A.RUN === null && A.leftovers.room === 0)) cleanOk = false;
    }
    A.toTitle(); A.tick(5);
    const r1 = live();
    ok('런 시작마다 새 빈 build (RUN.build)', buildsOk, `판 번호 ${prevN}`);
    ok('런 종료(타이틀·사망) 뒤 잔류 없음', cleanOk && ends.every((w, i) => w === (i % 2 ? 'dead' : 'title')), `끝난 이유 ${ends.join(',')} · ${leftTxt()}`);
    ok('메모리(런 10판 시작·종료)', small(r0, r1, 8, 6), dl(r0, r1));

    // 거점 들어갔다 나오기 10번: 야영지 재질이 방과 같이 해제되는지
    let h0 = live(), campOk = true, menuTxt = '', matsIn = 0; const hubTrail = [];
    for (let i = 0; i < 10; i++) {
      if (i === 1) h0 = live(); // 첫 방문은 야영지 소품(통·상자 모델)이 GPU에 처음 올라가는 몫
      hubTrail.push(live().mat);
      A.GAME.openHub(); A.tick(5); A.draw();
      matsIn = A.leftovers.roomMats; menuTxt = [...document.querySelectorAll('.hb .hc-menu li')].map(l => l.textContent).join('/');
      if (!A.leftovers.camp || A.RUN?.kind !== 'camp' || A.RUN.build !== null) campOk = false;
      A.GAME.closeHub(); A.tick(5);
      if (A.leftovers.camp || A.leftovers.roomMats || A.leftovers.room || A.RUN !== null) campOk = false;
    }
    const h1 = live();
    ok('거점 진입·퇴장 반복', campOk, `메뉴 ${menuTxt} · 야영지 재질 ${matsIn}개 → 나가면 ${A.leftovers.roomMats}`);
    ok('거점 메뉴에 사냥 항목 없음', !/퀘스트|대장간|도감|소지품/.test(menuTxt) && /출발/.test(menuTxt), menuTxt);
    ok('메모리(거점 10번)', small(h0, h1), `${dl(h0, h1)} · 방문마다 재질 ${hubTrail.join(',')}`);
    // 거점 → 출발 = 성채 던전
    A.GAME.openHub(); A.tick(5);
    [...document.querySelectorAll('.hb .hc-menu li')].find(l => l.textContent === '출발')?.click();
    for (let i = 0; i < 100 && A.RUN?.kind !== 'dungeon'; i++) await wait(50);
    ok('거점 출발 → 성채 던전', A.RUN?.kind === 'dungeon' && !!A.RUN.build && !A.leftovers.camp && document.querySelector('.hb').hidden, A.RUN?.kind);

    // 방 20회 왕복: 시작 방 ↔ 옆 방(중간 보스). 옆 방에서 적·드롭·경고를 남긴 채 나간다
    await startRun();
    const R = A.RUN, st = R.list[0], dir = Object.keys(st.doors)[0], nb = R.rooms[st.doors[dir]];
    const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
    A.P.hp = A.P.maxHp = 1e6;
    const g0 = live(), geoTrail = []; let roomOk = true, worst = '';
    for (let i = 0; i < 20; i++) {
      A.enterRoom(nb.key, OPP[dir]); A.tick(90); // 중간 보스가 나올 만큼
      LT.spawnDrop('wolf_fang', new T3.Vector3(0, 1, 0), '테스트');
      const m = EN.makeMonster('ironwolf', 2, -2); A.tick(2); m.ms = 'attack'; AT.startAttack(m, 'lunge'); A.tick(10); A.draw();
      A.enterRoom(st.key, dir); // 이 순간 이전 방 물건은 모두 사라져야 한다
      if (!clean()) { roomOk = false; worst = leftTxt(); }
      A.tick(120); // 이펙트가 가라앉은 뒤 잰다
      if (i === 1) Object.assign(g0, live()); // 처음 두 번은 공유 지오메트리·셰이더가 처음 만들어지는 몫
      if (i >= 1) geoTrail.push(live().geo - A.leftovers.roomGeo); // 지금 방 자체의 지오메트리(장식 수가 무작위)는 빼고
    }
    const g1 = live();
    // 시작 방은 지을 때마다 장식 수가 무작위라 GPU 지오메트리가 ±10쯤 흔들린다: 방 자체 몫을 빼고, 끝점 둘이 아니라 앞 5번·뒤 5번
    // 평균을 비교. 새는 것이 있으면(왕복마다 1개 이상) 두 평균 사이가 13번 떨어져 있어 +13 넘게 벌어진다
    const avg = a => a.reduce((s, v) => s + v, 0) / a.length, gA = avg(geoTrail.slice(0, 5)), gB = avg(geoTrail.slice(-5));
    ok('방 20회 왕복 · 이전 방 잔류 없음', roomOk, roomOk ? leftTxt() : worst);
    ok('메모리(방 20회 왕복)', gB - gA <= 6 && g1.mat - g0.mat <= 6 && g1.tex - g0.tex <= 2,
      `방 밖 GPU geo 평균 ${gA.toFixed(1)}→${gB.toFixed(1)} (왕복마다 ${geoTrail.join(',')}) · ${dl(g0, g1)}`);

    // 보스전: 3페이즈 → 격파 → 결과 화면, build는 'clear'로 끝남
    await startRun(); A.P.hp = A.P.maxHp = 1e6;
    const boss = A.RUN.list.find(r => r.type === 'boss'), bb = A.RUN.build;
    A.enterRoom(boss.key, null); A.tick(240);
    const bossUp = A.enemies.some(e => e.boss || e.type === 'boss');
    for (let k = 0; k < 10 && !A.raid.clear; k++) { for (const en of [...A.enemies]) if (!en.dead) A.damageEnemy(en, 1e7, new T3.Vector3(0, 0, 1), 1); A.tick(200); }
    for (let k = 0; k < 300 && document.getElementById('overlay').hidden; k++) A.tick(1);
    ok('보스전 3페이즈 → 격파', bossUp && A.raid.clear && !document.getElementById('overlay').hidden && bb.over === 'clear', `등장 ${bossUp} · 정리 ${A.raid.clear} · 끝난 이유 ${bb.over}`);
    A.toTitle();

    // 저장: 위 흐름을 다 돈 뒤에도 사냥 소재·보상금·장비가 그대로, 다시 읽어도 같음
    const saved1 = pick(JSON.parse(localStorage.getItem('arcLancerSave'))), re = SV.loadSave();
    ok('기존 저장 데이터 보존', saved1 === saved0 && pick(re.save) === saved0 && re.save.inv.wolf_claw >= 7, `소재 wolf_claw ${re.save.inv.wolf_claw} · 보상금 ${re.save.money} · ${re.note || ''}`);
  }

  // 7 · 보관 코드: 철갑 늑대 사냥(게임 흐름에서는 빠짐, 12/23). 부위·공격·두뇌는 범용 보스 시스템으로 다시 쓰므로 계속 검사한다.
  //   사냥 메뉴(퀘스트·대장간 탭)를 누르는 검사가 있어 이 구간에서만 콘텐츠 스위치를 켠다
  const CT7 = await import('/game/data/content.js');
  if (only === 'run') {} else if (A.GAME) {
    CT7.CONTENT.hunt = true;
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
    // 3 위험 신호: 빨강 한 색 · 투명도만 — 준비(아주 옅게) → 임박(점점 진하게) → 직전(거의 불투명) → 타격(완전히 선명) → 사라짐.
    //   몸 색은 바뀌지 않고(흰 깜빡임 없음), 경고 색도 그대로
    m.pos.set(0, 0, -4); m.facing = 0; A.P.pos.set(0, 0, 2); A.P.inv = 99; m.ms = 'attack'; AT.startAttack(m, 'lunge');
    const tellOps = []; let actOp = null, bodyWhite = 0, colSame = true; const w0 = m.atk.warn || null; let wref = null, col0 = null;
    for (let i = 0; i < 90 && m.atk; i++) {
      A.tick(1);
      const a = m.atk; if (!a) break;
      const w = a.warn; if (w && !wref) { wref = w; col0 = w.g.children[0].material.color.getHex(); }
      if (wref && wref.g.children[0].material.color.getHex() !== col0) colSame = false;
      bodyWhite = Math.max(bodyWhite, m.mats[1].emissive.b);
      if (a.ph === 'tell' && w) tellOps.push(w.op); else if (a.ph === 'act' && actOp == null) actOp = w ? w.op : null;
    }
    const mono = tellOps.every((o, i) => i === 0 || o >= tellOps[i - 1] - 1e-6);
    A.tick(30); const faded = !wref || !wref.g.parent;
    ok('기준3 공격 전 위험 신호(투명도)', tellOps[0] < 0.2 && mono && tellOps[tellOps.length - 1] >= 0.85 && actOp === 1 && faded && colSame && bodyWhite < 0.3,
      `처음 ${tellOps[0]?.toFixed(2)} → 직전 ${tellOps[tellOps.length - 1]?.toFixed(2)} (계속 진해짐 ${mono}) → 타격 ${actOp} → 사라짐 ${faded} · 색 그대로 ${colSame} · 몸 흰빛 ${bodyWhite.toFixed(2)}`);
    A.tick(60); A.P.inv = 0;
    // 4 회피: 같은 돌진을 구르기로 흘리면 무피해, 서 있으면 맞음
    m.pos.set(0, 0, -4); m.facing = 0; A.P.pos.set(0, 0, 2); m.ms = 'attack'; AT.startAttack(m, 'lunge'); A.tick(33);
    const hp0 = A.P.hp; A.P.state = 'idle'; A.tick(13); // 판정 시작 직전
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
    // 회피 타이밍 검증(실제 플레이 봇): 경고의 진하기만 보고 구르는 봇. 공격마다 세 가지로 3번씩
    //   신호(거의 불투명해질 때, 진하기 ≥ 0.7에서 구름) · 너무 일찍(경고가 막 보일 때 구름) · 안 피함
    const PT = await import('/game/monster/parts.js'), LT = await import('/game/systems/loot.js');
    const opOf = a => !a ? 0 : a.warn ? a.warn.op : a.warns ? Math.max(0, ...Object.values(a.warns).map(w => w.op)) : 0;
    const SET = { lunge: [0, -5.5, 0, 0.5], snap: [0, -2.2, 0, 0], clawX3: [0, -2.6, 0, 0], tailSpin: [0, 0, 2.3, 0], pounce: [0, -7, 0, 0] };
    async function trial(id, strat, j) {
      if (m.atk) AT.endAttack(m);
      const [mx, mz, px, pz] = SET[id];
      m.pos.set(mx + j * 0.3, 0, mz); m.facing = id === 'tailSpin' ? 0 : 0; m.ms = 'attack'; m.mt = 0; m.stam = 100; m.rageT = id === 'pounce' ? 30 : 0; m.cdOf = {};
      // 뒤로 뛰기(hop) 도중에 상태를 바꿔 버리면 몸이 뜬 채(av.air) 남아 머리가 플레이어 위로 지나간다 — 시험마다 땅에 내려놓는다
      m.air = false; m.av.air = 0;
      // 시험마다 체력을 채운다 (앞 시험에서 쌓인 피해로 쓰러져 있으면 「안 맞음」으로 잘못 나옴)
      A.P.hp = 100; A.P.pos.set(px + j * 0.3, 0, pz); A.P.inv = 0; A.P.state = 'idle'; A.P.dashCd = 0; A.P.kv.set(0, 0, 0);
      A.tick(1); m.ms = 'attack'; m.mt = 0; m.decideT = 99; m.pos.set(mx + j * 0.3, 0, mz); m.facing = 0; A.P.pos.set(px + j * 0.3, 0, pz);
      const hp0 = A.P.hp; AT.startAttack(m, id); let rolls = 0, prev = 0;
      for (let f = 0; f < 240 && m.atk; f++) {
        const a = m.atk, op = opOf(a), rising = op > prev + 1e-4; prev = op;
        const ready = A.P.state !== 'dash' && A.P.dashCd <= 0 && A.P.hurtT <= 0;
        const go = strat === 'cue' ? ready && op >= 0.7 && op < 0.999 && rising : strat === 'early' ? ready && rolls === 0 && op > 0 : false;
        if (go) {
          // 구르는 방향: 돌진은 옆으로, 나머지는 몬스터 반대쪽
          A.P.facing = id === 'lunge' ? m.facing + Math.PI / 2 : Math.atan2(A.P.pos.x - m.pos.x, A.P.pos.z - m.pos.z);
          A.act('dash'); rolls++;
        }
        A.tick(1);
      }
      A.tick(20);
      return Math.round(hp0 - A.P.hp);
    }
    const dodgeRows = [];
    let cueClean = true, noneHit = true, earlyHits = 0, earlyN = 0;
    for (const id of ['lunge', 'snap', 'clawX3', 'tailSpin', 'pounce']) {
      const r = {};
      for (const s of ['cue', 'early', 'none']) { r[s] = []; for (let j = 0; j < 3; j++) r[s].push(await trial(id, s, j - 1)); }
      if (r.cue.some(d => d > 0)) cueClean = false;
      if (r.none.some(d => d <= 0)) noneHit = false;
      earlyHits += r.early.filter(d => d > 0).length; earlyN += 3;
      dodgeRows.push(`${id}: 신호 ${r.cue.join('/')} · 일찍 ${r.early.join('/')} · 안 피함 ${r.none.join('/')}`);
    }
    m.rageT = 0; if (m.atk) AT.endAttack(m); m.ms = 'fight';
    ok('회피 타이밍: 진해질 때 구르면 모두 피함', cueClean && noneHit, dodgeRows.join(' | '));
    ok('회피 타이밍: 너무 일찍 구르면 대부분 맞음', earlyHits >= earlyN * 0.6, `일찍 구른 ${earlyN}번 중 ${earlyHits}번 맞음`);
    window.__dodgeRows = dodgeRows;

    // 부위 내구도가 따로 깎인다 (몬스터 체력과도 별개)
    const st0 = JSON.stringify(Object.fromEntries(Object.entries(m.partSt).map(([k, s]) => [k, s.dmg]))), hpA = m.hp;
    for (let i = 0; i < 3; i++) { A.GAME.damageMonster(m, 10, V(0, 1).normalize(), 2, 'leg_fl'); A.tick(1); }
    const others = Object.entries(m.partSt).filter(([k]) => k !== 'leg_fl').every(([k, s]) => s.dmg === JSON.parse(st0)[k]);
    ok('부위 내구도 독립', m.partSt.leg_fl.dmg > 0 && others && m.hp < hpA && PT.durability(m, 'leg_fl') > m.hp / m.maxHp - 1,
      `왼앞 ${Math.round(PT.durability(m, 'leg_fl') * 100)}% · 다른 부위 그대로 ${others} · 몸 체력 ${Math.round(m.hp / m.maxHp * 100)}%`);

    // 6 부위 파괴 → 기능 상실·행동 변화. 부위마다 부수고, 그 부위로 하는 공격이 후보에서 빠지는지 · 대신 남은 부위로 공격하는지
    // (플레이어는 멀리 세워 둔다: 가까우면 떨어진 전리품을 바로 주워서 개수가 흔들림)
    const brk = pid => { for (let i = 0; i < 60 && !m.partSt[pid].broken; i++) { A.P.pos.set(m.pos.x + 14, 0, m.pos.z); A.GAME.damageMonster(m, 25, V(0, 1).normalize(), 5, pid); A.tick(1); } A.P.pos.set(m.pos.x + 14, 0, m.pos.z); A.tick(70); };
    const U = id => AT.usable(m, id);
    const ringOf = () => { m.ms = 'attack'; AT.startAttack(m, 'tailSpin'); A.tick(4); const r = m.atk && m.atk.r; AT.endAttack(m); m.ms = 'fight'; return r; };
    const r0 = ringOf(), spd0 = m.spd(), drops0 = LT.DROPS.length;
    const before = { lunge: U('lunge'), snap: U('snap'), ram: U('ram'), tailSpin: U('tailSpin') };
    brk('head');
    const headRes = !U('lunge') && !U('snap') && U('ram') && !m.body.plates.helm.visible;
    brk('tail');
    const tailRes = !U('tailSpin') && !m.body.plates.blade.visible;
    brk('leg_fl');
    m.ms = 'attack'; AT.startAttack(m, 'clawX3'); const seq = m.atk.seq.join(','); AT.endAttack(m); m.ms = 'fight';
    const flRes = !seq.includes('leg_fl') && m.spd() < spd0;
    m.rageT = 30; const pounce0 = U('pounce'); brk('leg_bl'); const blRes = pounce0 && !U('pounce'); m.rageT = 0;
    ok('기준6 부위 파괴 → 그 부위 기능 상실', before.lunge && before.snap && !before.ram && before.tailSpin && headRes && tailRes && flRes && blRes,
      `머리: 물기·돌진물기 ${U('lunge') || U('snap') ? '남음(X)' : '불가'}, 대신 박치기 ${U('ram')} · 꼬리: 회전 ${U('tailSpin') ? '남음(X)' : '불가'} · 왼앞: 할퀴기 순서 ${seq} · 속도 ×${(m.spd() / spd0).toFixed(2)} · 왼뒤: 도약 ${blRes ? '불가' : '남음(X)'}`);
    ok('부위 파괴 → 그 자리에 전리품', LT.DROPS.length >= drops0 + 4 && LT.DROPS.some(d => d.id === 'wolf_fang') && LT.DROPS.some(d => d.id === 'wolf_tail') && LT.DROPS.some(d => d.rank >= 2 && d.beam),
      LT.DROPS.map(d => `${d.id}(${d.rank})`).join(' '));
    // 남은 부위로만 싸우는지: 60초 동안 AI가 고른 공격을 기록
    const used = {}; let hopSeen = false;
    A.P.pos.set(m.pos.x, 0, m.pos.z + 4); m.ms = 'fight'; m.decideT = 0.2; m.rageT = 40; A.P.hp = A.P.maxHp;
    for (let f = 0; f < 3600; f++) {
      if (m.atk) used[m.atk.id] = (used[m.atk.id] || 0) + 1; if (m.ms === 'hop') hopSeen = true;
      if (f % 90 === 0) { const a = Math.random() * 6.28, d = 2 + Math.random() * 6; A.P.pos.set(m.pos.x + Math.sin(a) * d, 0, m.pos.z + Math.cos(a) * d); }
      if (m.ms === 'dead') break; A.P.inv = 99; A.tick(1);
    }
    m.rageT = 0;
    const bad = ['lunge', 'snap', 'tailSpin', 'pounce'].filter(k => used[k]);
    ok('AI가 남은 부위로만 공격', !bad.length && Object.keys(used).length > 0 && !hopSeen, `쓴 공격 ${Object.keys(used).join(', ')} · 부서진 부위 공격 ${bad.join(',') || '없음'} · 뒤로 뛰기 ${hopSeen ? '함(X)' : '안 함'}`);
    // 애니메이션: 부서진 뒷다리는 끌고(발이 덜 들림), 부서진 앞다리 쪽으로 몸이 기움
    // 발이 한 걸음 동안 오르내리는 폭(최고 − 최저): 끄는 다리는 거의 안 들린다
    const lift = (pid) => { let mx = -9, mn = 9; const v = new A.THREE.Vector3(); for (let i = 0; i < 120; i++) { m.body.update({ pose: 'idle', vx: 0, vz: 1.6, yawRate: 0 }, 1 / 60); m.root.updateMatrixWorld(true); m.body.bones['paw_' + pid].getWorldPosition(v); if (i > 30) { mx = Math.max(mx, v.y); mn = Math.min(mn, v.y); } } return mx - mn; };
    const liftBl = lift('bl'), liftBr = lift('br');
    ok('부서진 다리 → 걸음이 달라짐', liftBl < liftBr * 0.6, `왼뒤(부서짐) 발 들림 폭 ${liftBl.toFixed(2)}m · 오른뒤(정상) ${liftBr.toFixed(2)}m`);
    // 꼬리 회전 반경(참고): 꼬리를 자르기 전 r0
    void r0;

    // 7 소재: 토벌하면 전리품이 쏟아짐 → 직접 걸어가 주움 → 결과에 소재
    // (분노 포효의 방어막이 공격을 튕기므로(78661f0) 이 검사에서는 끈다: 보고 싶은 것은 토벌 → 전리품)
    for (let i = 0; i < 80 && !m.dead; i++) { m.shieldT = 0; A.GAME.damageMonster(m, 200, V(0, 1).normalize(), 5, 'body'); A.tick(2); }
    A.tick(90);
    const lootState = HU.HUNT.state, nDrop = LT.DROPS.length;
    for (let k = 0; k < 40 && LT.DROPS.length; k++) { const d = LT.DROPS[0]; A.P.pos.set(d.root.position.x, 0, d.root.position.z); A.P.state = 'idle'; A.tick(20); }
    const picked = HU.HUNT.loot ? HU.HUNT.loot.length : 0;
    A.tick(200);
    const sv = A.GAME.save, mats = Object.entries(sv.inv).map(([k, n]) => `${k}×${n}`).join(' ');
    ok('기준7 잡으면 소재가 나옴(바닥 드롭 → 직접 줍기)', lootState === 'loot' && nDrop > 0 && !HU.HUNT.on && Object.keys(sv.inv).length > 0 && sv.money > 0, `${lootState} · 떨어진 것 ${nDrop}개 · 주운 것 ${picked}개 · ${mats} · ${sv.money}G`);
    const resShown = !!document.querySelector('.hb [data-hub]');
    ok('결과 화면', resShown);
    // 8 제작: 소재로 장비 → 장착하면 공격력 반영 (모자란 소재는 시험용으로 채움)
    const CR = await import('/game/systems/craft.js'), INV = await import('/game/systems/inventory.js');
    const lack0 = CR.check(sv, 'crusher_wolf');
    for (const [k, n] of Object.entries({ wolf_claw: 2, wolf_scale: 3, wolf_fang: 1 })) if (INV.count(sv, k) < n) INV.add(sv, k, n - INV.count(sv, k));
    sv.money = Math.max(sv.money, 600);
    const atk0 = A.GAME.atkMul();
    const lap = n => window.__regLog.push(`${((performance.now() - T0) / 1000).toFixed(1)}s · ${n}`);
    lap('거점 버튼 누르기 전');
    document.querySelector('.hb [data-hub]').click(); lap('거점 버튼 누름'); await wait(50); lap('50ms 대기 끝');
    document.querySelector('.hb [data-tab="forge"]').click(); await wait(50); lap('대장간 탭');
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
    CT7.CONTENT.hunt = false;
  } else ok('game/ 모듈', false, 'GAME 없음');

  A.toTitle();
  return out;
}
