// 저장: localStorage 'arcLancerSave' 하나에 버전 번호를 붙여 담는다.
// - 쓸 때마다 직전 저장을 'arcLancerSave.bak'에 남겨, 읽다가 깨져 있으면 백업으로 되살린다.
// - 처음 켤 때 옛 키(arcLancerClass·arcLancerRegion·arcLancerBest)를 읽어 채운다. 옛 키는 지우지 않는다.
// - 형식이 바뀌면 MIGRATE에 「v → v+1」 함수를 하나 더한다. 저장 파일은 언제나 최신 버전으로 올려서 쓴다.
const KEY = 'arcLancerSave', BAK = KEY + '.bak';
export const SAVE_V = 1;

export function fresh() {
  return {
    v: SAVE_V,
    money: 0,
    inv: {},             // 소재·소모품 id → 개수
    gear: [],            // 만든 장비 [{ uid, id, lv }]
    equip: { weapon: {}, armor: {} },  // weapon: 직업 id → gear uid, armor: 부위 → gear uid
    mastery: {},         // 직업 id → 사냥 수
    hunts: {},           // 몬스터 id → { kill, capture }
    book: {},            // 몬스터 도감: 본 적 있음·부위 파괴 기록
    quests: {},          // 퀘스트 id → 클리어 수
    records: { castleBest: 0 },
    last: { classId: null, region: null }
  };
}

// v → v+1. 예: 2: s => { s.newField = ...; return s; }
const MIGRATE = {};

function readOld(s) {
  try {
    const c = localStorage.getItem('arcLancerClass'); if (c) s.last.classId = c;
    const r = localStorage.getItem('arcLancerRegion'); if (r) s.last.region = r;
    const b = +localStorage.getItem('arcLancerBest') || 0; if (b) s.records.castleBest = b;
  } catch (e) {}
  return s;
}

// 모자란 칸은 기본값으로 채운다(손으로 고친 저장이나 옛 버전에 빈 칸이 있어도 안 깨지게)
function fill(s) {
  const d = fresh();
  for (const k in d) if (s[k] === undefined || s[k] === null || typeof s[k] !== typeof d[k]) s[k] = d[k];
  for (const k of ['equip', 'records', 'last']) for (const j in d[k]) if (s[k][j] === undefined) s[k][j] = d[k][j];
  return s;
}

function parse(txt) {
  if (!txt) return null;
  const s = JSON.parse(txt);
  if (!s || typeof s !== 'object' || typeof s.v !== 'number') throw new Error('저장 형식이 아님');
  return s;
}

function upgrade(s) {
  if (s.v > SAVE_V) throw new Error(`더 새 버전의 저장(v${s.v})`);
  while (s.v < SAVE_V) { const f = MIGRATE[s.v + 1]; if (!f) throw new Error(`v${s.v}→v${s.v + 1} 옮기기 없음`); s = f(s); s.v++; }
  return fill(s);
}

export function loadSave() {
  let main = null, note = '';
  try { main = parse(localStorage.getItem(KEY)); } catch (e) { note = '저장이 깨져 백업에서 읽음: ' + e.message; }
  if (main) { try { return { save: upgrade(main), note }; } catch (e) { note = '저장을 읽지 못해 백업에서 읽음: ' + e.message; } }
  try { const b = parse(localStorage.getItem(BAK)); if (b) return { save: upgrade(b), note: note || '백업에서 읽음' }; } catch (e) { note += ' / 백업도 읽지 못함'; }
  // 처음이거나 둘 다 못 읽음: 새로 만들고 옛 키에서 채움 (깨진 저장은 덮어쓰기 전에 따로 남김)
  try { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '.broken', raw); } catch (e) {}
  const s = readOld(fresh());
  writeSave(s);
  return { save: s, note: note || '새 저장' };
}

export function writeSave(s) {
  try {
    // 직전 저장이 멀쩡할 때만 백업으로 옮긴다 (깨진 것이 백업을 덮지 않게)
    const prev = localStorage.getItem(KEY);
    let good = false; try { good = !!parse(prev); } catch (e) {}
    if (good) localStorage.setItem(BAK, prev);
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch (e) { console.warn('저장 실패', e); return false; }
}
