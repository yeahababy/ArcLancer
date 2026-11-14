# Arc Lancer

에너지 창을 든 갑옷 기사로 대검 기사들을 베는 탑다운 3D 액션 게임. three.js 0.160 (CDN) 단일 HTML.

## 실행

`index.html`은 three.js를 jsDelivr에서 불러오므로 인터넷 연결이 필요하다. 캐릭터 파일(`assets/knight.glb`)을 fetch로 읽기 때문에 파일을 더블클릭으로 열면 안 되고, 로컬 서버로 띄워야 한다.

```
npx serve .
```

## 캐릭터와 동작

- 몸과 동작: Quaternius **Universal Animation Library 1·2** (CC0 1.0, 출처 표기 의무 없음). 원본은 `assets/source/`(git 제외)에 두고, `tools/build-knight.mjs`가 필요한 동작 23개를 골라 `assets/knight.glb` 하나로 합친다. 1편 동작은 A_TPose 기준 월드 회전 차이로 2편 뼈대에 옮긴다.
  ```
  cd tools && npm install && node build-knight.mjs
  ```
- 그 위에 코드로 얹는 것: 뼈에 붙인 갑옷, 오른손 무기(팔뚝 방향을 따라감), 이동 방향으로 도는 다리와 조준 방향을 유지하는 상체, 뒤로 걸을 때 걸음 역재생.
- 원본 받는 곳: https://opengameart.org/content/universal-animation-library , https://opengameart.org/content/universal-animation-library-2

## 조작

| 동작 | PC | 모바일 |
|---|---|---|
| 이동 | WASD | 왼쪽 조이스틱 |
| 휩쓸기 3연격 | 좌클릭 | 베기 |
| 관통 찌르기 (모았다 놓기) | 우클릭 길게 | 관통 길게 |
| 회전 투척 | Space | 투척 |
| 섬광 일섬 (7초 대기) | Q | 섬광 |
| 대시 | Shift | 대시 |

## 연출 기준

연출과 효과음 타이밍은 레퍼런스 영상(인스타그램 blooodyuki 게시물, 애니메이션 SH Jo, 사운드 Yuki)을 프레임·파형 단위로 분석해 맞췄다. 영상 자체와 그 소리는 게임에 쓰지 않는다.

- 적은 평소 어두운 금속이고, 맞으면 주황으로 달아올랐다가 약 1.3초에 걸쳐 식는다.
- 휩쓸기 원호: 분홍 안쪽 테두리, 흰 중심선, 주황 바깥. 바닥에 원호 흉터가 4~6초 남는다.
- 회전 투척: 갈아낼 때 4~5kHz 대역의 지직거림이 길게 이어진다.
- 섬광 일섬: 치기 직전 0.2초 동안 화면 암전과 무음, 이어서 저음 타격.

## 테스트 훅

주소 끝에 `#test`를 붙이면 `window.__arc`(makeEnemy, damageEnemy, P, enemies, act)가 열린다. 화면 없이 띄운 브라우저로 장면을 캡처할 때 쓴다.

## 스팀 출시 준비 (예정)

- Electron 또는 Tauri로 감싸서 Windows 실행 파일로 만들기, 스팀 기능은 steamworks.js
- 스팀웍스 등록비 앱당 100달러, 상점 페이지는 출시 최소 2주 전 공개
- 외부 에셋은 상업적 이용이 가능한 라이선스만 쓰고 출처를 기록하기 (CC0, CC-BY 가능 / NC 불가)
- 필요한 콘텐츠: 스테이지, 보스, 성장 요소, 메뉴·설정·저장
