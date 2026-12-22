// 락온: Tab(또는 휠 클릭·모바일 버튼)을 누를 때마다 가까운 몬스터의 부위를 차례로 고르고, 마지막 다음은 해제.
// 카메라는 돌리지 않는다(아이소 고정). 조준만 그 부위로 향하고, 화면에 표식을 띄운다.
//
// 오른쪽 위 사냥 패널(사냥 중에만, 엔진의 점수 줄 대신):
//   1) 남은 시간 · 쓰러짐(가장 먼저 보여야 하는 것)
//   2) 몬스터 이름 · 상태(분노는 붉게)
//   3) 부위 내구도: 위에서 내려다본 늑대 그림(색 = 남은 내구도, 어두운 X = 파괴, 금테 = 락온) + 숫자 목록
import { G } from '../bridge.js';
import { partCenter } from '../monster/parts.js';

export const LOCK = { e: null, part: null };
let mark = null, hud = null, lastHud = '';
const _c = () => new G.THREE.Vector3();
const _pc = { v: null };

const CSS = `
body.hunting .hud.tr{display:none}
body.hunting #mute{top:calc(12px + env(safe-area-inset-top,0px));right:calc(70px + env(safe-area-inset-right,0px))}
body.hunting #pauseBtn{top:calc(12px + env(safe-area-inset-top,0px))}
body.hunting .hprompt{bottom:calc(172px + env(safe-area-inset-bottom,0px))}
.hprompt b{color:#ffd27a}
.hh{position:fixed;right:max(14px,env(safe-area-inset-right,0px));top:calc(44px + env(safe-area-inset-top,0px));z-index:6;width:236px;pointer-events:none;
  background:rgba(10,12,16,.86);border:1px solid #3a3f4c;box-shadow:3px 3px 0 #000;font-family:var(--f-body);color:var(--ink)}
.hh-q{display:grid;grid-template-columns:1fr auto;align-items:end;gap:10px;padding:10px 12px 9px;border-bottom:1px solid #2a2e37}
.hh small{display:block;font-family:var(--f-mono);font-size:10px;letter-spacing:.08em;color:var(--dim);margin-bottom:3px}
.hh-time b{font-family:var(--f-display);font-weight:700;font-size:30px;line-height:.9;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.hh-time.low b{color:#ff7a5a}
.hh-faint{text-align:right}.hh-faint span{display:flex;gap:4px;justify-content:flex-end}
.hh-faint i{width:12px;height:12px;border:2px solid #5a606c;transform:rotate(45deg);margin:2px}
.hh-faint i.on{background:#ff6a4a;border-color:#ff6a4a}
.hh-mon{display:flex;align-items:center;gap:6px;padding:8px 12px 2px}
.hh-mon b{font-family:var(--f-display);font-size:17px;letter-spacing:.02em;margin-right:auto}
.hh-chip{font-size:11px;line-height:1;padding:3px 6px;border:1px solid #3a3f4c;color:#d8d2c6}
.hh-chip.rage{border-color:#ff6a4a;color:#ff8a6a}.hh-chip.weak{border-color:#9fe08a;color:#9fe08a}
.hh-body{display:grid;grid-template-columns:62px 1fr;gap:10px;padding:8px 12px 10px;align-items:center}
.hh-body svg{width:62px;height:104px;display:block}
.hh-parts{list-style:none;margin:0;padding:0;display:grid;gap:3px}
.hh-parts li{display:grid;grid-template-columns:42px 1fr 30px;gap:6px;align-items:center;font-size:12px;line-height:16px;color:#d8d2c6}
.hh-parts i{height:5px;background:#2a2e37;position:relative}
.hh-parts i::after{content:'';position:absolute;inset:0;width:var(--k);background:var(--c)}
.hh-parts b{font-family:var(--f-mono);font-weight:600;font-size:11px;text-align:right;font-variant-numeric:tabular-nums}
.hh-parts li.on{color:#ffd27a}.hh-parts li.on b{color:#ffd27a}
.hh-parts li.br{color:#7a808c}.hh-parts li.br b{color:#9fe08a}
.hh-key{padding:6px 12px 8px;border-top:1px solid #2a2e37;font-size:11px;color:var(--dim)}
.hh-key kbd{font-family:var(--f-mono);font-size:10px;color:var(--ink);border:1px solid #3a3f4c;padding:0 4px;margin-right:4px}
@media (max-width:640px){.hh{width:200px;top:calc(40px + env(safe-area-inset-top,0px))}.hh-time b{font-size:24px}.hh-body{grid-template-columns:48px 1fr;gap:8px}.hh-body svg{width:48px;height:80px}.hh-key{display:none}}
`;

function dom() {
  if (mark) return;
  if (!document.getElementById('hunt-hud-css')) { const s = document.createElement('style'); s.id = 'hunt-hud-css'; s.textContent = CSS; document.head.appendChild(s); }
  mark = document.createElement('div'); mark.className = 'lockmark'; mark.hidden = true;
  mark.innerHTML = '<i></i><b></b>'; document.body.appendChild(mark);
  hud = document.createElement('div'); hud.className = 'hh'; hud.hidden = true; document.body.appendChild(hud);
}

// 고르는 차례: 머리 → 앞다리 → 뒷다리 → 꼬리 → 몸통 (살아 있는 판정 구가 있는 부위만)
const ORDER = ['head', 'leg_fl', 'leg_fr', 'leg_bl', 'leg_br', 'tail', 'body'];
const order = e => Object.keys(e.def.parts).filter(id => e.sph.some(s => s.part === id && !s.cut))
  .sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);

export function cycleLock() {
  dom();
  const live = G.enemies.filter(e => e.kind === 'monster' && !e.dead);
  if (!LOCK.e || LOCK.e.dead || !live.includes(LOCK.e)) {
    let best = null, bd = 30;
    for (const e of live) { const d = e.pos.distanceTo(G.P.pos); if (d < bd) { bd = d; best = e; } }
    if (!best) { release(); return false; }
    LOCK.e = best; LOCK.part = order(best)[0];
  } else {
    const L = order(LOCK.e), i = L.indexOf(LOCK.part);
    if (i < 0 || i + 1 >= L.length) { release(); return false; }
    LOCK.part = L[i + 1];
  }
  G.Snd.servo?.(0, 1.5, 0.3);
  return true;
}
export function release() { LOCK.e = null; LOCK.part = null; if (mark) mark.hidden = true; }

// 조준점: 락온한 부위의 판정 구 중심 (없으면 null → 엔진의 자동 조준)
export function lockPoint() {
  const e = LOCK.e; if (!e || e.dead || e.disposed) { if (e) release(); return null; }
  return partCenter(e, LOCK.part, _pc.v ||= _c()) || e.pos;
}
export const lockPart = e => (LOCK.e === e ? LOCK.part : null);

// 위에서 내려다본 몸 그림 (머리가 위, 늑대의 왼쪽 = 그림 왼쪽)
const SHAPE = {
  head: 'M24 2h12l3 6-2 10H23l-2-10z',
  body: 'M21 20h18l3 10-1 30-4 12H23l-4-12-1-30z',
  leg_fl: 'M8 24h9v16H8z', leg_fr: 'M43 24h9v16h-9z',
  leg_bl: 'M9 56h9v17H9z', leg_br: 'M42 56h9v17h-9z',
  tail: 'M27 74h6l1 14-4 14-4-14z'
};
const XBOX = { head: [25, 4, 35, 16], body: [24, 30, 36, 62], leg_fl: [9, 26, 16, 38], leg_fr: [44, 26, 51, 38], leg_bl: [10, 58, 17, 71], leg_br: [43, 58, 50, 71], tail: [27, 78, 33, 98] }; // 파괴 X 자리
const colOf = k => (k <= 0 ? '#3a3f4c' : k > 0.6 ? '#c9d4e0' : k > 0.3 ? '#ffb15a' : '#ff6a4a');
const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// 매 프레임: 표식 위치, 사냥 패널
export function updateLockHud(target, hunt) {
  dom();
  const p = lockPoint();
  if (p && G.running) {
    const v = _c().copy(p).project(G.camera);
    mark.hidden = false;
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
    const cx = Math.min(innerWidth - 30, Math.max(30, x)), cy = Math.min(innerHeight - 30, Math.max(30, y));
    mark.style.transform = `translate(${cx.toFixed(0)}px,${cy.toFixed(0)}px)`;
    mark.classList.toggle('edge', cx !== x || cy !== y);
    mark.querySelector('b').textContent = LOCK.e.def.parts[LOCK.part].name;
  } else if (mark) mark.hidden = true;

  hud.hidden = !hunt || !hunt.on || !G.running;
  if (hud.hidden) { lastHud = ''; return; }
  const e = target && !target.disposed ? target : null;
  const left = hunt.state === 'loot' ? Math.max(0, 60 - hunt.endT) : Math.max(0, hunt.q.time - hunt.t);
  const rows = e ? Object.keys(e.def.parts).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map(id => {
    const P = e.def.parts[id], st = e.partSt[id], k = st.broken ? 0 : Math.max(0, 1 - st.dmg / P.hp);
    return { id, n: P.short || P.name, br: st.broken, k, on: LOCK.e === e && LOCK.part === id };
  }) : [];
  const stName = e ? ({ idle: '쉬는 중', roam: '배회', notice: '경계', roar: '포효', fight: e.chasing ? '추적' : '전투', attack: '공격', hop: '전투', flinch: '경직', down: '쓰러짐', tired: '지침', withdraw: '후퇴', dead: '토벌' }[e.ms] || '') : '';
  const key = `${fmtT(left)}|${hunt.faints}|${hunt.state}|${stName}|${e?.raging?.() ? 1 : 0}|` + rows.map(r => `${r.id}${r.br ? 1 : 0}${Math.round(r.k * 100)}${r.on ? 1 : 0}`).join(',');
  if (key === lastHud) return; lastHud = key;
  const pips = Array.from({ length: hunt.q.faints }, (_, i) => `<i class="${i < hunt.faints ? 'on' : ''}"></i>`).join('');
  const chips = e ? `${e.raging?.() ? '<span class="hh-chip rage">분노</span>' : ''}<span class="hh-chip${e.ms === 'down' || e.ms === 'tired' ? ' weak' : ''}">${stName}</span>` : '';
  const svg = rows.length ? `<svg viewBox="0 0 60 104" aria-hidden="true">${rows.map(r => `<path d="${SHAPE[r.id] || ''}" fill="${colOf(r.k)}" stroke="${r.on ? '#ffd27a' : '#0a0c10'}" stroke-width="${r.on ? 2.5 : 1}"/>`).join('')}${rows.filter(r => r.br && XBOX[r.id]).map(r => { const b = XBOX[r.id]; return `<path d="M${b[0]} ${b[1]}L${b[2]} ${b[3]}M${b[2]} ${b[1]}L${b[0]} ${b[3]}" stroke="#ff6a4a" stroke-width="1.6"/>`; }).join('')}</svg>` : '';
  hud.innerHTML = `<div class="hh-q"><div class="hh-time${left < 60 && hunt.state !== 'loot' ? ' low' : ''}"><small>${hunt.state === 'loot' ? '전리품 줍기' : '남은 시간'}</small><b>${fmtT(left)}</b></div>`
    + `<div class="hh-faint"><small>쓰러짐 ${hunt.faints}/${hunt.q.faints}</small><span>${pips}</span></div></div>`
    + (e ? `<div class="hh-mon"><b>${e.def.name}</b>${chips}</div><div class="hh-body">${svg}<ul class="hh-parts">`
      + rows.map(r => `<li class="${r.on ? 'on' : ''}${r.br ? ' br' : ''}"><span>${r.n}</span><i style="--k:${(r.k * 100).toFixed(0)}%;--c:${colOf(r.k)}"></i><b>${r.br ? '파괴' : Math.ceil(r.k * 100) + '%'}</b></li>`).join('')
      + `</ul></div><div class="hh-key"><kbd>Tab</kbd>부위 노리기</div>` : '');
}
export function hideLockHud() { release(); if (hud) hud.hidden = true; lastHud = ''; }
