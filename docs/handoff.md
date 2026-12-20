# 작업 인계 (2026-12-20)

다른 컴퓨터에서 이어서 작업할 때 이 문서부터 봅니다.

## 시작하기

```
git clone https://github.com/yeahababy/ArcLancer.git     (이미 있으면 git pull)
cd ArcLancer
npx serve .
```

브라우저에서 `/index.html`(본 게임), `/demo/dual/`(새 직업 3D), `/demo/cast/`(표정)를 엽니다. 파일을 더블클릭하면 안 열립니다. three.js와 글꼴을 인터넷에서 받으므로 연결이 필요합니다.

## 새 직업 5개 현황

새 5직업이 기존 직업(창술사·마법사·전사·궁수·탱커)을 대체합니다. **본 게임에는 아직 하나도 안 들어갔습니다.**

| 직업 | 표정 18개 | 무기 그림 | 3D 몸 | 동작 |
|---|---|---|---|---|
| 창술사 | 완료 (12/20 새 옷으로 다시) | 받음 | 완료 (12/20 새 옷, `spear2_h25.glb`) | 3연타, 돌진, 힘 모으기. 서 있을 땐 매듭 아래를 잡음 |
| 듀얼블레이드 | 완료 | 받음 (12/20 5장 다 받음: 다각도·세부·힘 모을 때·쥔 모습) | 완료 | 4연타, 돌진, 힘 모으기(시안: 낮게 당겼다가 X자 베기) |
| 체인서 | 완료 | 받음 (12/20 사슬낫 5장) | 완료 (12/20, `chain_h25.glb`: 원본 98만 삼각형을 5만으로 줄임) | 3연타(낫 베기, 되베기, 돌며 휘두르기), 돌진, 힘 모으기(오른쪽에서 낫을 세로로 돌림 → 던져서 사슬 끝까지 → 왼손으로 당겨 오른손으로 받음). 사슬은 줄 흔들림, 남는 사슬은 왼손에 감김, 몸 막이로 몸을 뚫지 않음 |
| 파쇄자 | 완료 | 받음 (12/20 대형 해머 5장) | 완료 (12/20, `crusher_h25.glb`: 원본 98만 삼각형을 5만으로 줄임) | 3연타(가로 휘두르기, 걷어 올리기, 머리 위에서 내려찍기), 돌진(해머를 뒤로 끌기), 힘 모으기(머리 위로 치켜들면 머리에 번개·고리 → 뛰어올라 내려찍기) |
| 절단사 | 완료 | 없음 | GLB 필요 | 없음 |

## 파일 위치

| 위치 | 내용 |
|---|---|
| `reference/art/<직업>/` | 일러스트 원본 크기 JPG (3면도 `turnaround`, 전신, 상반신, 표정, 무기). 직업: spear, dual, chain, crusher, cutter |
| `reference/tripo/` | 트리포에서 받은 GLB (창술사, 듀얼블레이드, 체인서, 파쇄자) |
| `demo/dual/` | 3D 시안. `model.js` 공용 뼈대 연결, `spear.js` 창술사·`chain.js` 체인서·`crusher.js` 파쇄자 설정, `motions.js`·`spear-motions.js` 동작, `weapon-*.js` 무기 |
| `demo/cast/` | 표정 모음과 임시 대사 (`cast.js`) |
| `tools/portraits/` | `cast.mjs` 표정 자르기, `*-bake.html` GLB에서 한 명 떼어 `*body.js` 만들기 |
| `docs/characters.md`, `docs/cores.md` | 성격·외형, 코어 속성 |

저장소에 없는 것: `assets/source/` (PNG 원본, dotmoss 효과 172MB). 게임 실행에는 필요 없습니다.

## 새 직업 3D 만드는 순서

1. `reference/art/<직업>/turnaround.jpg`를 트리포에 올림. 설정: HD 모델, H2.5, 텍스처 2K, 울트라 메시 끔, PBR 끔, 폴리곤 50,000, 자동 리깅 없이 GLB로 내보냄.
2. 삼각형이 15만 개를 넘으면 `npx @gltf-transform/cli simplify 원본.glb 출력.glb --ratio 0.05 --error 0.001`로 줄임 (체인서는 폴리곤 설정이 빠져 98만 개로 나옴).
   GLB를 `reference/tripo/`에 넣고 `spear-bake.html`을 본떠 앞모습 한 명만 떼어 냄. 이 페이지의 `view(각도, 높이, 반폭)`로 0.1m 격자를 깔고 찍어서 관절 위치를 잼.
3. 관절 위치를 재서 `spear.js`처럼 설정 파일을 만들고 동작을 추가.
4. `demo/dual/index.html`의 `CLS`에 한 줄 추가.

## 정해진 것

- 화면은 아이소메트릭 픽셀, 캐릭터 키는 화면에서 약 60칸. 판단은 게임 크기에서 함.
- 돌진 1.6m, 0.12초, 재사용 0.5초. 콤보는 끊기거나 돌진하면 1타부터.
- 가만히 있을 때 스카프·코트는 거의 멈춤.
- 3D 의상은 `characters.md` 참고.

## 남은 일

- 창술사·듀얼블레이드를 본 게임에 시험용으로 넣고 피해량·타격 판정 붙이기
- 듀얼블레이드를 3연타로 줄일지 결정
- 절단사의 GLB와 무기 그림 받기
- 출시 전 트리포 무료 결과물의 상업 이용 조건 확인 (대안: TRELLIS.2, MIT)

## 링크 (올린 계정으로 로그인해야 열림)

- 플레이: https://claude.ai/artifact/5YBfQMDp3YxnaSV39mjc3y (index.html + assets의 .js 파일)
- 새 직업 3D: https://claude.ai/artifact/MxfFTJk7JEU7cr53G2njF1 (demo/dual 전체 + hero_f.glb.js, knight.glb.js)
- 새 직업 5명 표정: https://claude.ai/artifact/7KWLJxwzYfbaz55BgudP2n (demo/cast 전체)
