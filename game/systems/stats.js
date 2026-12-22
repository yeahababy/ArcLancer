// 장비 → 전투 수치. 장비가 없으면(기본 무기·맨몸) 모두 1·0이라 옛 직업 수치와 똑같다(회귀 방지).
import { WEAPONS, ARMOR, ARMOR_SLOTS, SETS } from '../data/gear.js';
import { weaponOf, armorOf } from './inventory.js';

export function statsOf(save, cls) {
  const wid = weaponOf(save, cls), W = WEAPONS[wid];
  let atk = W.atk / 100, def = 0, hp = 0;
  const sets = {}, pieces = [];
  for (const [slot] of ARMOR_SLOTS) {
    const id = armorOf(save, slot); if (!id) continue;
    const A = ARMOR[id]; def += A.def; hp += A.hp; pieces.push(id);
    if (A.set) sets[A.set] = (sets[A.set] || 0) + 1;
  }
  const bonus = [];
  for (const s in sets) for (const b of SETS[s].bonus) if (sets[s] >= b.n) {
    bonus.push({ set: SETS[s].name, ...b });
    if (b.def) def += b.def; if (b.atk) atk *= 1 + b.atk;
  }
  def = Math.min(def, 0.6);
  return { weapon: wid, atk, def, hp, pieces, bonus };
}
