// 보유 소재·장비. 저장(save)의 inv·gear·equip을 직접 고친다 — 쓰고 나면 persist()로 저장.
import { WEAPONS, ARMOR } from '../data/gear.js';

export function count(save, id) { return save.inv[id] || 0; }
export function add(save, id, n = 1) { save.inv[id] = (save.inv[id] || 0) + n; }
export function take(save, id, n = 1) {
  if (count(save, id) < n) return false;
  save.inv[id] -= n; if (!save.inv[id]) delete save.inv[id];
  return true;
}

// 장비 한 점 = { uid, id }. 기본 무기는 저장에 없어도 늘 가진 것으로 본다
export const owns = (save, id) => (WEAPONS[id] && WEAPONS[id].base) || save.gear.some(g => g.id === id);
export function addGear(save, id) {
  const uid = 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  save.gear.push({ uid, id });
  return uid;
}
const gearId = (save, uid) => save.gear.find(g => g.uid === uid)?.id;

// 지금 낀 무기(직업별)와 방어구(부위별)의 데이터 id
export function weaponOf(save, cls) {
  const id = gearId(save, save.equip.weapon[cls]);
  return WEAPONS[id] && WEAPONS[id].cls === cls ? id : `${cls}_base`;
}
export function armorOf(save, slot) {
  const id = gearId(save, save.equip.armor[slot]);
  return ARMOR[id] && ARMOR[id].slot === slot ? id : null;
}
export function equipId(save, id) {
  const g = save.gear.find(x => x.id === id);
  if (WEAPONS[id]) {
    const W = WEAPONS[id];
    if (W.base) { delete save.equip.weapon[W.cls]; return true; }
    if (!g) return false; save.equip.weapon[W.cls] = g.uid; return true;
  }
  if (ARMOR[id]) { if (!g) return false; save.equip.armor[ARMOR[id].slot] = g.uid; return true; }
  return false;
}
export function unequipArmor(save, slot) { delete save.equip.armor[slot]; }
