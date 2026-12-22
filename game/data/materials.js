// 소재 목록. rank: 1 일반 · 2 고급(푸른 빛기둥) · 3 희귀(금빛 빛기둥) — 바닥에 떨어진 전리품도 이 등급으로 구분된다.  icon: 거점 화면의 도트 아이콘 모양(ui/icons.js)
export const MATERIALS = {
  wolf_hide:   { name: '철갑 늑대 가죽', rank: 1, icon: 'hide',  col: '#8a8f99', price: 60,  desc: '쇠가루가 박힌 두꺼운 가죽. 방어구의 바탕.' },
  wolf_scale:  { name: '철비늘',         rank: 1, icon: 'scale', col: '#b8c2d0', price: 80,  desc: '등을 덮은 쇠비늘. 두드리면 맑은 소리가 난다.' },
  wolf_claw:   { name: '철갑 발톱',       rank: 1, icon: 'claw',  col: '#d8dde6', price: 120, desc: '앞발의 쇠발톱. 무기의 날로 쓴다.' },
  wolf_fang:   { name: '쇠송곳니',       rank: 2, icon: 'fang',  col: '#f2e6c8', price: 220, desc: '머리 갑주를 부숴야 드러나는 송곳니.' },
  wolf_tail:   { name: '칼날 꼬리',       rank: 2, icon: 'tail',  col: '#c9d4e0', price: 240, desc: '잘라낸 꼬리 끝의 칼날. 꼬리를 잘라야 얻는다.' },
  wolf_sinew:  { name: '강철 힘줄',       rank: 2, icon: 'claw',  col: '#c8a2a0', price: 200, desc: '뒷다리를 부숴야 드러나는 질긴 힘줄. 활시위처럼 튕긴다.' },
  steel_heart: { name: '강철 심장',       rank: 3, icon: 'heart', col: '#ff6a4a', price: 900, desc: '아주 드물게 나오는, 아직 뜨거운 핵.' }
};
