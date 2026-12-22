// 몬스터 데이터. 수치는 모두 여기서 고친다 — 로직(monster/*.js)은 이 표를 읽기만 한다.
// 거리 m · 시간 s · 피해는 플레이어 체력 100 기준.
//
// parts.*: 부위마다 따로 깎이는 내구도(hp). 몬스터 전체 체력(hp)과는 별개다. 내구도 0 = 파괴 → 그 부위의 기능을 잃는다.
//   spheres: 몸(bodies/*.js)의 뼈 이름에 붙는 판정 구. 무기가 닿은 구 = 맞은 부위.
//   plates:  파괴되면 떨어져 나가는 갑주 묶음(몸의 plates 이름).
//   lose:    파괴 효과. 아래 「기능」 이름을 쓴다 (brain·attacks·몸이 읽음)
//     move   : 달리기/옆걸음 속도 배율          lunge : 돌진 거리 배율(앞다리)
//     limp   : 그 다리를 절뚝임(몸 애니메이션)   jump  : 뛰어오르기(도약·뒤로 뛰기) 불가(뒷다리)
//     bite   : 물기 불가(머리)                   tail  : 꼬리 공격 불가
//     guard  : 받는 피해 배율(몸통 갑주)         stam  : 최대 스태미나 배율
//     stun/topple: 기절·넘어짐 문턱 배율
//   drop:    파괴 순간 그 부위에서 바닥에 떨어지는 전리품 [[소재, 개수]]
// attacks.*: needs = 모두 멀쩡해야 쓰는 부위 · needsAny = 하나라도 멀쩡하면 씀(앞발 할퀴기: 남은 앞발로만)
//   onlyIf = 이 부위가 파괴됐을 때만 쓰는 대체 공격 · hit = 실제로 휘두르는 뼈의 판정 구
// drops: 토벌하면 몸에서 쏟아지는 전리품 표 [소재, [최소, 최대], 확률]. perBreak = 부위 하나 부술 때마다 더해지는 확률
export const MONSTERS = {
  ironwolf: {
    name: '철갑 늑대', title: '쇠비늘 사냥개', body: 'wolf', tier: 1,
    desc: '눈 덮인 숲을 무리 지어 다니던 늑대가 쇠를 먹고 자랐다. 먼 거리에서 일직선으로 물어뜯으며 덮쳐 오고, 가까이 붙으면 앞발과 칼날 꼬리를 휘두른다.',
    weakHint: '머리를 부수면 물기를 못 한다 · 앞다리는 할퀴기와 돌진을, 뒷다리는 도약을 막는다 · 꼬리를 자르면 뒤쪽 공격이 사라진다',
    hp: 1800, size: 1.4, radius: 1.45, scale: 1.7,   // size: 몸 크기 배율(판정 구 반지름도 같이 커짐) · radius: 밀어내기 원 · scale: 엔진의 높이 기준
    speed: { walk: 1.6, run: 5.2, strafe: 2.6, turn: 3.8 },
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
      head:  { name: '머리', short: '머리', spheres: [['head', 0.62]], hp: 220, mul: 1.35, stun: true, plates: ['helm'],
               lose: { bite: true, stun: 0.6 }, loseText: '물기 불가 · 기절이 쉬워짐', drop: [['wolf_fang', 1]] },
      body:  { name: '몸통', short: '몸통', spheres: [['chest', 0.95], ['hips', 0.8]], hp: 340, mul: 0.85, plates: ['spine', 'spine2'],
               lose: { guard: 1.2, stam: 0.65 }, loseText: '받는 피해 증가 · 쉽게 지침', drop: [['wolf_scale', 2]] },
      leg_fl:{ name: '왼쪽 앞다리', short: '왼앞', spheres: [['leg_fl', 0.42], ['shin_fl', 0.38]], hp: 150, mul: 1.0, topple: true, plates: ['leg_fl'],
               lose: { move: 0.85, lunge: 0.65, limp: true, topple: 0.75 }, loseText: '왼발 할퀴기 불가 · 돌진이 짧아짐 · 절뚝임', drop: [['wolf_claw', 1]] },
      leg_fr:{ name: '오른쪽 앞다리', short: '오른앞', spheres: [['leg_fr', 0.42], ['shin_fr', 0.38]], hp: 150, mul: 1.0, topple: true, plates: ['leg_fr'],
               lose: { move: 0.85, lunge: 0.65, limp: true, topple: 0.75 }, loseText: '오른발 할퀴기 불가 · 돌진이 짧아짐 · 절뚝임', drop: [['wolf_claw', 1]] },
      leg_bl:{ name: '왼쪽 뒷다리', short: '왼뒤', spheres: [['leg_bl', 0.45], ['shin_bl', 0.4]], hp: 160, mul: 1.0, topple: true, plates: ['leg_bl'],
               lose: { move: 0.82, jump: true, limp: true, topple: 0.75 }, loseText: '도약·뒤로 뛰기 불가 · 다리를 끎', drop: [['wolf_sinew', 1]] },
      leg_br:{ name: '오른쪽 뒷다리', short: '오른뒤', spheres: [['leg_br', 0.45], ['shin_br', 0.4]], hp: 160, mul: 1.0, topple: true, plates: ['leg_br'],
               lose: { move: 0.82, jump: true, limp: true, topple: 0.75 }, loseText: '도약·뒤로 뛰기 불가 · 다리를 끎', drop: [['wolf_sinew', 1]] },
      tail:  { name: '꼬리', short: '꼬리', spheres: [['tail2', 0.36], ['tail3', 0.38], ['tailtip', 0.42]], hp: 180, mul: 1.1, plates: ['blade'], cut: ['tail3', 'tailtip'],
               lose: { tail: true }, loseText: '꼬리 공격 불가 · 뒤쪽이 빈틈', drop: [['wolf_tail', 1]] }
    },
    attacks: {
      // 멀리서 일직선으로 물어뜯으며 덮치기: 몸을 낮춰 뒷다리에 힘을 싣고(예고) 머리부터 돌진. 머리가 부서지면 못 한다
      lunge:    { name: '돌진 물기', range: [3.6, 10], weight: 3, cd: 3.5, tell: 0.8, dur: 0.4, dist: 8, recover: 1.1, stam: 16, needs: ['head'],
                  hit: [['head', 0.75], ['chest', 0.9]], dmg: 22, power: 'heavy', warn: 'line' },
      // 머리를 잃은 뒤의 대체 돌진: 어깨로 들이받기(물기보다 약하고 짧다)
      ram:      { name: '어깨 박치기', range: [3.0, 8], weight: 3, cd: 3.2, tell: 0.85, dur: 0.38, dist: 5.5, recover: 1.2, stam: 14, onlyIf: ['head'],
                  hit: [['chest', 0.95]], dmg: 15, power: 'heavy', warn: 'line' },
      // 가까이서 짧게 한 번 물기
      snap:     { name: '물기', range: [0, 3.4], weight: 2, cd: 2.2, tell: 0.6, dur: 0.22, recover: 0.7, stam: 8, needs: ['head'],
                  hit: [['head', 0.7]], dmg: 14, power: 'light', warn: 'cone', reach: 1.5, half: 0.5 },
      // 가까이서 앞발 세 번: 일어서며(예고) 좌·우·좌. 부서진 앞발은 휘두르지 않는다(남은 발로만, 둘 다 부서지면 못 함)
      clawX3:   { name: '앞발 연속 할퀴기', range: [0, 3.8], weight: 3, cd: 2.6, tell: 0.6, swipes: 3, swipe: [0.36, 0.13, 0.18], recover: 0.9, stam: 12, needsAny: ['leg_fl', 'leg_fr'],
                  hit: { leg_fl: ['paw_fl', 0.6], leg_fr: ['paw_fr', 0.6] }, dmg: 11, power: 'light', warn: 'sector' },
      // 옆이나 뒤에 있을 때 칼날 꼬리 한 바퀴. 꼬리를 자르면 못 한다
      tailSpin: { name: '칼날 꼬리 회전', range: [0, 4.4], weight: 2, cd: 4.5, tell: 0.65, dur: 0.5, recover: 1.25, stam: 14, behind: true, needs: ['tail'],
                  hit: [['tail2', 0.4], ['tail3', 0.4], ['tailtip', 0.55]], dmg: 16, power: 'heavy', warn: 'ring' },
      // 분노 때만: 뛰어올라 내려찍기. 뒷다리가 하나라도 부서지면 못 한다
      pounce:   { name: '도약 내려찍기', range: [2, 11], weight: 3, cd: 6, tell: 0.6, dur: 0.75, recover: 1.0, stam: 20, rageOnly: true, needs: ['leg_bl', 'leg_br'],
                  land: 2.3, dmg: 20, power: 'heavy', warn: 'circle' }
    },
    hop: { needs: ['leg_bl', 'leg_br'], dist: 4.2, dur: 0.42, cd: 4 },   // 너무 붙으면 뒤로 껑충 (뒷다리가 멀쩡할 때만)
    drops: {
      kill: [['wolf_hide', [2, 3], 1], ['wolf_scale', [1, 2], 1], ['wolf_claw', [0, 1], 0.5], ['wolf_fang', [1, 1], 0.12], ['steel_heart', [1, 1], 0.04]],
      perBreak: { steel_heart: 0.03 }   // 부위를 많이 부술수록 희귀 소재가 잘 나온다
    }
  }
};
