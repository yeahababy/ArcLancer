# 대화용 픽셀 얼굴 그림
`base/` 3D 모델 상반신 촬영본 → `pixelate.js`(128×128 도트, 색 수 줄이기) → `touchup.js`(눈·입·머리카락·옷을 좌표로 직접 수정) → `demo/story/*.png`
브라우저에서 `make(id, image, FIX[id])`를 부르면 완성된 캔버스가 나온다. id는 `sera`, `jade`.
