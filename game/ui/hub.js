// 거점(메뉴형 캠프): 퀘스트 · 대장간 · 장비 · 소지품 · 도감, 그리고 사냥 결과 화면.
// 보이는 버튼은 모두 실제로 동작한다. 만들 수 없는 장비는 이유와 함께 잠긴다.
import { G } from '../bridge.js';
import { QUESTS } from '../data/quests.js';
import { MONSTERS } from '../data/monsters.js';
import { MATERIALS } from '../data/materials.js';
import { WEAPONS, ARMOR, ARMOR_SLOTS, SETS } from '../data/gear.js';
import { check, craft, gearDef } from '../systems/craft.js';
import { count, owns, weaponOf, armorOf, equipId, unequipArmor } from '../systems/inventory.js';
import { statsOf } from '../systems/stats.js';
import { icon } from './icons.js';
import { CONTENT } from '../data/content.js';

let save = null, persist = null, root = null, tab = 'quest', selQuest = null, onClose = null;
let mode = 'camp', campFocus = 0;   // camp = 캠프 그림 + 왼쪽 메뉴, panel = 탭 창, result = 사냥 결과
export function initHub(s, p) { save = s; persist = p; }

// 캠프 메뉴 = 야영지(엔진이 짓는 3D 방, index.html showCamp) 속 장소. at = G.CAMP_AT의 이름, 그 위에 이름표가 선다.
// 상점은 기능이 생기면 넣는다(빈 메뉴 없음).
// hunt: 사냥 콘텐츠(CONTENT.hunt)가 꺼져 있으면 메뉴에서 빠진다 — 코드와 저장은 그대로 두고 보이지만 않게
const CAMP_ALL = [
  { tab: 'quest', label: '퀘스트 게시판', place: '게시판', at: 'board', desc: '의뢰를 고르고 사냥감을 정합니다', hunt: true },
  { tab: 'forge', label: '대장간', place: '대장간', at: 'forge', desc: '소재로 장비를 만들고 강화합니다', hunt: true },
  { tab: 'equip', label: '장비', place: '보급품', at: 'supply', desc: '직업·무기·방어구를 바꿉니다' },
  { tab: 'items', label: '소지품', place: '보급품', at: 'supply', desc: '모은 소재를 봅니다', hunt: true },
  { tab: 'book', label: '몬스터 도감', place: '서고', at: 'shelf', desc: '만난 몬스터의 약점과 소재를 봅니다', hunt: true },
  { go: true, label: '출발', place: '성문', at: 'gate' },
];
let CAMP = CAMP_ALL;
const campList = () => (CAMP = CAMP_ALL.filter(c => CONTENT.hunt || !c.hunt));
function ensureRoot() {
  if (!root) { root = document.createElement('div'); root.className = 'hb'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); document.body.appendChild(root); }
  root.hidden = false;
}
// 이름표는 3D 장소를 따라간다: 캠프 화면이 떠 있는 동안 매 프레임 화면 좌표로 옮긴다
let tagLoop = 0;
function trackTag() {
  cancelAnimationFrame(tagLoop);
  const step = () => {
    if (!root || root.hidden || mode !== 'camp') return;
    const side = root.querySelector('.hc-side'), tg = root.querySelector('.hc-tag');
    // a wide screen: the menu is on the left, push the yard right; a phone: the menu is at the bottom, push it up
    const sr = side?.getBoundingClientRect();
    if (sr) G.campPad?.(innerWidth > 760 ? sr.right : 0, innerWidth > 760 ? 0 : innerHeight - sr.top);
    const at = G.CAMP_AT?.[CAMP[campFocus].at];
    if (tg && at) { const p = G.toScreen(...at); tg.style.transform = `translate(${Math.round(p.x)}px,${Math.round(Math.max(p.y, 50))}px)`; } // never above the screen's top
    tagLoop = requestAnimationFrame(step);
  };
  step();
}

function openCamp() {
  if (!G.campOn) G.showCamp();
  mode = 'camp'; ensureRoot(); root.classList.add('camp');
  campList(); if (campFocus >= CAMP.length) campFocus = 0;
  const cls = G.CLASSES[G.classId];
  root.innerHTML = `<div class="hc-side">
      <div class="eyebrow">거점 · 잊힌 성채</div>
      <h1>야영지</h1>
      <div class="hc-stat"><div>직업<b>${cls.name}</b></div><div>보상금<b>${fmt(save.money)} G</b></div></div>
      <ul class="hc-menu" role="menu">${CAMP.map((c, i) => `<li role="menuitem" data-i="${i}"${c.go ? ' class="go"' : ''}>${c.label}</li>`).join('')}</ul>
      <p class="hc-desc"></p>
      <div class="hc-keys"><kbd>↑↓</kbd> 선택 <kbd>Enter</kbd> 결정 <kbd>ESC</kbd> 타이틀</div>
    </div>
    <div class="hc-tag"><b></b></div>`;
  root.querySelectorAll('.hc-menu li').forEach(li => {
    const i = +li.dataset.i;
    li.addEventListener('mouseenter', () => campSet(i));
    li.addEventListener('click', () => campPick(i));
  });
  campSet(campFocus, true); trackTag();
}
function campSet(i, quiet) {
  const n = CAMP.length; i = (i + n) % n;
  if (i !== campFocus && !quiet) G.Snd.servo?.(0, 1.4, 0.25);
  campFocus = i;
  const c = CAMP[i], q = selQuest && QUESTS[selQuest];
  root.querySelectorAll('.hc-menu li').forEach((li, k) => li.classList.toggle('on', k === i));
  root.querySelector('.hc-tag b').textContent = c.place;
  const desc = c.go ? (!CONTENT.hunt ? `성채 던전으로 출발합니다 · ${REGION[G.regionId] || ''}` : q ? `${q.name} · 준비를 마치고 사냥터로 나갑니다` : '먼저 게시판에서 의뢰를 고르세요') : c.desc;
  root.querySelector('.hc-desc').textContent = desc;
}
function campPick(i) {
  const c = CAMP[i];
  if (!c.go) return openHub(c.tab);
  if (!CONTENT.hunt) { root.hidden = true; onClose = null; G.startRun(); return; } // 사냥이 빠진 뒤: 출발 = 성채 던전
  if (!selQuest) return openHub('quest');
  root.hidden = true; onClose = null; G.startHunt(selQuest);
}
/** ESC: 탭 창 → 캠프, 캠프 → 타이틀 */
export function hubBack() { if (mode === 'panel') { G.Snd.servo?.(0, 1.2, 0.3); openCamp(); } else closeHub(); }
// 캠프 화면의 키 (엔진 키는 hubOpen일 때 쉬므로 여기서만 받는다)
addEventListener('keydown', e => {
  if (!root || root.hidden || mode !== 'camp' || e.repeat && e.key === 'Enter') return;
  if (e.key === 'ArrowDown' || e.code === 'KeyS') { campSet(campFocus + 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp' || e.code === 'KeyW') { campSet(campFocus - 1); e.preventDefault(); }
  else if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); campPick(campFocus); }
});

const REGION = { keep: '잊힌 성채', snow: '눈 덮인 숲', canyon: '붉은 협곡', coast: '가라앉은 해안' };
const fmt = n => n.toLocaleString('ko-KR');
const fmtT = s => `${Math.floor(s / 60)}분 ${String(Math.floor(s % 60)).padStart(2, '0')}초`;
const mat = id => MATERIALS[id] || { name: id, col: '#888', icon: 'scale', desc: '' };
const pct = v => `${Math.round(v * 100)}%`;

function shell(title, body, foot, eb = '거점 · 잊힌 성채') {
  ensureRoot(); root.classList.remove('camp');
  root.innerHTML = `<div class="hb-box">
    <div class="hb-top"><div><div class="eyebrow">${eb}</div><h2>${title}</h2></div><span class="money">${icon('coin', '#ffd27a', 18)}${fmt(save.money)} G</span></div>
    ${body}
    <div class="hb-foot">${foot}</div></div>`;
}

/** 탭 없이 부르면 캠프 화면, 탭을 주면 그 탭 창 */
export function openHub(t, close) {
  if (close) onClose = close;
  if (!t) return openCamp();
  if (!G.campOn) G.showCamp();   // 탭 창 뒤에도 야영지가 보인다
  tab = t; mode = 'panel';
  const T = [['quest', '퀘스트'], ['forge', '대장간'], ['equip', '장비'], ['items', '소지품'], ['book', '도감']].filter(([k]) => CONTENT.hunt || k === 'equip');
  if (!T.some(([k]) => k === tab)) tab = 'equip';
  const cls = G.CLASSES[G.classId];
  shell(T.find(([k]) => k === tab)[1],
    `<div class="hb-tabs" role="tablist"${T.length < 2 ? ' style="display:none"' : ''}>${T.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${n}</button>`).join('')}</div>
     <div class="hb-body">${({ quest: questTab, forge: forgeTab, equip: equipTab, items: itemsTab, book: bookTab })[tab]()}</div>`,
    `<span class="hb-tag" style="margin-right:auto">직업 ${cls.name} · 무기 ${WEAPONS[weaponOf(save, G.classId)].name}</span><button type="button" class="hb-btn" data-act="close">야영지로 <kbd>ESC</kbd></button>`);
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { G.Snd.servo?.(0, 1.4, 0.3); openHub(b.dataset.tab); }));
  root.querySelector('[data-act="close"]').addEventListener('click', hubBack);
  wire();
  (root.querySelector(`[data-tab="${tab}"]`))?.focus({ preventScroll: true });
}
export function closeHub() { if (root) root.hidden = true; if (G.campOn) G.toTitle(); const f = onClose; onClose = null; f && f(); }
export const hubOpen = () => !!root && !root.hidden;

// ---------- 퀘스트
function questTab() {
  const list = Object.entries(QUESTS).map(([id, q]) => {
    const M = MONSTERS[q.target], n = save.quests[id] || 0, best = save.records.huntBest?.[id];
    return `<div class="hb-card${selQuest === id ? ' sel' : ''}">
      <h3>${q.name} <span class="hb-tag">${q.kind === 'arena' ? '보스전' : '탐색'}</span>${n ? `<span class="hb-tag ok">${n}회 완료</span>` : ''}</h3>
      <p>${q.desc}</p>
      <div class="hb-stat"><span>지역 <b>${REGION[q.region]}</b></span><span>대상 <b>${M.name}</b></span><span>보상 <b>${fmt(M.reward.money)} G</b></span><span>제한 <b>${q.time / 60}분 · ${q.faints}번 쓰러지면 실패</b></span>${best ? `<span>최고 <b>${fmtT(best)}</b></span>` : ''}</div>
      <p style="color:#8b909b">${M.weakHint}</p>
      <div class="hb-row"><button type="button" class="hb-btn go" data-go="${id}">출발</button></div>
    </div>`;
  }).join('');
  const castle = `<div class="hb-card"><h3>성채 토벌 <span class="hb-tag">던전</span></h3>
    <p>기사단이 지키는 성채 던전. 방마다 중간 보스를 쓰러뜨리고 가장 깊은 곳의 기사단장을 처치한다. 지역과 직업은 타이틀에서 고른다.</p>
    <div class="hb-stat"><span>최고 점수 <b>${fmt(save.records.castleBest || 0)}</b></span></div>
    <div class="hb-row"><button type="button" class="hb-btn" data-castle>타이틀에서 출격</button></div></div>`;
  return `<div class="hb-grid">${list}${castle}</div>`;
}

// ---------- 대장간
function costHtml(c) {
  return `<div class="hb-cost">${c.lines.map(l => `<div class="${l.have >= l.need ? 'have' : 'lack'}">${icon(mat(l.id).icon, mat(l.id).col, 18)}${mat(l.id).name}<b>${l.have}/${l.need}</b></div>`).join('')}
    <div class="${c.money.have >= c.money.need ? 'have' : 'lack'}">${icon('coin', '#ffd27a', 18)}돈<b>${fmt(c.money.have)}/${fmt(c.money.need)}</b></div></div>`;
}
function gearCard(id) {
  const D = gearDef(id), have = owns(save, id), W = WEAPONS[id];
  const on = W ? weaponOf(save, W.cls) === id : armorOf(save, D.slot) === id;
  const stat = W ? `<span>공격력 <b>${W.atk}</b></span>` : `<span>방어 <b>+${pct(D.def)}</b></span><span>체력 <b>+${D.hp}</b></span>${D.set ? `<span>세트 <b>${SETS[D.set].name}</b></span>` : ''}`;
  let act = '';
  if (have) act = on ? '<span class="hb-tag eq">장착 중</span>' : `<button type="button" class="hb-btn" data-equip="${id}">장착</button>`;
  else { const c = check(save, id); act = `${costHtml(c)}<div class="hb-row"><button type="button" class="hb-btn go" data-craft="${id}" ${c.ok ? '' : 'disabled'}>제작</button>${c.ok ? '' : `<span class="hb-why">${c.why}</span>`}</div>`; }
  return `<div class="hb-card${on ? ' sel' : ''}"><h3>${D.name} ${have ? '<span class="hb-tag ok">보유</span>' : ''}</h3>${D.desc ? `<p>${D.desc}</p>` : ''}<div class="hb-stat">${stat}</div>${act}</div>`;
}
function forgeTab() {
  const cls = G.classId, ws = Object.keys(WEAPONS).filter(id => WEAPONS[id].cls === cls && !WEAPONS[id].base);
  return `<div class="hb-sec">${G.CLASSES[cls].name} 무기 — 다른 직업 무기는 장비 탭에서 직업을 바꾸면 보입니다</div><div class="hb-grid">${ws.map(gearCard).join('')}</div>
    <div class="hb-sec">방어구 · 세트 효과: ${Object.values(SETS).map(s => `${s.name} ${s.bonus.map(b => `${b.n}벌 ${b.desc}`).join(' / ')}`).join('')}</div>
    <div class="hb-grid">${Object.keys(ARMOR).map(gearCard).join('')}</div>`;
}

// ---------- 장비
function equipTab() {
  const cls = G.classId, S = statsOf(save, cls);
  const classes = Object.entries(G.CLASSES).map(([id, c]) => `<button type="button" class="hb-btn${id === cls ? ' go' : ''}" data-cls="${id}">${c.name}</button>`).join('');
  const wl = Object.keys(WEAPONS).filter(id => WEAPONS[id].cls === cls && owns(save, id));
  const weapons = wl.map(id => `<button type="button" class="hb-btn${weaponOf(save, cls) === id ? ' go' : ''}" data-equip="${id}">${WEAPONS[id].name} · ${WEAPONS[id].atk}</button>`).join('');
  const armor = ARMOR_SLOTS.map(([slot, n]) => {
    const have = Object.keys(ARMOR).filter(id => ARMOR[id].slot === slot && owns(save, id)), cur = armorOf(save, slot);
    return `<div class="hb-row"><span class="hb-tag">${n}</span><button type="button" class="hb-btn${!cur ? ' go' : ''}" data-unarmor="${slot}">없음</button>${have.map(id => `<button type="button" class="hb-btn${cur === id ? ' go' : ''}" data-equip="${id}">${ARMOR[id].name}</button>`).join('')}${have.length || !CONTENT.hunt ? '' : '<span class="hb-why" style="color:var(--dim)">대장간에서 만들 수 있음</span>'}</div>`;
  }).join('');
  const base = G.CLASSES[cls];
  return `<div class="hb-sec">직업</div><div class="hb-row">${classes}</div>
    <div class="hb-sec">무기</div><div class="hb-row">${weapons}</div>
    <div class="hb-sec">방어구</div><div style="display:grid;gap:6px">${armor}</div>
    <div class="hb-sec">능력치</div>
    <div class="hb-stat"><span>공격력 <b>×${(base.dmg * S.atk).toFixed(2)}</b> (직업 ×${base.dmg} · 장비 ×${S.atk.toFixed(2)})</span><span>체력 <b>${base.hp + S.hp}</b></span><span>받는 피해 <b>-${pct(1 - (1 - base.def) * (1 - S.def))}</b></span>${CONTENT.hunt ? `<span>숙련 <b>${save.mastery[cls] || 0}회 사냥</b></span>` : ''}</div>
    ${S.bonus.length ? `<div class="hb-stat" style="margin-top:6px">${S.bonus.map(b => `<span>세트 <b>${b.set} ${b.n}벌 · ${b.name}</b> ${b.desc}</span>`).join('')}</div>` : ''}`;
}

// ---------- 소지품
function itemsTab() {
  const ids = Object.keys(save.inv).filter(id => save.inv[id] > 0);
  if (!ids.length) return '<p class="hb-empty">아직 소재가 없습니다. 퀘스트에서 부위를 부수거나 토벌한 뒤 바닥에 떨어진 전리품을 주우면 여기에 쌓입니다.</p>';
  return `<div class="hb-inv">${ids.map(id => { const M = mat(id); return `<div>${icon(M.icon, M.col, 28)}<span>${M.name}<small>${M.desc}</small></span><b>×${count(save, id)}</b></div>`; }).join('')}</div>`;
}

// ---------- 도감
function bookTab() {
  return `<div class="hb-grid">${Object.entries(MONSTERS).map(([id, M]) => {
    const b = save.book[id];
    if (!b || !b.seen) return `<div class="hb-card"><h3>???</h3><p>아직 만나지 못한 몬스터.</p></div>`;
    const parts = Object.entries(M.parts).filter(([, P]) => P.hp > 0).map(([pid, P]) => `<span>${P.name} 파괴 <b>${b.breaks[pid] || 0}</b></span>`).join('');
    const drops = [...new Set([...M.drops.kill.map(t => t[0]), ...Object.values(M.parts).flatMap(P => (P.drop || []).map(d => d[0]))])];
    return `<div class="hb-card"><h3>${M.name} <span class="hb-tag">${M.title}</span></h3><p>${M.desc}</p>
      <div class="hb-stat"><span>토벌 <b>${b.kills}</b></span>${parts}</div><p style="color:#8b909b">${M.weakHint}</p>
      <div class="hb-row">${drops.map(d => `<span title="${mat(d).name}">${icon(mat(d).icon, mat(d).col, 20)}</span>`).join('')}</div></div>`;
  }).join('')}</div>`;
}

function wire() {
  const on = (sel, fn) => root.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => fn(b)));
  on('[data-go]', b => { const id = b.dataset.go; selQuest = id; root.hidden = true; onClose = null; G.startHunt(id); });
  on('[data-castle]', () => closeHub());
  on('[data-craft]', b => {
    const id = b.dataset.craft, uid = craft(save, id);
    if (!uid) return;
    equipId(save, id); persist(); refreshClassStats();
    G.Snd.play('ring', 0.4, 1.1) || G.Snd.metal?.(0.6); G.Snd.chime?.(1);
    openHub('forge');
  });
  on('[data-equip]', b => { if (equipId(save, b.dataset.equip)) { persist(); refreshClassStats(); G.Snd.servo?.(0, 1.2, 0.4); } openHub(tab); });
  on('[data-unarmor]', b => { unequipArmor(save, b.dataset.unarmor); persist(); refreshClassStats(); openHub(tab); });
  on('[data-cls]', b => { G.pickClass(b.dataset.cls); openHub(tab); });
}
function refreshClassStats() { G.refreshStats?.(); }

// ---------- 결과 화면
export function showResult(r) {
  const M = MONSTERS[r.q.target];
  mode = 'result';
  const loot = r.loot.length ? `<div class="hb-inv">${r.loot.map(({ id, n }) => { const m = mat(id); return `<div>${icon(m.icon, m.col, 28)}<span>${m.name}<small>${m.rank >= 3 ? '희귀' : m.rank === 2 ? '상위' : '하위'} 소재</small></span><b>×${n}</b></div>`; }).join('')}</div>` : '<p class="hb-empty">가져온 소재가 없습니다.</p>';
  shell(r.ok ? '사냥 성공' : '사냥 실패',
    `<div class="hb-res"><div class="big${r.ok ? '' : ' fail'}">${r.ok ? `${M.name} 토벌` : r.why}</div>
      <div class="hb-stat"><span>걸린 시간 <b>${fmtT(r.time)}</b></span><span>쓰러짐 <b>${r.faints}/${r.q.faints}</b></span>${r.ok ? `<span>보상금 <b>+${fmt(r.money)} G</b></span>` : ''}<span>부위 파괴 <b>${r.breaks.length ? r.breaks.join(' · ') : '없음'}</b></span>${r.missed ? `<span>놓친 전리품 <b>${r.missed}</b></span>` : ''}</div></div>
     <div class="hb-body"><div class="hb-sec">${r.ok ? '획득한 소재 — 대장간에서 장비를 만들 수 있습니다' : '실패하면 보상과 소재를 가져오지 못합니다'}</div>${loot}</div>`,
    `<button type="button" class="hb-btn" data-again>같은 퀘스트 다시</button><button type="button" class="hb-btn go" data-hub>거점으로</button>`, `사냥 결과 · ${r.q.name}`);
  root.querySelector('[data-hub]').addEventListener('click', () => { G.toTitle(); openHub(r.ok ? 'forge' : 'quest', null); });
  root.querySelector('[data-again]').addEventListener('click', () => { root.hidden = true; G.startHunt(r.qid); });
  root.querySelector('[data-hub]').focus({ preventScroll: true });
}
