// 제작: 필요한 소재·돈을 보유 수량과 비교하고, 모자라면 만들지 않는다.
import { WEAPONS, ARMOR } from '../data/gear.js';
import { count, take, addGear, owns } from './inventory.js';

export const gearDef = id => WEAPONS[id] || ARMOR[id];

// 만들 수 있는지: { ok, lines: [{ id, need, have }], money: { need, have }, why }
export function check(save, id) {
  const D = gearDef(id); if (!D || !D.cost) return { ok: false, lines: [], why: '만들 수 없는 장비' };
  const lines = Object.entries(D.cost.mats || {}).map(([m, need]) => ({ id: m, need, have: count(save, m) }));
  const money = { need: D.cost.money || 0, have: save.money };
  let why = '';
  if (owns(save, id)) why = '이미 가진 장비';
  else if (D.from && !owns(save, D.from)) why = '이전 단계 장비가 필요';
  else if (lines.some(l => l.have < l.need)) why = '소재가 모자람';
  else if (money.have < money.need) why = '돈이 모자람';
  return { ok: !why, lines, money, why };
}

export function craft(save, id) {
  const c = check(save, id); if (!c.ok) return null;
  for (const l of c.lines) take(save, l.id, l.need);
  save.money -= c.money.need;
  return addGear(save, id);
}
