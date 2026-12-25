// 증강 카드 — 로그라이크 2단계(12/23). 바닥 아이템 11종을 카드로 옮기고, 같은 효과 통로(fx)로 상위 등급 카드를 더했다.
// 한 판(RUN.build)에서만 쓰고 저장하지 않는다. 능력치 계산은 systems/run.js buildStats 한 곳.
//
// fx = 「한 장당」 효과 (겹치면 장수만큼 더함. cd·def는 곱해짐, 상한은 run.js CAPS)
//   atk 공격력 +비율 · hp 최대 체력 +값 · move 이동 속도 +비율 · aspd 공격 속도 +비율 · def 받는 피해 −비율(음수 = 더 받음)
//   critC 치명타 확률 +값 · critM 치명타 피해 +값 · dodgeAtk 구르기 후 공격력 +비율 · dodgeDur 그 지속 +초
//   healKill 처치 시 체력 +값 · bossDmg 보스·중간 보스 피해 +비율 · cd 스킬 쿨다운 −비율
// levels = 겹치는 대신 단계가 오르는 카드: n장째에는 levels[n-1]이 「전체」 효과 (더하지 않음). 최대 = levels.length
// special = 보유 카드에 따라 달라지는 효과 (run.js에서 계산). resonance = 다른 증강 종류마다 공격력 +a, 치명 +c
// max = 한 판에 몇 장까지 (다 찬 카드는 어디서도 다시 나오지 않음 · 상점에서도 못 삼)
// src = 나오는 곳 (없으면 어디서나). 'secret' 만 = 비밀방 전용
// cls = 직업 전용 카드 (null = 공용). 5직업 특화 카드는 여기에 cls: ['lancer'] 처럼 추가
// tags = 시너지 묶음 (지금은 표시·향후 시너지 계산용)
// from = 예전 바닥 아이템 id (11종 전환 기록)

export const GRADES = {
  1: { name: '일반', col: '#c9ced8', glow: 0.35, beam: 0,   spark: 0,  rise: 0.45, shake: 0 },
  2: { name: '고급', col: '#6fd08c', glow: 0.55, beam: 0,   spark: 0,  rise: 0.55, shake: 0 },
  3: { name: '희귀', col: '#5aa8ff', glow: 0.8,  beam: 1.2, spark: 2,  rise: 0.7,  shake: 0 },
  4: { name: '영웅', col: '#b27aff', glow: 1.05, beam: 2.0, spark: 5,  rise: 0.85, shake: 0.08 },
  5: { name: '전설', col: '#ffb340', glow: 1.35, beam: 3.0, spark: 9,  rise: 1.05, shake: 0.16 },
  6: { name: '프리즘', col: '#ff8ae6', glow: 1.6, beam: 3.6, spark: 14, rise: 1.3,  shake: 0.24, prism: true }
};

// 등급 확률(가중치) · 나오는 곳마다. 0 = 그 곳에선 안 나옴
export const ODDS = {
  midboss: { 1: 28, 2: 30, 3: 24, 4: 12, 5: 5, 6: 1 },
  shop:    { 1: 34, 2: 32, 3: 22, 4: 9,  5: 3, 6: 0 },
  secret:  { 1: 0,  2: 0,  3: 30, 4: 38, 5: 24, 6: 8 }
};
// 상점 가격(코인) · 12/25 경제 조정: 코인 130 = 강한 1장(영웅 100 · 전설 130) 또는 싼 2~3장(40·55·75) 중에서 고민하게
export const PRICE = { 1: 40, 2: 55, 3: 75, 4: 100, 5: 130, 6: 160 }; // 프리즘(6)은 상점에 안 나옴(ODDS.shop[6] = 0)
export const MIDBOSS_COINS = 130;  // 중간 보스 처치 보상 (상점에서 씀) · 12/25 100 → 130
// 단계 카드(levels)의 「다음 단계」가 나올 가중치 배율 · 나오는 곳마다 · 보유 단계(1 = I 보유 → II가 나올 때) → 배율.
// 단계 카드가 아닌 카드는 그대로(보유 장수 + 1로 나눔 = 덜 나옴). 보유하지 않은 단계 카드(I)는 1.
// 12/25: III단계가 사실상 안 나오던 것(0.005%)을 상점 위주로 올림. 확정이 아니라 「같은 등급 안에서 더 자주」라 계속 사게 되진 않음
export const STAGE_ODDS = {
  midboss: { 1: 1, 2: 1 },
  shop:    { 1: 4, 2: 5 },
  secret:  { 1: 2, 2: 2 }
};
export const DODGE_BUFF_T = 2;     // 구르기 후 공격력 버프 기본 지속(초) · dodgeDur로 늘어남

export const AUGMENTS = {
  // ── 예전 바닥 아이템 11종 ──
  whetstone:  { name: '벼린 숫돌',      grade: 1, icon: 'whet',    col: '#ff9a5a', max: 5, fx: { atk: 0.10 },      tags: ['공격'], from: 'whetstone' },
  heartstone: { name: '붉은 심장석',    grade: 1, icon: 'heart',   col: '#ff5a6a', max: 5, fx: { hp: 20 },         tags: ['생존'], from: 'heartstone' },
  windboots:  { name: '바람 장화',      grade: 1, icon: 'boots',   col: '#8fe0c8', max: 4, fx: { move: 0.08 },     tags: ['기동'], from: 'windboots' },
  quickwrap:  { name: '가벼운 손목띠',  grade: 1, icon: 'wrap',    col: '#ffd29a', max: 5, fx: { aspd: 0.08 },     tags: ['공격'], from: 'quickwrap' },
  ironplate:  { name: '강철 흉갑 조각', grade: 1, icon: 'plate',   col: '#a9b3c4', max: 4, fx: { def: 0.08 },      tags: ['생존'], from: 'ironplate' },
  hawkeye:    { name: '매의 눈',        grade: 2, icon: 'eye',     col: '#ffe07a', max: 4, fx: { critC: 0.14 },    tags: ['치명'], from: 'hawkeye' },   // 12/25 +8%p → +12%p → +14%p
  beastfang:  { name: '맹수의 송곳니',  grade: 2, icon: 'fang',    col: '#f4efe2', max: 4, fx: { critM: 0.70 },    /* 12/25 +35% → +55% → +70% */    tags: ['치명'], from: 'beastfang' },
  bloodcup:   { name: '흡혈 성배',      grade: 2, icon: 'cup',     col: '#e0465a', max: 4, fx: { healKill: 4 },    tags: ['생존'], from: 'bloodcup' },
  afterimage: { name: '잔상 깃털',      grade: 3, icon: 'feather', col: '#b9a4ff', tags: ['기동', '공격'], from: 'afterimage',
    levels: [{ dodgeAtk: 0.30 }, { dodgeAtk: 0.45, move: 0.05 }, { dodgeAtk: 0.60, move: 0.08, dodgeDur: 1 }] },
  slayer:     { name: '처형인의 문장',  grade: 3, icon: 'crest',   col: '#ff7a2a', tags: ['보스'], from: 'slayer',
    levels: [{ bossDmg: 0.20 }, { bossDmg: 0.32, critC: 0.04 }, { bossDmg: 0.45, critC: 0.08 }] },
  hourglass:  { name: '모래시계',       grade: 3, icon: 'glass',   col: '#e8c27a', max: 3, fx: { cd: 0.12 },       tags: ['스킬'], from: 'hourglass' },
  // ── 같은 효과 통로를 묶은 상위 카드: 숫자보다 「방향」이 다름 ──
  berserk:    { name: '광전사의 피',    grade: 4, icon: 'blood',   col: '#ff4a3a', max: 2, fx: { atk: 0.22, aspd: 0.10, def: -0.10 }, tags: ['공격'], note: '받는 피해가 늘어납니다' },
  stormstep:  { name: '폭풍 걸음',      grade: 4, icon: 'storm',   col: '#7fe6ff', max: 2, fx: { move: 0.10, aspd: 0.10, dodgeAtk: 0.20 }, tags: ['기동', '공격'] },
  predator:   { name: '포식자의 감',    grade: 4, icon: 'claw',    col: '#ffd84a', max: 2, fx: { critC: 0.10, critM: 0.40 }, tags: ['치명'] },
  aegis:      { name: '불굴의 서약',    grade: 5, icon: 'shield',  col: '#9fd0ff', max: 1, fx: { hp: 40, def: 0.12, healKill: 5 }, tags: ['생존'] },
  timewarp:   { name: '시간 왜곡',      grade: 5, icon: 'clock',   col: '#ffcf6a', max: 1, fx: { cd: 0.22, aspd: 0.12 }, tags: ['스킬', '공격'] },
  resonance:  { name: '프리즘 공명',    grade: 6, icon: 'prism',   col: '#ff8ae6', max: 1, fx: {}, special: { resonance: { atk: 0.08, critC: 0.02 } }, tags: ['시너지'], // 12/25 종류당 +4%·+1%p → +8%·+2%p
    note: '다른 증강 종류가 많을수록 강해집니다' },
  // ── 비밀방 전용 ──
  bloodpact:  { name: '피의 계약',      grade: 4, icon: 'pact',    col: '#c0182a', max: 1, src: ['secret'], fx: { atk: 0.35, critM: 0.25, hp: -25 }, tags: ['공격'],
    note: '최대 체력을 내주고 힘을 얻습니다' },
  mirror:     { name: '거울 잔상',      grade: 5, icon: 'feather', col: '#e0f0ff', max: 1, src: ['secret'], fx: { dodgeAtk: 0.50, dodgeDur: 1.5, move: 0.06 }, tags: ['기동', '공격'] }
};
for (const id in AUGMENTS) { const a = AUGMENTS[id]; a.id = id; a.cls ??= null; a.max ??= a.levels ? a.levels.length : 1; }

// 효과 글: { atk: 0.1 } → ['공격력 +10%']
const LABEL = {
  atk: ['공격력', 'pct'], hp: ['최대 체력', 'num'], move: ['이동 속도', 'pct'], aspd: ['공격 속도', 'pct'], def: ['받는 피해', 'negpct'],
  critC: ['치명타 확률', 'pp'], critM: ['치명타 피해', 'pct'], dodgeAtk: ['구르기 후 공격력', 'pct'], dodgeDur: ['구르기 효과 지속', 'sec'],
  healKill: ['처치 시 체력', 'num'], bossDmg: ['보스 피해', 'pct'], cd: ['스킬 쿨다운', 'negpct']
};
const sgn = v => (v >= 0 ? '+' : '−') + Math.abs(v);
const r1 = v => Math.round(v * 1000) / 10;
export function fxLines(fx) {
  const out = [];
  for (const k in LABEL) {
    const v = fx[k]; if (!v) continue;
    const [name, kind] = LABEL[k];
    out.push(kind === 'pct' ? `${name} ${sgn(r1(v))}%` : kind === 'pp' ? `${name} ${sgn(r1(v))}%p` : kind === 'negpct' ? `${name} ${v > 0 ? '−' : '+'}${Math.abs(r1(v))}%`
      : kind === 'sec' ? `${name} +${v}초` : `${name} ${sgn(v)}`);
  }
  return out;
}
// n장 보유했을 때 이 카드 하나가 주는 전체 효과 (단계 카드는 그 단계의 효과)
export function fxAt(a, n) {
  if (!n) return {};
  if (a.levels) return a.levels[Math.min(n, a.levels.length) - 1];
  const o = {};
  for (const k in a.fx) o[k] = k === 'cd' || k === 'def' && a.fx[k] > 0 ? 1 - Math.pow(1 - a.fx[k], n) : a.fx[k] * n;
  return o;
}
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
// 카드 이름 (단계 카드는 다음 단계 숫자를 붙임: 처음 = I)
export const nameAt = (a, n) => (a.levels ? `${a.name} ${ROMAN[Math.min(n, a.levels.length)]}` : a.name);
export function descOf(a) {
  if (a.special && a.special.resonance) { const s = a.special.resonance; return [`보유한 다른 증강 종류마다 공격력 +${r1(s.atk)}% · 치명타 확률 +${r1(s.critC)}%p`]; }
  return fxLines(a.levels ? a.levels[0] : a.fx);
}
