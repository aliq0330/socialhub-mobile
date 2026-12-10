import { maskFromRuns } from './morphEngine.ts';
import type { AvatarCreatorConfig, CreatorManifest, DressSlot, WardrobeSlot } from './types.ts';

/**
 * Modular clothing rules (pure). Every item is a separate GLB skinned to the same skeleton; one item per slot. A dress (fullBody)
 * replaces top and bottom. The female base always wears the underwear top when nothing covers the chest. Body vertices that
 * MakeHuman deletes under a worn item are hidden, so the body never shows through the clothes. The same rule works between
 * garments: where a garment of a higher layer covers the body, the triangles of lower-layer garments under it are hidden, so an
 * inner garment cannot poke through an outer one (every garment was made for the bare body, not for the others).
 */

/** Garment layers, inner to outer. Items of other slots (hair, beard, jewellery, glasses, hats) are never hidden this way. */
export const CLOTH_LAYER: Readonly<Partial<Record<WardrobeSlot, number>>> = { underTop: 1, bottom: 2, top: 3, fullBody: 3, shoes: 4, outer: 5 };
/**
 * Tops worn tucked in: the trousers or skirt are drawn over them (layer 1.5). The cut edge of the hidden part then lies under the
 * waistband, where nobody sees it. Untucked tops (shirts, peplum, tee) stay over the waistband.
 */
export const TUCKED_TOPS: ReadonlySet<string> = new Set(['top_blouse', 'top_tank', 'top_dress_shirt']);

export function clothLayer(itemId: string, manifest: CreatorManifest): number | undefined {
  const slot = manifest.items[itemId]?.slot;
  if (!slot) return undefined;
  if (slot === 'top' && TUCKED_TOPS.has(itemId)) return 1.5;
  return CLOTH_LAYER[slot];
}

export const UNDER_TOP_ITEM = 'under_top';

export function itemsForSlot(manifest: CreatorManifest, slot: WardrobeSlot): string[] {
  return Object.entries(manifest.items)
    .filter(([, it]) => it.slot === slot)
    .map(([id]) => id);
}

/**
 * Pairs that cannot be worn together because the inner garment is centimetres wider than the outer one (checked by rendering
 * every top under every jacket, see docs/AVATAR-CREATOR.md). Picking one of the pair replaces the other.
 */
export const OUTER_CLASHES: Readonly<Record<string, readonly string[]>> = {
  outer_blazer: ['top_tee'],
  outer_overcoat: ['top_tee', 'top_shirt', 'top_short_shirt'],
};
/** The shirt-and-tie is only the visible part of a shirt under a jacket: it is always worn with one. */
export const NEEDS_OUTER: Readonly<Record<string, string>> = { top_dress_shirt: 'outer_blazer' };
const FITS_UNDER = 'top_dress_shirt';
const PLAIN_TOP: Readonly<Record<string, string>> = { male: 'top_tee', female: 'top_tank' };

/** Applies the clash rules; `changed` is the slot the person just picked (that choice wins). */
export function fixOutfit(config: AvatarCreatorConfig, changed: DressSlot | null = null): AvatarCreatorConfig {
  const c = { ...config.clothing };
  if (c.top && c.outer && OUTER_CLASHES[c.outer]?.includes(c.top)) {
    if (changed === 'top') delete c.outer;
    else c.top = FITS_UNDER;
  }
  if (c.top && NEEDS_OUTER[c.top] && !c.outer) {
    if (changed === 'outer') c.top = PLAIN_TOP[config.sex] ?? 'top_tee';
    else c.outer = NEEDS_OUTER[c.top];
  }
  const same = Object.keys(c).length === Object.keys(config.clothing).length && Object.entries(c).every(([k, v]) => config.clothing[k as DressSlot] === v);
  return same ? config : { ...config, clothing: c };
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
  return fixOutfit({ ...config, clothing }, slot);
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

/**
 * How far (metres) bottoms are moved out along the body normal. Tight shorts and trousers were baked partly inside the skin at
 * the waistband, so skin and tucked tops showed through the rim in a ragged line.
 */
export const BOTTOM_INFLATE_M = 0.008;

/**
 * True when `itemId` is a bottom whose waistband is on show: no untucked top, jacket or coat is worn over it. Only then is it
 * lifted off the skin (`BOTTOM_INFLATE_M`); under a jacket the lift made the trousers show through the pockets.
 */
export function bottomWaistShows(itemId: string, worn: readonly string[], manifest: CreatorManifest): boolean {
  if (manifest.items[itemId]?.slot !== 'bottom') return false;
  return !worn.some((id) => {
    const slot = manifest.items[id]?.slot;
    return (slot === 'top' || slot === 'outer') && (clothLayer(id, manifest) ?? 0) > (CLOTH_LAYER.bottom ?? 2);
  });
}

/** Triangles of everything shown, for the performance budget readout. */
export function wornTriangles(worn: readonly string[], manifest: CreatorManifest): number {
  return worn.reduce((sum, id) => sum + (manifest.items[id]?.triangles ?? 0), 0);
}

/**
 * Body vertices covered by worn garments of a HIGHER layer than `itemId` (1 = covered), or null when the item is not a garment
 * or nothing covers it.
 */
export function coverMaskFor(itemId: string, worn: readonly string[], manifest: CreatorManifest): Uint8Array | null {
  const layer = clothLayer(itemId, manifest);
  if (layer === undefined) return null;
  const size = manifest.parts.body?.vertexCount ?? 0;
  let mask: Uint8Array | null = null;
  for (const id of worn) {
    const item = manifest.items[id];
    const other = clothLayer(id, manifest);
    if (!item || other === undefined || other <= layer || !item.hideBody.length) continue;
    mask = maskFromRuns(item.hideBody, size, mask ?? new Uint8Array(size));
  }
  return mask;
}

/** How much of its distance from the body a tucked top keeps inside the waistband (see `tuckRestPositions`). */
export const TUCK_KEEP = 0.15;

/**
 * Body vertices under the worn bottoms (trousers, shorts, skirts) when `itemId` is a tucked top, else null: the part of the top
 * that goes into the waistband.
 */
export function tuckMaskFor(itemId: string, worn: readonly string[], manifest: CreatorManifest): Uint8Array | null {
  const item = manifest.items[itemId];
  if (!item || item.slot !== 'top' || !TUCKED_TOPS.has(itemId)) return null;
  const size = manifest.parts.body?.vertexCount ?? 0;
  let mask: Uint8Array | null = null;
  for (const id of worn) {
    const other = manifest.items[id];
    if (!other || other.slot !== 'bottom' || !other.hideBody.length) continue;
    mask = maskFromRuns(other.hideBody, size, mask ?? new Uint8Array(size));
  }
  return mask;
}

/**
 * Grows a vertex mask by `rings` steps over the mesh `triangles` (a vertex joins when it shares a triangle with a masked one).
 * A garment's `hideBody` region stops a little inside its edge, so the tuck region is grown up to the waistband.
 */
export function dilateMask(mask: Uint8Array, triangles: ArrayLike<number>, rings: number): Uint8Array {
  let cur = mask;
  for (let r = 0; r < rings; r++) {
    const next = new Uint8Array(cur);
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      const a = triangles[i]!;
      const b = triangles[i + 1]!;
      const c = triangles[i + 2]!;
      if (cur[a] || cur[b] || cur[c]) {
        next[a] = 1;
        next[b] = 1;
        next[c] = 1;
      }
    }
    cur = next;
  }
  return cur;
}

/** Rings the tuck region is grown by (see `dilateMask`). */
export const TUCK_RINGS = 2;

/**
 * Triangles of a garment that stay visible under `cover`: a triangle goes only when all three of its vertices sit over covered
 * body (each item vertex is bound to its nearest body vertex first, `bindIndex[v * 4]`).
 */
export function visibleItemTriangles(index: ArrayLike<number>, bindIndex: ArrayLike<number>, cover: Uint8Array | null): Uint32Array {
  const out = new Uint32Array(index.length);
  let n = 0;
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i]!;
    const b = index[i + 1]!;
    const c = index[i + 2]!;
    if (cover && cover[bindIndex[a * 4]!] && cover[bindIndex[b * 4]!] && cover[bindIndex[c * 4]!]) continue;
    out[n++] = a;
    out[n++] = b;
    out[n++] = c;
  }
  return out.slice(0, n);
}
