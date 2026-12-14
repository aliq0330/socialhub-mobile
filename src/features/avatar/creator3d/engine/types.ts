/**
 * Types of the 3D avatar creator (pure TypeScript, no Three.js, no React Native: runs under `node --test`).
 *
 * Two kinds of data meet here:
 *  - the BAKE MANIFEST (`assets/avatar-creator/<sex>/manifest.json`, written by `tools/avatar-creator/bake.py`): what exists
 *    in the 3D files (parts, morph targets, bone offsets, heights, wardrobe items, texture variants, clips);
 *  - the CREATOR CONFIG: what one user chose. It is small JSON (slider values and ids), never geometry. The geometry is rebuilt
 *    on every device from the base model plus these values.
 */

import type { StylizedLook } from './stylizedTypes.ts';

export type Sex = 'male' | 'female';
export const SEXES: readonly Sex[] = ['male', 'female'];

// ---- bake manifest ---------------------------------------------------------------------------------------------------------

export type PartId = 'body' | 'eyes' | 'brows' | 'lashes' | 'mouth' | 'underwear';

export interface ManifestMaterial {
  name: string;
  texture: string | null;
  color: [number, number, number, number];
  roughness: number;
  metalness: number;
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff: number;
  doubleSided: boolean;
  /** The picture is a neutral grey mask: the chosen colour becomes the visible colour (hair, beard, brows). */
  tintable?: boolean;
}

export interface MorphTargetInfo {
  /** Vertices moved per part (only parts that move). */
  vertices: Partial<Record<PartId, number>>;
  /** Bone rest-position offsets in the bone's parent space (metres), for weight 1. */
  joints: Record<string, [number, number, number]>;
  /** Body height (metres) of the export that produced this target at weight 1. */
  height: number;
  unmatched: number;
}

export type MorphKind = 'macro' | 'bipolar' | 'unipolar';

export interface ManifestMorph {
  kind: MorphKind;
  targets: { plus: MorphTargetInfo; minus?: MorphTargetInfo };
}

export interface ShapeEntry {
  /** `<morph id>:plus` or `<morph id>:minus`. */
  target: string;
  part: PartId;
  count: number;
  indexOffset: number;
  positionOffset: number;
  positionScale: number;
  /** -1 when the entry has no normal deltas. */
  normalOffset: number;
  normalScale: number;
}

export type WardrobeSlot =
  | 'hair'
  | 'beard'
  | 'top'
  | 'outer'
  | 'bottom'
  | 'fullBody'
  | 'shoes'
  | 'hat'
  | 'glasses'
  | 'necklace'
  | 'wrist'
  | 'ring'
  | 'earrings'
  | 'underTop';

export interface ManifestItem {
  slot: WardrobeSlot;
  file: string;
  materials: string[];
  vertexCount: number;
  triangles: number;
  /** Body vertices (body part indices) MakeHuman removes under this item, as [start, length] runs. */
  hideBody: Array<[number, number]>;
  maxBindDistance: number;
}

export interface CreatorManifest {
  formatVersion: number;
  sex: Sex;
  source: string;
  units: 'metres';
  baseHeight: number;
  parts: Partial<Record<PartId, { vertexCount: number; materials: string[] }>>;
  materials: Record<string, ManifestMaterial>;
  faceShapes: string[];
  morphs: Record<string, ManifestMorph>;
  items: Record<string, ManifestItem>;
  variants: { eyes: Record<string, string | null>; brows: Record<string, string | null>; skins: Record<string, string | null> };
  clips: string[];
  joints: string[];
  shapes: { file: string; entries: ShapeEntry[] };
}

// ---- creator config --------------------------------------------------------------------------------------------------------

export const CREATOR_SCHEMA_VERSION = 1;

/** Slots the user dresses (the underwear top is automatic). */
export type DressSlot = Exclude<WardrobeSlot, 'hair' | 'beard' | 'underTop'>;
export const DRESS_SLOTS: readonly DressSlot[] = ['top', 'outer', 'bottom', 'fullBody', 'shoes', 'hat', 'glasses', 'necklace', 'wrist', 'ring', 'earrings'];

export interface AvatarCreatorConfig {
  schemaVersion: number;
  sex: Sex;
  baseModel: { modelId: string; modelVersion: number };
  /** Slider id -> value (-1..1 for bipolar, 0..1 for unipolar). Missing = 0. Unknown ids are kept (newer app versions). */
  morphs: Record<string, number>;
  /** Wanted standing height in centimetres; the height morph is solved so the whole body reaches it. */
  heightCm: number;
  appearance: {
    /** Skin picture id (a key of manifest.variants.skins). */
    skinTexture: string;
    /** #RRGGBB multiplied over the skin picture (white = as painted). */
    skinTint: string;
    /** 0 matte .. 1 glossy. */
    skinGloss: number;
    /** 0 none .. 1 many freckles on the face, neck and shoulders. Optional in stored configs (older ones have none). */
    freckles: number;
    /** 0 none .. 1 a few moles (beauty marks) over the body. */
    moles: number;
    /** -1 smaller .. 1 larger iris (and pupil). */
    irisSize: number;
    eyeColorLeft: string;
    eyeColorRight: string;
    browStyle: string;
    browColor: string;
    hairColor: string;
    beardColor: string;
  };
  hair: { styleId: string | null };
  beard: { styleId: string | null };
  clothing: Partial<Record<DressSlot, string>>;
  /** Item id -> #RRGGBB tint (white = as made). */
  clothingColors: Record<string, string>;
  expression: string;
  idleClip: string;
  updatedAt: string;
  /**
   * The stylized avatar (the app's own man and woman, `engine/stylized.ts`). When present it is what is drawn; the classic
   * fields above then only feed the light stand-ins (fixed height, skin and hair colour). Absent in looks saved before it.
   */
  stylized?: StylizedLook;
}
