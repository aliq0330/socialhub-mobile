import { randomCreatorConfig } from './engine/config';
import type { AvatarCreatorConfig } from './engine/types';
import { itemsForSlot } from './engine/wardrobe';
import { CREATOR_FILES } from './runtime/generatedAssets';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const cache = new Map<string, AvatarCreatorConfig>();

/**
 * A FAKE but varied 3D avatar for a simulated demo player, derived from its id (same id, same look). Demo bots are not real
 * people and have no stored avatar; only demo mode uses this. Real players' avatars come from the backend.
 */
export function demoCreatorConfig(seed: string): AvatarCreatorConfig {
  let c = cache.get(seed);
  if (!c) {
    const h = hash(seed);
    const sex = h % 2 === 0 ? 'female' : 'male';
    const m = CREATOR_FILES[sex].manifest;
    c = randomCreatorConfig(sex, h, {
      hair: itemsForSlot(m, 'hair'),
      beard: itemsForSlot(m, 'beard'),
      top: itemsForSlot(m, 'top'),
      bottom: itemsForSlot(m, 'bottom'),
      shoes: itemsForSlot(m, 'shoes'),
    });
    cache.set(seed, c);
  }
  return c;
}
