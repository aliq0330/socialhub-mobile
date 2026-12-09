import { AVATAR_CATALOG } from '../../../avatar/catalog/catalog.ts';
import { findColor, getItem, paletteFor, resolveVisibleOutfit } from '../../../avatar/domain/avatarLogic.ts';
import type { AvatarConfig } from '../../../avatar/domain/types.ts';

/**
 * Everything the 3D avatar builder needs, as plain data. It is derived from the Phase 3 `AvatarConfig` (skin,
 * hair, outfit colours, accessories, proportion sliders) so a player looks like the avatar they made. There are
 * no model files: the builder assembles the figure from a handful of low-poly primitives, which is what keeps
 * it cheap on a phone. Pure TS, no Three.js, tested in Node.
 */
export type HairShape = 'none' | 'buzz' | 'short' | 'quiff' | 'long' | 'bob' | 'ponytail' | 'bun' | 'puff';
export type HatShape = 'none' | 'cap' | 'beanie' | 'sunhat';
export type GlassesShape = 'none' | 'glasses' | 'sunglasses';
export type DressShape = 'none' | 'short' | 'long' | 'gown';

export interface AvatarSpec {
  skin: string;
  hair: { shape: HairShape; color: string };
  facialHair: boolean;
  top: { color: string; sleeve: 0 | 0.5 | 1 };
  outer: { color: string } | null;
  bottom: { color: string; length: 0.45 | 1; skirt: boolean };
  /** A dress or gown replaces the top/bottom silhouette below the waist. */
  dress: { color: string; shape: DressShape } | null;
  shoes: { color: string; heel: boolean };
  hat: { shape: HatShape; color: string } | null;
  glasses: { shape: GlassesShape; color: string } | null;
  bag: { color: string } | null;
  scarf: { color: string } | null;
  scale: { height: number; head: number; shoulders: number; girth: number };
  /** True when this is the generated stand-in because no avatar could be loaded. */
  fallback: boolean;
}

const HAIR_SHAPE: Record<string, HairShape> = {
  bald: 'none',
  buzz: 'buzz',
  short: 'short',
  quiff: 'quiff',
  wavy: 'short',
  slick: 'short',
  long: 'long',
  bob: 'bob',
  ponytail: 'ponytail',
  bun: 'bun',
  pixie: 'buzz',
  braids: 'long',
  curly: 'puff',
  afro: 'puff',
};

const GIRTH: Record<string, number> = { slim: 0.9, average: 1, athletic: 1.06, broad: 1.14, curvy: 1.08 };

function tint(config: AvatarConfig, slot: 'top' | 'bottom' | 'shoes' | 'outerwear' | 'fullBody' | 'hat' | 'glasses' | 'bag' | 'accessory'): { art: string; hex: string } | null {
  const worn = slot in config.outfit.slots ? config.outfit.slots[slot as 'top'] : config.accessories.slots[slot as 'hat'];
  if (!worn) return null;
  const item = getItem(worn.itemId, AVATAR_CATALOG);
  if (!item) return null;
  const hex = findColor(paletteFor(item, AVATAR_CATALOG), worn.colorId)?.hex ?? '#8A94A6';
  return { art: item.art, hex };
}

function dressShape(art: string): DressShape {
  if (art === 'gown' || art === 'wedding') return 'gown';
  if (art === 'sundress') return 'short';
  return 'none';
}

/** Builds the render recipe for one avatar. Unknown ids degrade to plain defaults; this never throws. */
export function buildAvatarSpec(config: AvatarConfig): AvatarSpec {
  const visible = resolveVisibleOutfit(config);
  const hidden = new Set<string>(visible.hidden);
  const skin = findColor(AVATAR_CATALOG.skinTones, config.skin.tone)?.hex ?? '#D9A877';
  const hairHex = findColor(AVATAR_CATALOG.hairColors, config.hair.color)?.hex ?? '#3A2619';

  const top = hidden.has('top') ? null : tint(config, 'top');
  const bottom = hidden.has('bottom') ? null : tint(config, 'bottom');
  const full = tint(config, 'fullBody');
  const outer = tint(config, 'outerwear');
  const shoes = tint(config, 'shoes');
  const hat = tint(config, 'hat');
  const glasses = tint(config, 'glasses');
  const bag = tint(config, 'bag');
  const acc = tint(config, 'accessory');

  const longSleeve = new Set(['hoodie', 'sweater', 'shirt', 'blouse']);
  const topSleeve: 0 | 0.5 | 1 = !top ? 0.5 : top.art === 'tank' || top.art === 'sporttop' ? 0 : longSleeve.has(top.art) ? 1 : 0.5;
  const fullShape = full ? dressShape(full.art) : 'none';
  const suit = full && fullShape === 'none';

  const bottomArt = bottom?.art ?? 'pants';
  const bottomColor = suit ? full!.hex : (bottom?.hex ?? '#25396F');

  return {
    skin,
    hair: { shape: HAIR_SHAPE[config.hair.style] ?? 'short', color: hairHex },
    facialHair: config.facialHair.style !== 'none',
    top: { color: suit ? full!.hex : (top?.hex ?? '#3B82F6'), sleeve: suit ? 1 : outer ? 1 : topSleeve },
    outer: outer && !full ? { color: outer.hex } : null,
    bottom: {
      color: bottomColor,
      length: bottomArt === 'shorts' ? 0.45 : 1,
      skirt: bottomArt === 'skirt',
    },
    dress: full && fullShape !== 'none' ? { color: full.hex, shape: fullShape } : null,
    shoes: { color: shoes?.hex ?? '#F3F4F6', heel: shoes?.art === 'heels' },
    hat: hat ? { shape: hat.art === 'beanie' ? 'beanie' : hat.art === 'sunhat' ? 'sunhat' : 'cap', color: hat.hex } : null,
    glasses: glasses ? { shape: glasses.art === 'sunglasses' ? 'sunglasses' : 'glasses', color: glasses.hex } : null,
    bag: bag ? { color: bag.hex } : null,
    scarf: acc && acc.art === 'scarf' ? { color: acc.hex } : null,
    scale: {
      height: config.body.height,
      head: config.body.head,
      shoulders: config.body.shoulders,
      girth: GIRTH[config.body.build] ?? 1,
    },
    fallback: false,
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const FALLBACK_SHIRTS = ['#3B82F6', '#E5484D', '#22A06B', '#8B5CF6', '#F28C28', '#14B8A6', '#EC6FA5', '#F5C542'];
const FALLBACK_HAIR: HairShape[] = ['short', 'long', 'bob', 'buzz', 'puff', 'ponytail', 'quiff'];

/**
 * The stand-in used while a player's avatar is loading or when they have none: a neutral figure whose shirt colour
 * and hair come from the user id, so different people stay tell-apart-able. Marked `fallback`, never hidden.
 */
export function fallbackAvatarSpec(userId: string): AvatarSpec {
  const h = hash(userId);
  const skinTones = AVATAR_CATALOG.skinTones;
  const hairs = AVATAR_CATALOG.hairColors;
  return {
    skin: skinTones[h % skinTones.length]!.hex,
    hair: { shape: FALLBACK_HAIR[(h >>> 3) % FALLBACK_HAIR.length]!, color: hairs[(h >>> 5) % 6]!.hex },
    facialHair: false,
    top: { color: FALLBACK_SHIRTS[(h >>> 7) % FALLBACK_SHIRTS.length]!, sleeve: 0.5 },
    outer: null,
    bottom: { color: '#25396F', length: 1, skirt: false },
    dress: null,
    shoes: { color: '#F3F4F6', heel: false },
    hat: null,
    glasses: null,
    bag: null,
    scarf: null,
    scale: { height: 1, head: 1, shoulders: 1, girth: 1 },
    fallback: true,
  };
}
