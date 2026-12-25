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
  ok('증강은 전체 화면 창으로 열리지 않음(방 안 월드 카드)', !A.cardOpen && document.getElementById('cards').hidden);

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
      if (!b || A.RUN.kind !== 'dungeon' || b.augs.length || Object.keys(b.stacks).length || b.coins || b.active || b.over || b.n <= prevN) buildsOk = false;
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
      A.enterRoom(nb.key, OPP[dir]); A.tick(90); // 적이 나올 만큼
      // 예열(처음 두 번 = 기준점 전): 기사 갑옷 공유 지오메트리(limbGeo·대검 세트)는 처음 화면 안에 그려질 때 GPU에 올라간다.
      // 옆 방 적은 멀리서 시차를 두고 나와 아래 한 프레임에 안 잡힐 수 있으니, 기준점 전에 플레이어 앞에서 한 번 그려 둔다
      if (i <= 1) { for (const e of A.enemies) e.root.position.set(A.P.pos.x + 1.2, 0, A.P.pos.z + 1.2); A.draw(); }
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

  // 8 · 로그라이크 2단계(12/23): 증강 카드 중심 원정 — 방 구성 · 웨이브 · 중간 보스 카드 3장(월드 오브젝트) · 근접 설명 · 획득 ·
  //   방 재입장 · 상점 · 비밀방 · 증강 능력치 · 단계/중첩 · 등급 확률 · HUD/일시정지 · 모바일 버튼 · 카드 GPU · 보스 · 런 초기화 · 한 판 전체
  //   ONLY=rogue 로 이 부분만
  if (!only || only === 'rogue') {
    const T3 = A.THREE, LT = await import('/game/systems/loot.js'), RS = await import('/game/systems/run.js');
    const AU = await import('/game/data/augments.js'), RM = await import('/game/systems/rooms.js'), CD = await import('/game/systems/cards.js');
    const V = (x, z) => new T3.Vector3(x, 0, z), OPPS = { N: 'S', S: 'N', E: 'W', W: 'E' };
    const alive = () => A.enemies.filter(e => !e.dead);
    const killAll = (n = 10) => { for (let k = 0; k < n && !A.raid.clear; k++) { for (const e of alive()) A.damageEnemy(e, 1e7, V(0, 1), 1); A.tick(150); } };
    const walkTo = (x, z) => { A.P.pos.set(x, 0, z); A.P.kv.set(0, 0, 0); if (A.P.state !== 'dead') A.P.state = 'idle'; };
    const from = r => Object.keys(r.doors).find(s => A.RUN.rooms[r.doors[s]].type !== 'secret') || Object.keys(r.doors)[0];
    const freshRun = async (cls = 'spear') => { A.pickClass(cls); await A.loadClassBody(cls); A.pickClass(cls); await startRun(); };
    const dmgOf = (e, n = 10) => { const h = e.hp; A.damageEnemy(e, n, V(0, 1), 1); return h - e.hp; };
    const near = (a, b, tol = 0.012) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
    const rnd0 = Math.random;
    const pressG = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' })); };
    const waitCards = () => { for (let k = 0; k < 80 && CD.LIVE.some(c => c.state === 'rise'); k++) A.tick(5); };
    const standBy = (c, d) => { walkTo(c.root.position.x, c.root.position.z + d); A.tick(3); };
    const panel = () => document.querySelector('.apanel');
    const panelOn = () => !!panel() && !panel().hidden;
    // 지금 방에 카드 한 장짜리 묶음을 열어 실제로 걸어가 G로 얻는다 (월드 카드 경로 그대로)
    const grant = id => {
      const r = A.RUN.room, keep = r.offer; r.offer = { src: 'midboss', ids: [id], gone: [false], done: false, price: [0] };
      CD.showOffer(r, {}); waitCards(); const c = CD.LIVE.find(x => x.id === id); standBy(c, 0.8); pressG(); A.tick(40); r.offer = keep;
    };
    A.pickRegion('keep'); // 지역 검사(3)가 마지막에 해안을 골라 둔다: 물웅덩이가 이동 거리 측정을 흔들지 않게 성채로

    // 1 · 던전 생성: 200번 만들어 방 수 · 유형 구성 · 연결 확인
    {
      let bad = '', mn = 99, mx = 0, nSecret = 0; const sum = { elite: 0, shop: 0, fight: 0, treasure: 0 }, depthN = {}, preN = {}, postN = {}, keys = new Set();
      for (let i = 0; i < 200; i++) {
        const d = A.genDungeon(), L = d.list, by = t => L.filter(r => r.type === t), why = [];
        mn = Math.min(mn, L.length); mx = Math.max(mx, L.length);
        for (const t in sum) sum[t] += by(t).length;
        const boss = by('boss'), sec = by('secret'), shop = by('shop')[0];
        nSecret += sec.length;
        if (L.length < 8 || L.length > 10) why.push('방 수 ' + L.length);
        if (L[0].type !== 'start' || by('start').length !== 1) why.push('입구');
        if (boss.length !== 1 || Object.keys(boss[0].doors).length !== 1 || boss[0].depth < 3) why.push('보스 자리');
        if (by('elite').length !== 1 || by('shop').length !== 1 || by('fight').length < 4 || by('fight').length > 5 || sec.length > 1 || by('treasure').length) why.push(`구성 중${by('elite').length}상${by('shop').length}전${by('fight').length}비${sec.length}보${by('treasure').length}`);
        if (shop && (Object.keys(shop.doors).length !== 1 || shop.depth < 2 || !shop.cleared)) why.push('상점 자리(막다른 방·깊이 2+)');
        if (L.some(r => r.depth === 1 && r.type !== 'fight')) why.push('입구 옆이 전투방 아님');
        // 12/25 중간 보스 = 깊이 2~3 · 그 방 뒤쪽(지나야 닿는 방)이 아닌 전투방 1~2개 · 뒤쪽 전투방 + 상점 3개 이상
        const el = by('elite')[0];
        if (!el || !el.mini || el.depth < 2 || el.depth > 3) why.push('중간 보스 깊이 ' + (el && el.depth));
        else {
          const back = new Set(), q2 = [el]; while (q2.length) { const x = q2.shift(); for (const s in x.doors) { const o = d.rooms[x.doors[s]]; if (o.depth === x.depth + 1) { back.add(o.key); q2.push(o); } } }
          const pre = by('fight').filter(r => !back.has(r.key)).length, post = by('fight').length - pre + 1;
          depthN[el.depth] = (depthN[el.depth] || 0) + 1; preN[pre] = (preN[pre] || 0) + 1; postN[post] = (postN[post] || 0) + 1;
          if (pre < 1 || pre > 2 || post < 3) why.push(`중간 보스 앞 ${pre}·뒤 ${post}`);
        }
        for (const s of sec) { const host = L.find(r => r.secretDir && r.doors[r.secretDir] === s.key); if (!host || host.type !== 'fight' || s.found || !s.cleared || Object.keys(s.doors).length !== 1) why.push('비밀방 자리'); }
        if (by('fight').some(r => r.cleared)) why.push('전투방 미리 정리됨');
        const seen = new Set([L[0].key]), q = [L[0]];
        while (q.length) { const r = q.shift(); for (const s in r.doors) { const o = d.rooms[r.doors[s]]; if (o.doors[OPPS[s]] !== r.key) why.push('한쪽 문'); if (!seen.has(o.key)) { seen.add(o.key); q.push(o); } } }
        if (seen.size !== L.length) why.push('끊긴 방');
        keys.add(L.map(r => r.key + r.type[0]).join('|'));
        if (why.length) bad = `#${i} ${why.join(',')}`;
      }
      ok('던전 생성: 방 8~10개 · 전투4~5/중간 보스1/상점1/비밀0~1/보스 (200번)', !bad && nSecret > 60 && nSecret < 200, bad || `방 ${mn}~${mx}개 · 평균 전투 ${(sum.fight / 200).toFixed(1)} · 비밀방 ${nSecret}/200판`);
      ok('중간 보스 앞당김: 깊이 2~3 · 앞쪽 전투방 1~2 · 뒤쪽 전투방+상점 3+ (서로 다른 지도 200개)', !bad && keys.size >= 190,
        `서로 다른 지도 ${keys.size}/200 · 중간 보스 깊이 ${JSON.stringify(depthN)} · 앞쪽 전투방 ${JSON.stringify(preN)} · 뒤쪽 기회 ${JSON.stringify(postN)}`);
    }

    // 2~4 · 일반 전투방: 진입 → 1웨이브 → 처치 → 2웨이브 → 처치 → 문 열림 · 보상 없음(재화는 중간 보스만)
    await freshRun(); A.P.hp = A.P.maxHp = 1e6;
    let R = A.RUN, B0 = R.build;
    const fr = R.list.filter(r => r.type === 'fight').sort((a, b) => b.depth - a.depth)[0];
    A.enterRoom(fr.key, from(fr));
    const lock0 = Object.keys(fr.doors).every(s => A.doorState(s) === 'lock');
    A.tick(150);
    const waves = A.raid.waves, w1 = alive(), total = waves ? waves[0].length + waves[1].length : 0;
    ok('일반 전투방 진입 · 1웨이브 적 생성 · 문 잠김', waves && waves.length === 2 && total >= 3 && total <= 6 && w1.length === waves[0].length && w1.every(e => e.type !== 'mini' && e.type !== 'boss' && e.kind !== 'monster') && lock0 && !A.raid.clear,
      `깊이 ${fr.depth} · 웨이브 ${waves && waves.map(w => w.length).join('+')} · 지금 ${w1.length}마리(${w1.map(e => e.type).join(',')}) · 문 잠김 ${lock0}`);
    for (const e of alive()) A.damageEnemy(e, 1e7, V(0, 1), 1);
    A.tick(20);
    const gapClear = A.raid.clear, gapLock = Object.keys(fr.doors).every(s => A.doorState(s) === 'lock');
    A.tick(160);
    const w2 = alive();
    ok('1웨이브 처치 → 2웨이브 생성', A.raid.waveI === 1 && w2.length === waves[1].length && !gapClear && gapLock && !fr.cleared, `웨이브 ${A.raid.waveI + 1}/2 · ${w2.length}마리(${w2.map(e => e.type).join(',')}) · 사이에 문 잠김 ${gapLock}`);
    killAll(); A.tick(90);
    const doors = Object.keys(fr.doors).filter(s => R.rooms[fr.doors[s]].type !== 'secret').map(s => A.doorState(s));
    ok('모든 적 처치 → 문 열림 · 재화·아이템 드롭 없음 · 카드 없음', fr.cleared && A.raid.clear && doors.includes('open') && doors.every(s => s === 'open' || s === 'seal') && LT.DROPS.length === 0 && B0.coins === 0 && CD.LIVE.length === 0 && !fr.offer,
      `문 ${doors.join(',')} · 바닥 ${LT.DROPS.length} · 코인 ${B0.coins} · 카드 ${CD.LIVE.length}`);

    // 5 · 상점은 중간 보스 전엔 봉인 (막다른 방이라 다른 길은 막지 않음)
    const shop = R.list.find(r => r.type === 'shop'), shopHost = R.rooms[Object.values(shop.doors)[0]], toShop = Object.keys(shopHost.doors).find(s => shopHost.doors[s] === shop.key);
    // 상점이 중간 보스방에 바로 붙은 지도면, 그 문은 중간 보스와 싸우는 동안 잠겨 있다가 처치와 함께 열린다 (봉인을 볼 틈이 없음)
    let shopSealed = null;
    if (shopHost.type !== 'elite') { shopHost.cleared = true; A.enterRoom(shopHost.key, null); A.tick(10); shopSealed = A.doorState(toShop); }

    // 6 · 중간 보스방: MINIS 보스 → 처치 → 코인 + 증강 카드 3장이 방 안에 실물로 (전체 화면 창 없음)
    const el = R.list.find(r => r.type === 'elite');
    A.enterRoom(el.key, from(el)); A.tick(150);
    if (shopHost === el) shopSealed = A.doorState(toShop);
    const mini = alive().find(e => e.type === 'mini'), bar = !document.getElementById('bossbar').hidden, barName = document.getElementById('bossName').textContent;
    killAll(); A.tick(30); waitCards(); A.tick(30);
    const ids = el.offer && el.offer.ids, inScene = CD.LIVE.every(c => c.root.parent === A.GAME.G.scene && c.root.visible);
    ok('중간 보스 처치 → 코인 지급 · 카드 3장 월드 오브젝트로 생성', !!mini && bar && barName === el.mini.name && el.cleared && B0.coins === AU.MIDBOSS_COINS && CD.LIVE.length === 3 && new Set(ids).size === 3 && inScene && !A.cardOpen && document.getElementById('cards').hidden,
      `${el.mini.name} · 코인 ${B0.coins} · 카드 ${ids && ids.map(id => AU.AUGMENTS[id].name + '(' + AU.GRADES[AU.AUGMENTS[id].grade].name + ')').join(', ')} · 장면 안 ${inScene} · 전체 화면 창 ${A.cardOpen}`);
    // 카드는 문 앞·벽에 겹치지 않고, 몸이 없어 이동을 막지 않음
    {
      const ps = CD.LIVE.map(c => c.root.position), inside = ps.every(p => Math.abs(p.x) < el.hw - 2 && Math.abs(p.z) < el.hd - 2);
      const offDoor = ps.every(p => Object.keys(el.doors).every(s => { const [dx, dz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[s]; return Math.hypot(p.x - dx * el.hw, p.z - dz * el.hd) > 3; }));
      const p0 = ps[1]; walkTo(p0.x - 2, p0.z); A.P.walkV.set(0, 0, 0); A.setAim(Math.PI / 2); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' })); A.tick(40); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' })); A.setAim(null);
      const passed = A.P.pos.x > p0.x + 0.5;
      ok('카드 배치: 벽·문과 떨어짐 · 플레이어가 카드를 지나갈 수 있음', inside && offDoor && passed, `카드 ${ps.map(p => `(${p.x.toFixed(1)},${p.z.toFixed(1)})`).join(' ')} · 방 ${el.hw.toFixed(1)}×${el.hd.toFixed(1)} · 가운데 카드를 지나감 ${passed}`);
      A.tick(30);
    }
    // 7 · 근접 설명: 멀리서는 등급 표식만, 가까이 가면 설명(이름·등급·효과·보유·변화) · 멀어지면 사라짐 · 두 카드 사이에서 깜빡이지 않음
    {
      const c = CD.LIVE[0], A0 = AU.AUGMENTS[c.id];
      standBy(c, 6); const farPanel = panelOn(), chips = [...document.querySelectorAll('.achip')].filter(x => !x.hidden).map(x => x.textContent);
      standBy(c, 2.4); const t = panel().textContent;
      const hasAll = t.includes(AU.nameAt(A0, 1)) && t.includes(AU.GRADES[A0.grade].name) && /보유|처음 얻는/.test(t) && !!panel().querySelector('.ap-chg') && /더 가까이/.test(t);
      standBy(c, 7); const gone = !panelOn();
      // 0번과 1번 카드 사이 한가운데에서 30프레임: 설명 대상이 바뀌지 않음
      const c1 = CD.LIVE[1], mx = (c.root.position.x + c1.root.position.x) / 2; walkTo(mx, c.root.position.z + 1); A.tick(1);
      const f0 = CD.focused(); let flips = 0, prev = f0;
      for (let k = 0; k < 30; k++) { A.P.pos.x = mx + (k % 2 ? 0.05 : -0.05); A.tick(1); if (CD.focused() !== prev) { flips++; prev = CD.focused(); } }
      // 12/25: 멀리서도 등급 아래에 카드 이름 (3장 비교)
      const chipNames = CD.LIVE.every(x => chips.some(t => t.includes(AU.GRADES[x.a.grade].name) && t.includes(AU.nameAt(x.a, (B0.stacks[x.id] || 0) + 1))));
      ok('근접 설명: 멀리=등급+이름 · 가까이=이름·등급·효과·보유·변화 · 멀어지면 숨김 · 사이에서 안 깜빡임', !farPanel && chips.length === 3 && chipNames && hasAll && gone && flips === 0 && document.querySelectorAll('.apanel').length === 1,
        `멀리 패널 ${farPanel} · 표식 ${chips.join('/')} · 설명 「${t.replace(/\s+/g, ' ').slice(0, 90)}…」 · 멀어지면 숨김 ${gone} · 깜빡임 ${flips}`);
    }
    // 8 · 고르기 전 나갔다 오기: 같은 카드가 같은 자리에 (다시 굴리지 않음 · 중복 생성 없음)
    {
      const before = CD.LIVE.map(c => c.id + '@' + c.root.position.x.toFixed(2)).join(','), back = R.rooms[el.doors[from(el)]];
      A.enterRoom(back.key, OPPS[from(el)]); A.tick(10); const away = CD.LIVE.length;
      A.enterRoom(el.key, from(el)); A.tick(10); A.enterRoom(back.key, OPPS[from(el)]); A.tick(5); A.enterRoom(el.key, from(el)); waitCards();
      const after = CD.LIVE.map(c => c.id + '@' + c.root.position.x.toFixed(2)).join(',');
      ok('고르기 전 방을 나갔다 와도 같은 카드 3장 (중복·초기화 없음)', away === 0 && after === before && CD.LIVE.length === 3 && el.offer.ids.join() === ids.join(), `나간 동안 ${away}장 · 전 ${before} · 후 ${after}`);
    }
    // 9 · 상호작용 거리 · 획득: 설명 범위여도 손이 닿아야 얻음 · 하나 고르면 나머지 둘은 사라짐 · 효과 즉시
    {
      // 얻으면 능력치가 바로 바뀌는 카드로 (프리즘 공명은 다른 증강이 없으면 아직 변화가 없음)
      const c = CD.LIVE.find(x => CD.changeLines(B0.stacks, x.id).length) || CD.LIVE[0], id = c.id, n0 = B0.stacks[id] || 0, st0 = RS.buildStats(B0);
      standBy(c, CD.PICK_R + 0.6); pressG(); A.tick(2); const farTake = (B0.stacks[id] || 0) !== n0;
      standBy(c, CD.PICK_R - 0.3); const act = panel().querySelector('.ap-act.on')?.textContent || '';
      pressG(); A.tick(3); const fading = CD.LIVE.filter(x => x.state === 'fade').length;
      A.tick(60);
      const note = document.querySelector('.rh-pick:not(.out)')?.textContent || '', st1 = RS.buildStats(B0);
      ok('손 닿는 거리에서 G → 획득 · 나머지 2장 사라짐 · 효과 즉시 · 알림', !farTake && /획득/.test(act) && B0.stacks[id] === n0 + 1 && fading === 2 && CD.LIVE.length === 0 && el.offer.done && JSON.stringify(st0) !== JSON.stringify(st1) && note.includes(AU.AUGMENTS[id].name),
        `멀리서 G ${farTake ? '얻음(X)' : '안 됨'} · 버튼 「${act}」 · ${AU.AUGMENTS[id].name} ×${B0.stacks[id]} · 사라지는 카드 ${fading} · 알림 「${note.slice(0, 40)}」`);
      const back = R.rooms[el.doors[from(el)]];
      A.enterRoom(back.key, OPPS[from(el)]); A.tick(5); A.enterRoom(el.key, from(el)); A.tick(30);
      ok('고른 뒤 다시 와도 카드 없음 (보상 한 번만)', CD.LIVE.length === 0 && B0.stacks[id] === n0 + 1, `카드 ${CD.LIVE.length}`);
    }
    // 10 · 상점: 중간 보스 처치 뒤 열림 → 3장 진열(가격) → 코인 부족이면 못 삼 → 사면 코인 차감·그 카드만 사라짐 → 나가면 진열 사라짐
    {
      A.enterRoom(shopHost.key, null); A.tick(10); const shopOpen = A.doorState(toShop);
      A.enterRoom(shop.key, OPPS[toShop]); waitCards(); A.tick(10);
      const of = shop.offer, prices = of.price, chipsTxt = [...document.querySelectorAll('.achip')].map(x => x.textContent).join('/');
      const okPrices = of.ids.every((id, i) => prices[i] === AU.PRICE[AU.AUGMENTS[id].grade]) && CD.LIVE.length === 3 && of.ids.every(id => !AU.AUGMENTS[id].src || AU.AUGMENTS[id].src.includes('shop'));
      const i0 = prices.indexOf(Math.max(...prices)), c0 = CD.LIVE.find(c => c.i === i0);
      B0.coins = prices[i0] - 1; B0.ver++; standBy(c0, 1); const poorTxt = panel().textContent; pressG(); A.tick(5);
      const poorOk = B0.coins === prices[i0] - 1 && !of.gone[i0] && /코인 부족/.test(poorTxt);
      B0.coins = prices[i0] + 7; B0.ver++; const n0 = B0.stacks[c0.id] || 0; standBy(c0, 1); const buyTxt = panel().textContent; pressG(); A.tick(60);
      const bought = B0.coins === 7 && of.gone[i0] && B0.stacks[c0.id] === n0 + 1 && CD.LIVE.length === 2 && !of.done;
      ok('상점: 중간 보스 전 봉인 → 처치 후 열림 · 진열 3장 가격 · 코인 부족 거절 · 구매 시 차감·그 카드만 사라짐', shopSealed === (shopHost === el ? 'lock' : 'seal') && shopOpen === 'open' && okPrices && poorOk && bought && /구매/.test(buyTxt),
        `문 ${shopSealed}→${shopOpen} · 진열 ${of.ids.map((id, i) => AU.AUGMENTS[id].name + ' ' + prices[i]).join(', ')} · 표식 ${chipsTxt} · 부족 ${poorOk} · 구매 후 코인 ${B0.coins} · 남은 진열 ${CD.LIVE.length}`);
      A.enterRoom(shopHost.key, toShop === 'N' ? 'S' : toShop === 'S' ? 'N' : toShop === 'E' ? 'W' : 'E'); A.tick(5); A.enterRoom(shop.key, OPPS[toShop]); A.tick(30);
      ok('상점을 나가면 남은 진열은 사라짐 (돌아와도 없음 · 산 것은 유지)', of.done && CD.LIVE.length === 0 && B0.stacks[c0.id] === n0 + 1, `진열 ${CD.LIVE.length} · done ${of.done}`);
    }
    // 11 · 비밀방: 지도·벽에 숨어 있음 → 호스트 전투방 정리 → 금 간 벽 앞에서 공격 → 문이 생김 → 특별한 카드 3장 중 하나 무료
    {
      for (let i = 0; i < 40 && !A.RUN.list.some(r => r.type === 'secret'); i++) await freshRun();
      R = A.RUN; const b = R.build; A.P.hp = A.P.maxHp = 1e6;
      const sc = R.list.find(r => r.type === 'secret'), host = sc && R.list.find(r => r.secretDir && r.doors[r.secretDir] === sc.key), s = host && host.secretDir;
      if (!sc) ok('비밀방 생성', false, '40판 동안 없음');
      else {
        A.enterRoom(host.key, from(host)); A.tick(150);
        const hiddenMap = !document.querySelector('#minimap i.secret');
        killAll(); A.tick(60);
        // 정리된 뒤에도 그 벽은 막혀 있음 (문이었다면 열린 문으로 빠져나감)
        const wallNoGap = (() => { const at = RM.secretDoorAt(host), p = V(at.x * 1.25, at.z * 1.25), out = A.confine(p, 0.4, true); return !out && Math.abs(p.x) < host.hw && Math.abs(p.z) < host.hd; })();
        const at = RM.secretDoorAt(host), inX = Math.sign(at.x), inZ = Math.sign(at.z);
        walkTo(at.x - inX * 4, at.z - inZ * 4); A.act('light'); A.tick(30); const farFound = sc.found;
        walkTo(at.x - inX * 1.4, at.z - inZ * 1.4); A.tick(2); A.act('light'); A.tick(30);
        const found = sc.found, mapNow = !!document.querySelector('#minimap i.secret'), st = A.doorState(s);
        A.enterRoom(sc.key, OPPS[s]); waitCards(); A.tick(10);
        const of = sc.offer, grades = of.ids.map(id => AU.AUGMENTS[id].grade);
        const c = CD.LIVE[1], id = c.id, coins0 = b.coins; standBy(c, 1); pressG(); A.tick(60);
        ok('비밀방: 숨은 문(지도·벽) → 정리 후 금 간 벽 공격 → 열림 → 희귀 이상 카드 3장 · 하나 무료 · 나머지 사라짐',
          hiddenMap && wallNoGap && !farFound && found && mapNow && st === 'open' && of.ids.length === 3 && grades.every(g => g >= 3) && b.stacks[id] >= 1 && b.coins === coins0 && CD.LIVE.length === 0 && of.done,
          `처음 지도 숨김 ${hiddenMap} · 벽 막힘 ${wallNoGap} · 멀리서 공격 ${farFound ? '열림(X)' : '안 열림'} · 가까이 ${found} · 문 ${st} · 카드 ${of.ids.map(i => AU.AUGMENTS[i].name + '(' + AU.GRADES[AU.AUGMENTS[i].grade].name + ')').join(', ')} · 얻음 ${AU.AUGMENTS[id].name} · 코인 ${coins0}→${b.coins}`);
      }
    }

    // 12 · 예전 아이템 11종 = 증강 카드 11장 → 실제 전투 수치 (엔진의 피해·피격·이동·공속·쿨다운에서 직접 잰다)
    {
      await freshRun(); A.P.hp = A.P.maxHp = 1e6;
      const b = A.RUN.build, rows = [];
      const give = id => { RS.addAugment(b, id); };
      const take = id => { delete b.stacks[id]; b.augs = b.augs.filter(x => x !== id); b.ver++; };
      const dummy = () => { const e = A.spawnEnemy('brute', 4, 4); A.tick(80); e.pos.set(4, 0, 4); e.hp = e.maxHp = 1e9; return e; };
      const e = dummy();
      const measure = (id, fn) => { const a = fn(); give(id); const c = fn(); take(id); return [a, c]; };
      const from11 = Object.values(AU.AUGMENTS).filter(a => a.from).map(a => a.from);
      Math.random = () => 0.99; // 치명타 없음
      let [a, c] = measure('whetstone', () => dmgOf(e)); rows.push(['벼린 숫돌 공격력', a, c, near(c / a, 1.10)]);
      [a, c] = measure('slayer', () => dmgOf(e)); rows.push(['처형인의 문장(일반 적엔 그대로)', a, c, near(c / a, 1)]);
      e.type = 'mini'; [a, c] = measure('slayer', () => dmgOf(e)); e.type = 'brute'; rows.push(['처형인의 문장(중간 보스)', a, c, near(c / a, 1.2)]);
      // 12/25 수치: 매의 눈 +14%p · 맹수의 송곳니 +70% (사양 값 그대로 확인)
      const hkC = AU.AUGMENTS.hawkeye.fx.critC, bfM = AU.AUGMENTS.beastfang.fx.critM;
      Math.random = () => 0.28; // 기본 15%로는 치명타 아님, +14%p(29%)면 치명타
      [a, c] = measure('hawkeye', () => dmgOf(e)); rows.push([`매의 눈 치명타 확률(+${Math.round(hkC * 100)}%p)`, a, c, near(c / a, 1.8) && hkC === 0.14]);
      Math.random = () => 0; // 늘 치명타
      [a, c] = measure('beastfang', () => dmgOf(e)); rows.push([`맹수의 송곳니 치명타 피해(+${Math.round(bfM * 100)}%)`, a, c, near(c / a, 2.5 / 1.8) && bfM === 0.70]);
      Math.random = () => 0.99;
      give('afterimage'); const dBefore = dmgOf(e); A.act('dash'); A.tick(3); const dAfter = dmgOf(e); A.tick(170); const dLater = dmgOf(e); take('afterimage');
      rows.push(['잔상 깃털 구르기 후', dBefore, dAfter, near(dAfter / dBefore, 1.3) && near(dLater / dBefore, 1)]);
      Math.random = rnd0;
      const hurt = () => { A.P.inv = 0; A.P.state = 'idle'; const h = A.P.hp; A.hurtPlayer(20, V(1, 0)); const d = h - A.P.hp; A.tick(70); return d; };
      [a, c] = measure('ironplate', hurt); rows.push(['강철 흉갑 받는 피해', a, c, near(c / a, 0.92)]);
      const killHeal = () => { const k = A.spawnEnemy('sword', -4, 4); A.tick(80); A.P.hp = 500; A.damageEnemy(k, 1e7, V(0, 1), 1); const g = A.P.hp - 500; A.tick(30); return g; };
      [a, c] = measure('bloodcup', killHeal); rows.push(['흡혈 성배 처치 회복', a, c, a === 0 && c === 4]);
      e.dead = true; A.damageEnemy(e, 1e10, V(0, 1), 1); A.tick(60);
      // 최대 체력: 실제 월드 카드를 걸어가 G로 얻음
      A.P.maxHp = A.CLS.hp + A.GAME.hpBonus(); A.P.hp = A.P.maxHp - 30; const mh0 = A.P.maxHp, h0 = A.P.hp;
      grant('heartstone');
      rows.push(['붉은 심장석 최대 체력(카드로 얻음)', mh0, A.P.maxHp, A.P.maxHp === mh0 + 20 && A.P.hp === h0 + 20]);
      take('heartstone'); A.P.hp = A.P.maxHp = 1e6;
      const walk = () => { A.setAim(Math.PI / 2); walkTo(-6, 0); A.P.walkV.set(0, 0, 0); A.tick(5); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' })); A.tick(60); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' })); const x = A.P.pos.x + 6; A.tick(30); return x; };
      [a, c] = measure('windboots', walk); rows.push(['바람 장화 이동 거리(1초)', a, c, near(c / a, 1.08, 0.02)]);
      A.setAim(null);
      const swing = () => { A.tick(90); walkTo(0, 0); A.act('light'); A.tick(6); const t = A.P.t; A.tick(90); return t; };
      [a, c] = measure('quickwrap', swing); rows.push(['가벼운 손목띠 동작 속도', a, c, near(c / a, 1.08, 0.02)]);
      const cds = () => { const out = []; for (const s of [0, 1, 2]) { A.P.ultMax = A.P.chgMax = 0; A.P.ultCd = A.P.chgCd = 0; A.skillDown(s); A.tick(45); A.skillUp(s); A.tick(60); out.push(A.P.ultMax || A.P.chgMax || 0); } A.P.ultCd = A.P.chgCd = 0; return out; };
      const cd0 = cds(); give('hourglass'); const cd1 = cds(); take('hourglass');
      const cdOk = cd0.some(v => v > 0) && cd0.every((v, i) => v === 0 ? cd1[i] === 0 : near(cd1[i] / v, 0.88));
      rows.push(['모래시계 스킬 쿨다운', cd0.map(v => v.toFixed(2)).join('/'), cd1.map(v => v.toFixed(2)).join('/'), cdOk]);
      const fmt = v => typeof v === 'number' ? (Math.round(v * 100) / 100) : v;
      ok('예전 아이템 11종 → 증강 카드 · 실제 능력치 변화', rows.every(r => r[3]) && rows.length === 12 && from11.length === 11 && new Set(from11).size === 11, `전환 ${from11.length}종 | ` + rows.map(r => `${r[0]} ${fmt(r[1])}→${fmt(r[2])}${r[3] ? '' : '(X)'}`).join(' | '));
    }

    // 13 · 중첩 · 단계 · 최대치: 같은 카드 두 장 = 효과 두 배 · HUD 배지 / 단계 카드는 I→II→III로 효과가 바뀜 / 최대에 닿으면 다시 안 나옴
    {
      const b = A.RUN.build, e = A.spawnEnemy('brute', 4, 4); A.tick(80); e.pos.set(4, 0, 4); e.hp = e.maxHp = 1e9;
      Math.random = () => 0.99; const d0 = dmgOf(e);
      grant('whetstone'); grant('whetstone');
      const d2 = dmgOf(e); Math.random = rnd0; A.tick(5);
      const badge = [...document.querySelectorAll('.rh-items .rh-it')].map(i => i.textContent).join(',');
      ok('같은 증강 중복 획득 → 중첩(효과 ×2 · HUD 배지)', b.stacks.whetstone === 2 && b.augs.filter(x => x === 'whetstone').length === 1 && near(d2 / d0, 1.2) && /2/.test(badge) && near(A.GAME.stats.atk, 1.2),
        `겹친 수 ${b.stacks.whetstone} · 피해 ${d0.toFixed(1)}→${d2.toFixed(1)} (×${(d2 / d0).toFixed(2)}) · HUD 배지 「${badge}」`);
      e.dead = true; A.damageEnemy(e, 1e10, V(0, 1), 1); A.tick(60);
      const lv = []; for (let k = 0; k < 3; k++) { RS.addAugment(b, 'afterimage'); const s = RS.buildStats(b); lv.push(`${AU.nameAt(AU.AUGMENTS.afterimage, b.stacks.afterimage)}:${s.dodgeAtk}/${s.move.toFixed(2)}/${s.dodgeDur}`); }
      const fourth = RS.addAugment(b, 'afterimage');
      let seen = 0; for (let k = 0; k < 400; k++) for (const src of ['midboss', 'shop', 'secret']) if (RS.rollOffer(b, src).includes('afterimage')) seen++;
      for (let k = 0; k < 3; k++) RS.addAugment(b, 'hourglass'); const hg4 = RS.addAugment(b, 'hourglass');
      ok('단계 카드 I→II→III 전환 · 최대 단계/최대 장수 뒤엔 더 안 쌓이고 안 나옴', lv.join(' ') === '잔상 깃털 I:0.3/1.00/0 잔상 깃털 II:0.45/1.05/0 잔상 깃털 III:0.6/1.08/1' && fourth === 0 && seen === 0 && b.stacks.hourglass === 3 && hg4 === 0 && !RS.canTake(b, 'hourglass'),
        `${lv.join(' · ')} · 4번째 ${fourth} · 다 찬 뒤 등장 ${seen}회 · 모래시계 ${b.stacks.hourglass}장(4번째 ${hg4})`);
      // 프리즘 공명: 다른 증강 종류마다 공격력 +8% · 치명 +2%p (12/25)
      const s0 = RS.buildStats(b), kinds = b.augs.length; RS.addAugment(b, 'resonance'); const s1 = RS.buildStats(b);
      ok('프리즘 공명: 보유한 다른 증강 종류 수만큼 강해짐 (빌드 시너지)', near(s1.atk - s0.atk, 0.08 * kinds) && near(s1.critC - s0.critC, 0.02 * kinds), `다른 종류 ${kinds} · 공격 ×${s0.atk.toFixed(2)}→×${s1.atk.toFixed(2)} · 치명 ${s0.critC.toFixed(2)}→${s1.critC.toFixed(2)}`);
      // 공명 1~18종 계산: 공명 자체 몫 = 종류 수 × (8% · 2%p) · 치명 합계는 상한(CAPS.critC)을 넘지 않음
      {
        const others = Object.keys(AU.AUGMENTS).filter(id => id !== 'resonance'), rowsR = []; let okR = others.length === 18;
        for (const k of [1, 2, 3, 4, 5, 6, 9, 18]) {
          const st = Object.fromEntries(others.slice(0, k).map(id => [id, 1])), a0 = RS.statsOf(st), a1 = RS.statsOf({ ...st, resonance: 1 });
          const rawC = a0.critC + 0.02 * k, capC = Math.min(rawC, RS.CAPS.critC);
          okR = okR && near(a1.atk - a0.atk, 0.08 * k) && near(a1.critC, capC) && a1.critC <= RS.CAPS.critC + 1e-9;
          rowsR.push(`${k}종 공격 ×${a1.atk.toFixed(2)}(공명 +${Math.round((a1.atk - a0.atk) * 100)}%) 치명 +${Math.round(a1.critC * 100)}%p${rawC > RS.CAPS.critC ? `(상한, 계산상 ${Math.round(rawC * 100)})` : ''}`);
        }
        ok('프리즘 공명 1~6·9·18종 능력치 · 치명 상한 적용', okR, rowsR.join(' · '));
      }
    }

    // 14 · 등급 확률은 데이터(ODDS)대로 · 비밀방은 희귀 이상 · 비밀 전용 카드는 비밀방에서만 · 한 묶음 안에 같은 카드 없음
    {
      const N = 4000, rows = [], dup = [], leak = [];
      for (const src of ['midboss', 'shop', 'secret']) {
        const cnt = {}, odds = AU.ODDS[src], tot = Object.values(odds).reduce((a, b) => a + b, 0);
        for (let k = 0; k < N; k++) { const o = RS.rollOffer(null, src); if (new Set(o).size !== o.length) dup.push(src); for (const id of o) if (AU.AUGMENTS[id].src && !AU.AUGMENTS[id].src.includes(src)) leak.push(src + ':' + id); const g = AU.AUGMENTS[o[0]].grade; cnt[g] = (cnt[g] || 0) + 1; }
        const off = Object.keys(odds).map(g => Math.abs((cnt[g] || 0) / N - odds[g] / tot)), worst = Math.max(...off);
        rows.push([src, worst < 0.03 && (src !== 'secret' || !cnt[1] && !cnt[2]) && (src !== 'shop' || !cnt[6]), Object.keys(odds).map(g => `${AU.GRADES[g].name} ${(100 * (cnt[g] || 0) / N).toFixed(1)}%/${(100 * odds[g] / tot).toFixed(0)}%`).join(' ')]);
      }
      ok('등급 확률(데이터대로) · 비밀방 희귀 이상 · 비밀 전용 카드 격리 · 묶음 중복 없음', rows.every(r => r[1]) && !dup.length && !leak.length, rows.map(r => `${r[0]}: ${r[2]}`).join(' | ') + (dup.length ? ' · 중복 ' + dup.length : '') + (leak.length ? ' · 새어 나옴 ' + leak[0] : ''));
    }

    // 15 · 일시정지 화면의 보유 증강 목록 · 던전 HUD · 오른쪽 위 「정리 x/y」 숨김
    {
      const b = A.RUN.build;
      document.getElementById('pauseBtn').click(); await wait(30);
      const pi = document.getElementById('pItems'), rowsP = [...pi.querySelectorAll('.pi-row')].map(r => r.textContent);
      const hud = document.querySelector('.runhud');
      ok('일시정지 화면에 보유 증강 목록(등급·효과·중첩/단계)', A.paused && !pi.hidden && rowsP.length === b.augs.length && rowsP.some(t => t.includes('벼린 숫돌') && t.includes('×2')) && rowsP.some(t => t.includes('잔상 깃털 III') && t.includes('3/3단계')) && pi.textContent.includes(`코인 ${b.coins}`) && /보유 증강/.test(pi.textContent),
        rowsP.join(' / '));
      document.getElementById('pResume').click(); await wait(30); A.tick(2);
      ok('던전 HUD(층·방 진행·코인·증강)', !hud.hidden && /1층/.test(hud.textContent) && hud.querySelectorAll('.rh-it').length === b.augs.length && hud.querySelector('.coin b').textContent === String(b.coins), hud.textContent.replace(/\s+/g, ' ').trim());
      const stat = document.getElementById('stageL').parentElement, trText = document.querySelector('.hud.tr').innerText.replace(/\s+/g, ' ');
      ok('오른쪽 위 「정리 x/y」 숨김 · 시간·점수 유지', stat.hidden && getComputedStyle(stat).display === 'none' && /TIME/i.test(trText) && /SCORE/i.test(trText), trText);
    }

    // 16 · 모바일: 손 닿는 카드가 있을 때만 「획득」/「구매」 버튼 · 누르면 얻음
    {
      const b = A.RUN.build, r = A.RUN.room, pad = document.querySelector('#touch .pad.act');
      r.offer = { src: 'shop', ids: ['windboots'], gone: [false], done: false, price: [30] }; b.coins = 30; b.ver++;
      CD.showOffer(r, {}); waitCards(); const c = CD.LIVE[0];
      standBy(c, 5); A.tick(2); const hidFar = pad.hidden;
      standBy(c, 1); A.tick(2); const shown = !pad.hidden && pad.textContent === '구매';
      const n0 = b.stacks.windboots || 0; pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); A.tick(40);
      ok('모바일 버튼: 카드에 손이 닿을 때만 표시 · 누르면 구매/획득', !!pad && hidFar && shown && b.stacks.windboots === n0 + 1 && b.coins === 0 && pad.hidden, `멀리 숨김 ${hidFar} · 가까이 「${pad && pad.textContent}」 ${shown} · 구매 ${b.stacks.windboots - n0} · 코인 ${b.coins}`);
      r.offer = null;
    }

    // 17 · 카드 GPU: 카드 3장 생성 → 하나 얻음(나머지 사라짐) → 방 다시 짓기를 20번 → 지오메트리·재질·텍스처가 쌓이지 않음
    //   카드 그림(텍스처)·재질은 카드 종류마다 하나씩 만들어 계속 쓰는 캐시(19종이 상한)라, 기준점을 잡기 전에 모든 종류를 한 번씩 그려 둔다.
    //   판정은 방 20회 왕복과 같은 규칙: 방 자체 지오메트리를 뺀 값의 앞 5번·뒤 5번 평균 차 ≤ 6 · 재질 ≤ 6 · 텍스처 ≤ 2
    {
      const gpu = () => { A.draw(); const g = A.gpuMem; return { geo: g.geometries - A.leftovers.roomGeo, tex: g.textures, mat: g.matUses }; };
      const b = A.RUN.build, st = A.RUN.list[0], s = Object.keys(st.doors)[0];
      const round = ids => {
        b.stacks = {}; b.augs = []; b.ver++; A.P.hp = A.P.maxHp = 1e6;
        const r = A.RUN.room; r.offer = null;
        if (ids) { r.offer = { src: 'midboss', ids, gone: ids.map(() => false), done: false, price: ids.map(() => 0) }; CD.showOffer(r, { fresh: true }); }
        else CD.openOffer(r, 'midboss', b, { fresh: true });
        waitCards();
        for (const c of CD.LIVE) c.root.position.set(c.root.position.x, 0, 2); // 카메라 안에서 그려지게
        A.tick(2); A.draw(); standBy(CD.LIVE[0], 1); pressG(); A.tick(90); A.draw();
        const left = CD.LIVE.length; r.offer = null; A.enterRoom(st.key, s); A.tick(5); A.enterRoom(st.key, OPPS[s]); A.tick(120); // 같은 방을 다시 지음(전투방은 적 몸이 GPU 수를 흔들어서)
        return left;
      };
      A.enterRoom(st.key, OPPS[s]); A.tick(5);
      const all = Object.keys(AU.AUGMENTS); for (let k = 0; k < all.length; k += 3) round(all.slice(k, k + 3)); // 예열: 모든 카드 종류 한 번씩
      let g0 = null; const trail = []; let objOk = true;
      for (let i = 0; i < 20; i++) {
        if (round(null)) objOk = false;
        if (i === 1) g0 = gpu();
        if (i >= 1) trail.push(gpu().geo);
      }
      const g1 = gpu(), sceneCards = CD.sceneCount(), avg = a => a.reduce((x, y) => x + y, 0) / a.length, gA = avg(trail.slice(0, 5)), gB = avg(trail.slice(-5));
      ok('메모리(카드 생성·획득·방 이동 20번)', objOk && gB - gA <= 6 && g1.mat - g0.mat <= 6 && g1.tex - g0.tex <= 2 && sceneCards === 0 && document.querySelectorAll('.achip').length === 0,
        `방 밖 geo 평균 ${gA.toFixed(1)}→${gB.toFixed(1)} (${trail.join(',')}) · tex ${g0.tex}→${g1.tex} · 재질 ${g0.mat}→${g1.mat} · 카드 종류 ${all.length} · 남은 카드 오브젝트 ${sceneCards} · 표식 ${document.querySelectorAll('.achip').length}`);
    }

    // 18 · 보스방: 전투방·중간 보스가 남아 있으면 봉인 → 다 정리하면 열림 → 문을 걸어서 지남 → 기존 3페이즈 보스 처치 → 클리어
    {
      R = A.RUN; const b = R.build, boss = R.list.find(r => r.type === 'boss'), s = Object.keys(boss.doors)[0], nb = R.rooms[boss.doors[s]], toBoss = OPPS[s];
      for (const r of R.list) if (r.type === 'fight' || r.type === 'elite') r.cleared = r !== nb ? true : r.cleared;
      nb.cleared = true;
      const anyLeft = R.list.find(r => (r.type === 'fight' || r.type === 'elite') && r !== nb); if (anyLeft) anyLeft.cleared = false;
      A.enterRoom(nb.key, toBoss === 'N' ? 'S' : toBoss === 'S' ? 'N' : toBoss === 'E' ? 'W' : 'E'); A.tick(30);
      const sealed = A.doorState(toBoss);
      if (anyLeft) anyLeft.cleared = true; A.tick(5);
      const opened = A.doorState(toBoss);
      const horiz = toBoss === 'N' || toBoss === 'S', sign = toBoss === 'N' || toBoss === 'W' ? -1 : 1;
      A.P.hp = A.P.maxHp = 1e6;
      if (horiz) walkTo(0, sign * (nb.hd + 1.2)); else walkTo(sign * (nb.hw + 1.2), 0);
      A.tick(1); await wait(350); A.tick(240);
      const inBoss = A.RUN.room === boss, bossE = alive().find(e => e.type === 'boss'), bar = document.getElementById('bossName').textContent;
      for (let k = 0; k < 12 && !A.raid.clear; k++) { for (const e of alive()) A.damageEnemy(e, 1e7, V(0, 1), 1); A.tick(200); }
      for (let k = 0; k < 400 && document.getElementById('overlay').hidden; k++) A.tick(1);
      const won = !document.getElementById('overlay').hidden && /CLEAR/.test(document.getElementById('ovTitle').textContent), txt = document.getElementById('ovText').textContent;
      ok('보스방 봉인 → 열림 → 진입 → 기존 3페이즈 보스 처치 → 원정 클리어(빌드 요약) · 보스 뒤 카드 없음', sealed === 'seal' && opened === 'open' && inBoss && !!bossE && bar === '흑창 기사단장' && bossE.phaseN === 3 && won && b.over === 'clear' && /원정 클리어/.test(txt) && /증강 \d+종/.test(txt) && CD.LIVE.length === 0 && !boss.offer,
        `봉인 ${sealed} → ${opened} · 보스방 ${inBoss} · 보스 바 「${bar}」 · 마지막 페이즈 ${bossE && bossE.phaseN} · 결과 ${won} · 「${txt.slice(0, 60)}…」`);
      const hadAugs = b.augs.length, hadCoins = b.coins;
      const nRuns = A.RUN.build.n; document.getElementById('startBtn').click(); for (let i = 0; i < 100 && !document.getElementById('overlay').hidden; i++) await wait(50); A.tick(5);
      const nb2 = A.RUN.build, S = A.GAME.stats, hudN = document.querySelectorAll('.rh-items .rh-it').length;
      ok('원정 클리어 후 새 판: 런 데이터 초기화', hadAugs > 0 && nb2 !== b && nb2.n > nRuns && !nb2.augs.length && !Object.keys(nb2.stacks).length && nb2.coins === 0 && !Object.keys(nb2.temp).length && S.atk === 1 && S.cd === 1 && S.move === 1 && A.P.maxHp === A.CLS.hp + A.GAME.hpBonus() && S.hp === 0 && hudN === 0 && LT.DROPS.length === 0 && CD.LIVE.length === 0,
        `이전 판 증강 ${hadAugs}종 · 코인 ${hadCoins} → 새 판 증강 ${nb2.augs.length} · 코인 ${nb2.coins} · 최대 체력 ${A.P.maxHp} · HUD 증강 ${hudN}`);
    }

    // 19 · 사망 후 새 판: 증강·재화가 남지 않음 (최대 체력도 직업 기본으로)
    {
      const base = A.P.maxHp, b = A.RUN.build;
      for (const id of ['heartstone', 'whetstone', 'windboots']) grant(id);
      RS.addCoins(b, 9);
      const up = A.P.maxHp, atkUp = A.GAME.atkMul();
      A.P.inv = 0; A.P.hp = 1; A.hurtPlayer(50, V(1, 0));
      for (let k = 0; k < 400 && document.getElementById('overlay').hidden; k++) A.tick(1);
      const dead = !document.getElementById('overlay').hidden && b.over === 'dead';
      document.getElementById('startBtn').click(); for (let i = 0; i < 100 && !document.getElementById('overlay').hidden; i++) await wait(50); A.tick(5);
      const nb = A.RUN.build;
      ok('사망 후 새 판: 런 데이터 초기화', dead && up === base + 20 && atkUp > 1 && nb !== b && !nb.augs.length && nb.coins === 0 && A.P.maxHp === base && A.GAME.atkMul() < atkUp && A.GAME.moveMul() === 1,
        `사망 전 최대 체력 ${up} · 공격 ×${atkUp.toFixed(2)} · 코인 ${b.coins} → 새 판 최대 체력 ${A.P.maxHp} · 공격 ×${A.GAME.atkMul().toFixed(2)} · 증강 ${nb.augs.length}`);
      const tb = A.RUN.build; A.toTitle(); A.tick(3);
      ok('타이틀 복귀: build 끝남 · HUD 숨김 · 카드 없음', tb.over === 'title' && A.RUN === null && document.querySelector('.runhud').hidden && LT.DROPS.length === 0 && CD.LIVE.length === 0 && !panelOn(), `끝난 이유 ${tb.over}`);
    }

    // 19-1 · 상점 경제(12/25): 코인 130 · 가격 40/55/75/100/130 · 프리즘 상점 없음 · 실제 진열에서 조합 구매(정확한 차감 · 모자라면 거절)
    {
      await freshRun(); A.P.hp = A.P.maxHp = 1e6;
      const b = A.RUN.build, r = A.RUN.room, rows = [];
      const priceOk = JSON.stringify([1, 2, 3, 4, 5].map(g => AU.PRICE[g])) === '[40,55,75,100,130]' && AU.MIDBOSS_COINS === 130 && AU.ODDS.shop[6] === 0;
      // 진열 하나를 이 방에 열고, 왼쪽부터 차례로 걸어가 G (실제 월드 카드 경로)
      const shopTry = (ids, coins) => {
        clearCardsNow(); b.coins = coins; b.ver++;
        r.offer = { src: 'shop', ids, gone: ids.map(() => false), done: false, price: ids.map(id => AU.PRICE[AU.AUGMENTS[id].grade]) };
        CD.showOffer(r, {}); waitCards(); const got = [];
        for (const id of ids) { const c = CD.LIVE.find(x => x.id === id); const before = b.coins; standBy(c, 0.8); pressG(); A.tick(40); got.push(b.coins === before ? `${AU.AUGMENTS[id].name} 거절` : `${AU.AUGMENTS[id].name} −${before - b.coins}`); }
        r.offer = null; clearCardsNow(); return got;
      };
      const clearCardsNow = () => { CD.clearCards(); };
      const t1 = shopTry(['whetstone', 'hawkeye', 'hourglass'], 130);   // 40 + 55 = 95 → 남은 35 < 75 거절
      rows.push(['일반+고급 → 희귀 거절', t1.join(','), b.coins === 35 && /거절/.test(t1[2])]);
      const t2 = shopTry(['aegis'], 130);                                 // 전설 130 = 딱 맞게 → 0
      rows.push(['전설 130 구매', t2.join(','), b.coins === 0 && b.stacks.aegis === 1]);
      const t3 = shopTry(['berserk', 'windboots'], 130);                  // 영웅 100 → 남은 30 < 40 거절
      rows.push(['영웅 → 일반 거절', t3.join(','), b.coins === 30 && b.stacks.berserk === 1 && !b.stacks.windboots]);
      const t4 = shopTry(['quickwrap', 'ironplate', 'heartstone'], 130);  // 40 × 3 = 120 → 10
      rows.push(['일반 3장', t4.join(','), b.coins === 10 && b.stacks.quickwrap === 1 && b.stacks.ironplate === 1 && b.stacks.heartstone === 1]);
      // 조합 전수(상점에 나올 수 있는 등급 1~5의 3장 묶음 35가지): 130코인으로 살 수 있는 최대 장수가 「강한 1장 vs 싼 2~3장」로 갈림
      const P = AU.PRICE, tally = {}; for (let x = 1; x <= 5; x++) for (let y = x; y <= 5; y++) for (let z = y; z <= 5; z++) { const pr = [P[x], P[y], P[z]]; let best = 0; for (let m = 1; m < 8; m++) { const s = [0, 1, 2].filter(j => m >> j & 1); if (s.reduce((t, j) => t + pr[j], 0) <= 130) best = Math.max(best, s.length); } tally[best] = (tally[best] || 0) + 1; }
      ok('상점 경제: 코인 130 · 가격 40/55/75/100/130 · 프리즘 없음 · 조합 구매 정확한 차감 · 모자라면 거절', priceOk && rows.every(x => x[2]),
        `가격 ${[1, 2, 3, 4, 5].map(g => AU.PRICE[g]).join('/')} · 코인 ${AU.MIDBOSS_COINS} | ` + rows.map(x => `${x[0]}: ${x[1]}${x[2] ? '' : '(X)'}`).join(' | ') + ` | 35가지 묶음의 최대 구매 장수 ${JSON.stringify(tally)}`);
    }
    // 19-2 · 단계 카드 다음 단계 등장(데이터 STAGE_ODDS): 상점에서 더 자주, 그래도 확정은 아님
    {
      const b = RS.newBuild(), N = 3000, rate = (n, src) => { delete b.stacks.afterimage; b.augs = []; for (let k = 0; k < n; k++) RS.addAugment(b, 'afterimage'); let s = 0; for (let k = 0; k < N; k++) if (RS.rollOffer(b, src).includes('afterimage')) s++; return s / N; };
      const r0 = rate(0, 'shop'), r1 = rate(1, 'shop'), r2 = rate(2, 'shop'), m1 = rate(1, 'midboss');
      ok('단계 카드: 보유하면 상점에 다음 단계가 더 자주 (확정 아님 · 데이터)', !!AU.STAGE_ODDS && r1 > r0 * 1.4 && r2 > r0 * 1.4 && r1 < 0.6 && r2 < 0.6 && m1 < r1,
        `상점 등장: 미보유 ${(r0 * 100).toFixed(1)}% · I 보유→II ${(r1 * 100).toFixed(1)}% · II 보유→III ${(r2 * 100).toFixed(1)}% · 중간 보스(I 보유) ${(m1 * 100).toFixed(1)}% · STAGE_ODDS ${JSON.stringify(AU.STAGE_ODDS.shop)}`);
    }
    // 19-3 · 비밀방 단서(12/25): 정리 뒤 힌트 문구(알림 + 목표 안내) · 구르기로 부딪혀도 열림(가까이만)
    {
      for (let i = 0; i < 40 && !A.RUN.list.some(r => r.type === 'secret'); i++) await freshRun();
      const R2 = A.RUN, sc = R2.list.find(r => r.type === 'secret'), host = sc && R2.list.find(r => r.secretDir && r.doors[r.secretDir] === sc.key);
      if (!sc) ok('비밀방 힌트 · 구르기', false, '40판 동안 비밀방 없음');
      else {
        A.P.hp = A.P.maxHp = 1e6; A.enterRoom(host.key, from(host)); A.tick(150);
        const before = document.querySelector('.rh-goal')?.textContent || '';
        killAll(); const at = RM.secretDoorAt(host), inX = Math.sign(at.x), inZ = Math.sign(at.z);
        walkTo(at.x - inX * 6, at.z - inZ * 6); A.tick(120);
        const toastTxt = document.getElementById('mapToast').textContent, toastOn = document.getElementById('mapToast').classList.contains('on'), goal = document.querySelector('.rh-goal')?.textContent || '';
        const yaw = Math.atan2(at.x - A.P.pos.x, at.z - A.P.pos.z);
        A.setAim(yaw); A.tick(1); A.act('dash'); A.tick(30); const farDash = sc.found;           // 6m 밖에서 구르면 (끝나도 2.6m 밖) 안 열림
        walkTo(at.x - inX * 2.2, at.z - inZ * 2.2); A.tick(3); A.setAim(Math.atan2(at.x - A.P.pos.x, at.z - A.P.pos.z)); A.tick(1); A.act('dash'); A.tick(30); A.setAim(null);
        const opened = sc.found, goalAfter = document.querySelector('.rh-goal')?.textContent || '';
        ok('비밀방: 정리 뒤 힌트(알림·목표 안내) · 가까이에서 구르면 열림 · 멀리선 안 열림', !before.includes(RM.SECRET_HINT) && toastOn && toastTxt === RM.SECRET_HINT && goal.includes(RM.SECRET_HINT) && !farDash && opened && !goalAfter.includes(RM.SECRET_HINT),
          `정리 전 목표 「${before.slice(0, 24)}」 · 알림 「${toastTxt}」(${toastOn}) · 목표 「${goal.slice(0, 40)}」 · 멀리 구르기 ${farDash ? '열림(X)' : '안 열림'} · 가까이 구르기 ${opened} · 찾은 뒤 목표 「${goalAfter.slice(0, 24)}」`);
      }
    }

    // 20 · 다섯 직업이 실제 전투방에서 진짜 연타로 두 웨이브를 정리 (증강 몇 장을 든 채)
    for (const cls of ['spear', 'dual', 'chain', 'crusher', 'cutter']) {
      await freshRun(cls); A.P.hp = A.P.maxHp = 1e6;
      const b = A.RUN.build; for (const id of ['whetstone', 'quickwrap', 'hawkeye', 'afterimage']) RS.addAugment(b, id);
      const r = A.RUN.list.find(x => x.type === 'fight' && x.depth === 1);
      A.enterRoom(r.key, from(r)); A.tick(150);
      let swings = 0, sawW2 = false;
      for (let i = 0; i < 900 && !A.raid.clear; i++) {
        const e = alive().filter(x => x.state !== 'rise')[0];
        if (!e) { A.tick(10); continue; }
        if (A.raid.waveI === 1) sawW2 = true;
        const [ex, ez] = ahead(1.3); e.pos.set(ex, 0, ez); e.prev.copy(e.pos);
        A.act('light'); A.tick(8); swings++;
      }
      ok(`직업 ${cls} 전투방 2웨이브 실전 정리`, A.raid.clear && r.cleared && sawW2, `휘두름 ${swings}번 · 정리 ${A.raid.clear}`);
    }

    // 한 판 전체(봇): 입구 → 문을 걸어서 지나며 모든 방(중간 보스 → 카드 하나 · 상점 구매 · 비밀방 찾기) → 최종 보스 → 클리어
    {
      let tries = 0; do { await freshRun('spear'); } while (!A.RUN.list.some(r => r.type === 'secret') && ++tries < 30);
      A.P.hp = A.P.maxHp = 1e6;
      R = A.RUN; const b = R.build, log = []; let wolf = false, stuck = '', bought = 0, picked = 0;
      const through = async s => {
        const r = A.RUN.room, horiz = s === 'N' || s === 'S', sign = s === 'N' || s === 'W' ? -1 : 1, was = r.key;
        if (horiz) walkTo(0, sign * (r.hd + 1.2)); else walkTo(sign * (r.hw + 1.2), 0);
        A.tick(1); await wait(320); A.tick(2);
        if (A.RUN.room.key === was) stuck = `${was} → ${s} (${A.doorState(s)})`;
        return A.RUN.room.key !== was;
      };
      const takeCard = c => { if (!c) return false; standBy(c, 1); pressG(); A.tick(60); return true; };
      const play = () => {
        const r = A.RUN.room; A.tick(80);
        if (!r.cleared) killAll(12);
        A.tick(60); waitCards();
        if (r.type === 'elite' || r.type === 'secret') { if (takeCard(CD.LIVE[0])) picked++; }
        if (r.type === 'shop') for (const c of [...CD.LIVE].sort((x, y) => x.of.price[x.i] - y.of.price[y.i])) if (c.of.price[c.i] <= b.coins) { takeCard(c); bought++; }
        if (r.secretDir && !A.RUN.rooms[r.doors[r.secretDir]].found) { const at = RM.secretDoorAt(r); walkTo(at.x - Math.sign(at.x) * 1.4, at.z - Math.sign(at.z) * 1.4); A.tick(2); A.act('light'); A.tick(40); }
        if (A.enemies.some(e => e.kind === 'monster')) wolf = true;
        if (!log.includes(r.key)) log.push(r.key);
      };
      // 방 그래프에서 길 찾기 (찾지 못한 비밀방 문은 길이 아님)
      const pathTo = key => {
        const prev = { [A.RUN.room.key]: null }, q = [A.RUN.room];
        while (q.length) { const r = q.shift(); for (const s in r.doors) { const o = R.rooms[r.doors[s]]; if (o.type === 'secret' && !o.found && r.type !== 'secret') continue; if (!(o.key in prev)) { prev[o.key] = [r.key, s]; q.push(o); } } }
        if (!(key in prev)) return null; const p = []; for (let k = key; prev[k]; k = prev[k][0]) p.unshift(prev[k][1]); return p;
      };
      play();
      for (let guard = 0; guard < 40; guard++) {
        const midDown = R.list.every(r => r.type !== 'elite' || r.cleared);
        const todo = R.list.filter(r => r.type !== 'boss' && !log.includes(r.key) && !(r.type === 'secret' && !r.found) && (r.type !== 'shop' || midDown));
        if (!todo.length) break;
        const ps = todo.map(r => [r, pathTo(r.key)]).filter(x => x[1]).sort((x, y) => x[1].length - y[1].length);
        if (!ps.length) break;
        let okWalk = true; for (const s of ps[0][1]) if (!await through(s)) { okWalk = false; break; }
        if (!okWalk) break;
        play();
      }
      const leftBefore = A.fightsLeft(), path = pathTo(R.list.find(r => r.type === 'boss').key) || [];
      for (const s of path) if (!await through(s)) break;
      const atBoss = A.RUN.room.type === 'boss'; A.tick(240);
      for (let k = 0; k < 12 && !A.raid.clear; k++) { for (const e of alive()) A.damageEnemy(e, 1e7, V(0, 1), 1); A.tick(200); }
      for (let k = 0; k < 400 && document.getElementById('overlay').hidden; k++) A.tick(1);
      const won = !document.getElementById('overlay').hidden && /CLEAR/.test(document.getElementById('ovTitle').textContent);
      const visited = R.list.filter(r => r.visited).length, sec = R.list.find(r => r.type === 'secret');
      ok('한 판 전체: 입구 → 모든 방(중간 보스 카드 · 상점 구매 · 비밀방) → 최종 보스 → 클리어 (문을 걸어서 이동)', won && atBoss && leftBefore === 0 && visited === R.list.length && R.list.length >= 8 && picked >= 1 + (sec ? 1 : 0) && bought >= 1 && b.augs.length >= 2 && !wolf && !stuck,
        `방 ${visited}/${R.list.length} (${R.list.map(r => r.type[0] + (r.visited ? '' : '?')).join('')}) · 고른 카드 ${picked} · 산 카드 ${bought} · 증강 ${b.augs.map(id => AU.nameAt(AU.AUGMENTS[id], b.stacks[id]) + (AU.AUGMENTS[id].levels ? '' : '×' + b.stacks[id])).join(', ')} · 남은 코인 ${b.coins} · 비밀방 ${sec ? (sec.found ? '찾음' : '못 찾음') : '없음'} · 늑대 ${wolf ? '나옴(X)' : '없음'}${stuck ? ' · 막힘 ' + stuck : ''}`);
      A.toTitle();
    }
    Math.random = rnd0;
  }

  // 7 · 보관 코드: 철갑 늑대 사냥(게임 흐름에서는 빠짐, 12/23). 부위·공격·두뇌는 범용 보스 시스템으로 다시 쓰므로 계속 검사한다.
  //   사냥 메뉴(퀘스트·대장간 탭)를 누르는 검사가 있어 이 구간에서만 콘텐츠 스위치를 켠다
  const CT7 = await import('/game/data/content.js');
  if (only === 'run' || only === 'rogue') {} else if (A.GAME) {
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
