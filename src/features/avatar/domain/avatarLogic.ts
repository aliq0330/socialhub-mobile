import { AVATAR_CATALOG } from '../catalog/catalog.ts';

import {
  ACCESSORY_SLOTS,
  ALL_SLOTS,
  AVATAR_ASSET_VERSION,
  AVATAR_SCHEMA_VERSION,
  BODY_RANGES,
  OUTFIT_SLOTS,
  isOutfitSlot,
  type AccessorySlot,
  type AvatarCatalog,
  type AvatarConfig,
  type AvatarRow,
  type BodyScaleKey,
  type CharacterTypeDef,
  type ColorOption,
  type EquippedItem,
  type LookSnapshot,
  type Option,
  type OutfitCategoryId,
  type OutfitItem,
  type OutfitSlot,
  type SlotId,
} from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

// Everything here is pure: no React, no network, no storage. That keeps avatar rules testable
// and lets any renderer or service reuse them.

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

export function getCharacterType(typeId: string, catalog: AvatarCatalog = AVATAR_CATALOG): CharacterTypeDef | undefined {
  return catalog.characterTypes.find((t) => t.id === typeId);
}

export function optionAvailable(option: Option, typeId: string): boolean {
  return !option.characterTypes || option.characterTypes.includes(typeId);
}

export function optionsFor(list: readonly Option[], typeId: string): Option[] {
  return list.filter((o) => optionAvailable(o, typeId));
}

export function isItemCompatible(item: OutfitItem, typeId: string): boolean {
  return !item.characterTypes || item.characterTypes.includes(typeId);
}

export function getItem(itemId: string, catalog: AvatarCatalog = AVATAR_CATALOG): OutfitItem | undefined {
  return catalog.items.find((i) => i.id === itemId);
}

export function paletteFor(item: OutfitItem, catalog: AvatarCatalog = AVATAR_CATALOG): readonly ColorOption[] {
  return catalog.palettes[item.palette] ?? [];
}

export function findColor(list: readonly ColorOption[], id: string): ColorOption | undefined {
  return list.find((c) => c.id === id);
}

/** The first colour of an item's palette, used when an item is equipped without choosing one. */
export function defaultColorId(item: OutfitItem, catalog: AvatarCatalog = AVATAR_CATALOG): string {
  return paletteFor(item, catalog)[0]?.id ?? 'black';
}

// ---- creation and migration --------------------------------------------------------------

export function createDefaultAvatar(typeId = 'masculine', catalog: AvatarCatalog = AVATAR_CATALOG): AvatarConfig {
  const type = getCharacterType(typeId, catalog) ?? catalog.characterTypes[0];
  if (!type) throw new Error(translate('avatar.createDefaultAvatar.avatarCatalogueCharacterTypes'));
  const d = clone(type.defaults);
  return {
    schemaVersion: AVATAR_SCHEMA_VERSION,
    assetVersion: AVATAR_ASSET_VERSION,
    characterType: type.id,
    bodyModelId: type.bodyModelId,
    skin: d.skin,
    body: d.body,
    face: d.face,
    hair: d.hair,
    facialHair: d.facialHair,
    outfit: { slots: d.outfit },
    accessories: { slots: {} },
    animation: { idle: 'idle' },
  };
}

function pickId(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^[a-z0-9_.-]{1,64}$/.test(value) ? value : fallback;
}

function pickScale(value: unknown, key: BodyScaleKey, fallback: number): number {
  const range = BODY_RANGES[key];
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, range.min, range.max) : fallback;
}

function pickSlots<S extends SlotId>(value: unknown, allowed: readonly S[]): Partial<Record<S, EquippedItem>> {
  const out: Partial<Record<S, EquippedItem>> = {};
  if (!isRecord(value)) return out;
  for (const slot of allowed) {
    const entry = value[slot];
    if (isRecord(entry) && typeof entry.itemId === 'string' && /^[a-z0-9_.-]{1,64}$/.test(entry.itemId)) {
      out[slot] = { itemId: entry.itemId, colorId: pickId(entry.colorId, 'black') };
    }
  }
  return out;
}

/**
 * Turns anything stored or received into a safe config. Missing or malformed fields fall back to
 * the character type's defaults; well-formed ids the catalogue does not know are KEPT (they may
 * come from a newer app version) and simply not rendered. Never throws.
 */
export function normalizeAvatarConfig(input: unknown, catalog: AvatarCatalog = AVATAR_CATALOG): AvatarConfig {
  const raw = isRecord(input) ? input : {};
  const base = createDefaultAvatar(typeof raw.characterType === 'string' ? raw.characterType : undefined, catalog);
  const skin = isRecord(raw.skin) ? raw.skin : {};
  const body = isRecord(raw.body) ? raw.body : {};
  const face = isRecord(raw.face) ? raw.face : {};
  const hair = isRecord(raw.hair) ? raw.hair : {};
  const facial = isRecord(raw.facialHair) ? raw.facialHair : {};
  const animation = isRecord(raw.animation) ? raw.animation : {};
  const outfit = isRecord(raw.outfit) ? raw.outfit : null;
  const accessories = isRecord(raw.accessories) ? raw.accessories : null;
  return {
    schemaVersion: AVATAR_SCHEMA_VERSION,
    assetVersion: typeof raw.assetVersion === 'string' && raw.assetVersion ? raw.assetVersion.slice(0, 32) : base.assetVersion,
    characterType: base.characterType,
    bodyModelId: pickId(raw.bodyModelId, base.bodyModelId),
    skin: { tone: pickId(skin.tone, base.skin.tone) },
    body: {
      build: pickId(body.build, base.body.build),
      height: pickScale(body.height, 'height', base.body.height),
      head: pickScale(body.head, 'head', base.body.head),
      shoulders: pickScale(body.shoulders, 'shoulders', base.body.shoulders),
    },
    face: {
      shape: pickId(face.shape, base.face.shape),
      eyeShape: pickId(face.eyeShape, base.face.eyeShape),
      eyeColor: pickId(face.eyeColor, base.face.eyeColor),
      brow: pickId(face.brow, base.face.brow),
      nose: pickId(face.nose, base.face.nose),
      lips: pickId(face.lips, base.face.lips),
      chin: pickId(face.chin, base.face.chin),
    },
    hair: { style: pickId(hair.style, base.hair.style), color: pickId(hair.color, base.hair.color) },
    facialHair: { style: pickId(facial.style, base.facialHair.style), color: pickId(facial.color, base.facialHair.color) },
    // A missing outfit means "never set" (use the defaults); an empty one means "wearing nothing".
    outfit: { slots: outfit ? pickSlots(outfit.slots, OUTFIT_SLOTS) : base.outfit.slots },
    accessories: { slots: accessories ? pickSlots(accessories.slots, ACCESSORY_SLOTS) : {} },
    animation: { idle: pickId(animation.idle, 'idle') },
  };
}

function inList(list: readonly { id: string }[], id: string): boolean {
  return list.some((o) => o.id === id);
}

/** Strict check used before saving. Returns human-readable problems; an empty list means valid. */
export function validateAvatarConfig(config: AvatarConfig, catalog: AvatarCatalog = AVATAR_CATALOG): string[] {
  const issues: string[] = [];
  const type = getCharacterType(config.characterType, catalog);
  if (!type) return [translate('avatar.avatarLogic.unknownCharacterType', { characterType: config.characterType })];
  if (config.bodyModelId !== type.bodyModelId) issues.push(translate('avatar.validateAvatarConfig.bodyModelDoesMatchCharacter'));
  if (!inList(catalog.skinTones, config.skin.tone)) issues.push(translate('avatar.validateAvatarConfig.unknownSkinTone'));
  if (!inList(optionsFor(catalog.builds, type.id), config.body.build)) issues.push(translate('avatar.validateAvatarConfig.bodyTypeAvailableCharacter'));
  for (const key of Object.keys(BODY_RANGES) as BodyScaleKey[]) {
    const range = BODY_RANGES[key];
    const value = config.body[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < range.min || value > range.max) issues.push(translate('avatar.avatarLogic.outRange', { key }));
  }
  const faceChecks: Array<[string, readonly { id: string }[], string]> = [
    ['face shape', catalog.faceShapes, config.face.shape],
    ['eye shape', catalog.eyeShapes, config.face.eyeShape],
    ['eye colour', catalog.eyeColors, config.face.eyeColor],
    ['brow', catalog.brows, config.face.brow],
    ['nose', catalog.noses, config.face.nose],
    ['lips', catalog.lips, config.face.lips],
    ['chin', catalog.chins, config.face.chin],
    ['hair colour', catalog.hairColors, config.hair.color],
    ['facial hair colour', catalog.hairColors, config.facialHair.color],
  ];
  for (const [label, list, id] of faceChecks) if (!inList(list, id)) issues.push(translate('avatar.avatarLogic.unknown', { label }));
  if (!inList(optionsFor(catalog.hairStyles, type.id), config.hair.style)) issues.push(translate('avatar.validateAvatarConfig.hairStyleAvailableCharacter'));
  if (!inList(optionsFor(catalog.facialHairStyles, type.id), config.facialHair.style)) issues.push(translate('avatar.validateAvatarConfig.facialHairAvailableCharacter'));
  for (const slot of ALL_SLOTS) {
    const worn = (isOutfitSlot(slot) ? config.outfit.slots[slot] : config.accessories.slots[slot as AccessorySlot]) as EquippedItem | undefined;
    if (!worn) continue;
    const item = getItem(worn.itemId, catalog);
    if (!item) {
      issues.push(translate('avatar.avatarLogic.unknownItem', { itemId: worn.itemId }));
      continue;
    }
    if (item.slot !== slot) issues.push(translate('avatar.avatarLogic.cannotWornSlot', { name: item.name, slot }));
    if (!isItemCompatible(item, type.id)) issues.push(translate('avatar.avatarLogic.availableCharacter', { name: item.name }));
    if (!findColor(paletteFor(item, catalog), worn.colorId)) issues.push(translate('avatar.avatarLogic.colourAvailable', { name: item.name }));
  }
  return issues;
}

// ---- editing -----------------------------------------------------------------------------

export interface ChangeResult {
  config: AvatarConfig;
  /** What had to be reset or removed, so the UI can tell the user instead of changing silently. */
  notes: string[];
}

/**
 * Switches the character type. Options that do not exist for the new type are reset to its
 * defaults; worn items that do not fit it are removed (and listed). Everything compatible stays.
 */
export function setCharacterType(config: AvatarConfig, typeId: string, catalog: AvatarCatalog = AVATAR_CATALOG): ChangeResult {
  const type = getCharacterType(typeId, catalog);
  if (!type || type.id === config.characterType) return { config, notes: [] };
  const next = clone(config);
  const defaults = createDefaultAvatar(type.id, catalog);
  const notes: string[] = [];
  next.characterType = type.id;
  next.bodyModelId = type.bodyModelId;
  if (!inList(optionsFor(catalog.builds, type.id), next.body.build)) {
    next.body.build = defaults.body.build;
    notes.push(translate('avatar.setCharacterType.bodyTypeWasReset'));
  }
  if (!inList(optionsFor(catalog.hairStyles, type.id), next.hair.style)) {
    next.hair = { ...next.hair, style: defaults.hair.style };
    notes.push(translate('avatar.setCharacterType.hairStyleWasReset'));
  }
  if (!inList(optionsFor(catalog.facialHairStyles, type.id), next.facialHair.style)) {
    next.facialHair.style = 'none';
    notes.push(translate('avatar.setCharacterType.facialHairWasRemoved'));
  }
  for (const slot of ALL_SLOTS) {
    const store = (isOutfitSlot(slot) ? next.outfit.slots : next.accessories.slots) as Partial<Record<SlotId, EquippedItem>>;
    const worn = store[slot];
    const item = worn ? getItem(worn.itemId, catalog) : undefined;
    if (worn && item && !isItemCompatible(item, type.id)) {
      delete store[slot];
      notes.push(translate('avatar.avatarLogic.wasRemoved', { name: item.name }));
    }
  }
  return { config: next, notes };
}

type FaceKey = keyof AvatarConfig['face'];

export function updateFace(config: AvatarConfig, key: FaceKey, id: string): AvatarConfig {
  return { ...config, face: { ...config.face, [key]: id } };
}
export function updateSkin(config: AvatarConfig, tone: string): AvatarConfig {
  return { ...config, skin: { tone } };
}
export function updateHair(config: AvatarConfig, patch: Partial<AvatarConfig['hair']>): AvatarConfig {
  return { ...config, hair: { ...config.hair, ...patch } };
}
export function updateFacialHair(config: AvatarConfig, patch: Partial<AvatarConfig['facialHair']>): AvatarConfig {
  return { ...config, facialHair: { ...config.facialHair, ...patch } };
}
export function updateBuild(config: AvatarConfig, build: string): AvatarConfig {
  return { ...config, body: { ...config.body, build } };
}
/** Sets a proportion slider, clamped to its range. */
export function updateBodyScale(config: AvatarConfig, key: BodyScaleKey, value: number): AvatarConfig {
  const range = BODY_RANGES[key];
  const rounded = Math.round(clamp(value, range.min, range.max) * 100) / 100;
  return { ...config, body: { ...config.body, [key]: rounded } };
}

function slotsOf(config: AvatarConfig, slot: SlotId): Partial<Record<SlotId, EquippedItem>> {
  return (isOutfitSlot(slot) ? config.outfit.slots : config.accessories.slots) as Partial<Record<SlotId, EquippedItem>>;
}

export function getWorn(config: AvatarConfig, slot: SlotId): EquippedItem | undefined {
  return slotsOf(config, slot)[slot];
}

export type EquipResult = { ok: true; config: AvatarConfig } | { ok: false; reason: 'unknown_item' | 'incompatible' };

/**
 * Puts an item on. Changing one slot never clears another one, with a single rule: a full-body
 * piece (suit, dress, gown) and separates (top + bottom) are alternatives. Wearing a full-body
 * piece hides the top and bottom WITHOUT deleting them; choosing a top or bottom again takes the
 * full-body piece off, and the remembered pieces come back.
 */
export function equipItem(config: AvatarConfig, itemId: string, colorId?: string, catalog: AvatarCatalog = AVATAR_CATALOG): EquipResult {
  const item = getItem(itemId, catalog);
  if (!item) return { ok: false, reason: 'unknown_item' };
  if (!isItemCompatible(item, config.characterType)) return { ok: false, reason: 'incompatible' };
  const palette = paletteFor(item, catalog);
  const chosen = colorId && findColor(palette, colorId) ? colorId : (getWorn(config, item.slot)?.itemId === item.id ? getWorn(config, item.slot)?.colorId : undefined) ?? defaultColorId(item, catalog);
  const next = clone(config);
  slotsOf(next, item.slot)[item.slot] = { itemId: item.id, colorId: chosen };
  if (item.slot === 'top' || item.slot === 'bottom') delete next.outfit.slots.fullBody;
  return { ok: true, config: next };
}

export function unequipSlot(config: AvatarConfig, slot: SlotId): AvatarConfig {
  const next = clone(config);
  delete slotsOf(next, slot)[slot];
  return next;
}

export function recolorSlot(config: AvatarConfig, slot: SlotId, colorId: string, catalog: AvatarCatalog = AVATAR_CATALOG): AvatarConfig {
  const worn = getWorn(config, slot);
  const item = worn ? getItem(worn.itemId, catalog) : undefined;
  if (!worn || !item || !findColor(paletteFor(item, catalog), colorId)) return config;
  const next = clone(config);
  slotsOf(next, slot)[slot] = { itemId: worn.itemId, colorId };
  return next;
}

export interface WornLayer {
  slot: SlotId;
  itemId: string;
  colorId: string;
}

/** Bottom-to-top draw order. Renderers use this so layering is identical everywhere. */
const LAYER_ORDER: readonly SlotId[] = ['bag', 'bottom', 'shoes', 'top', 'fullBody', 'outerwear', 'jewelry', 'accessory', 'glasses', 'hat'];

/** What is actually visible: a worn full-body piece hides (but does not remove) top and bottom. */
export function resolveVisibleOutfit(config: AvatarConfig): { layers: WornLayer[]; hidden: SlotId[] } {
  const layers: WornLayer[] = [];
  const hidden: SlotId[] = [];
  const fullBody = config.outfit.slots.fullBody;
  for (const slot of LAYER_ORDER) {
    const worn = getWorn(config, slot);
    if (!worn) continue;
    if (fullBody && (slot === 'top' || slot === 'bottom')) {
      hidden.push(slot);
      continue;
    }
    layers.push({ slot, itemId: worn.itemId, colorId: worn.colorId });
  }
  return { layers, hidden };
}

// ---- looks (saved outfits) ---------------------------------------------------------------

export function snapshotLook(config: AvatarConfig): LookSnapshot {
  return clone({ outfit: config.outfit, accessories: config.accessories });
}

/** Wears a saved look. Items that do not fit the current character type are skipped. */
export function applyLook(config: AvatarConfig, look: LookSnapshot, catalog: AvatarCatalog = AVATAR_CATALOG): ChangeResult {
  const next = clone(config);
  const notes: string[] = [];
  const outfit = pickSlots(look.outfit?.slots, OUTFIT_SLOTS);
  const accessories = pickSlots(look.accessories?.slots, ACCESSORY_SLOTS);
  const keep = <S extends SlotId>(slots: Partial<Record<S, EquippedItem>>): Partial<Record<S, EquippedItem>> => {
    const kept: Partial<Record<S, EquippedItem>> = {};
    for (const [slot, worn] of Object.entries(slots) as Array<[S, EquippedItem]>) {
      const item = getItem(worn.itemId, catalog);
      if (item && !isItemCompatible(item, config.characterType)) notes.push(translate('avatar.avatarLogic.doesFitCharacter', { name: item.name }));
      else kept[slot] = worn;
    }
    return kept;
  };
  next.outfit = { slots: keep(outfit) };
  next.accessories = { slots: keep(accessories) };
  return { config: next, notes };
}

// ---- browsing ----------------------------------------------------------------------------

export function categoriesFor(typeId: string, catalog: AvatarCatalog = AVATAR_CATALOG) {
  return catalog.categories.filter((c) => catalog.items.some((i) => i.category === c.id && isItemCompatible(i, typeId)));
}

export interface ItemFilter {
  category?: OutfitCategoryId;
  typeId: string;
  favorites?: ReadonlySet<string>;
  onlyFavorites?: boolean;
}

export function listItems(filter: ItemFilter, catalog: AvatarCatalog = AVATAR_CATALOG): OutfitItem[] {
  return catalog.items.filter(
    (i) =>
      (!filter.category || i.category === filter.category) &&
      isItemCompatible(i, filter.typeId) &&
      (!filter.onlyFavorites || (filter.favorites?.has(i.id) ?? false)),
  );
}

export function toggleFavorite(favorites: ReadonlySet<string>, itemId: string): Set<string> {
  const next = new Set(favorites);
  if (next.has(itemId)) next.delete(itemId);
  else next.add(itemId);
  return next;
}

// ---- comparison and storage mapping ------------------------------------------------------

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function configsEqual(a: AvatarConfig, b: AvatarConfig): boolean {
  return stable(a) === stable(b);
}

/** Splits the config into the jsonb columns of `public.avatars`. */
export function configToRow(userId: string, config: AvatarConfig, thumbnailUrl?: string | null): Omit<AvatarRow, 'id' | 'created_at' | 'updated_at'> {
  return {
    user_id: userId,
    character_type: config.characterType,
    body_model_id: config.bodyModelId,
    config_version: config.schemaVersion,
    asset_version: config.assetVersion,
    face_config: { ...config.face },
    hair_config: { hair: { ...config.hair }, facialHair: { ...config.facialHair } },
    skin_config: { ...config.skin },
    body_config: { ...config.body },
    outfit_config: clone(config.outfit),
    accessories_config: clone(config.accessories),
    animation_config: { ...config.animation },
    thumbnail_url: thumbnailUrl ?? null,
  };
}

/** The reverse. Tolerant: a stored row from an older or newer version still yields a valid config. */
export function rowToConfig(row: Pick<AvatarRow, 'character_type' | 'body_model_id' | 'config_version' | 'asset_version' | 'face_config' | 'hair_config' | 'skin_config' | 'body_config' | 'outfit_config' | 'accessories_config' | 'animation_config'>, catalog: AvatarCatalog = AVATAR_CATALOG): AvatarConfig {
  const hairConfig = isRecord(row.hair_config) ? row.hair_config : {};
  return normalizeAvatarConfig(
    {
      characterType: row.character_type,
      bodyModelId: row.body_model_id,
      assetVersion: row.asset_version,
      skin: row.skin_config,
      body: row.body_config,
      face: row.face_config,
      hair: hairConfig.hair,
      facialHair: hairConfig.facialHair,
      outfit: row.outfit_config,
      accessories: row.accessories_config,
      animation: row.animation_config,
    },
    catalog,
  );
}

/** Outfit slots in the order the wardrobe lists them. */
export const WARDROBE_SLOTS: readonly SlotId[] = ['top', 'bottom', 'shoes', 'outerwear', 'fullBody', 'hat', 'glasses', 'bag', 'jewelry', 'accessory'];
export type { OutfitSlot };
