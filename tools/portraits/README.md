# 대화용 픽셀 얼굴 그림
`base/` 3D 모델을 밝은 조명으로 찍은 1600px 원본 → `art.js`(캐릭터별 덧그리기: 머리 가닥·눈·입·깨진 곳) → `paint.js`(224×224 도트, 색 40~44개) → `demo/story/*.png`
브라우저에서 `(await make(id, 원본 주소, ART[id])).px`가 완성된 캔버스. id는 `sera`, `jade`, `yuri`. 좌표는 800 기준.
