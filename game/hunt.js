// 사냥 한 판: 출발 → 몬스터 등장(쉬는 중) → 발견·전투 → (부위 파괴: 그 자리에 전리품) → 토벌: 몸에서 전리품이 쏟아짐
// → 직접 걸어가 줍기 → 결과(주운 소재·보상금 저장) → 거점.
// 쓰러지면 캠프(사냥터 아래쪽)에서 다시 일어난다. 퀘스트의 faints번 쓰러지면 실패.
import { G } from './bridge.js';
import { QUESTS } from './data/quests.js';
import { MONSTERS } from './data/monsters.js';
import { MATERIALS } from './data/materials.js';
import { makeMonster, animCorpse } from './monster/entity.js';
import { tickWarnings, clearWarnings } from './monster/attacks.js';
import { add } from './systems/inventory.js';
import { hideLockHud, updateLockHud } from './systems/lockon.js';
import { DROPS, spawnDrop, updateDrops, clearDrops } from './systems/loot.js';

export const HUNT = { on: false };
let save = null, persist = null, onResult = null;
export function initHunt(s, p, showResult) { save = s; persist = p; onResult = showResult; }

const camp = q => [0, q.arena.hd - 2.6];
export const LOOT_TIME = 60; // 토벌 뒤 전리품을 주울 시간

// 엔진이 사냥터 방을 지은 뒤 부른다
export function beginHunt(qid) {
  const q = QUESTS[qid];
  abortHunt();
  Object.assign(HUNT, { on: true, qid, q, mon: null, corpse: null, loot: [], dropped: 0, faints: 0, t: 0, state: 'hunt', spawnT: 0.6, endT: 0, found: false, dodges: 0 });
  G.setWave(`0/${q.faints}`, '쓰러짐');
  return camp(q);
}

export function huntUpdate(dt) {
  if (!HUNT.on) return;
  const q = HUNT.q;
  HUNT.t += dt;
  tickWarnings(dt);
  updateDrops(dt, d => { HUNT.loot.push({ id: d.id, n: 1, why: d.why, rank: d.rank }); G.toast?.(`${MATERIALS[d.id].name} 획득${d.rank >= 3 ? ' · 희귀!' : d.rank === 2 ? ' · 고급' : ''}`); });
  if (HUNT.state === 'hunt') {
    if (!HUNT.mon && (HUNT.spawnT -= dt) <= 0) {
      const [x, z] = q.arena.spawn;
      HUNT.mon = makeMonster(q.target, x, z);
      seen(q.target);
      G.banner(q.name, `${MONSTERS[q.target].name}이(가) 빈터 위쪽에서 쉬고 있습니다 · 조용히 다가가거나 달려들어 싸우세요`);
    }
    if (HUNT.t > q.time) finish(false, '시간 초과');
  }
  if (HUNT.corpse) animCorpse(HUNT.corpse, dt);
  if (HUNT.state === 'loot') {
    HUNT.endT += dt;
    if (!DROPS.length) { if (HUNT.doneT == null) HUNT.doneT = HUNT.endT; if (HUNT.endT - HUNT.doneT > 1.4) finish(true); }
    else if (HUNT.endT > LOOT_TIME) finish(true);
  }
  updateLockHud(HUNT.mon || HUNT.corpse, HUNT);
  const left = DROPS.filter(d => d.landed).length;
  G.setPrompt(HUNT.state === 'loot' && left ? `전리품 <b>${left}</b>개 남음 · 가까이 가면 주워집니다 · <b>${Math.max(0, Math.ceil(LOOT_TIME - HUNT.endT))}</b>초` : '');
}

// --- 엔진/몬스터가 부르는 것
export function onDiscover(e) {
  if (HUNT.found) return; HUNT.found = true;
  G.banner(`${e.def.name} 발견`, '바닥의 붉은 표시가 진해지면 피하세요 (Space) · Tab으로 부위를 노릴 수 있습니다');
}
// 부위 파괴: 그 부위 전리품이 그 자리에서 튄다 (싸우는 중에도 주울 수 있음)
export function onPartBroken(e, id, at) {
  if (!HUNT.on) return;
  for (const [mid, n] of e.def.parts[id].drop || []) for (let i = 0; i < n; i++) { spawnDrop(mid, at, `${e.def.parts[id].name} 파괴`); HUNT.dropped++; }
}
export function onMonsterKilled(e) {
  if (!HUNT.on) return;
  HUNT.mon = null; HUNT.corpse = e; HUNT.state = 'loot'; HUNT.endT = 0; HUNT.doneT = null;
  // 몸에서 전리품 표대로 쏟아짐. 부위를 많이 부술수록 희귀 소재 확률이 오른다
  const D = e.def.drops, brk = Object.values(e.partSt).filter(s => s.broken).length;
  const c = e.pos.clone().setY(1.4);
  for (const [id, [a, b], p] of D.kill) {
    const chance = p + (D.perBreak?.[id] || 0) * brk;
    if (Math.random() >= chance) continue;
    const n = a + Math.floor(Math.random() * (b - a + 1));
    for (let i = 0; i < n; i++) { spawnDrop(id, c, '토벌'); HUNT.dropped++; }
  }
  G.banner(`${e.def.name} 토벌`, `쏟아진 전리품을 주우세요 · ${LOOT_TIME}초 안에 줍지 않은 것은 사라집니다`);
  G.raidClear();
}
export function onMonsterHit(e) {
  const b = save.book[e.id] ||= { seen: true, kills: 0, breaks: {} };
  b.seen = true;
}
export function onPerfectDodge() {
  HUNT.dodges = (HUNT.dodges || 0) + 1;
  G.dmgNumber({ pos: G.P.pos, scale: 0.8 }, 0, true, '회피!');
  G.setSlowmo(0.18); G.Snd.whoosh?.(0, 0.2, 2400, 600, 0.2);
  G.P.ultCd = Math.max(0, G.P.ultCd - 1.5);
}

export function huntFaint() {
  if (!HUNT.on) return false;
  HUNT.faints++;
  G.setWave(`${HUNT.faints}/${HUNT.q.faints}`, '쓰러짐');
  if (HUNT.faints >= HUNT.q.faints) { finish(false, `${HUNT.q.faints}번 쓰러짐`); return true; }
  const [x, z] = camp(HUNT.q);
  G.huntRespawn(x, z);
  G.banner('캠프로 돌아옴', `쓰러짐 ${HUNT.faints}/${HUNT.q.faints} · 한 번 더 쓰러지면 ${HUNT.q.faints - HUNT.faints <= 1 ? '실패' : '위험'}`);
  return true;
}

function seen(id) { const b = save.book[id] ||= { seen: true, kills: 0, breaks: {} }; b.seen = true; }

function finish(ok, why) {
  if (!HUNT.on || HUNT.state === 'done') return;
  const q = HUNT.q, D = MONSTERS[q.target], e = HUNT.corpse || HUNT.mon;
  HUNT.state = 'done';
  const res = { ok, why, qid: HUNT.qid, q, time: HUNT.t, loot: [], money: 0, faints: HUNT.faints, breaks: [], missed: ok ? DROPS.length : 0 };
  if (e) for (const [id, st] of Object.entries(e.partSt)) if (st.broken) res.breaks.push(D.parts[id].name);
  if (ok) {
    res.money = D.reward.money;
    // 같은 소재는 묶어서
    const m = {}; for (const l of HUNT.loot) m[l.id] = (m[l.id] || 0) + l.n;
    res.loot = Object.entries(m).map(([id, n]) => ({ id, n }));
    for (const { id, n } of res.loot) add(save, id, n);
    save.money += res.money;
    const h = save.hunts[q.target] ||= { kill: 0, capture: 0 }; h.kill++;
    const b = save.book[q.target] ||= { seen: true, kills: 0, breaks: {} }; b.kills++;
    if (e) for (const [id, st] of Object.entries(e.partSt)) if (st.broken) b.breaks[id] = (b.breaks[id] || 0) + 1;
    save.quests[HUNT.qid] = (save.quests[HUNT.qid] || 0) + 1;
    save.mastery[G.classId] = (save.mastery[G.classId] || 0) + 1;
    const best = (save.records.huntBest ||= {}); if (!best[HUNT.qid] || res.time < best[HUNT.qid]) best[HUNT.qid] = Math.round(res.time);
  }
  persist();
  G.endHunt();
  cleanup();
  onResult(res);
}

function cleanup() {
  for (const e of [HUNT.mon, HUNT.corpse]) if (e && !e.disposed) { e.dead = true; e.dispose(); }
  HUNT.mon = HUNT.corpse = null; HUNT.on = false;
  clearDrops(); clearWarnings();
  hideLockHud(); G.setPrompt(''); document.body.classList.remove('hunting');
}
// 타이틀로 나가거나 다른 판을 시작할 때: 보상 없이 정리
export function abortHunt() { if (!HUNT.on) return; HUNT.state = 'done'; cleanup(); }
