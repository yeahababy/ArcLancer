// 런(원정) 한 판의 상태 — 로그라이크 리빌드 0단계(12/23), 1단계에서 아이템·재화·진행을 채움.
// 엔진의 RUN(index.html)은 던전 지도·방을 들고, 그 안의 RUN.build가 이 판에서만 쓰는 성장을 든다.
// build는 저장하지 않는다: 판이 끝나면(사망·클리어·타이틀·거점) 버리고, 다음 판은 newBuild()로 빈 상태에서 시작한다.
// 영구 성장(보상금·장비·기록)은 save.js 쪽이고 여기와 섞지 않는다.
//
// RUN.kind로 판의 종류를 구분한다 (예전엔 RUN.hunt 유무로만 갈랐다):
//   'dungeon' = 성채 던전 한 판 (build 있음)
//   'camp'    = 거점 야영지 (싸움 없음, build 없음)
//   'hunt'    = 사냥(보관 코드, 게임 흐름에서 빠짐 · 테스트로만 돈다, build 없음)
import { AUGMENTS, ODDS, STAGE_ODDS } from '../data/augments.js';

let N = 0; // 몇 번째 판인지 (테스트에서 이전 판 build가 남지 않았는지 볼 때)

export function newBuild() {
  return {
    n: ++N,
    ver: 0,         // 증강·재화가 바뀔 때마다 +1 (능력치·HUD가 다시 계산할 때를 앎)
    floor: 1,       // 던전 층 (보스까지 한 층)
    augs: [],       // 얻은 증강 id, 처음 얻은 순서대로 (겹쳐도 한 번만) — 2단계에서 바닥 아이템(items)을 대신함
    stacks: {},     // 증강 id → 겹친 수(단계 카드는 단계)
    coins: 0,       // 이 판에서만 쓰는 재화 (중간 보스 보상 → 상점)
    active: null,   // 액티브 아이템 { id, charge } 또는 없음 (1단계 범위 밖)
    temp: {},       // 일시적 능력치 (이름 → 남은 시간 등). dodgeT = 잔상 깃털 남은 초
    log: [],        // 얻은 순서 기록 [{ id, n }] (알림·테스트용)
    over: null      // 판이 끝난 이유 ('dead' · 'clear' · 'title' · 'hub' · 'start'), 끝나기 전엔 null
  };
}

// 판이 끝날 때 한 번. 끝난 build는 다시 쓰이지 않는다 (엔진이 RUN을 새로 만들거나 null로 둠)
export function endBuild(build, why) {
  if (!build || build.over) return;
  build.over = why || 'end';
}

// 증강 하나 얻기 → 겹친 수를 돌려줌. 끝난 판·최대까지 찬 카드는 0 (아무것도 더하지 않음)
export function addAugment(build, id) {
  const a = AUGMENTS[id];
  if (!build || build.over || !a || (build.stacks[id] || 0) >= a.max) return 0;
  if (!build.stacks[id]) build.augs.push(id);
  const n = build.stacks[id] = (build.stacks[id] || 0) + 1;
  build.log.push({ id, n }); build.ver++;
  return n;
}
export function spendCoins(build, n) {
  if (!build || build.over || !(n > 0) || build.coins < n) return false;
  build.coins -= n; build.ver++;
  return true;
}
export const canTake = (build, id) => !!AUGMENTS[id] && ((build && build.stacks[id]) || 0) < AUGMENTS[id].max;
export function addCoins(build, n) {
  if (!build || build.over || !(n > 0)) return 0;
  build.coins += n; build.ver++;
  return build.coins;
}

// build → 능력치 배율. 증강이 없으면 모두 중립값(1·0)이라 증강 전의 전투와 똑같다.
// 계산은 여기 한 곳: 엔진·HUD·카드 설명·테스트가 모두 이 값을 본다 (중복 계산·기준 다름 방지)
export const NEUTRAL = Object.freeze({ atk: 1, hp: 0, move: 1, critC: 0, critM: 0, dodgeAtk: 0, dodgeDur: 0, aspd: 1, healKill: 0, bossDmg: 1, cd: 1, def: 1 });
export const CAPS = { move: 1.4, aspd: 1.5, critC: 0.45, cd: 0.5, def: 0.5, defMax: 1.3 }; // 겹쳐도 넘지 않는 선
function addFx(s, f, n) {
  if (f.atk) s.atk += f.atk * n;
  if (f.hp) s.hp += f.hp * n;
  if (f.move) s.move += f.move * n;
  if (f.critC) s.critC += f.critC * n;
  if (f.critM) s.critM += f.critM * n;
  if (f.dodgeAtk) s.dodgeAtk += f.dodgeAtk * n;
  if (f.dodgeDur) s.dodgeDur += f.dodgeDur * n;
  if (f.aspd) s.aspd += f.aspd * n;
  if (f.healKill) s.healKill += f.healKill * n;
  if (f.bossDmg) s.bossDmg += f.bossDmg * n;
  if (f.cd) s.cd *= Math.pow(1 - f.cd, n);
  if (f.def) s.def *= Math.pow(1 - f.def, n);   // 음수(광전사의 피) = 더 받음
}
// stacks = { id: n } (build.stacks, 또는 카드 설명이 「얻으면 어떻게 되나」를 미리 볼 때 고친 사본)
export function statsOf(stacks) {
  const s = { ...NEUTRAL };
  if (!stacks) return s;
  const kinds = Object.keys(stacks).filter(id => stacks[id] > 0 && AUGMENTS[id]);
  for (const id of kinds) {
    const a = AUGMENTS[id], n = Math.min(stacks[id], a.max);
    if (a.levels) addFx(s, a.levels[n - 1], 1); else addFx(s, a.fx, n);
    const res = a.special && a.special.resonance;
    if (res) { const k = kinds.length - 1; s.atk += res.atk * k; s.critC += res.critC * k; }
  }
  s.move = Math.min(s.move, CAPS.move); s.aspd = Math.min(s.aspd, CAPS.aspd); s.critC = Math.min(s.critC, CAPS.critC);
  s.cd = Math.max(s.cd, CAPS.cd); s.def = Math.min(Math.max(s.def, CAPS.def), CAPS.defMax);
  return s;
}
export const buildStats = build => statsOf(build && build.stacks);

// 증강 카드 n장 뽑기 (한 번에 보여 줄 3장 · 서로 겹치지 않음).
// 등급: ODDS[src] 가중치로 → 그 등급에 낼 카드가 없으면(전부 다 찼거나 없음) 가까운 아래 등급, 그다음 위 등급.
// 카드: 이미 가진 것은 덜 나온다(겹친 수 + 1로 나눔 · 단계 카드는 STAGE_ODDS 배율로 다음 단계가 더 나옴). 다 찬 카드 · 다른 곳 전용 · 다른 직업 전용은 빠짐.
export function rollOffer(build, src, n = 3, o = {}) {
  const rnd = o.rnd || Math.random, cls = o.cls || null, odds = ODDS[src];
  const ok = id => {
    const a = AUGMENTS[id];
    return canTake(build, id) && (!a.src || a.src.includes(src)) && (!a.cls || (cls && a.cls.includes(cls)));
  };
  const out = [];
  for (let k = 0; k < n; k++) {
    const free = Object.keys(AUGMENTS).filter(id => ok(id) && !out.includes(id));
    if (!free.length) break;
    const grades = Object.keys(odds).map(Number).filter(g => odds[g] > 0);
    let t = rnd() * grades.reduce((s, g) => s + odds[g], 0), g0 = grades[grades.length - 1];
    for (const g of grades) { if ((t -= odds[g]) < 0) { g0 = g; break; } }
    // 가까운 등급부터 (아래 먼저): g0, g0-1, g0+1, g0-2 …  비밀방은 0인 등급(일반·고급)으로 내려가지 않음
    let pool = [];
    for (let d = 0; d < 6 && !pool.length; d++) for (const g of d ? [g0 - d, g0 + d] : [g0]) {
      if (pool.length || !(odds[g] > 0)) continue;
      pool = free.filter(id => AUGMENTS[id].grade === g);
    }
    if (!pool.length) pool = free;
    // 가중치: 이미 가진 카드는 덜 나옴(겹친 수 + 1로 나눔). 단, 단계 카드는 STAGE_ODDS[src][보유 단계] 배율 (다음 단계가 더 잘 나옴)
    const w = pool.map(id => {
      const a = AUGMENTS[id], n = (build && build.stacks[id]) || 0, base = a.src ? 2 : 1;
      if (a.levels) return base * (n ? ((STAGE_ODDS[src] || {})[n] ?? 1) : 1);
      return base / (1 + n);
    });
    let u = rnd() * w.reduce((a, b) => a + b, 0), pick = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) if ((u -= w[i]) < 0) { pick = pool[i]; break; }
    out.push(pick);
  }
  return out;
}
