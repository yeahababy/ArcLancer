// @ts-check
// A still or a poster: plan.json (refkit.mjs plan) as its first lit frame. `new-project --kind still` copies this
// file as main.js. Without being asked the frame has: the sky in bands on its own layer, every lamp of the plan as a
// point light (soft on a lit pane), and a palette that holds what the key, each lamp and the two together make of each material
// (B.colors), so a lamp's pool steps through its own surface's tones and does not snap to another hue.
//
//   node $S/scripts/shot.mjs index.html --out shots/first.png --view final,prelut,albedo,normal,light,occluder --scale 2
//
// Judge the MASSES and their value order on `prelut` (the frame before the palette snap) and the key on `light`;
// those views of this frame are the test strip. `?forms=1` paints every shape through the surface primitives
// (patterns and forms): the second look, never the first. From here the plan stays the map and this file becomes
// the scene: replace B.stages entry by entry with bake stages of your own, the largest region first, and add each
// new ramp to the palette beside B.colors with its lit ramps (mixRamps).
import plan from './plan.json' with { type: 'json' };
import { createApp, setFrame, withUrlEnv, bakeScene, blockoutScene, buildPalette, registerPalette, hexToLinear,
  planShapeBox, shapeOf, formOf, materialOf, paintSurface, createBiped, rampFrom, Z, VIEWS } from './engine/pixelcore.js';

const [W, H] = plan.size;
setFrame(W, H);                                              // every default length follows the plan's frame
const FORMS = new URLSearchParams(globalThis.location?.search ?? '').get('forms') !== '0';  // forms on by default (the brief's patterns and forms)
const B = blockoutScene(plan, { view: [W, H], figures: false, paint: FORMS ? { shapeOf, formOf, materialOf, paintSurface } : null });

// Two hunters: one warming at the fire (leather), one reading the board (steel-blue cloak). Values: hair dark, skin
// light, top mid, legs dark. Their form tones are painted toward the fire (to their right).
const SKIN = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
const LEATHER = rampFrom([0x1a120c, 0x3e2a1c, 0x6a4a30, 0x9a7250, 0xc8a07a], 6);
const CLOAK = rampFrom([0x2a1010, 0x5e2620, 0x944036, 0xc4604a, 0xe89a78], 6);   // weathered red: off the blue-grey wall in hue
const LEGS = rampFrom([0x0e1016, 0x232832, 0x3c4452], 5);
const BREECH = rampFrom([0x2a2018, 0x5a4a36, 0x8a7658, 0xb8a07a], 5);   // tan buckskin: legs off the dark cobbles
const HAIR = rampFrom([0x2a1408, 0x6a3418, 0xa05a2c, 0xd08a50], 4);   // auburn: stands off the dark stone at 1x
registerPalette('plan', buildPalette({ colors: B.colors, ramps: [SKIN, LEATHER, CLOAK, LEGS, BREECH, HAIR] }));
const SITTER = createBiped({ H: 30, skin: SKIN, top: LEATHER, legs: LEGS, hair: HAIR, brow: HAIR[0], outline: 0x0b0a0e, belt: true, hem: 0.3, light: [1, -0.4], z: Z.ACTOR, name: 'hunter_sit' });
const READER = createBiped({ H: 31, skin: SKIN, top: CLOAK, legs: BREECH, hair: HAIR, hairLen: 0.15, outline: 0x0b0a0e, belt: true, hem: 0.2, build: 1.1, light: [1, -0.6], z: Z.ACTOR, name: 'hunter_board' });

// The plan's key, fill and sky, one haze step per plane. A lamp stays a lamp, not a disc: no bloom halo, and its
// body (a plan shape with role 'light') glows at emissive 90??30. lights.dither over .02 speckles a pool.
const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: 'plan', bloom: { halo: 0 }, lights: { dither: 0.02 } }));
/** The plan's lamps as point lights (a light takes LINEAR rgb), made once. One set on a pane or an opening that lies
 *  on a wall (another shape of its plane) is SOFT at .3: its pool is the wall's own glow, and a plain point light
 *  draws that pool as hard rings (ref.mjs light 7). A lamp that should differ: edit its row here. */
const LIGHTS = B.lamps.map((l, i) => {
  const [w, h] = B.layerBox[l.layer], on = [0, 0];
  for (const s of /** @type {any[]} */ (plan.shapes)) {
    const b = B.layerOf[s.plane] === l.layer && !s.figure && planShapeBox(s.shape), u = b && l.x / w - b[0], v = b && l.y / h - b[1];
    if (b && u >= 0 && u <= b[2] && v >= 0 && v <= b[3]) on[/light|opening/.test(s.role) ? 0 : 1]++;
  }
  const boost = [3.0, 1.6][i] ?? 1;                           // lamp1 = campfire (the frame's focus), lamp2 = forge
  return { name: `lamp${i + 1}`, ...l, color: hexToLinear(l.color), kind: 'point', intensity: boost, ...(on[0] && on[1] ? { soft: true, intensity: 0.4 } : {}) };
});

/** @param {any} app */
const scene = (app) => ({
  camera: { x: B.first[0], y: B.first[1] },                  // locked on the plan's first view
  enter() {
    const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
    app.renderer.setEnvironment(ENV);
    app.renderer.preloadPalette('plan');
    app.setLayers(baked);                                    // the whole result: per-stage bake times in node-run.mjs
  },
  /** @param {any} r */
  render(r) {
    for (const l of LIGHTS) r.addLight(l);
    const s = SITTER.pose; s.legs = 'sit'; s.turn = 1; s.bow = 0.18; s.hands = [9, 12, 8, 11];   // hands held out to the fire
    SITTER.build(); SITTER.draw(r, 288, 234);
    const q = READER.pose; q.legs = 'stand'; q.yaw = VIEWS.threeQuarterBack; q.look = 0.3;   // beside the board, turned to it, out of its cast shade
    READER.build(); READER.draw(r, 164, 214);
  },
  // what the scripts read: __px.state() merges inspect(); boxes() names what round.mjs and shot.mjs --box crop
  inspect: () => ({ warnings: B.warnings, lamps: LIGHTS.length, motion: B.motion.length, regions: B.regions.length }),
  boxes: () => B.figures.map((f) => ({ name: f.id, x: f.box[0], y: f.box[1], w: f.box[2], h: f.box[3] })),
});

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H,
  seed: B.seed, rendererOptions: { depth: B.stack.depth }, scenes: { main: scene }, initial: 'main' });
const px = /** @type {any} */ (globalThis).__px;
if (px) px.lights = () => LIGHTS;                             // the lights of the frame, for the checks
app.start();
