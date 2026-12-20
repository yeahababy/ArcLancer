// 본 게임(index.html)에서 새 직업 몸을 불러오는 입구. 시안(index.html)과 같은 설정을 씀
// makeClassBody(id) → { id, c, D, C }: D = 몸(뼈·무기·흔들림), C = 동작 클립(기사 기본 동작을 이 몸에 맞춘 것 + 새 동작)
import { buildDual, loadB64 } from './model.js';
import { buildSpear } from './spear.js';
import { bakeMotions, MOVES as DUAL_MOVES } from './motions.js';
import { SPEAR_MOVES } from './spear-motions.js';
import { buildChain } from './chain.js';
import { CHAIN_MOVES } from './chain-motions.js';
import { buildCrusher } from './crusher.js';
import { CRUSH_MOVES } from './crusher-motions.js';
import { buildCutter } from './cutter.js';
import { CUT_MOVES } from './cutter-motions.js';
import { withCommon } from './common-motions.js';

// combo = 기본 공격 순서, step = 각 타의 앞으로 내딛는 속도, burstV = 힘 모으기 뒤 내지르는 속도(없으면 4 + 힘 × 9)
export const NEW_CLS = {
  spear: { build: buildSpear, body: () => import('./spear-body.js'), moves: withCommon(SPEAR_MOVES), combo: ['Cut1', 'Cut2', 'Cut3', 'Cut4', 'Cut5', 'Cut6'], step: { Cut1: 5, Cut2: 3, Cut3: 2.5, Cut4: 2.5, Cut5: 5.5, Cut6: 4.5 }, head: 1.06 },
  dual: { build: buildDual, body: () => import('./body.js'), moves: withCommon(DUAL_MOVES), combo: ['Cut1', 'Cut2', 'Cut3', 'Cut4', 'Cut5'], step: { Cut1: 3.5, Cut2: 2.5, Cut3: 5, Cut4: 3, Cut5: 3 }, head: 1.12 },
  chain: { build: buildChain, body: () => import('./chain-body.js'), moves: withCommon(CHAIN_MOVES), combo: ['Cut1', 'Cut2', 'Cut3', 'Cut4'], step: { Cut1: 3, Cut2: 2.5, Cut3: 5, Cut4: 3 }, burstV: .8, head: 1.04 },
  crusher: { build: buildCrusher, body: () => import('./crusher-body.js'), moves: withCommon(CRUSH_MOVES), combo: ['Cut1', 'Cut2', 'Cut3'], step: { Cut1: 2.5, Cut2: 3, Cut3: 3.5 }, burstV: 5, head: 1 },
  cutter: { build: buildCutter, body: () => import('./cutter-body.js'), moves: withCommon(CUT_MOVES), combo: ['Cut1', 'Cut2', 'Cut3', 'Cut4'], step: { Cut1: 3, Cut2: 3, Cut3: 5, Cut4: 3.5 }, head: 1.05 },
};
const assets = new URL('../../assets/', import.meta.url).href;
export async function makeClassBody(id) {
  const c = NEW_CLS[id], [hero, lib, body] = await Promise.all([loadB64(assets + 'hero_f.glb.js'), loadB64(assets + 'knight.glb.js'), c.body()]);
  const D = await c.build(hero, body.default); D.line.value = .011; D.bones.Head.scale.setScalar(c.head);
  const C = {}; lib.animations.forEach(a => C[a.name] = D.fit(a)); Object.assign(C, bakeMotions(D, C, c.moves));
  return { id, c, D, C };
}
