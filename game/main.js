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
import { newBuild, endBuild } from './systems/run.js';
import { clearDrops } from './systems/loot.js';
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

  // 방을 떠날 때 모듈 쪽 방 물건(바닥 드롭·사라지는 중인 경고)을 치운다. 엔진 clearArena가 부름
  const clearRoomObjects = () => { clearDrops(); clearWarnings(); };

  const GAME = {
    G, save, SAVE_V, persist, HUNT, QUESTS, CONTENT,
    // 런 한 판 (systems/run.js): 엔진 newRun이 build를 받고, 판이 끝나는 모든 길(시작·사망·클리어·거점·타이틀)이 endRun을 부른다
    newBuild, clearRoomObjects,
    endRun(why) {
      endBuild(G.RUN && G.RUN.build, why);
      GAME.huntAbort();
      clearRoomObjects(); hideLockHud(); G.setPrompt('');
    },
    castleScore(score) { if (score > save.records.castleBest) { save.records.castleBest = score; persist(); } },
    // 장비 수치 (엔진의 피해·피격·체력 계산에 곱해짐). 장비가 없으면 1 · 1 · 0
    atkMul: () => S.atk, defMul: () => 1 - S.def, hpBonus: () => S.hp, refreshStats,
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
