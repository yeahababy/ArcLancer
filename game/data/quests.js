// 퀘스트. kind: 'arena' = 보스전형(독립된 사냥터) · 'field' = 탐색형(4단계) · 'castle' = 성채 토벌(기존 던전)
// 준비가 끝난 퀘스트만 여기에 둔다 (게시판에 「준비 중」 칸을 만들지 않는다).
export const QUESTS = {
  wolf_arena: {
    name: '철갑 늑대 토벌', kind: 'arena', region: 'snow', target: 'ironwolf', tier: 1,
    desc: '숲 가장자리 빈터에 철갑 늑대 한 마리가 자리를 잡았다. 쓰러뜨리고 소재를 갈무리해 오라.',
    time: 15 * 60, faints: 3,
    arena: { hw: 19, hd: 15, spawn: [0, -9] }
  }
};
