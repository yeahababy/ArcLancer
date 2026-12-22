// 사냥 한 판: 출발 → 몬스터 등장(쉬는 중) → 발견·전투 → 토벌 → 갈무리(G, 3회) → 결과(소재·보상금 저장) → 거점.
// 쓰러지면 캠프(사냥터 아래쪽)에서 다시 일어난다. 퀘스트의 faints번 쓰러지면 실패.
import { G } from './bridge.js';
import { QUESTS } from './data/quests.js';
import { MONSTERS } from './data/monsters.js';
import { MATERIALS } from './data/materials.js';
import { makeMonster, animCorpse } from './monster/entity.js';
import { add } from './systems/inventory.js';
import { hideLockHud, updateLockHud } from './systems/lockon.js';

export const HUNT = { on: false };
let save = null, persist = null, onResult = null;
export function initHunt(s, p, showResult) { save = s; persist = p; onResult = showResult; }

const camp = q => [0, q.arena.hd - 2.6];

// 엔진이 사냥터 방을 지은 뒤 부른다
export function beginHunt(qid) {
  const q = QUESTS[qid];
  abortHunt();
  Object.assign(HUNT, { on: true, qid, q, mon: null, corpse: null, carves: 0, carving: 0, loot: [], faints: 0, t: 0, state: 'hunt', spawnT: 0.6, endT: 0, found: false, dodges: 0, partsBroken: [] });
  G.setWave(`0/${q.faints}`, '쓰러짐');
  return camp(q);
}

export function huntUpdate(dt) {
  if (!HUNT.on) return;
  const q = HUNT.q;
  HUNT.t += dt;
  if (HUNT.state === 'hunt') {
    if (!HUNT.mon && (HUNT.spawnT -= dt) <= 0) {
      const [x, z] = q.arena.spawn;
      HUNT.mon = makeMonster(q.target, x, z);
      seen(q.target);
      G.banner(q.name, `${MONSTERS[q.target].name}이(가) 빈터 위쪽에서 쉬고 있습니다 · 조용히 다가가거나 달려들어 싸우세요`);
    }
    if (HUNT.t > q.time) finish(false, '시간 초과');
  }
  if (HUNT.corpse) {
    animCorpse(HUNT.corpse, dt);
    if (HUNT.carving > 0) {
      HUNT.carving -= dt;
      if (HUNT.carving <= 0) carveOnce();
    }
    if (HUNT.state === 'carve') {
      HUNT.endT += dt;
      if (HUNT.carves >= MONSTERS[q.target].carve.n && HUNT.carving <= 0) { if (HUNT.doneT == null) HUNT.doneT = HUNT.endT; if (HUNT.endT - HUNT.doneT > 1.8) finish(true); }
      else if (HUNT.endT > 90) finish(true); // 갈무리를 안 해도 90초 뒤 끝 (남은 갈무리는 놓침)
    }
  }
  updateLockHud(HUNT.mon || HUNT.corpse);
  G.setPrompt(HUNT.state === 'carve' && nearCorpse() && HUNT.carving <= 0 ? `<kbd>G</kbd> 갈무리 ${HUNT.carves}/${MONSTERS[q.target].carve.n}` : '');
}

const nearCorpse = () => HUNT.corpse && Math.hypot(G.P.pos.x - HUNT.corpse.pos.x, G.P.pos.z - HUNT.corpse.pos.z) < HUNT.corpse.radius + 2.4;

export function tryCarve() {
  if (!HUNT.on || HUNT.state !== 'carve' || HUNT.carving > 0 || !nearCorpse()) return false;
  if (G.P.state !== 'idle' || HUNT.carves >= MONSTERS[HUNT.q.target].carve.n) return false;
  HUNT.carving = 0.75; G.setState('nod', 0.85);
  G.Snd.play('gore', 0.3, 1.2); G.Snd.metal?.(0.25);
  return true;
}
function carveOnce() {
  const T = MONSTERS[HUNT.q.target].carve.table;
  let x = Math.random() * T.reduce((s, [, w]) => s + w, 0), id = T[0][0];
  for (const [m, w] of T) { if ((x -= w) <= 0) { id = m; break; } }
  HUNT.carves++; HUNT.loot.push({ id, n: 1, why: '갈무리' });
  const M = MATERIALS[id], c = HUNT.corpse.pos.clone().setY(1.0);
  G.burst(c, null, 16, 3, 0.8, 2, 0.4, 0.5);
  G.toast(`${M.name} 획득${M.rank >= 3 ? ' · 희귀!' : ''}`);
  G.Snd.play('ok', 0.4, M.rank >= 2 ? 1.2 : 1) || G.Snd.chime?.(M.rank - 1);
}

// --- 엔진/몬스터가 부르는 것
export function onDiscover(e) {
  if (HUNT.found) return; HUNT.found = true;
  G.banner(`${e.def.name} 발견`, '붉은 경고가 보이면 피하세요 (Space) · Tab으로 부위를 노릴 수 있습니다');
}
export function onMonsterKilled(e) {
  if (!HUNT.on) return;
  HUNT.mon = null; HUNT.corpse = e; HUNT.state = 'carve'; HUNT.endT = 0; HUNT.doneT = null;
  for (const l of e.loot) HUNT.loot.push(l);
  G.banner(`${e.def.name} 토벌`, `몸에 다가가 G로 갈무리하세요 · ${MONSTERS[e.id].carve.n}번`);
  G.raidClear();
}
export function onMonsterHit(e, part) {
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
  const res = { ok, why, qid: HUNT.qid, q, time: HUNT.t, loot: [], money: 0, faints: HUNT.faints, breaks: [] };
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
  hideLockHud(); G.setPrompt('');
}
// 타이틀로 나가거나 다른 판을 시작할 때: 보상 없이 정리
export function abortHunt() { if (!HUNT.on) return; HUNT.state = 'done'; cleanup(); }
