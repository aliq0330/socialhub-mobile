import { AVATAR_CATALOG } from '../../../avatar/catalog/catalog.ts';
import { createDefaultAvatar, equipItem, updateHair, updateSkin } from '../../../avatar/domain/avatarLogic.ts';
import type { AvatarConfig } from '../../../avatar/domain/types.ts';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A believable but FAKE avatar for a simulated demo player, derived from its id. Demo bots are not real people and
 * have no stored avatar; this gives them varied looks so the demo world is not a crowd of clones. Only the demo
 * service uses it. Real players' avatars come from the backend (`list_room_avatars`).
 */
export function demoAvatarFor(userId: string): AvatarConfig {
  const h = hash(userId);
  const type = AVATAR_CATALOG.characterTypes[h % AVATAR_CATALOG.characterTypes.length]!;
  let config = createDefaultAvatar(type.id);
  const pick = <T,>(list: readonly T[], shift: number): T => list[(h >>> shift) % list.length]!;

  config = updateSkin(config, pick(AVATAR_CATALOG.skinTones, 2).id);
  const hairs = AVATAR_CATALOG.hairStyles.filter((o) => !o.characterTypes || o.characterTypes.includes(type.id));
  config = updateHair(config, { style: pick(hairs, 5).id, color: pick(AVATAR_CATALOG.hairColors, 9).id });

  const items = (slot: string) => AVATAR_CATALOG.items.filter((i) => i.slot === slot && (!i.characterTypes || i.characterTypes.includes(type.id)));
  const equip = (slot: string, shift: number) => {
    const list = items(slot);
    if (list.length === 0) return;
    const item = pick(list, shift);
    const palette = AVATAR_CATALOG.palettes[item.palette] ?? [];
    const r = equipItem(config, item.id, palette.length ? pick(palette, shift + 3).id : undefined);
    if (r.ok) config = r.config;
  };
  equip('top', 11);
  equip('bottom', 13);
  equip('shoes', 15);
  if (h % 5 === 0) equip('hat', 17);
  if (h % 4 === 1) equip('glasses', 19);
  if (h % 7 === 2) equip('fullBody', 21);
  return config;
}
