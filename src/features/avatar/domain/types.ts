/**
 * Renderer-independent avatar data model (schema version 1).
 *
 * An avatar is a JSON document that names catalogue ids, colour ids and slider values. It
 * contains no meshes, pixels or renderer details, so a user's avatar survives a change of
 * renderer (2D today, Three.js later). Unknown ids are preserved when loading, so an avatar
 * saved by a newer app version is not damaged by an older one.
 */

export const AVATAR_SCHEMA_VERSION = 1;
/** Version of the asset catalogue the config was authored against. */
export const AVATAR_ASSET_VERSION = '1';

/** Physical places something can be worn. `fullBody` covers top and bottom (suit, dress, gown). */
export type OutfitSlot = 'top' | 'bottom' | 'shoes' | 'outerwear' | 'fullBody';
export type AccessorySlot = 'hat' | 'glasses' | 'bag' | 'jewelry' | 'accessory';
export type SlotId = OutfitSlot | AccessorySlot;

/** What the user browses. Several categories can share a slot (suit, dress and gown are all fullBody). */
export type OutfitCategoryId =
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'outerwear'
  | 'suit'
  | 'dress'
  | 'wedding_dress'
  | 'sportswear'
  | 'casualwear'
  | 'accessory'
  | 'hat'
  | 'glasses'
  | 'bag'
  | 'jewelry';

export interface EquippedItem {
  itemId: string;
  colorId: string;
}

export interface AvatarConfig {
  schemaVersion: number;
  assetVersion: string;
  /** Registry id, e.g. `masculine` / `feminine`. New types can be added without a schema change. */
  characterType: string;
  /** Body model the renderer should load for this type (also the key into the asset manifest). */
  bodyModelId: string;
  skin: { tone: string };
  body: {
    build: string;
    /** Proportion sliders, 1 = default. Ranges are in `BODY_RANGES`. */
    height: number;
    head: number;
    shoulders: number;
  };
  face: {
    shape: string;
    eyeShape: string;
    eyeColor: string;
    brow: string;
    nose: string;
    lips: string;
    chin: string;
  };
  hair: { style: string; color: string };
  facialHair: { style: string; color: string };
  outfit: { slots: Partial<Record<OutfitSlot, EquippedItem>> };
  accessories: { slots: Partial<Record<AccessorySlot, EquippedItem>> };
  animation: { idle: string };
}

export type BodyScaleKey = 'height' | 'head' | 'shoulders';
export const BODY_RANGES: Record<BodyScaleKey, { min: number; max: number; step: number }> = {
  height: { min: 0.9, max: 1.1, step: 0.01 },
  head: { min: 0.9, max: 1.15, step: 0.01 },
  shoulders: { min: 0.85, max: 1.15, step: 0.01 },
};

/** A saved outfit: only what is worn, never the body or face. */
export interface LookSnapshot {
  outfit: AvatarConfig['outfit'];
  accessories: AvatarConfig['accessories'];
}

export interface SavedLook extends LookSnapshot {
  id: string;
  name: string;
  configVersion: number;
  createdAt: string;
}

/** Database row shape (`public.avatars`): the config split into the jsonb columns. */
export interface AvatarRow {
  id?: string;
  user_id: string;
  character_type: string;
  body_model_id: string;
  config_version: number;
  asset_version: string;
  face_config: Record<string, unknown>;
  hair_config: Record<string, unknown>;
  skin_config: Record<string, unknown>;
  body_config: Record<string, unknown>;
  outfit_config: Record<string, unknown>;
  accessories_config: Record<string, unknown>;
  animation_config: Record<string, unknown>;
  thumbnail_url: string | null;
  created_at?: string;
  updated_at?: string;
}

/** A stored avatar: the config plus its identity and thumbnail. */
export interface StoredAvatar {
  id: string;
  userId: string;
  config: AvatarConfig;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---- catalogue ---------------------------------------------------------------------------

export interface ColorOption {
  id: string;
  label: string;
  hex: string;
}

export interface Option {
  id: string;
  label: string;
  /** Character types this option is offered for. Omitted = all types. */
  characterTypes?: readonly string[];
}

export interface CharacterTypeDef {
  id: string;
  label: string;
  bodyModelId: string;
  /** Sensible starting look so a new avatar is never empty. */
  defaults: Pick<AvatarConfig, 'skin' | 'body' | 'face' | 'hair' | 'facialHair'> & {
    outfit: Partial<Record<OutfitSlot, EquippedItem>>;
  };
}

export interface OutfitItem {
  id: string;
  name: string;
  category: OutfitCategoryId;
  slot: SlotId;
  /** Which colour palette this item can be tinted with. */
  palette: string;
  /** Renderer art key. The 2D renderer draws it; a 3D renderer maps ids through the asset manifest. */
  art: string;
  characterTypes?: readonly string[];
}

export interface CategoryDef {
  id: OutfitCategoryId;
  label: string;
  icon: string;
}

export interface AvatarCatalog {
  version: string;
  characterTypes: readonly CharacterTypeDef[];
  skinTones: readonly ColorOption[];
  eyeColors: readonly ColorOption[];
  hairColors: readonly ColorOption[];
  palettes: Readonly<Record<string, readonly ColorOption[]>>;
  builds: readonly Option[];
  faceShapes: readonly Option[];
  eyeShapes: readonly Option[];
  brows: readonly Option[];
  noses: readonly Option[];
  lips: readonly Option[];
  chins: readonly Option[];
  hairStyles: readonly Option[];
  facialHairStyles: readonly Option[];
  categories: readonly CategoryDef[];
  items: readonly OutfitItem[];
}

export const OUTFIT_SLOTS: readonly OutfitSlot[] = ['top', 'bottom', 'shoes', 'outerwear', 'fullBody'];
export const ACCESSORY_SLOTS: readonly AccessorySlot[] = ['hat', 'glasses', 'bag', 'jewelry', 'accessory'];
export const ALL_SLOTS: readonly SlotId[] = [...OUTFIT_SLOTS, ...ACCESSORY_SLOTS];

export function isOutfitSlot(slot: SlotId): slot is OutfitSlot {
  return (OUTFIT_SLOTS as readonly string[]).includes(slot);
}
