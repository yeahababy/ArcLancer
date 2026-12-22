// 몬스터 데이터. 수치는 모두 여기서 고친다 — 로직(monster/*.js)은 이 표를 읽기만 한다.
// 거리 m · 시간 s · 피해는 플레이어 체력 100 기준.
// parts.*.spheres: 몸(bodies/*.js)의 뼈 이름에 붙는 판정 구. 무기가 닿은 구 = 맞은 부위.
// attacks.*.hit: 공격 중 실제로 휘두르는 뼈의 판정 구. 그 구가 지나간 곳만 맞는다.
// attacks.*.warn: 바닥 경고 모양. 크기는 판정 구의 경로에서 계산한다(경고 = 판정).
export const MONSTERS = {
  ironwolf: {
    name: '철갑 늑대', title: '쇠비늘 사냥개', body: 'wolf', tier: 1,
    desc: '눈 덮인 숲을 무리 지어 다니던 늑대가 쇠를 먹고 자랐다. 먼 거리에서 일직선으로 덮쳐 오고, 가까이 붙으면 앞발과 칼날 꼬리를 휘두른다.',
    weakHint: '머리를 부수면 물기가 약해지고 기절이 쉬워진다 · 앞다리를 부수면 느려지고 잘 넘어진다 · 꼬리를 자르면 회전 공격이 짧아진다',
    hp: 1800, size: 1.4, radius: 1.45, scale: 1.7,   // size: 몸 크기 배율(판정 구 반지름도 같이 커짐) · radius: 밀어내기 원 · scale: 엔진의 높이 기준
    speed: { walk: 1.6, run: 5.2, strafe: 2.6 },
    detect: { see: 13, fov: 2.2, hear: 7, hearLoud: 15, lose: 26 },   // fov = 시야각(rad) · 달리기/공격 소리는 hearLoud까지 들린다
    keep: [3.2, 6.5],                                                 // 싸울 때 유지하려는 거리
    stamina: { max: 100, tiredDur: 8, tiredSpeed: 0.6, tiredTell: 1.35 },
    rage: { gauge: 260, window: 12, dur: 24, speedMul: 1.2, atkMul: 1.15, tellMul: 0.85 },
    stun: { at: 130, dur: 4.0, grow: 1.5 },        // 머리에 쌓인 피해가 at을 넘으면 기절, 다음 문턱은 grow배
    topple: { at: 150, dur: 3.0, grow: 1.4 },      // 다리
    flinch: { at: 85, dur: 0.6 },                  // 한 부위에 쌓인 피해 → 짧은 경직(공격 취소)
    withdraw: { hpAt: [0.3], dur: 5 },             // 체력이 여기까지 떨어지면 한 번 물러나 숨을 고름
    reward: { money: 1200 },
    parts: {
      head:    { name: '머리', spheres: [['head', 0.62]], hp: 240, mul: 1.35, stun: true,
                 brk: { name: '머리 갑주 파괴', bite: 0.6, stunAt: 0.6 }, reward: ['wolf_fang', 1] },
      body:    { name: '몸통', spheres: [['chest', 0.95], ['hips', 0.8]], hp: 0, mul: 0.85 },
      foreleg: { name: '앞다리', spheres: [['leg_fl', 0.42], ['shin_fl', 0.38], ['leg_fr', 0.42], ['shin_fr', 0.38]], hp: 220, mul: 1.0, topple: true,
                 brk: { name: '앞다리 갑주 파괴', speed: 0.78, toppleAt: 0.6, limp: true }, reward: ['wolf_claw', 1] },
      tail:    { name: '꼬리', spheres: [['tail2', 0.36], ['tail3', 0.38], ['tailtip', 0.42]], hp: 200, mul: 1.1,
                 brk: { name: '꼬리 절단', cut: 'tailtip', spinDmg: 0.6 }, reward: ['wolf_tail', 1] }   // 칼날(끝 판정 점)이 잘려 나감 → 회전이 짧고 약해짐
    },
    attacks: {
      // 멀리서 일직선 덮치기: 몸을 낮춰 뒤로 당겼다가(예고) 머리부터 돌진
      lunge:    { range: [3.6, 10], weight: 3, cd: 3.5, tell: 0.75, dur: 0.38, dist: 8, recover: 1.1, stam: 16,
                  hit: [['head', 0.75], ['chest', 0.9]], dmg: 22, power: 'heavy', warn: 'line' },
      // 가까이서 앞발 세 번: 일어서며(예고) 좌·우·좌
      clawX3:   { range: [0, 3.8], weight: 3, cd: 2.6, tell: 0.55, dur: 1.0, swipes: 3, recover: 0.9, stam: 12,
                  hit: [['paw_fl', 0.6], ['paw_fr', 0.6]], dmg: 11, power: 'light', warn: 'cone' },
      // 옆이나 뒤에 있을 때 칼날 꼬리 한 바퀴
      tailSpin: { range: [0, 4.2], weight: 2, cd: 4.5, tell: 0.6, dur: 0.6, recover: 1.25, stam: 14, behind: true,
                  hit: [['tail2', 0.4], ['tail3', 0.4], ['tailtip', 0.55]], dmg: 16, power: 'heavy', warn: 'ring' },
      // 분노 때만: 뛰어올라 내려찍기 (바닥 원이 따라오다가 멈춘 뒤 떨어짐)
      pounce:   { range: [2, 11], weight: 3, cd: 6, tell: 0.5, dur: 0.75, recover: 1.0, stam: 20, rageOnly: true,
                  land: 2.3, dmg: 20, power: 'heavy', warn: 'circle' }
    },
    carve: { n: 3, table: [['wolf_hide', 38], ['wolf_scale', 34], ['wolf_claw', 20], ['wolf_fang', 5], ['steel_heart', 3]] }
  }
};
