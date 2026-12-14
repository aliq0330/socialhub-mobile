/**
 * Types of the stylized avatars (the app's own man and woman: one fixed body each, height, weight and head never change).
 * Pure TypeScript: runs under `node --test`.
 */
import type { DanceId } from './dances.ts';


/** Where an item is worn. `hair` is edited on the Fizik tab; the rest on the Kıyafet tab. */
export type StylizedSlot = 'hair' | 'top' | 'bottom' | 'shoes' | 'neck' | 'ears' | 'wrist' | 'eyes' | 'head';
export const STYLIZED_SLOTS: readonly StylizedSlot[] = ['hair', 'top', 'bottom', 'shoes', 'neck', 'ears', 'wrist', 'eyes', 'head'];

/** Face controls: morph targets of the body (0..100 in the config, 50 = as modelled). */
export type FaceControl = 'eyeSize' | 'eyeGap' | 'eyeTilt' | 'noseSize' | 'mouthWidth' | 'jawWidth';
export const FACE_CONTROLS: readonly FaceControl[] = ['eyeSize', 'eyeGap', 'eyeTilt', 'noseSize', 'mouthWidth', 'jawWidth'];

export interface StylizedBodyData {
  /** Standing height in metres (fixed). */
  height: number;
  /** Rest height of the hips bone, and that of the clips' skeleton (clips are scaled by the ratio). */
  hipsRestY: number;
  clipHipsY: number;
  /** Morph target names in the body file, in order. */
  morphs: readonly string[];
  /** The skin colour the body picture was painted with (linear RGB 0..1): a skin tone tints the skin by target / base. */
  skinBase: readonly [number, number, number] | readonly number[];
  /** Mean luminance of the painted iris (the chosen eye colour keeps the iris shading). */
  irisBaseLum: number;
  /** Brow shapes in the four channels of brows.png. */
  browShapes: readonly string[];
  triangles: number;
}

export interface StylizedItemData {
  id: string;
  slot: StylizedSlot;
  /** Palette ids offered for the item. */
  colors: readonly string[];
  default: string;
  /** Thread / accent colour: a palette id, or `auto` (the item colour lightened). */
  trim: string;
  /** Second colour (soles, lenses, a watch dial): a palette id, or `auto` (the item colour). */
  second: string;
  roughness: number;
  metalness: number;
  /** Body triangles hidden under the item: base64 of a little-endian bit set. Empty: none. */
  hide: string;
  /** Hair only: has a `hat` morph target that lays it flat under a cap. */
  hatMorph: boolean;
}

export interface StylizedSexData {
  body: StylizedBodyData;
  items: readonly StylizedItemData[];
}

/** One stylized look: what the person picked. Small JSON stored inside the creator config (`stylized`). */
export interface StylizedLook {
  v: 1;
  /** Skin tone id (`STYLIZED_SKINS`). */
  skin: string;
  /** Eye colour id (`STYLIZED_EYES`). */
  eyes: string;
  /** Brow shape id (`body.browShapes`). */
  brow: string;
  /** Hair colour id (a palette id starting with `hair_`). */
  hairColor: string;
  face: Record<FaceControl, number>;
  /** Slot -> item id. No hair = bald; no top or bottom is never stored (both are always worn). */
  worn: Partial<Record<StylizedSlot, string>>;
  /** Item id -> palette id. */
  colors: Record<string, string>;
  /** The dance played on the profile page (`DANCES`); absent = the idle animation. */
  dance?: DanceId;
}
