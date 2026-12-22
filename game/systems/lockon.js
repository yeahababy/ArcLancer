// 락온: Tab(또는 휠 클릭·모바일 버튼)을 누를 때마다 가까운 몬스터의 부위를 차례로 고르고, 마지막 다음은 해제.
// 카메라는 돌리지 않는다(아이소 고정). 조준만 그 부위로 향하고, 화면에 표식 + 부위 상태 HUD를 띄운다.
import { G } from '../bridge.js';
import { partCenter } from '../monster/parts.js';

export const LOCK = { e: null, part: null };
let mark = null, hud = null, lastHud = '';
const _c = () => new G.THREE.Vector3();
const _pc = { v: null };

function dom() {
  if (mark) return;
  mark = document.createElement('div'); mark.className = 'lockmark'; mark.hidden = true;
  mark.innerHTML = '<i></i><b></b>'; document.body.appendChild(mark);
  hud = document.createElement('div'); hud.className = 'parthud hud'; hud.hidden = true; document.body.appendChild(hud);
}

// 부술 수 있는 부위(머리 → 앞다리 → 꼬리)가 먼저, 몸통은 마지막
const order = e => Object.keys(e.def.parts).filter(id => e.sph.some(s => s.part === id && !s.cut))
  .sort((a, b) => (e.def.parts[b].hp > 0) - (e.def.parts[a].hp > 0));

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

// 매 프레임: 표식 위치, 부위 상태 HUD (사냥 대상 몬스터)
export function updateLockHud(target) {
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
  // 부위 상태: 이름 · 내구 막대(남은 비율) · 파괴됨
  const e = target && !target.disposed ? target : null;
  hud.hidden = !e || !G.running;
  if (!e) { lastHud = ''; return; }
  const rows = Object.entries(e.def.parts).filter(([, P]) => P.hp > 0).map(([id, P]) => {
    const st = e.partSt[id], k = st.broken ? 0 : Math.max(0, 1 - st.dmg / P.hp);
    return [id, P.name, st.broken, k, LOCK.e === e && LOCK.part === id];
  });
  const key = rows.map(r => `${r[0]}${r[2] ? 1 : 0}${(r[3] * 20) | 0}${r[4] ? 1 : 0}`).join('|') + (e.raging?.() ? 'R' : '') + e.ms;
  if (key === lastHud) return; lastHud = key;
  const st = { idle: '쉬는 중', roam: '배회 중', notice: '경계', roar: '포효', fight: e.chasing ? '추적' : '전투', attack: '공격', flinch: '경직', down: '쓰러짐', tired: '지침', withdraw: '후퇴', dead: '쓰러뜨림' }[e.ms] || '';
  hud.innerHTML = `<div class="ph-head"><b>${e.def.name}</b><span>${e.raging?.() ? '<em>분노</em> · ' : ''}${st}</span></div>`
    + rows.map(([id, n, br, k, on]) => `<div class="ph-row${br ? ' br' : ''}${on ? ' on' : ''}"><span>${n}</span><i style="--k:${(k * 100).toFixed(0)}%"></i><small>${br ? '파괴' : ''}</small></div>`).join('')
    + `<div class="ph-keys"><kbd>Tab</kbd> 부위 락온</div>`;
}
export function hideLockHud() { release(); if (hud) hud.hidden = true; lastHud = ''; }
