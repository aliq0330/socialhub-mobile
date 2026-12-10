import type { Sex } from './types.ts';

/**
 * Every slider of the creator. A slider id IS the id of a baked morph (`manifest.morphs[id]`): there is no slider without a real
 * geometry target behind it, and `creator3d.test.ts` fails if one is missing from either base model. Labels are translated by
 * id (`avatarCreator.slider.<id>`); categories and groups the same way.
 */
export type CreatorCategory =
  | 'gender'
  | 'body'
  | 'face'
  | 'hair'
  | 'eyes'
  | 'brows'
  | 'nose'
  | 'mouth'
  | 'skin'
  | 'clothing'
  | 'accessories'
  | 'animation';

export const CREATOR_CATEGORIES: readonly CreatorCategory[] = ['gender', 'body', 'face', 'hair', 'eyes', 'brows', 'nose', 'mouth', 'skin', 'clothing', 'accessories', 'animation'];

/** Which part of the body the camera frames for a category. */
export type CameraFocus = 'full' | 'face' | 'upper' | 'feet';
export const CATEGORY_FOCUS: Readonly<Record<CreatorCategory, CameraFocus>> = {
  gender: 'full',
  body: 'full',
  face: 'face',
  hair: 'upper', // long styles reach the shoulders: a face close-up cut them off
  eyes: 'face',
  brows: 'face',
  nose: 'face',
  mouth: 'face',
  skin: 'upper',
  clothing: 'full',
  accessories: 'upper',
  animation: 'full',
};

export interface SliderDef {
  id: string;
  category: CreatorCategory;
  group: string;
  /** bipolar: -1..1 around the average; unipolar: 0..1. */
  range: 'bipolar' | 'unipolar';
  sexes?: readonly Sex[];
}

const F: readonly Sex[] = ['female'];

const b = (category: CreatorCategory, group: string, ids: string[], sexes?: readonly Sex[]): SliderDef[] =>
  ids.map((id) => ({ id, category, group, range: 'bipolar' as const, ...(sexes ? { sexes } : {}) }));

export const SLIDERS: readonly SliderDef[] = [
  ...b('body', 'build', ['weight', 'muscle', 'proportions', 'age']),
  ...b('body', 'torso', ['torsoWidth', 'vShape', 'torsoDepth', 'torsoLength', 'pectoral', 'backMuscle', 'shoulderMuscle', 'abs', 'belly']),
  ...b('body', 'breast', ['breastSize', 'breastFirmness', 'breastSpacing', 'breastShape', 'breastHeight', 'breastLift'], F),
  ...b('body', 'hips', ['hipWidth', 'hipDepth', 'waistHeight', 'buttocks']),
  ...b('body', 'arms', ['upperArmFat', 'upperArmMuscle', 'forearmFat', 'forearmMuscle', 'upperArmLength', 'forearmLength', 'handSize']),
  ...b('body', 'legs', ['thighFat', 'thighMuscle', 'calfFat', 'calfMuscle', 'upperLegLength', 'lowerLegLength', 'footSize']),
  ...b('body', 'neckHead', ['neckThickness', 'neckLength', 'headSize']),
  ...b('face', 'shape', ['faceWidth', 'faceLength', 'faceFat']),
  ...b('face', 'forehead', ['foreheadHeight', 'foreheadProminence', 'foreheadSlope', 'templeWidth']),
  ...b('face', 'jaw', ['chinWidth', 'chinLength', 'chinProminence', 'jawAngle', 'jawProtrusion', 'underChin', 'chinCleft']),
  ...b('face', 'cheeks', ['cheekboneProminence', 'cheekboneHeight', 'cheekFullness', 'cheekInner']),
  ...b('face', 'ears', ['earSize', 'earHeight', 'earWidth', 'earProtrusion', 'earAngle', 'earLobe', 'earShape', 'earPosition']),
  ...b('eyes', 'eyeShape', [
    'eyeSize',
    'eyeSpacing',
    'eyeOpening',
    'upperLidHeight',
    'lowerLidHeight',
    'upperLidFold',
    'lidFoldAngle',
    'lowerLidBag',
    'eyeOuterCornerHeight',
    'eyeInnerCornerHeight',
    'eyeOuterCornerPosition',
    'eyeInnerCornerPosition',
    'epicanthus',
  ]),
  ...b('brows', 'browShape', ['browHeight', 'browAngle', 'browRidge']),
  ...b('nose', 'noseSize', ['noseLength', 'noseWidth', 'noseProjection', 'nosePosition', 'noseVolume']),
  ...b('nose', 'noseBridge', ['noseRoot', 'noseBridgeWidth', 'noseMidWidth', 'noseHump', 'noseCurve', 'noseGreek']),
  ...b('nose', 'noseTip', ['noseTipWidth', 'noseTipHeight', 'noseTipAngle', 'noseBaseWidth', 'nostrilWidth', 'nostrilAngle', 'nostrilFlare']),
  ...b('mouth', 'lips', ['mouthWidth', 'mouthHeight', 'upperLipVolume', 'lowerLipVolume', 'upperLipHeight', 'lowerLipHeight', 'cupidsBow']),
  ...b('mouth', 'mouthPlace', ['mouthCorners', 'mouthPosition', 'mouthProtrusion', 'philtrum', 'dimples']),
];

/** Face-shape starting points: real unipolar MakeHuman head targets (0..1). Picking one sets it to 1 and the others to 0. */
export const FACE_SHAPE_MORPHS = ['faceOval', 'faceRound', 'faceSquare', 'faceRectangular', 'faceTriangular', 'faceHeart', 'faceDiamond'] as const;
export type FaceShapeMorph = (typeof FACE_SHAPE_MORPHS)[number];
/** Head shapes fitted from a sculpted head (`tools/avatar-creator/fit_face.py`), unipolar 0..1 like the targets above. */
export const SCAN_FACE_MORPHS = ['faceRealistic'] as const;
/** Every whole-head shape: a face preset resets all of them. */
export const HEAD_SHAPE_MORPHS: readonly string[] = [...FACE_SHAPE_MORPHS, ...SCAN_FACE_MORPHS];

/** Long and wide faces are not separate MakeHuman targets: they are presets of the length/width sliders. */
export const FACE_PRESETS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  /** The default face of new avatars (fitted head); `applyFacePreset` also picks the matching skin picture and hides the brow
   *  cards (brows are painted). Listed first so the default chip comes first; the classic shapes follow. */
  realistic: { faceRealistic: 1 },
  oval: { faceOval: 1 },
  round: { faceRound: 1 },
  square: { faceSquare: 1 },
  rectangular: { faceRectangular: 1 },
  triangular: { faceTriangular: 1 },
  heart: { faceHeart: 1 },
  diamond: { faceDiamond: 1 },
  long: { faceOval: 0.6, faceLength: 0.7, faceWidth: -0.3 },
  wide: { faceRound: 0.4, faceWidth: 0.7, faceLength: -0.2 },
};

/** Body-type starting points (the user changes every slider afterwards). */
export const BODY_PRESETS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  slim: { weight: -0.8, muscle: -0.3, belly: -0.4, thighFat: -0.3, upperArmFat: -0.3 },
  average: {},
  curvy: { weight: 0.35, hipWidth: 0.5, buttocks: 0.5, thighFat: 0.4 },
  heavy: { weight: 1, belly: 0.8, upperArmFat: 0.6, thighFat: 0.6, faceFat: 0.5, neckThickness: 0.4 },
  athletic: { weight: -0.2, muscle: 0.6, vShape: 0.5, abs: 0.6, belly: -0.5 },
  muscular: { weight: 0.2, muscle: 1, vShape: 0.8, pectoral: 0.8, upperArmMuscle: 0.8, thighMuscle: 0.6, shoulderMuscle: 0.7, neckThickness: 0.4 },
};

export function slidersFor(category: CreatorCategory, sex: Sex): SliderDef[] {
  return SLIDERS.filter((s) => s.category === category && (!s.sexes || s.sexes.includes(sex)));
}

export function groupsFor(category: CreatorCategory, sex: Sex): string[] {
  const out: string[] = [];
  for (const s of slidersFor(category, sex)) if (!out.includes(s.group)) out.push(s.group);
  return out;
}

export function sliderById(id: string): SliderDef | undefined {
  return SLIDERS.find((s) => s.id === id);
}

/** Every morph id a config may hold for a sex: the sliders plus the face-shape targets. */
export function morphIdsFor(sex: Sex): string[] {
  return [...SLIDERS.filter((s) => !s.sexes || s.sexes.includes(sex)).map((s) => s.id), ...HEAD_SHAPE_MORPHS];
}
