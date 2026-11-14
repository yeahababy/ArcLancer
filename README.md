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
- 주인공: 갑옷 없는 사람. 시작 화면에서 여/남과 체형을 고른다(선택은 브라우저에 저장).
  - 몸·눈·눈썹·머리: Quaternius **Universal Base Characters** 무료판(CC0). 동작 라이브러리와 65개 뼈 이름이 같아서 모든 동작이 그대로 붙는다. 원본 zip(itch.io 무료 Standard)을 `assets/source/UBC/std`에 풀고(폴더명의 `[Standard]` 괄호는 지운다) `tools/build-heroes.mjs`가 `hero_f/hero_m/hair_long/hair_parted.glb`와 눈 텍스처를 만든다.
    ```
    cd tools && node build-heroes.mjs
    ```
  - 체형은 참고 그림의 여 3(슬림·보통·운동형) · 남 3(마름·보통·근육형). 원본 몸이 슈퍼히어로 비율이라, 각 뼈 축 기준으로 부위별 두께를 줄이거나 늘린다(`BUILDS`).
  - 머리: 여는 어깨까지 오는 생머리, 남은 옆가르마로 넘긴 포마드(윤기 있는 재질).
  - 옷: 흰 티(소매 팔 중간), 청바지, 어두운 운동화. 몸 표면에서 해당 부위를 복사해 바깥으로 띄우고 오목한 곳은 덮도록 다듬은 별도 메시라, 근육 굴곡 대신 천처럼 보이고 동작에 따라 함께 움직인다(`makeGarment`). 경계선은 몸 높이 기준의 허리선·목선·소매선으로 자른다(`HERO_STYLE`).
  - 방향: 3D라서 8방향과 그 사이 어떤 각도든 자연스럽게 돈다. 다리는 이동 방향, 상체는 조준 방향을 따른다.
- 원본 받는 곳(주인공): https://quaternius.itch.io/universal-base-characters
- 적 갑옷: 판금 투구(가운데 능선 + 빛나지 않는 검은 눈 틈), 겹친 어깨판, 가슴 능선, 벨트·허리판, 무릎·팔꿈치 덮개, 테두리 장식, 천 휘장. 진영은 발광이 아니라 색으로 구분한다(대검 기사: 녹슨 철+해진 검붉은 천, 흑창 기사: 회철+놋쇠 테두리+진홍, 기사단장: 금 테두리+망토).
- 적 움직임: 개체마다 성향(정면·측면 우회·신중)과 걸음 박자가 다르고, 동시에 공격하는 적은 3명까지라 나머지는 거리를 두고 돌며 머뭇거린다. 대검 기사는 내려찍기·2연베기·돌진 베기, 흑창 기사는 찌르기 페인트와 공격 후 뒤로 물러나기를 섞는다.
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

주소 끝에 `#test`를 붙이면 `window.__arc`(makeEnemy, damageEnemy, P, enemies, act, setCam, start)가 열린다. `setCam({pos, look})`은 카메라를 고정해 캐릭터 근접 캡처에 쓰고, `setCam(null)`로 되돌린다. `setAim(yaw)`는 조준 방향을 고정하고(`null`로 해제), `setHero('f'|'m')`는 주인공을 바꾼다. 화면 없이 띄운 브라우저로 장면을 캡처할 때 쓴다.

## 스팀 출시 준비 (예정)

- Electron 또는 Tauri로 감싸서 Windows 실행 파일로 만들기, 스팀 기능은 steamworks.js
- 스팀웍스 등록비 앱당 100달러, 상점 페이지는 출시 최소 2주 전 공개
- 외부 에셋은 상업적 이용이 가능한 라이선스만 쓰고 출처를 기록하기 (CC0, CC-BY 가능 / NC 불가)
- 필요한 콘텐츠: 스테이지, 보스, 성장 요소, 메뉴·설정·저장
