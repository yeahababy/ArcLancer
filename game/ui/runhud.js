// 던전 한 판의 HUD — 로그라이크 1단계(12/23). 기존 HUD 말투 그대로(어두운 판·1px 선·주황 하나·모노 라벨·디스플레이 숫자).
// 오른쪽 위(점수·시간·지도·메뉴)에 몰지 않고 왼쪽 위에 따로 둔다: PC는 체력 패널이 아래 가운데라 왼쪽 위가 비어 있고,
// 작은 화면은 체력 패널 바로 밑. 내용: 지역·층 / 지금 방의 목적 / 방 진행 · 코인 / 보유 증강(겹친 수 · 단계).
// 증강을 얻으면 그 아래에 알림 카드가 잠깐 뜬다. 일시정지 화면에는 보유 증강 전체 목록(등급·지금 효과·겹친 수).
import { AUGMENTS, GRADES, nameAt, descOf, fxAt, fxLines } from '../data/augments.js';
import { icon } from './icons.js';

const CSS = `
.runhud{position:fixed;left:calc(16px + env(safe-area-inset-left,0px));top:calc(16px + env(safe-area-inset-top,0px));display:grid;gap:6px;width:min(250px,46vw);text-transform:none;letter-spacing:.04em;pointer-events:none}
.rh-plate{display:grid;gap:5px;padding:8px 11px 9px;background:rgba(9,10,14,.62);border:1px solid var(--line)}
.rh-where{display:flex;justify-content:space-between;align-items:baseline;font-family:var(--f-mono);font-size:10px;letter-spacing:.14em;color:var(--dim)}
.rh-where b{font-family:var(--f-display);font-weight:700;font-size:15px;letter-spacing:.04em;color:var(--ink)}
.rh-goal{font-family:var(--f-body);font-size:12px;color:#c9c3b8;border-left:2px solid var(--ember);padding-left:7px;line-height:1.35}
.rh-goal.boss{border-left-color:#d23a2a}.rh-goal.reward{border-left-color:#ffc24a}.rh-goal.done{border-left-color:var(--line);color:var(--dim)}
.rh-nums{display:flex;gap:14px;align-items:baseline;font-family:var(--f-mono);font-size:10px;letter-spacing:.12em;color:var(--dim)}
.rh-nums b{font-family:var(--f-display);font-weight:700;font-size:20px;line-height:1;color:var(--ink);letter-spacing:.01em;font-variant-numeric:tabular-nums;margin-left:4px}
.rh-nums .coin{display:flex;align-items:center;gap:4px}
.rh-items{display:flex;flex-wrap:wrap;gap:4px}
.rh-items:empty{display:none}
.rh-it{position:relative;width:30px;height:30px;display:grid;place-items:center;background:rgba(9,10,14,.7);border:1px solid var(--rc,var(--line))}
.rh-it .px-ico{image-rendering:pixelated}
.rh-it b{position:absolute;right:-3px;bottom:-4px;min-width:13px;padding:0 2px;font-family:var(--f-mono);font-size:10px;font-weight:600;line-height:13px;text-align:center;color:#160b04;background:var(--ember)}
.rh-it.on{box-shadow:0 0 0 1px var(--ember),0 0 8px rgba(255,122,42,.5)}
.rh-pick{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;align-items:center;padding:9px 12px;background:rgba(11,13,18,.92);border:1px solid var(--line);border-left:2px solid var(--rc,var(--ember));animation:rhIn .25s ease-out}
.rh-pick .px-ico{grid-row:span 3}
.rh-pick small{font-family:var(--f-mono);font-size:10px;letter-spacing:.16em;color:var(--rc,var(--ember))}
.rh-pick b{font-family:var(--f-display);font-weight:700;font-size:18px;line-height:1.05;color:var(--ink)}
.rh-pick span{font-size:12px;color:#c9c3b8}
.rh-pick.out{opacity:0;transition:opacity .4s}
@keyframes rhIn{from{opacity:0;transform:translateX(-10px)}}
@media not all and (min-width:900px) and (hover:hover){.runhud{top:calc(104px + env(safe-area-inset-top,0px));width:min(210px,44vw)}.rh-it{width:26px;height:26px}.rh-it svg{width:16px;height:16px}}
/* 가로로 눕힌 휴대폰: 오른쪽 위는 점수·소리·메뉴·지도·터치 버튼으로 차 있어 왼쪽 체력 패널 밑, 조이스틱 위에 작게.
   방 진행·코인·아이템만 남기고, 획득 카드는 패널 오른쪽 옆에 띄운다 */
@media (max-height:520px){.runhud{top:calc(102px + env(safe-area-inset-top,0px));width:min(210px,28vw);gap:4px}.rh-where,.rh-goal{display:none}.rh-plate{padding:6px 9px 7px}.rh-nums b{font-size:17px}.rh-it{width:22px;height:22px}.rh-it svg{width:14px;height:14px}.rh-pick{position:absolute;left:calc(100% + 8px);top:0;width:max-content;max-width:240px;padding:7px 10px}.rh-pick b{font-size:16px}}
body.editing .runhud,body.camping .runhud{display:none!important}
/* 일시정지: 보유 증강 목록 (메뉴 옆, 좁은 화면은 아래) */
#pause{display:flex!important;flex-wrap:wrap;align-items:center;justify-content:center;gap:24px 40px;overflow-y:auto}
#pause[hidden]{display:none!important}
.pitems{width:min(330px,100%);max-height:min(560px,80vh);overflow-y:auto;display:grid;gap:8px;align-content:start;border-left:2px solid var(--line);padding:8px 0 8px 20px}
.pi-head{display:flex;justify-content:space-between;align-items:baseline;font-family:var(--f-mono);font-size:11px;letter-spacing:.14em;color:var(--dim)}
.pi-head b{font-family:var(--f-display);font-size:24px;color:var(--ink);letter-spacing:.02em}
.pi-sum{display:flex;gap:14px;font-family:var(--f-mono);font-size:11px;color:var(--dim)}.pi-sum b{color:var(--ink);font-weight:600}
.pi-row{display:grid;grid-template-columns:30px 1fr auto;gap:2px 10px;align-items:center;padding:7px 9px;background:rgba(255,255,255,.03);border:1px solid var(--line);border-left:2px solid var(--rc,var(--line))}
.pi-row .px-ico{grid-row:span 2}
.pi-row b{font-family:var(--f-display);font-size:16px;line-height:1.1;color:var(--ink);letter-spacing:.03em}
.pi-row span{grid-column:2;font-size:12px;color:#c9c3b8}
.pi-row b small{font-family:var(--f-mono);font-size:10px;letter-spacing:.12em;color:var(--rc);font-weight:500;margin-left:4px}
.rh-it.g6{border-image:linear-gradient(135deg,#ff5a6a,#ffe07a,#6fd08c,#5aa8ff,#b27aff) 1}
.pi-row em{grid-row:1/3;grid-column:3;font-style:normal;font-family:var(--f-display);font-weight:700;font-size:18px;color:var(--ember)}
.pi-none{font-size:13px;color:var(--dim);padding:6px 0}
`;

let EL = null, last = '', pickQ = [], pickT = 0, pickEl = null;
export function initRunHud() {
  if (EL) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  EL = document.createElement('div'); EL.className = 'runhud hud'; EL.hidden = true; EL.setAttribute('aria-label', '원정 진행');
  EL.innerHTML = `<div class="rh-plate"><div class="rh-where"><b></b><span></span></div><div class="rh-goal"></div>
    <div class="rh-nums"><span class="rooms">방<b>0/0</b></span><span class="coin">${icon('coin', '#ffc847', 14)}<b>0</b></span></div></div>
    <div class="rh-items"></div><div class="rh-picks"></div>`;
  document.body.appendChild(EL);
}

// 매 프레임(던전에서만): 바뀐 것이 있을 때만 다시 그린다. st = { show, where, floor, goal, goalCls, cleared, total, build, buffOn }
export function updateRunHud(st, dt) {
  if (!EL) return;
  EL.hidden = !st.show;
  if (!st.show) return;
  const b = st.build;
  const key = [st.where, st.floor, st.goal, st.goalCls, st.cleared, st.total, b.ver, b.coins, st.buffOn].join('|');
  if (key !== last) {
    last = key;
    EL.querySelector('.rh-where b').textContent = st.where;
    EL.querySelector('.rh-where span').textContent = `${st.floor}층`;
    const g = EL.querySelector('.rh-goal'); g.textContent = st.goal; g.className = 'rh-goal ' + (st.goalCls || '');
    EL.querySelector('.rooms b').textContent = `${st.cleared}/${st.total}`;
    EL.querySelector('.coin b').textContent = b.coins;
    EL.querySelector('.rh-items').innerHTML = b.augs.map(id => {
      const A = AUGMENTS[id], n = b.stacks[id], f = fxAt(A, n);
      return `<i class="rh-it g${A.grade}${st.buffOn && f.dodgeAtk ? ' on' : ''}" style="--rc:${GRADES[A.grade].col}" title="${nameAt(A, n)}">${icon(A.icon, A.col, 20)}${n > 1 ? `<b>${A.levels ? ['', 'I', 'II', 'III'][n] : n}</b>` : ''}</i>`;
    }).join('');
  }
  // 획득 알림: 한 번에 하나씩 2.6초
  if (pickEl && (pickT -= dt) <= 0) { const e = pickEl; pickEl = null; e.classList.add('out'); setTimeout(() => e.remove(), 400); }
  if (!pickEl && pickQ.length) {
    const { id, n } = pickQ.shift(), A = AUGMENTS[id], R = GRADES[A.grade];
    pickEl = document.createElement('div'); pickEl.className = 'rh-pick'; pickEl.style.setProperty('--rc', R.col);
    pickEl.innerHTML = `${icon(A.icon, A.col, 30)}<small>증강 · ${R.name}${n > 1 ? (A.levels ? ` · ${n}단계` : ` · ${n}장째`) : ''}</small><b>${nameAt(A, n)}</b><span>${nowText(A, n)}</span>`;
    EL.querySelector('.rh-picks').appendChild(pickEl); pickT = 2.6;
  }
}
export function notifyPick(id, n) { pickQ.push({ id, n }); }
export function resetRunHud() { last = ''; pickQ = []; if (pickEl) { pickEl.remove(); pickEl = null; } if (EL) { EL.hidden = true; EL.querySelector('.rh-picks').replaceChildren(); } }

// 지금 이 카드가 주는 효과 (겹친 수 · 단계 반영)
const nowText = (A, n) => (A.special ? descOf(A) : fxLines(fxAt(A, n))).join(' · ');
// 일시정지 화면의 보유 증강 목록
export function renderPauseItems(el, build, info, hide) {
  if (!el) return;
  el.hidden = hide || !build;
  if (el.hidden) return;
  const rows = build.augs.map(id => {
    const A = AUGMENTS[id], n = build.stacks[id], G = GRADES[A.grade];
    return `<div class="pi-row" style="--rc:${G.col}">${icon(A.icon, A.col, 24)}<b>${nameAt(A, n)} <small>${G.name}</small></b><span>${nowText(A, n)}</span><em>${A.levels ? `${n}/${A.max}단계` : `×${n}`}</em></div>`;
  }).join('');
  const total = build.augs.reduce((s, id) => s + build.stacks[id], 0);
  el.innerHTML = `<div class="pi-head"><span>보유 증강</span><b>${total}</b></div>
    <div class="pi-sum"><span>코인 <b>${build.coins}</b></span><span>정리 <b>${info.cleared}/${info.total}</b></span><span>${info.floor}층</span></div>
    ${rows || '<p class="pi-none">아직 없음 · 중간 보스·상점·비밀방의 카드에 다가가 고르세요</p>'}`;
}
