/**
 * What the head's shader paints on the skin besides the features it has (pure): make-up, freckles, a mole, a scar, and where they lie on this face. Every place comes from
 * the face's own landmarks, so each style sits on each of the ten faces. `runtime/faceLook.ts` draws it. Metres of the rest pose, colours sRGB 0..1.
 */
import { lidHeight } from './blink.ts';
import { BLUSH_COLORS, LINER_COLORS, SHADOW_COLORS, type FaceExtras } from './extras.ts';
import type { EyeSpot, FaceLandmarks } from './faceLandmarks.ts';

type Four = [number, number, number, number];
const OFF: Four = [0, 0, 0, 0];
const colour = (hex: string, much: number): Four => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, much];

export interface FacePaint {
  /** Colour, and how much of it (0 = none). */
  liner: Four;
  /** How high it stands over the lid, how much lies under the eye, how soft its edge is, 1 with a wing. */
  linerForm: Four;
  /** Per eye: the tip of the wing and the point of the lid it leaves (x, y, x, y). */
  wings: [Four, Four];
  eyeshadow: Four;
  /** Each 0 or 1: outer corner deep, dark line in the crease, light middle, glitter. */
  eyeshadowForm: Four;
  blush: Four;
  /** Middle (x for the left side), y, half width, half height. */
  blushAt: Four;
  /** Turn (rises to the temple), 1 = it also lies over the nose. */
  blushForm: [number, number];
  /** How many, over how wide, their middle's height, how high they reach. 0 = none. */
  freckles: Four;
  /** x, y, radius, how dark. */
  mole: Four;
  /** Two lines (from x, y to x, y); the second may be nothing. */
  scar: [Four, Four];
  /** Half the width of the scar; 0 = none. */
  scarWide: number;
}

/** [height over the lid, length of the wing, its rise, under the eye, softness] */
const LINERS = { thin: [0.0017, 0, 0, 0, 0], classic: [0.0026, 0.0045, 0.5, 0, 0], wing: [0.0026, 0.0078, 0.55, 0, 0], cat: [0.0036, 0.0115, 0.62, 0.55, 0], smudged: [0.0042, 0, 0, 0.9, 1] } as const;
const WING_LEAVES = 0.72;

function wingOf(eye: EyeSpot, side: number, [high, long, rise]: readonly number[]): Four {
  const [x0, x1] = eye.lid.x;
  const [y0, y1] = eye.lid.y;
  const corner = side < 0 ? [x0, y0] : [x1, y1];
  const at = side < 0 ? x1 - WING_LEAVES * (x1 - x0) : x0 + WING_LEAVES * (x1 - x0);
  return [corner[0]! + side * long!, corner[1]! + long! * rise!, at, lidHeight(eye.lid, at, 'upper') + high!];
}

export function facePaint(look: FaceExtras, lm: FaceLandmarks): FacePaint {
  const liner = look.liner ? LINERS[look.liner] : null;
  const shade = look.eyeshadow;
  const nose = lm.nose.y;
  const lip = lm.lipLine.at;
  const eye = lm.eyes[1];
  const blush = look.blush;
  const BLUSH = {
    apples: { at: [0.0475, nose - 0.003, 0.0185, 0.0135], form: [0.25, 0], much: 0.5 },
    lifted: { at: [0.0575, nose + 0.006, 0.0245, 0.0095], form: [0.62, 0], much: 0.6 },
    sun: { at: [0.043, nose + 0.003, 0.0225, 0.0115], form: [-0.05, 1], much: 0.45 },
    contour: { at: [0.0565, nose - 0.016, 0.027, 0.0095], form: [0.55, 0], much: 0.62 },
  } as const;
  const FRECKLES = { light: [0.5, 0.056, nose + 0.005, 0.0115], nose: [0.75, 0.027, nose + 0.007, 0.0095], dense: [0.85, 0.068, nose + 0.004, 0.019] } as const;
  const MOLES = {
    lip: [0.0165, lip + 0.0125, 0.0015],
    cheek: [-0.0435, nose - 0.0105, 0.00155],
    eye: [0.0455, eye.y - 0.0165, 0.0013],
    chin: [-0.0115, lip - 0.0215, 0.00155],
    nose: [-0.0105, nose + 0.0015, 0.0013],
  } as const;
  const brow = lm.brows[0];
  const SCARS: Readonly<Record<NonNullable<FaceExtras['scar']>, readonly [Four, Four, number]>> = {
    // through the brow, past the eye, on over the cheek
    brow: [[brow.x - 0.0035, brow.y + 0.0135, brow.x - 0.0085, brow.y - 0.008], [brow.x - 0.0105, lm.eyes[0].y - 0.0155, brow.x - 0.0125, lm.eyes[0].y - 0.029], 0.0013],
    cheek: [[0.0575, nose + 0.0065, 0.034, nose - 0.0135], OFF, 0.0015],
    cross: [[-0.0575, nose + 0.001, -0.0365, nose - 0.0145], [-0.0385, nose + 0.001, -0.0545, nose - 0.0155], 0.0013],
    lip: [[0.0145, lip + 0.0155, 0.0105, lip - 0.0105], OFF, 0.0013],
    nose: [[-0.0165, nose + 0.0165, 0.0155, nose + 0.0125], OFF, 0.0014],
  };
  const scar = look.scar ? SCARS[look.scar] : null;
  const mole = look.mole ? MOLES[look.mole] : null;
  return {
    liner: liner ? colour(LINER_COLORS[look.linerColor ?? 'black'], look.liner === 'smudged' ? 0.8 : 0.96) : OFF,
    linerForm: liner ? [liner[0], liner[3], liner[4], liner[1] > 0 ? 1 : 0] : OFF,
    wings: [liner ? wingOf(lm.eyes[0], -1, liner) : OFF, liner ? wingOf(lm.eyes[1], 1, liner) : OFF],
    eyeshadow: shade ? colour(SHADOW_COLORS[look.eyeshadowColor ?? 'brown'], shade === 'soft' ? 0.72 : shade === 'smoky' ? 0.9 : 0.82) : OFF,
    eyeshadowForm: [shade === 'smoky' ? 1 : 0, shade === 'crease' ? 1 : 0, shade === 'halo' ? 1 : 0, shade === 'glitter' ? 1 : 0],
    blush: blush ? colour(BLUSH_COLORS[look.blushColor ?? (blush === 'contour' ? 'bronze' : 'rose')], BLUSH[blush].much) : OFF,
    blushAt: blush ? [...BLUSH[blush].at] : [1, 0, 1, 1],
    blushForm: blush ? [...BLUSH[blush].form] : [0, 0],
    freckles: look.freckles ? [...FRECKLES[look.freckles]] : [0, 1, 0, 1],
    mole: mole ? [...mole, 0.85] : OFF,
    scar: scar ? [[...scar[0]], [...scar[1]]] : [OFF, OFF],
    scarWide: scar ? scar[2] : 0,
  };
}
