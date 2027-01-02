/**
 * The face settings of the two avatars (pure, runs under `node --test`).
 *
 * The bodies and heights stay fixed; the face can be adjusted. Three kinds of setting:
 *  - the shape of the face, the mouth and the eyes: points of the head are moved (`faceTargets` weighted with `faceDeform`); the paint
 *    of the face goes with the skin it lies on, so lids, lips and their paint stay one;
 *  - the brows: only paint, moved, scaled and turned by the head's shader (`faceShaderParams`, used by `runtime/faceLook.ts`);
 *  - the colours of eyes, brows and lips (named ids, absent = the painted colour).
 * Every slider is -1..1 with 0 = the model as made.
 */
import { FACE_LANDMARKS, type FaceLandmarks, type FaceSpot } from './faceLandmarks.ts';
import { extrasKey, type FaceExtras } from './extras.ts';
import { HAIR_BROWS, type HairColorId } from './hairColor.ts';
import type { SkinToneId } from './skin.ts';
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

/** The sliders of the face's shape, in the order of their targets (`faceShapeTargets`). */
export const SHAPE_SLIDERS = ['faceWidth', 'jawWidth', 'chinLength', 'noseWidth', 'noseSize', 'cheeks'] as const satisfies readonly FaceSliderId[];

/** The mouth sliders, in the order of their targets (`mouthShapeTargets`). */
export const MOUTH_SLIDERS = ['mouthWidth', 'lipFullness', 'mouthHeight'] as const satisfies readonly FaceSliderId[];

/** The eye sliders, in the order of their targets (`eyeShapeTargets`). */
export const EYE_SLIDERS = ['eyeSize', 'eyeSpacing', 'eyeHeight', 'eyeTilt'] as const satisfies readonly FaceSliderId[];

/** Eye colours (sRGB hex; data, shown through `avatarCreator.eyeColor.<id>`). Absent = the painted colour. */
export const EYE_COLORS = {
  brown: '#6b4226',
  hazel: '#8e6b2f',
  green: '#3f8a4a',
  blue: '#3b74c4',
  grey: '#8a96a3',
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
export interface FaceLook extends FaceExtras {
  face?: FaceValues;
  eyeColor?: EyeColorId;
  browColor?: BrowColorId;
  lipColor?: LipColorId;
  hairColor?: HairColorId;
  skinTone?: SkinToneId;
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
  if (a.eyeColor !== b.eyeColor || a.browColor !== b.browColor || a.lipColor !== b.lipColor || a.hairColor !== b.hairColor || a.skinTone !== b.skinTone || extrasKey(a) !== extrasKey(b)) return false;
  return FACE_SLIDERS.every((id) => faceValue(a, id) === faceValue(b, id));
}

/** A short text that changes whenever the face changes (the runtime skips work while it stays the same). */
export function faceLookKey(look: FaceLook): string {
  return `${FACE_SLIDERS.map((id) => faceValue(look, id)).join(',')}|${look.eyeColor ?? ''}|${look.browColor ?? ''}|${look.lipColor ?? ''}|${look.hairColor ?? ''}|${look.skinTone ?? ''}|${extrasKey(look)}`;
}

// ---------------------------------------------------------------- painted features: what the shader does

/** A painted brow as a layer: the shader draws it over the skin at its new place (moved, scaled, turned) with its own mask. Rest pose, metres, face plane x/y. */
export interface FeatureWarp {
  /** Where the feature is painted. */
  center: [number, number];
  /** Half sizes of the ellipse that holds the painted feature (what is taken from the picture). */
  own: [number, number];
  /** How far it moves. */
  shift: [number, number];
  /** Its scale across and up. */
  scale: [number, number];
  /** Its turn, radians (counter-clockwise seen from the front). */
  turn: number;
}

export interface FaceShaderParams {
  /** The baked front view: its lower-left corner and size (metres). */
  view: { x0: number; y0: number; span: number };
  /** Brows [right, left]. */
  brows: [FeatureWarp, FeatureWarp];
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
 * The mouth sliders as targets (order of `MOUTH_SLIDERS`): the lips are scaled and lifted over the smooth surface round the mouth,
 * their relief kept, and it fades out before the nose, the chin and the cheeks.
 */
export function mouthShapeTargets(positions: ArrayLike<number>, lm: FaceLandmarks): Float32Array[] {
  const surface = lm.mouthSurface;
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

/**
 * A smile and an opening mouth as targets of the whole head (metres at full strength): the corners go up and out and the cheeks fill;
 * the lower lip and the chin go down and back.
 */
export function expressionTargets(positions: ArrayLike<number>, lm: FaceLandmarks): { smile: Float32Array; jaw: Float32Array } {
  const n = Math.floor(positions.length / 3);
  const smile = new Float32Array(n * 3);
  const jaw = new Float32Array(n * 3);
  const surface = lm.mouthSurface;
  const { half } = lm.lipLine;
  for (let i = 0; i < n; i += 1) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]! - lm.mouth.y;
    const front = smoothstep(0.015, 0.045, positions[i * 3 + 2]! - lm.head.centerZ);
    if (front <= 0) continue;
    const side = x < 0 ? -1 : 1;
    const a = Math.abs(x);
    const corner = front * Math.exp(-(((a - half) / 0.012) ** 2) - (y / 0.013) ** 2);
    const cheek = front * Math.exp(-(((a - half * 1.45) / 0.016) ** 2) - ((y - 0.019) / 0.013) ** 2);
    const dx = side * 0.0024 * corner;
    const dy = 0.0042 * corner + 0.0011 * cheek;
    smile[i * 3] = dx;
    smile[i * 3 + 1] = dy;
    // the corner slides back over the face, the cheek comes forward
    const back = surface.xx * ((x + dx) ** 2 - x * x) + surface.y * dy + surface.yy * ((y + dy) ** 2 - y * y);
    smile[i * 3 + 2] = Math.max(-0.003, Math.min(0.001, back)) + 0.0022 * cheek;
    const chin = front * (1 - smoothstep(-0.006, 0.002, y)) * smoothstep(-0.062, -0.03, y) * (1 - smoothstep(0.018, 0.045, a));
    jaw[i * 3 + 1] = -0.0052 * chin;
    jaw[i * 3 + 2] = -0.0016 * chin;
  }
  return { smile, jaw };
}

/** Reach of an eye's sliders round its middle (metres): all of the lids, fading out before the nose, the temple and the cheek. */
const EYE_REACH: readonly [number, number] = [0.066, 0.056];

/**
 * The eye sliders as targets (order of `EYE_SLIDERS`): the lids and the eye between them are scaled, moved and turned as one over the
 * smooth surface they lie in (fitted here), so nothing sinks into the head or stands off it.
 */
export function eyeShapeTargets(positions: ArrayLike<number>, lm: FaceLandmarks): Float32Array[] {
  const n = Math.floor(positions.length / 3);
  const out = EYE_SLIDERS.map(() => new Float32Array(n * 3));
  for (const eye of lm.eyes) {
    const side = eye.x < 0 ? -1 : 1;
    const near: Array<{ i: number; x: number; y: number; g: number }> = [];
    for (let i = 0; i < n; i += 1) {
      const x = positions[i * 3]! - eye.x;
      const y = positions[i * 3 + 1]! - eye.y;
      const front = smoothstep(0.02, 0.05, positions[i * 3 + 2]! - lm.head.centerZ) * smoothstep(0, 0.014, positions[i * 3]! * side) * (1 - smoothstep(0.066, 0.088, positions[i * 3]! * side));
      const g = front * (1 - smoothstep(0.18, 1, Math.hypot(x / EYE_REACH[0], y / EYE_REACH[1])));
      if (g > 0) near.push({ i, x, y, g });
    }
    const s = fitSurface(near.map(({ i, x, y, g }) => [x, y, positions[i * 3 + 2]!, g]));
    for (const { i, x, y, g } of near) {
      const moves: Array<[number, number]> = [
        [0.26 * x * g, 0.26 * y * g],
        [side * 0.006 * g, 0],
        [0, 0.006 * g],
        [-side * 0.25 * y * g, side * 0.25 * x * g],
      ];
      moves.forEach(([dx, dy], k) => {
        const t = out[k]!;
        t[i * 3] = dx;
        t[i * 3 + 1] = dy;
        const dz = s.x * dx + s.y * dy + s.xx * ((x + dx) ** 2 - x * x) + s.xy * ((x + dx) * (y + dy) - x * y) + s.yy * ((y + dy) ** 2 - y * y);
        // far from the eye the fitted surface is only a guess: never steeper than the temple
        const most = 0.8 * Math.hypot(dx, dy);
        t[i * 3 + 2] = Math.min(most, Math.max(-most, dz));
      });
    }
  }
  return out;
}

/** Weighted least squares of z = c + x X + y Y + xx X² + xy X Y + yy Y² over points [X, Y, z, weight]; metres, worked in centimetres to stay well conditioned. */
function fitSurface(points: ReadonlyArray<readonly number[]>): { x: number; y: number; xx: number; xy: number; yy: number } {
  const M = Array.from({ length: 6 }, () => new Array<number>(7).fill(0));
  for (const [px, py, z, w] of points as ReadonlyArray<readonly [number, number, number, number]>) {
    const x = px * 100;
    const y = py * 100;
    const row = [1, x, y, x * x, x * y, y * y, z * 100];
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < 7; c += 1) M[r]![c]! += w * row[r]! * row[c]!;
  }
  for (let r = 0; r < 6; r += 1) {
    M[r]![r]! += 1e-6;
    const d = M[r]![r]!;
    for (let c = r; c < 7; c += 1) M[r]![c]! /= d;
    for (let q = 0; q < 6; q += 1) {
      const f = q === r ? 0 : M[q]![r]!;
      if (f !== 0) for (let c = r; c < 7; c += 1) M[q]![c]! -= f * M[r]![c]!;
    }
  }
  const v = (r: number) => M[r]![6]!;
  return { x: v(1), y: v(2), xx: v(3) * 100, xy: v(4) * 100, yy: v(5) * 100 };
}

/** Every target of the head in one list (shape, mouth, eyes): weight them with `faceDeform` and add them to the rest positions. */
export function faceTargets(sex: Sex, positions: ArrayLike<number>, lm: FaceLandmarks = FACE_LANDMARKS[sex]): Float32Array[] {
  return [...faceShapeTargets(sex, positions, lm), ...mouthShapeTargets(positions, lm), ...eyeShapeTargets(positions, lm)];
}

/** Sliders far from the middle that may add up at full strength; more of them share it, so that a face with everything at its end stays a face. */
const FULL_STRENGTH = 3;

/**
 * How much of what the sliders ask for a face takes, 0..1: all of it while they add up to three full sliders or less; past that each
 * further one still changes the face, but all of them together a little less.
 */
export function faceRestraint(look: FaceLook): number {
  const total = FACE_SLIDERS.reduce((sum, id) => sum + Math.abs(faceValue(look, id)), 0);
  return total <= FULL_STRENGTH ? 1 : Math.pow(FULL_STRENGTH / total, 0.45);
}

/** How much of each target of `faceTargets` this face takes. */
export function faceDeform(look: FaceLook): number[] {
  const k = faceRestraint(look);
  return [...SHAPE_SLIDERS, ...MOUTH_SLIDERS, ...EYE_SLIDERS].map((id) => faceValue(look, id) * k);
}

export function faceShaderParams(sex: Sex, look: FaceLook, lm: FaceLandmarks = FACE_LANDMARKS[sex]): FaceShaderParams {
  const k = faceRestraint(look);
  const v = (id: FaceSliderId) => faceValue(look, id) * k;
  // the outer side of a brow is away from the middle: a tilt lifts the outer ends on both sides
  const brow = (s: FaceSpot): FeatureWarp => ({
    center: [s.x, s.y],
    own: [s.halfWidth, s.halfHeight],
    shift: [0, 0.007 * v('browHeight')],
    scale: [1, 1 + 0.45 * v('browThickness')],
    turn: (s.x < 0 ? -1 : 1) * 0.22 * v('browTilt'),
  });
  const tint = (hex: string | undefined): [number, number, number, number] => (hex ? [...hexToRgb(hex), 1] : [0, 0, 0, 0]);
  return {
    view: { x0: lm.view.centerX - lm.view.span / 2, y0: lm.view.centerY - lm.view.span / 2, span: lm.view.span },
    brows: [brow(lm.brows[0]), brow(lm.brows[1])],
    irisTint: tint(look.eyeColor ? EYE_COLORS[look.eyeColor] : undefined),
    browTint: tint(look.browColor ? BROW_COLORS[look.browColor] : look.hairColor ? HAIR_BROWS[look.hairColor] : undefined),
    lipTint: tint(look.lipColor ? LIP_COLORS[look.lipColor] : undefined),
    irisLuminance: lm.irisLuminance,
    browLuminance: lm.browLuminance,
    skinLuminance: lm.skinLuminance,
    lipLuminance: lm.lipLuminance,
  };
}

/**
 * Where in the picture the shader reads a brow at one point of the face plane (`source`), and whether that is inside the brow's own
 * ellipse (`own`, 0..1; outside it the layer is not drawn, so no other feature can come along). Here for tests and documentation.
 */
export function featureAt(p: [number, number], f: FeatureWarp): { source: [number, number]; own: number } {
  const rx = p[0] - f.center[0] - f.shift[0];
  const ry = p[1] - f.center[1] - f.shift[1];
  const c = Math.cos(-f.turn);
  const s = Math.sin(-f.turn);
  const source: [number, number] = [f.center[0] + (c * rx - s * ry) / f.scale[0], f.center[1] + (s * rx + c * ry) / f.scale[1]];
  const eo = Math.hypot((source[0] - f.center[0]) / f.own[0], (source[1] - f.center[1]) / f.own[1]);
  return { source, own: 1 - smoothstep(0.9, 1, eo) };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------- the face's shape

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
    const wFace = front * aboveNeck * bump(Math.abs(y - (cheekY - 0.01)), 0.085);
    faceWidth[o] = x * 0.1 * wFace;
    // jaw width: the lower face, most between the mouth and the chin
    const wJaw = front * aboveNeck * bump(Math.abs(y - (mouthY - 0.022)), 0.055);
    jawWidth[o] = x * 0.17 * wJaw;
    // chin length: the chin down (and a little forward), fading out over the whole way up to the lips: a shorter fade folds the skin under them
    const wChin = front * aboveNeck * bump(Math.hypot(x / 1.3, y - lm.chin.y, (z - lm.chin.z) * 0.8), 0.04) * smoothstep(mouthY, lm.chin.y, y);
    chinLength[o + 1] = -0.0095 * wChin;
    chinLength[o + 2] = 0.004 * wChin;
    // the nose: wider at its wings, longer forward and a little down
    const dNose = Math.hypot(x, (y - (lm.nose.y - 0.004)) * 0.9, Math.max(0, lm.nose.z - 0.02 - z) * 1.5);
    const wNose = front * bump(dNose, 0.024) * smoothstep(lm.nose.z - 0.03, lm.nose.z - 0.012, z);
    noseWidth[o] = x * 0.32 * wNose;
    noseSize[o + 1] = -0.0025 * wNose;
    noseSize[o + 2] = 0.0065 * wNose;
    // the cheeks: fuller (outwards from the head's axis) on both sides
    const wCheek = front * aboveNeck * bump(Math.hypot(Math.abs(x) - cheekX, (y - cheekY) * 1.1), 0.032);
    if (wCheek > 0) {
      const ax = x;
      const az = z - cz;
      const len = Math.hypot(ax, az) || 1;
      cheeks[o] = (ax / len) * 0.006 * wCheek;
      cheeks[o + 2] = (az / len) * 0.006 * wCheek;
    }
  }
  return out;
}
