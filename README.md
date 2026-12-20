# Arc Lancer

에너지 창을 든 갑옷 기사로 대검 기사들을 베는 탑다운 3D 액션 게임. three.js 0.160 (CDN) 단일 HTML.

이어서 작업할 때는 [docs/handoff.md](docs/handoff.md)를 먼저 봅니다.

## 실행

`index.html`은 three.js를 jsDelivr에서 불러오므로 인터넷 연결이 필요하다. 캐릭터 파일(`assets/knight.glb`)을 fetch로 읽기 때문에 파일을 더블클릭으로 열면 안 되고, 로컬 서버로 띄워야 한다.

```
npx serve .
```

## 캐릭터와 동작

- 몸과 동작: Quaternius **Universal Animation Library 1·2** (CC0 1.0, 출처 표기 의무 없음). 원본은 `assets/source/`(git 제외)에 두고, `tools/build-knight.mjs`가 필요한 동작 28개를 골라 `assets/knight.glb` 하나로 합친다. 1편 동작은 A_TPose 기준 월드 회전 차이로 2편 뼈대에 옮긴다.
  ```
  cd tools && npm install && node build-knight.mjs
  ```
- 그 위에 코드로 얹는 것: 뼈에 붙인 갑옷, 오른손 무기(팔뚝 방향을 따라감), 이동 방향으로 도는 다리와 조준 방향을 유지하는 상체, 뒤로 걸을 때 걸음 역재생.
- **주인공 = VARCO 3D 히로인(권세라 `sera`, 서유리 `yuri`).** 커스터마이징 탭: 캐릭터(고르기) / 헤어(머리 색·브릿지 색) / 체형(슬라이더 9개) / 의상(상의·하의·양말·신발 색). 각 색은 "원래"를 고르면 그린 색 그대로. 저장 키 `arcLancerLook2`.
  - 한 장짜리 그림 텍스처라 색은 셰이더에서 마스크로 바꾼다(`skinRecolor`): 은발 = 채도 낮고 밝은 곳, 흑발(유리) = 머리 높이의 검은 곳, 브릿지 = 머리의 진한 빨강, 옷 = 검은 곳을 바인드 자세 높이로 상의/하의/양말/신발로 나눔(`SKIN_ZONES`). 디버그: `PM.rig.recolor.dbg.value = 1`.
  - 체형 슬라이더는 뼈의 바인드 행렬에 축별 배율을 곱해서(자식 뼈는 영향 없음) 그 뼈가 움직이는 살만 굵기/크기가 바뀐다(`applySkinLook`). 키는 전체 배율.
  - 새 히로인 추가: `node build-varco.mjs <리깅된 glb> <id>` 후 `HEROINES`에 한 줄. 동작은 세라 것을 같이 씀(같은 뼈 구조).
  - 아래의 UBC 주인공(성별·얼굴·헤어 6종)은 길잡이 NPC에만 쓰인다.
- 주인공 만들기(프롤로그 + 커스터마이징) — 예전 UBC 버전 설명:
  - 처음 플레이하면 얼굴 없는 마네킹(흰 티·청바지)으로 바닥에서 일어난다(`GetUp`). 길잡이 NPC에게 걸어가 E(모바일은 아무 공격 버튼)로 말을 걸면 대사 3줄 뒤 커스터마이징 화면이 열린다. 완료하면 길잡이가 창을 건네고 원정 지도로 넘어간다. 두 번째부터는 타이틀의 「외형 꾸미기」로 다시 연다.
  - 탭: 기본(성별·헤어 6종 썸네일·머리 색) / 얼굴(피부색·눈동자·눈썹·턱수염) / 체형(체형 3종 + 세부 슬라이더 9개, -50~50) / 의상(티셔츠·청바지·운동화 색). 각 색 줄 끝의 무지개 원은 직접 고르기.
  - 결과는 `LOOK` 한 객체로 브라우저에 저장(`arcLancerLook`). 색은 재질만 바꾸고, 머리·수염·눈썹은 메시만 갈아끼우고, 체형·슬라이더만 몸 전체를 다시 만든다(약 30ms라 슬라이더를 끄는 동안 실시간 반영).
  - 헤어 썸네일은 현재 얼굴에 각 머리를 씌워 화면 밖에서 렌더링한 실제 이미지.
  - 질감: UBC의 피부 색·노멀·거칠기 맵(입술·눈두덩·홍조·손톱 포함)과 머리카락 결 맵을 씀. 옷은 코드로 만든 니트·데님 짜임 노멀맵. 큰 PNG는 `tools/build-textures.ps1`이 JPG로 줄이고 `build-heroes.mjs`가 `assets/hero_tex.js`로 묶는다.
    ```
    powershell -ExecutionPolicy Bypass -File tools/build-textures.ps1   (윈도우)
    cd tools && node build-heroes.mjs
    ```
  - 원본 텍스처는 UBC zip 안 `Base Characters/Textures`에 있다. `assets/source/UBC/tex`(색·거칠기)와 `tex/gl`(Unity-Godot용 = OpenGL 노멀)에 풀어 둔다.
- 주인공 몸: 갑옷 없는 사람.
  - 몸·눈·눈썹·머리: Quaternius **Universal Base Characters** 무료판(CC0). 동작 라이브러리와 65개 뼈 이름이 같아서 모든 동작이 그대로 붙는다. 원본 zip(itch.io 무료 Standard)을 `assets/source/UBC/std`에 풀고(폴더명의 `[Standard]` 괄호는 지운다) `tools/build-heroes.mjs`가 `hero_f/hero_m/hair_long/hair_parted.glb`와 눈 텍스처를 만든다.
    ```
    cd tools && node build-heroes.mjs
    ```
  - 체형은 참고 그림의 여 3(슬림·보통·운동형) · 남 3(마름·보통·근육형). 원본 몸이 슈퍼히어로 비율이라, 각 뼈 축 기준으로 부위별 두께를 줄이거나 늘린다(`BUILDS`).
  - 머리: 긴 생머리·올림 머리·옆 가르마·짧은 숏컷·반삭·삭발 + 턱수염 + 눈썹 2종(모두 UBC, Head 뼈에 붙음).
  - 옷: 티(소매 팔 중간), 청바지, 운동화. 색은 커스터마이징에서 고른다. 몸 표면에서 해당 부위를 복사해 바깥으로 띄우고 오목한 곳은 덮도록 다듬은 별도 메시라, 근육 굴곡 대신 천처럼 보이고 동작에 따라 함께 움직인다(`makeGarment`). 경계선은 몸 높이 기준의 허리선·목선·소매선으로 자른다(`HERO_STYLE`).
  - 방향: 3D라서 8방향과 그 사이 어떤 각도든 자연스럽게 돈다. 다리는 이동 방향, 상체는 조준 방향을 따른다.
- 원본 받는 곳(주인공): https://quaternius.itch.io/universal-base-characters
- 적 갑옷: 판금 투구(가운데 능선 + 빛나지 않는 검은 눈 틈), 겹친 어깨판, 가슴 능선, 벨트·허리판, 무릎·팔꿈치 덮개, 테두리 장식, 천 휘장. 진영은 발광이 아니라 색으로 구분한다(대검 기사: 녹슨 철+해진 검붉은 천, 흑창 기사: 회철+놋쇠 테두리+진홍, 기사단장: 금 테두리+망토).
- 적 움직임: 개체마다 성향(정면·측면 우회·신중)과 걸음 박자가 다르고, 동시에 공격하는 적은 3명까지라 나머지는 거리를 두고 돌며 머뭇거린다. 대검 기사는 내려찍기·2연베기·돌진 베기, 흑창 기사는 찌르기 페인트와 공격 후 뒤로 물러나기를 섞는다.
- 원본 받는 곳: https://opengameart.org/content/universal-animation-library , https://opengameart.org/content/universal-animation-library-2

## 조작

| 동작 | PC | 모바일 |
|---|---|---|
| 이동 | WASD 또는 방향키 | 왼쪽 조이스틱 |
| 기본 3연격 | 좌클릭 또는 F | 베기 |
| 직업 스킬 3개 | Q / E / R | 버튼 3개 |
| 회피 (이동 방향으로 구르기, 무적) | Space | 회피 |
| 달리기 | Shift 누르고 있기 | 달리기 (켜기/끄기) |

WASD로 움직이면 마우스 커서 쪽을, 방향키로 움직이면 가까운 적을 자동 조준한다(누르고 있는 방향의 적이 먼저).

### 직업 스킬

창술사 (`SKILLS.lancer`):

- **Q 스핀스피어**: 창을 던져 총 10번 회전(`SPINS`), 한 바퀴에 한 번 타격. 타격마다 5% 확률로 밀쳐낸다(`SPIN_KB`). 창이 돌아올 때까지 받는 피해 110%(`VULN`), 이동 속도 50%(`SPIN_SLOW`).
- **E 스트레이트**: 조준 방향으로 찌른다. 그 선 위에 적이 있으면 꿰뚫고 등 뒤로 이동하고, 없으면 창과 함께 앞으로 4.5m 돌진한다.
- **R 풀차지**: 최대 3초(`FULL_T`) 모은다. 피해는 모은 시간에 비례하고, 머리 위 막대가 다 차면 100%가 뜬다. 맞아도 풀리지 않지만 모으는 동안 받는 피해 110%. 구르면 취소된다. 쏜 뒤 재사용 대기 30초(`FULL_CD`), 취소하면 대기 없음.

나머지 네 직업은 전용 스킬이 나올 때까지 `SKILLS_BASE`(회전 투척 / 관통 찌르기 / 섬광 일섬)를 쓴다.

## 지역

원정 1판은 지역 1곳에서 진행된다. 방 구조와 전투는 공용이고 지역은 겉모습과 바닥 규칙만 바꾼다(`REGIONS`, `applyTheme`). 시작 화면에서 고르고, 보스를 잡으면 다음 지역이 자동으로 선택된다.

- **잊힌 성채** `keep`: 처음부터 있던 던전.
- **눈 덮인 숲** `snow`: 절벽·전나무·눈발(`updateSnow`). 얼음 위에서는 주인공만 미끄러진다(`P.slip`).
- **붉은 협곡** `canyon`: 층진 바위·돌기둥·선인장·모래바람. 7~10초마다 돌풍이 불어 주인공이 바람 방향으로 밀린다(`GUST`, `updateWind`, `windPush`). 예고 1.3초, 열린 문 밖으로는 밀려나지 않는다.
- **가라앉은 해안** `coast`: 풀밭·얕은 물·무너진 기둥·물안개. 물속에서는 걸음이 55%(`WADE`, `P.wade`)로 느려지고 구르기·스킬은 그대로다.

야외 지역은 `buildOutdoor`가 공용으로 짓고, 무엇을 어디에 얼마나 놓을지는 `DECOR`, 소품 모양은 `KIND`에 있다. 얼음·물웅덩이는 `layPools`/`inPool`. 소품은 전부 코드로 만들어 외부 에셋이 없다. 밝은 바닥에서는 공격 경고를 빛이 아니라 진한 빨강으로 칠한다(`dangerMat`).

문은 `buildGate`가 지역별 재료(`GATE`)로 만든다: 성채=쇠창살, 눈 숲=통나무 울타리, 협곡=사암 기둥+말뚝, 해안=기둥+녹슨 창살+나무다리. 클리어하면 땅속으로 내려가며 열린다. 문 앞 바닥 화살표(`ARROW`)는 잠겼을 때 옅고, 열리면 투명도가 오르내린다(보스 방은 붉은색).

## 연출 기준

연출과 효과음 타이밍은 레퍼런스 영상(인스타그램 blooodyuki 게시물, 애니메이션 SH Jo, 사운드 Yuki)을 프레임·파형 단위로 분석해 맞췄다. 영상 자체와 그 소리는 게임에 쓰지 않는다.

- 적은 평소 어두운 금속이고, 맞으면 주황으로 달아올랐다가 약 1.3초에 걸쳐 식는다.
- 휩쓸기 원호: 분홍 안쪽 테두리, 흰 중심선, 주황 바깥. 바닥에 원호 흉터가 4~6초 남는다.
- 회전 투척: 갈아낼 때 4~5kHz 대역의 지직거림이 길게 이어진다.
- 섬광 일섬: 치기 직전 0.2초 동안 화면 암전과 무음, 이어서 저음 타격.

## 외부 효과 출처

- 보스 페이즈 전환 방어막: **Arcane Shield — Painterly 3D / gonutyun-sketch** <https://github.com/gonutyun-sketch/Stylized-Game-VFX/tree/main/01-ArcaneShield>. 상업용 게임에 무료로 쓸 수 있고 출처 표기가 필수라 옵션 화면 아래에 적어 뒀다(지우지 말 것). 조건 전문은 `assets/vfx/ArcaneShield_LICENSE.md`. 바꾼 점: Unity HLSL → GLSL, 파랑 → 보라·진홍, 육각 무늬와 마법진 선을 굵게, 이미지 축소(`assets/shield_tex.js`).

- 섬광 일섬의 효과음: **World Severance — Dotmoss** <https://github.com/gonutyun-sketch/Stylized-Cinematics/tree/main/01-WorldSeverance>, CC0 1.0(표기 의무 없음). 필요한 구간만 잘라 `assets/blade_snd.js`에 묶었다.

## 테스트 훅

주소 끝에 `#test`를 붙이면 `window.__arc`(makeEnemy, damageEnemy, P, enemies, act, setCam, start)가 열린다. `setCam({pos, look})`은 카메라를 고정해 캐릭터 근접 캡처에 쓰고, `setCam(null)`로 되돌린다. `setAim(yaw)`는 조준 방향을 고정하고(`null`로 해제), `setHero('f'|'m')`는 주인공을 바꾼다. 화면 없이 띄운 브라우저로 장면을 캡처할 때 쓴다.

## 스팀 출시 준비 (예정)

- Electron 또는 Tauri로 감싸서 Windows 실행 파일로 만들기, 스팀 기능은 steamworks.js
- 스팀웍스 등록비 앱당 100달러, 상점 페이지는 출시 최소 2주 전 공개
- 외부 에셋은 상업적 이용이 가능한 라이선스만 쓰고 출처를 기록하기 (CC0, CC-BY 가능 / NC 불가)
- 필요한 콘텐츠: 스테이지, 보스, 성장 요소, 메뉴·설정·저장

## VRoid(VRM) 캐릭터 (실험 중)

- VRoid Studio에서 만든 VRM을 주인공으로 쓴다. VRM은 직접 애니메이션하지 않고, 숨긴 UAL 뼈대가 평소 동작을 재생하면 매 프레임 그 자세를 VRM 휴머노이드 뼈에 복사한다(둘 다 T자세·+Z 정면이라 쉬어 기준 회전 차이만 옮김). 그래서 모든 동작·창 코드가 그대로 돌아가고, 머리카락·치마는 VRM 스프링 본으로 흔들린다. 셰이딩은 VRM의 MToon(툰).
- 라이브러리: `@pixiv/three-vrm@3.5.5` (CDN, import map).
- 넣는 법: VRoid Studio에서 VRM 내보내기(텍스처 아틀라스 2048 이하, 폴리곤 줄이기 권장) → `assets/source/vroid/`에 두고
  ```
  cd tools && node build-vrm.mjs ../assets/source/vroid/내캐릭터.vrm hero_vrm
  ```
  → 주소 끝에 `?vrm=hero_vrm`을 붙이면 그 캐릭터로 플레이.
- VARCO 3D 캐릭터(자동 리깅 GLB, Mixamo식 뼈 23개)도 같은 방식으로 붙인다. 바인드 자세가 A자세라서 뼈마다 "UAL 뼈와 같은 방향을 가리키도록 돌리는" 고정 보정값을 붙일 때 한 번 계산한다(`attachSkinBody`). 텍스처는 색 2048·노멀 1024 JPG로 줄인다.
  ```
  cd tools && node build-varco.mjs ../assets/source/varco/sera_rigged.glb sera
  ```
  → 주소에 `?body=sera`를 붙이면 그 캐릭터로 플레이(예: `http://localhost:5199/?body=sera`).
- VARCO 애니메이션 스튜디오에서 받은 동작(파일마다 같은 몸 + 동작 1개)은 뼈와 동작만 뽑아 하나로 묶는다. 게임은 이 중 구르기(대시), 방향별 피격 4종, 쓰러짐(사망)을 몸에 직접 재생하고 나머지는 UAL 동작을 쓴다. 전환은 0.05~0.2초 섞는다. 동작마다 시작 방향이 달라서 첫 프레임 골반 방향으로 정면을 맞추고, 관절이 바닥 밑으로 가면 몸을 들어 올린다.
  ```
  cd tools && node build-varco-anims.mjs ../assets/source/varco/anim sera   → assets/sera_anims.glb.js
  ```
- 자동 리깅 보정(`prepSkinBody`): 등 뒤 머리카락(척추선보다 6cm 이상 뒤)을 가슴에 매단 새 뼈로 옮겨 허리를 숙여도 접히지 않고 중력·관성으로 흔들리게 함(`swayHair`). 손가락 뼈가 없어서 손가락 부분을 새 뼈로 나눠 오른손은 창을 쥐게, 왼손은 반쯤 굽힘.
- 테스트 샘플: three-vrm의 `VRM1_Constraint_Twist_Sample.vrm`(pixiv, 상업 이용·수정 허용, 표기 불필요)을 `vrm_sample`로 빌드해 쓴다(용량 때문에 git 제외).
