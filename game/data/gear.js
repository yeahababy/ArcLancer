// 장비 데이터: 무기(직업마다 계보) · 방어구(부위 3개) · 세트 효과.
// atk: 공격력 배율(100 = 직업 기본) · def: 받는 피해 감소(0.08 = 8%) · hp: 최대 체력 추가.
// cost: 만들 때 드는 소재와 돈. base: 처음부터 가진 기본 장비(만들 필요 없음).
const CLASS_IDS = ['spear', 'dual', 'chain', 'crusher', 'cutter'];
const WNAME = { spear: '창', dual: '쌍검', chain: '사슬낫', crusher: '해머', cutter: '가위' };

export const WEAPONS = {};
for (const c of CLASS_IDS) {
  WEAPONS[`${c}_base`] = { cls: c, name: `훈련용 ${WNAME[c]}`, tier: 0, atk: 100, base: true, desc: '처음 받은 무기.' };
  WEAPONS[`${c}_wolf`] = { cls: c, name: `철갑 ${WNAME[c]}`, tier: 1, atk: 122, from: `${c}_base`,
    desc: '철갑 늑대의 발톱을 날로 벼린 무기.',
    cost: { money: 600, mats: { wolf_claw: 2, wolf_scale: 3, wolf_fang: 1 } } };
}

export const ARMOR = {
  wolf_head:  { slot: 'head',  name: '철갑 늑대 투구', tier: 1, def: 0.06, hp: 5,  set: 'wolf', cost: { money: 300, mats: { wolf_hide: 2, wolf_scale: 1 } } },
  wolf_chest: { slot: 'chest', name: '철갑 늑대 흉갑', tier: 1, def: 0.09, hp: 10, set: 'wolf', cost: { money: 450, mats: { wolf_hide: 3, wolf_scale: 2 } } },
  wolf_legs:  { slot: 'legs',  name: '철갑 늑대 각반', tier: 1, def: 0.05, hp: 5,  set: 'wolf', cost: { money: 300, mats: { wolf_hide: 2, wolf_tail: 1 } } }
};
export const ARMOR_SLOTS = [['head', '머리'], ['chest', '몸'], ['legs', '다리']];

// 세트 효과: 같은 세트를 n벌 이상 입으면. 효과는 stats.js가 실제 수치로 바꾼다
export const SETS = {
  wolf: { name: '철갑 늑대', bonus: [
    { n: 2, name: '쇠가죽', desc: '받는 피해 추가 5% 감소', def: 0.05 },
    { n: 3, name: '사냥개의 이빨', desc: '공격력 +6%', atk: 0.06 }
  ] }
};
