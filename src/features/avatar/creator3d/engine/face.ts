/**
 * The face settings of the two avatars (pure, runs under `node --test`).
 *
 * The bodies and heights stay fixed; the face can be adjusted. Two kinds of setting:
 *  - painted features (eyes, brows, mouth, eye and brow colour): the Meshy faces are painted on the body picture, so the body
 *    shader moves, scales, turns and recolours them by reading the baked front view of the face (`tools/avatars/face_map.py`)
 *    at warped points (`faceShaderParams`, used by `runtime/faceLook.ts`);
 *  - the face's shape (width, jaw, chin, nose, cheeks): vertices are moved (morph targets, `faceShapeTargets`).
 * Every slider is -1..1 with 0 = the model as made; the colours (eyes, brows, lips) are named ids, absent = the painted colour.
 */
import { FACE_LANDMARKS, type FaceLandmarks, type FaceSpot } from './faceLandmarks.ts';
import type { Sex } from './types.ts';

export const FACE_SLIDERS = [
  'eyeSize',
  'eyeSpacing',
  'eyeHeight',
  'eyeTilt',
  'browHeight',
  'browTilt',
  'browThickness',
  'mouthWidth',
  'lipFullness',
  'mouthHeight',
  'faceWidth',
  'jawWidth',
  'chinLength',
  'noseWidth',
  'noseSize',
  'cheeks',
] as const;
export type FaceSliderId = (typeof FACE_SLIDERS)[number];

/** The sliders in the order and groups the creator shows them. */
export const FACE_GROUPS: ReadonlyArray<{ id: 'eyes' | 'brows' | 'mouth' | 'shape'; sliders: readonly FaceSliderId[] }> = [
  { id: 'eyes', sliders: ['eyeSize', 'eyeSpacing', 'eyeHeight', 'eyeTilt'] },
  { id: 'brows', sliders: ['browHeight', 'browTilt', 'browThickness'] },
  { id: 'mouth', sliders: ['mouthWidth', 'lipFullness', 'mouthHeight'] },
  { id: 'shape', sliders: ['faceWidth', 'jawWidth', 'chinLength', 'noseWidth', 'noseSize', 'cheeks'] },
];

/** The sliders that move vertices (morph targets, in this order); the others are drawn by the shader. */
export const SHAPE_SLIDERS = ['faceWidth', 'jawWidth', 'chinLength', 'noseWidth', 'noseSize', 'cheeks'] as const satisfies readonly FaceSliderId[];

/** The mouth sliders: painted on the original faces; on a face model, whose lips have real relief, morph targets too (`mouthShapeTargets`), so paint and relief move as one. */
export const MOUTH_SLIDERS = ['mouthWidth', 'lipFullness', 'mouthHeight'] as const satisfies readonly FaceSliderId[];

/** Eye colours (sRGB hex; data, shown through `avatarCreator.eyeColor.<id>`). Absent = the painted colour. */
/** The first six, in this order, are the ones the face panel shows before scrolling. */
export const EYE_COLORS = {
  brown: '#5a3522',
  hazel: '#8a6a2a',
  green: '#3e6b45',
  blue: '#3a5f8f',
  grey: '#6b7280',
  auburn: '#8c2f24',
  amber: '#c2822b',
  violet: '#7b4fb8',
  black: '#2a2522',
} as const;
export type EyeColorId = keyof typeof EYE_COLORS;
export const EYE_COLOR_IDS = Object.keys(EYE_COLORS) as EyeColorId[];

/** Brow colours (sRGB hex; data, shown through `avatarCreator.browColor.<id>`). Absent = the painted colour. */
export const BROW_COLORS = {
  black: '#1c1714',
  darkBrown: '#3b2a20',
  brown: '#6b4a32',
  auburn: '#8a3f22',
  blonde: '#b89462',
  grey: '#8e8a86',
} as const;
export type BrowColorId = keyof typeof BROW_COLORS;
export const BROW_COLOR_IDS = Object.keys(BROW_COLORS) as BrowColorId[];

/** Lip colours (sRGB hex; data, shown through `avatarCreator.lipColor.<id>`). Absent = the painted lips (the man: the skin). */
export const LIP_COLORS = {
  natural: '#c98a7e',
  rose: '#cf6f86',
  coral: '#e2735e',
  red: '#b1262f',
  berry: '#8c2b4c',
  plum: '#6c3354',
  nude: '#c39a85',
  brown: '#7d4b3b',
} as const;
export type LipColorId = keyof typeof LIP_COLORS;
export const LIP_COLOR_IDS = Object.keys(LIP_COLORS) as LipColorId[];

export type FaceValues = Partial<Record<FaceSliderId, number>>;

/** The look of the face, as stored in the avatar config. */
export interface FaceLook {
  face?: FaceValues;
  eyeColor?: EyeColorId;
  browColor?: BrowColorId;
  lipColor?: LipColorId;
}

export const FACE_STEP = 0.05;

export function isFaceSlider(v: unknown): v is FaceSliderId {
  return typeof v === 'string' && (FACE_SLIDERS as readonly string[]).includes(v);
}
export function isEyeColor(v: unknown): v is EyeColorId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(EYE_COLORS, v);
}
export function isBrowColor(v: unknown): v is BrowColorId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(BROW_COLORS, v);
}
export function isLipColor(v: unknown): v is LipColorId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(LIP_COLORS, v);
}

/** A slider value as stored: a number in -1..1 on the 0.05 grid; 0 (the model as made) is not stored. */
export function cleanFaceValue(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const r = Math.round(Math.min(1, Math.max(-1, v)) / FACE_STEP) * FACE_STEP;
  const fixed = Number(r.toFixed(2));
  return fixed === 0 ? null : fixed;
}

/** Tolerant reader of the stored face values: unknown keys and bad values are dropped; an empty record is no record. */
export function normalizeFaceValues(raw: unknown): FaceValues | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const out: FaceValues = {};
  for (const id of FACE_SLIDERS) {
    const v = cleanFaceValue((raw as Record<string, unknown>)[id]);
    if (v !== null) out[id] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

export function faceValue(look: FaceLook, id: FaceSliderId): number {
  return look.face?.[id] ?? 0;
}

/** Same face (values and colours). */
export function faceLooksEqual(a: FaceLook, b: FaceLook): boolean {
  if (a.eyeColor !== b.eyeColor || a.browColor !== b.browColor || a.lipColor !== b.lipColor) return false;
  return FACE_SLIDERS.every((id) => faceValue(a, id) === faceValue(b, id));
}

/** A short text that changes whenever the face changes (the runtime skips work while it stays the same). */
export function faceLookKey(look: FaceLook): string {
  return `${FACE_SLIDERS.map((id) => faceValue(look, id)).join(',')}|${look.eyeColor ?? ''}|${look.browColor ?? ''}|${look.lipColor ?? ''}`;
}

// ---------------------------------------------------------------- painted features: what the shader does

/**
 * One painted feature (an eye, a brow, the mouth) as a layer: the shader draws the face's bare skin, then each feature at its
 * new place (moved, scaled, turned) with its own mask, so moving one never drags another. Rest pose, metres, face plane x/y.
 */
export interface FeatureWarp {
  /** Where the feature is painted. */
  center: [number, number];
  /** Half sizes of the ellipse that holds the painted feature (what is taken from the picture). */
  own: [number, number];
  /** Half sizes of the region round `center` that is redrawn: it holds the feature where it was and where it goes. */
  radii: [number, number];
  /** How far it moves. */
  shift: [number, number];
  /** Its scale across and up. */
  scale: [number, number];
  /** Its turn, radians (counter-clockwise seen from the front). */
  turn: number;
  /** The mask channel of its layer: 0 = eyes and mouth (blue), 1 = brows (green). */
  layer: 0 | 1;
}

export interface FaceShaderParams {
  /** The baked front view: its lower-left corner and size (metres). */
  view: { x0: number; y0: number; span: number };
  /** Only the front of the head uses the view (rest z beyond this). */
  frontZ: number;
  /** Eyes [right, left], the mouth, brows [right, left] (drawn in this order). */
  features: [FeatureWarp, FeatureWarp, FeatureWarp, FeatureWarp, FeatureWarp];
  /** New colour (sRGB 0..1) and how much of it (0 = painted colour). */
  irisTint: [number, number, number, number];
  browTint: [number, number, number, number];
  lipTint: [number, number, number, number];
  /** Mean brightness (sRGB 0..1) of the painted iris, brows, skin and lips. */
  irisLuminance: number;
  browLuminance: number;
  skinLuminance: number;
  lipLuminance: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * The mouth sliders of a face model as morph targets (order of `MOUTH_SLIDERS`): the lips are scaled and lifted over the smooth
 * surface round the mouth, their relief kept, and it fades out before the nose, the chin and the cheeks. Empty for an original face.
 */
export function mouthShapeTargets(positions: ArrayLike<number>, lm: FaceLandmarks): Float32Array[] {
  const surface = lm.mouthSurface;
  if (!surface) return [];
  const n = Math.floor(positions.length / 3);
  const out = MOUTH_SLIDERS.map(() => new Float32Array(n * 3));
  for (let i = 0; i < n; i += 1) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]! - lm.mouth.y;
    const front = smoothstep(0.028, 0.055, positions[i * 3 + 2]! - lm.head.centerZ);
    const g = front * (1 - smoothstep(0.42, 1, Math.hypot(x / 0.05, y / (y > 0 ? 0.026 : 0.03))));
    if (g <= 0) continue;
    const moves: Array<[number, number]> = [
      [0.2 * x * g, 0],
      [0, 0.32 * y * g],
      [0, 0.0042 * g],
    ];
    moves.forEach(([dx, dy], k) => {
      const t = out[k]!;
      t[i * 3] = dx;
      t[i * 3 + 1] = dy;
      // along the surface: its height where the point goes minus where it was
      t[i * 3 + 2] = surface.xx * ((x + dx) ** 2 - x * x) + surface.y * dy + surface.yy * ((y + dy) ** 2 - y * y);
    });
  }
  return out;
}

/** Region edge: the redrawn region fades into the untouched body from 0.7 of its size on (the shader's smoothstep). */
export const REGION_CORE = 0.7;

function layerOf(s: FaceSpot, shift: [number, number], scale: [number, number], turn: number, layer: 0 | 1): FeatureWarp {
  const own: [number, number] = [s.halfWidth, s.halfHeight];
  // the box round the feature where it was and where it goes (scaled, turned, moved), measured from where it was
  const a = own[0] * scale[0];
  const b = own[1] * scale[1];
  const boxX = Math.max(own[0], Math.hypot(a * Math.cos(turn), b * Math.sin(turn)) + Math.abs(shift[0]));
  const boxY = Math.max(own[1], Math.hypot(a * Math.sin(turn), b * Math.cos(turn)) + Math.abs(shift[1]));
  // the smallest ellipse of the box's proportions that holds its corners (x √2), with the box inside its full-strength core
  const radii: [number, number] = [(boxX * Math.SQRT2) / REGION_CORE + 0.001, (boxY * Math.SQRT2) / REGION_CORE + 0.001];
  return { center: [s.x, s.y], own, radii, shift, scale, turn, layer };
}

export function faceShaderParams(sex: Sex, look: FaceLook, lm: FaceLandmarks = FACE_LANDMARKS[sex]): FaceShaderParams {
  const v = (id: FaceSliderId) => faceValue(look, id);
  const eyeScale = 1 + 0.22 * v('eyeSize');
  const spacing = 0.006 * v('eyeSpacing');
  const eyeUp = 0.006 * v('eyeHeight');
  const eyeTurn = 0.25 * v('eyeTilt');
  const browUp = 0.007 * v('browHeight');
  const browTurn = 0.22 * v('browTilt');
  const browThick = 1 + 0.45 * v('browThickness');
  const mouthWide = 1 + 0.25 * v('mouthWidth');
  const lips = 1 + 0.5 * v('lipFullness');
  const mouthUp = 0.005 * v('mouthHeight');
  // the outer side of each eye/brow is away from the middle: a tilt lifts the outer corners on both sides
  const side = (s: FaceSpot) => (s.x < 0 ? -1 : 1);
  const eye = (s: FaceSpot) => layerOf(s, [side(s) * spacing, eyeUp], [eyeScale, eyeScale], side(s) * eyeTurn, 0);
  const brow = (s: FaceSpot) => layerOf(s, [0, browUp], [1, browThick], side(s) * browTurn, 1);
  // a face model's mouth is moved as geometry and takes its paint along
  const mouth = lm.mouthSurface ? layerOf(lm.mouth, [0, 0], [1, 1], 0, 0) : layerOf(lm.mouth, [0, mouthUp], [mouthWide, lips], 0, 0);
  const tint = (hex: string | undefined): [number, number, number, number] => (hex ? [...hexToRgb(hex), 1] : [0, 0, 0, 0]);
  return {
    view: { x0: lm.view.centerX - lm.view.span / 2, y0: lm.view.centerY - lm.view.span / 2, span: lm.view.span },
    frontZ: lm.frontZ,
    features: [eye(lm.eyes[0]), eye(lm.eyes[1]), mouth, brow(lm.brows[0]), brow(lm.brows[1])],
    irisTint: tint(look.eyeColor ? EYE_COLORS[look.eyeColor] : undefined),
    browTint: tint(look.browColor ? BROW_COLORS[look.browColor] : undefined),
    lipTint: tint(look.lipColor ? LIP_COLORS[look.lipColor] : undefined),
    irisLuminance: lm.irisLuminance,
    browLuminance: lm.browLuminance,
    skinLuminance: lm.skinLuminance,
    lipLuminance: lm.lipLuminance,
  };
}

/** True when the face looks as made (the shader can skip the face). */
export function faceIsAsMade(p: FaceShaderParams): boolean {
  return p.irisTint[3] === 0 && p.browTint[3] === 0 && p.lipTint[3] === 0 && p.features.every((f) => f.shift[0] === 0 && f.shift[1] === 0 && f.scale[0] === 1 && f.scale[1] === 1 && f.turn === 0);
}

/**
 * What the shader does at one point of the face plane, for one feature (here for tests and documentation): how much of the
 * redrawn region the point is in (`region`, 0..1), where in the picture the feature's layer is read (`source`), and whether that
 * is inside the feature's own ellipse (`own`, 0..1; outside it the layer is not drawn, so no other feature can come along).
 */
export function featureAt(p: [number, number], f: FeatureWarp): { region: number; source: [number, number]; own: number } {
  const e = Math.hypot((p[0] - f.center[0]) / f.radii[0], (p[1] - f.center[1]) / f.radii[1]);
  const region = e >= 1 ? 0 : 1 - smoothstep(REGION_CORE, 1, e);
  const rx = p[0] - f.center[0] - f.shift[0];
  const ry = p[1] - f.center[1] - f.shift[1];
  const c = Math.cos(-f.turn);
  const s = Math.sin(-f.turn);
  const source: [number, number] = [f.center[0] + (c * rx - s * ry) / f.scale[0], f.center[1] + (s * rx + c * ry) / f.scale[1]];
  const eo = Math.hypot((source[0] - f.center[0]) / f.own[0], (source[1] - f.center[1]) / f.own[1]);
  return { region, source, own: 1 - smoothstep(0.9, 1, eo) };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------- the face's shape: morph targets

/** Soft round bump: 1 at the middle, 0 from `r` on. */
function bump(d: number, r: number): number {
  if (d >= r) return 0;
  const q = 1 - (d / r) * (d / r);
  return q * q;
}

/**
 * The displacement of every vertex for each shape slider at +1 (`SHAPE_SLIDERS` order; -1 is the opposite). `positions` are the
 * body's rest positions (x, y, z per vertex, metres of the 1.9 m model). A displacement depends only on the position, so the
 * copies of a vertex at a UV seam move together and the surface never tears.
 */
export function faceShapeTargets(sex: Sex, positions: ArrayLike<number>, lm: FaceLandmarks = FACE_LANDMARKS[sex]): Float32Array[] {
  const n = Math.floor(positions.length / 3);
  const out = SHAPE_SLIDERS.map(() => new Float32Array(n * 3));
  const [faceWidth, jawWidth, chinLength, noseWidth, noseSize, cheeks] = out as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  const cz = lm.head.centerZ;
  const eyeY = lm.head.eyeY;
  const mouthY = lm.mouth.y;
  const chinBottom = lm.chin.bottomY;
  const browY = (lm.brows[0].y + lm.brows[1].y) / 2;
  const cheekY = (eyeY + mouthY) / 2 + 0.006;
  const cheekX = (Math.abs(lm.eyes[0].x) + Math.abs(lm.eyes[1].x)) / 2 + 0.008;
  for (let i = 0; i < n; i += 1) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    if (y < chinBottom - 0.04 || y > browY + 0.06 || Math.abs(x) > 0.14) continue;
    // the front half of the head (the ears, the back of the head and the neck behind the jaw stay)
    const front = smoothstep(cz - 0.02, cz + 0.03, z);
    if (front <= 0) continue;
    // under the chin the neck starts: nothing below the chin moves, its own shape fades out over 2 cm
    const aboveNeck = smoothstep(chinBottom - 0.02, chinBottom + 0.005, y);
    const o = i * 3;
    // face width: the cheeks and jaw outwards, most at cheek height
    const wFace = front * aboveNeck * bump(Math.abs(y - (cheekY - 0.01)), 0.07);
    faceWidth[o] = x * 0.14 * wFace;
    // jaw width: the lower face, most between the mouth and the chin
    const wJaw = front * aboveNeck * bump(Math.abs(y - (mouthY - 0.022)), 0.045);
    jawWidth[o] = x * 0.24 * wJaw;
    // chin length: the chin down (and a little forward)
    const wChin = front * aboveNeck * bump(Math.hypot(x / 1.3, y - lm.chin.y, (z - lm.chin.z) * 0.8), 0.04) * smoothstep(mouthY + 0.004, mouthY - 0.012, y);
    chinLength[o + 1] = -0.015 * wChin;
    chinLength[o + 2] = 0.004 * wChin;
    // the nose: wider at its wings, longer forward and a little down
    const dNose = Math.hypot(x, (y - (lm.nose.y - 0.004)) * 0.9, Math.max(0, lm.nose.z - 0.02 - z) * 1.5);
    const wNose = front * bump(dNose, 0.024) * smoothstep(lm.nose.z - 0.03, lm.nose.z - 0.012, z);
    noseWidth[o] = x * 0.45 * wNose;
    noseSize[o + 1] = -0.0025 * wNose;
    noseSize[o + 2] = 0.009 * wNose;
    // the cheeks: fuller (outwards from the head's axis) on both sides
    const wCheek = front * aboveNeck * bump(Math.hypot(Math.abs(x) - cheekX, (y - cheekY) * 1.1), 0.032);
    if (wCheek > 0) {
      const ax = x;
      const az = z - cz;
      const len = Math.hypot(ax, az) || 1;
      cheeks[o] = (ax / len) * 0.008 * wCheek;
      cheeks[o + 2] = (az / len) * 0.008 * wCheek;
    }
  }
  return out;
}

/** The influence of each morph target (`SHAPE_SLIDERS` order) for a face. */
export function faceShapeInfluences(look: FaceLook): number[] {
  return SHAPE_SLIDERS.map((id) => faceValue(look, id));
}
