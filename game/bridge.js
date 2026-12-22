// index.html(엔진 껍데기)과 game/ 모듈을 잇는 다리.
// index.html이 시작할 때 connect({...})로 scene·P·hit·hurtPlayer 같은 것을 넘겨주고,
// 모듈은 전역을 만들지 않고 G.이름 으로만 엔진을 쓴다 (다른 세션과 전역 이름이 부딪히지 않게).
// 값이 바뀌는 것(classId·running 등)은 getter로 넘기면 G에서도 getter로 남는다.
export const G = {};
export function connect(api) { Object.defineProperties(G, Object.getOwnPropertyDescriptors(api)); return G; }
