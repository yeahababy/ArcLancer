// game/ 모듈의 입구. index.html이 한 번 부른다:  const GAME = (await import('./game/main.js')).init({...엔진});
// 여기서 엔진을 G에 연결하고 저장을 읽는다. 새 시스템(몬스터·제작·거점)은 이 파일에서 이어 붙인다.
import { connect, G } from './bridge.js';
import { loadSave, writeSave, SAVE_V } from './systems/save.js';

export function init(api) {
  connect(api);
  const { save, note } = loadSave();
  if (note && note !== '새 저장') console.warn('[save]', note);
  const GAME = {
    G, save, SAVE_V,
    persist() { return writeSave(save); },
    // 성채 토벌(기존 던전) 최고 점수: 옛 키(arcLancerBest)도 그대로 쓰고, 저장에도 남긴다
    castleScore(score) { if (score > save.records.castleBest) { save.records.castleBest = score; writeSave(save); } }
  };
  return GAME;
}
