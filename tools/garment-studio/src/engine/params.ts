/** What the owner can set for one garment (the studio's sliders), with the defaults per slot. Lengths in metres, angles in degrees. */
export type Slot = 'top' | 'bottom' | 'shoes' | 'hair';
export const SLOTS: readonly Slot[] = ['top', 'bottom', 'shoes', 'hair'];

export interface Stroke {
  /** body-space centre of the brush dab */
  x: number;
  y: number;
  z: number;
  radius: number;
  /** metres: + pushes the cloth out, - pulls it in; ignored by 'smooth' */
  amount: number;
  mode: 'push' | 'smooth';
}

export interface FitParams {
  /** the garment file's facing (turn about the vertical axis before anything else) */
  rotY: number;
  /** multiplier on the automatic scale */
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  widthScale: number;
  depthScale: number;
  /** extra turn of the sleeves or legs (degrees, + = up / outwards) */
  limbAngle: number;
  /** multiplier on the sleeve or leg cross-section */
  limbScale: number;
  /** length below the armpits (tops), below the crotch (trousers, skirts) or below the crown (hair); 1 = as measured */
  lengthScale: number;
  /** triangle budget of the result */
  triangles: number;
  /** clearance above the skin */
  ease: number;
  /** extra clearance towards the lower edge (tops: hips; trousers: the hems) */
  hemEase: number;
  /** 0 = follow the body closely, 1 = keep the garment's own shape where it stands off the body */
  looseness: number;
  /** smoothing rounds of the fitted surface */
  smooth: number;
  /** tops: how far (at most) the cloth may hang straight from the chest over the waist; 0 = off */
  drape: number;
  /** cut ragged openings straight on their best planes */
  straightEdges: boolean;
  /** tops and trousers: roll the openings' edges round by the cloth's thickness (measured in the file) */
  thickEdges: boolean;
  /** tops: body height of the lower edge (cut); 0 = keep */
  hemCut: number;
  /** tops: sleeve length from the shoulder joint (cut); 0 = keep */
  sleeveCut: number;
  /** trousers: height of the leg ends above the floor (cut); 0 = keep */
  legCut: number;
  texture: 'source' | 'knit';
  /** colour multiplier of the picture (linear 0..1 per channel) */
  tint: [number, number, number];
  /** knit colour (0..255); null = the garment picture's mean colour */
  knitColour: [number, number, number] | null;
  roughness: number;
  metalness: number;
  textureSize: 512 | 1024;
  /** the file's fine geometry (seams, stitches, ribbing) written into the normal map: 0 = off, 1 = as in the file */
  detail: number;
  /** tops: degrees the wearer's upper arms stand further from the body (the app turns them after every clip frame, `armSpread.ts`) */
  armSpread: number;
  /** made from the body (`fromBody.ts`): height of the top opening (tops: the collar; bottoms: the waist); 0 = the default */
  upperEdge: number;
  /** made from the body: a skirt's widening, metres per metre down (an A-line) */
  flare: number;
  /** made from the body: quilted channels every this many metres (0 = plain cloth) */
  quiltSpacing: number;
  /** made from the body: how far a channel's crown stands out in the geometry (m) */
  quiltDepth: number;
  strokes: Stroke[];
}

/** Why a fit stopped, as a code the page words in Turkish (the message is for logs and tests). */
export type FitErrorCode = 'no_chest' | 'no_hips' | 'no_cloth';

export class FitError extends Error {
  readonly code: FitErrorCode;
  constructor(code: FitErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'FitError';
  }
}

export function defaultParams(slot: Slot): FitParams {
  const base: FitParams = {
    rotY: 0, scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0, widthScale: 1, depthScale: 1, limbAngle: 0, limbScale: 1, lengthScale: 1,
    triangles: 10000, ease: 0.009, hemEase: 0.01, looseness: 0.15, smooth: 10, drape: 0, straightEdges: true, thickEdges: true,
    hemCut: 0, sleeveCut: 0, legCut: 0, texture: 'source', tint: [1, 1, 1], knitColour: null, roughness: 0.9, metalness: 0,
    textureSize: 1024, detail: 1, armSpread: 0, upperEdge: 0, flare: 0, quiltSpacing: 0, quiltDepth: 0, strokes: [],
  };
  switch (slot) {
    case 'top':
      return { ...base, drape: 0.015 };
    case 'bottom':
      return { ...base, ease: 0.008, hemEase: 0.012, looseness: 0.25 };
    case 'shoes':
      return { ...base, triangles: 7000, ease: 0.003, hemEase: 0, looseness: 1, smooth: 0, straightEdges: false, thickEdges: false, roughness: 0.6 };
    case 'hair':
      return { ...base, triangles: 9000, ease: 0.004, hemEase: 0, looseness: 1, smooth: 0, straightEdges: false, thickEdges: false, roughness: 0.75 };
  }
}

/** Limits the importer also checks. */
export const LIMITS = {
  maxTriangles: 12000,
  maxGlbBytes: 600 * 1024,
  // the app's check of every garment picture (creator3d avatars test): under 300 KB
  maxPictureBytes: 300 * 1024,
} as const;

/** Parameters that change the garment's topology stage (placement, layers, holes, triangle budget): the rest only reshape it. */
export const TOPOLOGY_KEYS: ReadonlyArray<keyof FitParams> = ['rotY', 'scale', 'offsetX', 'offsetY', 'offsetZ', 'widthScale', 'depthScale', 'limbAngle', 'limbScale', 'lengthScale', 'triangles'];

/** Settings that change only the pictures, the material or the pose, never the mesh (the studio does not refit for them). */
export const LOOK_KEYS: ReadonlyArray<keyof FitParams> = ['tint', 'knitColour', 'roughness', 'metalness', 'textureSize', 'detail', 'armSpread'];

/** A key of everything that shapes the mesh (the settings minus `LOOK_KEYS`). */
export function geometryKey(prm: FitParams): string {
  const o: Record<string, unknown> = { ...prm };
  for (const k of LOOK_KEYS) delete o[k];
  return JSON.stringify(o);
}
