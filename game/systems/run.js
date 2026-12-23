// 런(원정) 한 판의 상태 — 로그라이크 리빌드 0단계(12/23).
// 엔진의 RUN(index.html)은 던전 지도·방을 들고, 그 안의 RUN.build가 이 판에서만 쓰는 성장을 든다.
// build는 저장하지 않는다: 판이 끝나면(사망·클리어·타이틀·거점) 버리고, 다음 판은 newBuild()로 빈 상태에서 시작한다.
// 영구 성장(보상금·장비·기록)은 save.js 쪽이고 여기와 섞지 않는다.
//
// RUN.kind로 판의 종류를 구분한다 (예전엔 RUN.hunt 유무로만 갈랐다):
//   'dungeon' = 성채 던전 한 판 (build 있음)
//   'camp'    = 거점 야영지 (싸움 없음, build 없음)
//   'hunt'    = 사냥(보관 코드, 게임 흐름에서 빠짐 · 테스트로만 돈다, build 없음)

let N = 0; // 몇 번째 판인지 (테스트에서 이전 판 build가 남지 않았는지 볼 때)

export function newBuild() {
  return {
    n: ++N,
    items: [],      // 얻은 아이템 id, 얻은 순서대로
    stacks: {},     // 아이템 id → 겹친 수
    coins: 0,       // 이 판에서만 쓰는 재화
    active: null,   // 액티브 아이템 { id, charge } 또는 없음
    temp: {},       // 일시적 능력치 (이름 → 값)
    over: null      // 판이 끝난 이유 ('dead' · 'clear' · 'title' · 'hub' · 'start'), 끝나기 전엔 null
  };
}

// 판이 끝날 때 한 번. 끝난 build는 다시 쓰이지 않는다 (엔진이 RUN을 새로 만들거나 null로 둠)
export function endBuild(build, why) {
  if (!build || build.over) return;
  build.over = why || 'end';
}
