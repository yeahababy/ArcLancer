// game/ 모듈의 입구. index.html이 한 번 부른다:  const GAME = (await import('./game/main.js')).init({...엔진});
// 엔진을 G에 연결하고 저장을 읽은 뒤, 엔진이 부를 함수 묶음(GAME)을 돌려준다.
import { connect, G } from './bridge.js';
import { loadSave, writeSave, SAVE_V } from './systems/save.js';
import { statsOf } from './systems/stats.js';
import { monsterAI, animMonster, damageMonster, killMonster } from './monster/entity.js';
import { sweepContact, nearestPart } from './monster/parts.js';
import { cycleLock, lockPoint, lockPart, release } from './systems/lockon.js';
import { HUNT, initHunt, beginHunt, huntUpdate, huntFaint, abortHunt, onDiscover, onMonsterKilled, onMonsterHit, onPartBroken, onPerfectDodge } from './hunt.js';
import { initHub, openHub, closeHub, hubOpen, hubBack, showResult } from './ui/hub.js';
import { injectStyle } from './ui/style.js';
import { QUESTS } from './data/quests.js';
import { CONTENT } from './data/content.js';
import { newBuild, endBuild, addCoins, buildStats, NEUTRAL } from './systems/run.js';
import { clearDrops, updateDrops } from './systems/loot.js';
import * as ROOMS from './systems/rooms.js';
import { initCards, updateCards, clearCards, interact, actLabel } from './systems/cards.js';
import { DODGE_BUFF_T } from './data/augments.js';
import { initRunHud, updateRunHud, notifyPick, resetRunHud, renderPauseItems } from './ui/runhud.js';
import { clearWarnings } from './monster/attacks.js';
import { hideLockHud } from './systems/lockon.js';

export function init(api) {
  connect(api);
  const { save, note } = loadSave();
  if (note && note !== '새 저장') console.warn('[save]', note);
  const persist = () => writeSave(save);
  let S = statsOf(save, G.classId);
  const refreshStats = () => { S = statsOf(save, G.classId); };

  // 모듈 → 엔진 방향으로 쓰는 것도 G에 둔다 (몬스터·사냥 코드가 G.이름으로 부름)
  Object.assign(G, { atkMul: () => S.atk, onPerfectDodge, onDiscover, onMonsterKilled, onMonsterHit, onPartBroken, refreshStats });
  injectStyle();
  initHunt(save, persist, showResult);
  initHub(save, persist);

  // 사냥 중 안내 문구 (남은 전리품 등)
  const prompt = document.createElement('div'); prompt.className = 'hprompt'; prompt.hidden = true; document.body.appendChild(prompt);
  G.setPrompt = html => { if (prompt.innerHTML !== html) prompt.innerHTML = html; prompt.hidden = !html || !G.running; };

  // 타이틀의 「거점」 버튼 (사냥을 뺀 뒤에도 거점 = 야영지 → 출발하면 성채 던전)
  const row = document.querySelector('.title-row');
  if (row) {
    const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.id = 'hubBtn'; b.textContent = CONTENT.hunt ? '사냥 · 거점' : '거점';
    b.style.background = '#ffd27a';
    b.addEventListener('click', () => { G.Snd.init?.(); openHub(); });   // 캠프 화면부터
    row.appendChild(b);
  }

  // 키: Tab = 부위 락온, ESC = 거점에서 한 단계 뒤로(탭 창 → 캠프 → 타이틀). 휠 클릭 = 락온
  // (전리품은 바닥에 떨어진 것을 직접 걸어가 줍는다 — 따로 누르는 키 없음)
  addEventListener('keydown', e => {
    if (hubOpen()) { if (e.key === 'Escape' && !G.running && !document.querySelector('.hb [data-again]')) { hubBack(); e.preventDefault(); } return; }
    if (!G.running || G.paused) return;
    if (e.code === 'Tab') { e.preventDefault(); if (HUNT.on) cycleLock(); }
    if (e.code === 'KeyG' && !e.repeat) interact(); // 증강 카드 얻기·사기 (손 닿는 거리에서)
  });
  addEventListener('pointerdown', e => { if (e.button === 1 && G.running && HUNT.on) { e.preventDefault(); cycleLock(); } });

  // 모바일: 사냥 중에만 보이는 락온 버튼
  const pads = document.querySelector('#touch .pads');
  const huntPads = [];
  if (pads) for (const [txt, fn] of [['락온', () => cycleLock()]]) {
    const p = document.createElement('div'); p.className = 'pad hunt'; p.textContent = txt; p.hidden = true;
    p.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); fn(); });
    pads.appendChild(p); huntPads.push(p);
  }
  // 모바일: 증강 카드에 손이 닿을 때만 보이는 「획득」/「구매」 버튼 (기존 버튼들 위쪽 빈 자리)
  const actPad = document.createElement('div'); actPad.className = 'pad act'; actPad.hidden = true; actPad.textContent = '획득';
  actPad.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); interact(); });
  if (pads) pads.appendChild(actPad);

  // 방을 떠날 때 모듈 쪽 방 물건(바닥 드롭·사라지는 중인 경고)을 치운다. 엔진 clearArena가 부름
  const clearRoomObjects = () => { clearDrops(); clearWarnings(); clearCards(); };

  /* ---- 던전 한 판의 성장 (로그라이크 1단계): 아이템 능력치는 run.js buildStats 한 곳에서 계산해 build가 바뀔 때만 다시 센다.
     던전 밖(거점·사냥)이나 build가 없으면 모두 중립값 → 아이템 전과 같은 전투 */
  initRunHud();
  let BS = NEUTRAL, bsOf = null, bsVer = -1;
  const build = () => { const b = G.RUN && G.RUN.build; return b && !b.over ? b : null; };
  const B = () => { const b = build(); if (!b) return NEUTRAL; if (b !== bsOf || b.ver !== bsVer) { bsOf = b; bsVer = b.ver; BS = buildStats(b); } return BS; };
  const dodgeOn = () => { const b = build(); return !!b && (b.temp.dodgeT || 0) > 0 && B().dodgeAtk > 0; };
  const isBoss = e => e && (e.type === 'boss' || e.type === 'mini');
  const fights = () => (G.RUN && G.RUN.list || []).filter(r => r.type === 'fight' || r.type === 'elite');
  const progress = () => { const f = fights(); return { cleared: f.filter(r => r.cleared).length, total: f.length, floor: (build() || { floor: 1 }).floor }; };
  // 바닥에서 주운 것 → build. 2단계에서 바닥에 남는 것은 동전뿐 (값 0 = 보이기만 하는 동전, 값은 이미 지급됨)
  const onPick = d => {
    const b = build(); if (!b) return;
    if (d.kind === 'coin') addCoins(b, d.value ?? 1);
  };
  // 증강 카드를 얻은 순간 (systems/cards.js): 최대 체력이 바뀌는 카드는 최대·현재 체력을 같이 옮긴다(줄면 현재 체력도 그만큼, 1 아래로는 안 감)
  initCards({
    onGain(id, n, before, after) {
      const dh = after.hp - before.hp;
      if (dh) { G.P.maxHp = Math.max(1, G.P.maxHp + dh); G.P.hp = Math.max(1, Math.min(G.P.maxHp, G.P.hp + dh)); }
    },
    notify: (id, n) => notifyPick(id, n) // 왼쪽 위 HUD 아래 획득 카드
  });
  const goalOf = () => {
    const R = G.RUN, r = R && R.room, raid = G.raid; if (!r) return ['', ''];
    const left = fights().filter(x => !x.cleared).length;
    if (r.type === 'boss') return raid.clear ? ['기사단장 격파 · 원정 클리어', 'done'] : ['최종 보스 · 흑창 기사단장을 쓰러뜨리세요', 'boss'];
    if (r.type === 'shop') return ROOMS.offerLeft(r) ? ['상점 · 카드에 다가가 살펴보고 코인으로 구매', 'reward'] : ['상점 · 진열이 끝났습니다', 'done'];
    if (r.type === 'secret') return ROOMS.offerLeft(r) ? ['비밀 방 · 특별한 카드 하나를 무료로', 'reward'] : ['비밀 방 · 비었음', 'done'];
    if (r.type === 'elite' && r.cleared && ROOMS.offerLeft(r)) return ['증강 카드 3장 · 다가가 살펴보고 하나를 고르세요', 'reward'];
    if (!r.cleared) {
      if (r.type === 'elite') return [`중간 보스 · ${r.mini ? r.mini.name : '방 보스'}`, 'boss'];
      const w = raid.waves ? `${Math.min(raid.waveI + 1, raid.waves.length)}/${raid.waves.length}` : '1/2';
      return [`전투 방 · 웨이브 ${w} · 남은 적 ${G.enemies.filter(e => !e.dead).length}`, ''];
    }
    // 비밀방이 붙은 방을 정리했고 아직 못 찾았으면: 힌트 (12/25)
    if (ROOMS.secretHint(r)) return [`${ROOMS.SECRET_HINT} · ${left ? `남은 전투 방 ${left}개` : '보스의 봉인이 풀렸습니다'}`, 'reward'];
    return [left ? `방 정리 · 남은 전투 방 ${left}개` : '보스의 봉인이 풀렸습니다', left ? 'done' : 'boss'];
  };

  const GAME = {
    G, save, SAVE_V, persist, HUNT, QUESTS, CONTENT,
    // 런 한 판 (systems/run.js): 엔진 newRun이 build를 받고, 판이 끝나는 모든 길(시작·사망·클리어·거점·타이틀)이 endRun을 부른다
    newBuild, clearRoomObjects,
    endRun(why) {
      endBuild(G.RUN && G.RUN.build, why);
      GAME.huntAbort();
      clearRoomObjects(); hideLockHud(); G.setPrompt(''); resetRunHud(); actPad.hidden = true;
    },
    castleScore(score) { if (score > save.records.castleBest) { save.records.castleBest = score; persist(); } },
    // 전투 수치 = 장비(영구, save) × 이번 판 아이템(build). 장비·아이템이 없으면 1 · 1 · 0
    atkMul: () => S.atk * B().atk * (dodgeOn() ? 1 + B().dodgeAtk : 1),
    defMul: () => (1 - S.def) * B().def, hpBonus: () => S.hp + B().hp, refreshStats,
    moveMul: () => B().move, aspdMul: () => B().aspd, cdMul: () => B().cd,
    critChance: base => base + B().critC, critMult: base => base + B().critM,
    bossMul: e => (isBoss(e) ? B().bossDmg : 1),
    get stats() { return B(); },
    // 엔진이 부르는 순간들
    onDodge() { const b = build(); if (b && B().dodgeAtk > 0) { b.temp.dodgeT = DODGE_BUFF_T + B().dodgeDur; } },
    onKill(e) {
      const b = build(); if (!b || e.kind === 'monster') return;
      const h = B().healKill; if (h && G.P.state !== 'dead') G.P.hp = Math.min(G.P.maxHp, G.P.hp + h);
      // 2단계: 일반 적은 재화를 떨어뜨리지 않는다 (재화 = 중간 보스 보상 → 상점)
    },
    // 던전 방 (systems/rooms.js)
    roomCount: ROOMS.roomCount, assignRooms: ROOMS.assignRooms, wavesFor: ROOMS.wavesFor, dressRoom: ROOMS.dressRoom,
    leaveRoom: ROOMS.leaveRoom, enterRoom: r => ROOMS.enterRoom(r, build()), onRoomClear: r => ROOMS.roomReward(r, build()),
    offerLeft: ROOMS.offerLeft, placeSecret: ROOMS.placeSecret, TYPE_NAME: ROOMS.TYPE_NAME,
    interact, // 증강 카드 상호작용 (G 키 · 모바일 버튼)
    // 매 프레임(던전에서 싸우는 동안): 바닥 드롭 줍기 · 잔상 깃털 시간 · HUD
    runUpdate(dt) {
      const b = build(), R = G.RUN;
      if (b && R && R.kind === 'dungeon') {
        updateDrops(dt, onPick);
        updateCards(dt); ROOMS.updateSecret(dt);
        if (b.temp.dodgeT > 0) b.temp.dodgeT = Math.max(0, b.temp.dodgeT - dt);
      }
      const lab = b && G.running && !G.paused ? actLabel() : null;
      actPad.hidden = !lab; if (lab && actPad.textContent !== lab) actPad.textContent = lab;
      GAME.runHud(dt);
    },
    runHud(dt = 0) {
      const b = build(), R = G.RUN, on = !!b && !!R && R.kind === 'dungeon' && G.running;
      if (!on) { updateRunHud({ show: false }, dt); return; }
      const [goal, goalCls] = goalOf(), p = progress();
      updateRunHud({ show: true, where: G.regionName || '던전', floor: p.floor, goal, goalCls, cleared: p.cleared, total: p.total, build: b, buffOn: dodgeOn() }, dt);
    },
    renderPauseItems(el, hide) { const b = build(); renderPauseItems(el, b, progress(), hide || !b || G.RUN.kind !== 'dungeon'); },
    // 몬스터
    monsterAI, animMonster, damageMonster: (e, dmg, dir, power, part) => damageMonster(e, dmg, dir, power, part, lockPart(e)), killMonster,
    contactMonster: (e, o) => sweepContact(e, o, lockPart(e)),
    partAt: (e, pt) => nearestPart(e, pt, lockPart(e)),
    lockPoint: () => (HUNT.on ? lockPoint() : null),
    // 사냥
    beginHunt, huntUpdate(dt) { huntUpdate(dt); for (const p of huntPads) p.hidden = !HUNT.on; document.body.classList.toggle('hunting', HUNT.on && G.running); }, huntFaint,
    huntAbort() { abortHunt(); release(); for (const p of huntPads) p.hidden = true; document.body.classList.remove('hunting'); },
    get hunting() { return HUNT.on; },
    openHub, closeHub, hubOpen
  };
  return GAME;
}
