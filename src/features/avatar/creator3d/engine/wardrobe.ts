import { maskFromRuns } from './morphEngine.ts';
import type { AvatarCreatorConfig, CreatorManifest, DressSlot, WardrobeSlot } from './types.ts';

/**
 * Modular clothing rules (pure). Every item is a separate GLB skinned to the same skeleton; one item per slot. A dress (fullBody)
 * replaces top and bottom. The female base always wears the underwear top when nothing covers the chest. Body vertices that
 * MakeHuman deletes under a worn item are hidden, so the body never shows through the clothes.
 */

export const UNDER_TOP_ITEM = 'under_top';

export function itemsForSlot(manifest: CreatorManifest, slot: WardrobeSlot): string[] {
  return Object.entries(manifest.items)
    .filter(([, it]) => it.slot === slot)
    .map(([id]) => id);
}

export function equip(config: AvatarCreatorConfig, slot: DressSlot, itemId: string | null): AvatarCreatorConfig {
  const clothing = { ...config.clothing };
  if (itemId === null) {
    delete clothing[slot];
  } else {
    clothing[slot] = itemId;
    if (slot === 'fullBody') {
      delete clothing.top;
      delete clothing.bottom;
    }
    if (slot === 'top' || slot === 'bottom') delete clothing.fullBody;
  }
  return { ...config, clothing };
}

export function setHair(config: AvatarCreatorConfig, styleId: string | null): AvatarCreatorConfig {
  return { ...config, hair: { styleId } };
}

export function setBeard(config: AvatarCreatorConfig, styleId: string | null): AvatarCreatorConfig {
  return { ...config, beard: { styleId } };
}

/** Every item to show, in draw order, keeping only items the base model has. */
export function wornItems(config: AvatarCreatorConfig, manifest: CreatorManifest): string[] {
  const out: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && manifest.items[id] && !out.includes(id)) out.push(id);
  };
  const c = config.clothing;
  if (!c.top && !c.fullBody) add(UNDER_TOP_ITEM);
  add(c.bottom);
  add(c.top);
  add(c.fullBody);
  add(c.shoes);
  add(c.outer);
  add(c.necklace);
  add(c.wrist);
  add(c.ring);
  add(c.earrings);
  add(c.glasses);
  add(config.beard.styleId);
  add(config.hair.styleId);
  add(c.hat);
  return out;
}

/** The base underwear (briefs) is hidden under trousers, skirts and dresses. */
export function underwearVisible(config: AvatarCreatorConfig): boolean {
  return !config.clothing.bottom && !config.clothing.fullBody;
}

/** Union of the body vertices hidden by the worn items (1 = hidden), sized to the body part. */
export function hiddenBodyMask(worn: readonly string[], manifest: CreatorManifest): Uint8Array {
  const size = manifest.parts.body?.vertexCount ?? 0;
  const mask = new Uint8Array(size);
  for (const id of worn) {
    const item = manifest.items[id];
    if (item) maskFromRuns(item.hideBody, size, mask);
  }
  return mask;
}

/** Triangles of everything shown, for the performance budget readout. */
export function wornTriangles(worn: readonly string[], manifest: CreatorManifest): number {
  return worn.reduce((sum, id) => sum + (manifest.items[id]?.triangles ?? 0), 0);
}
