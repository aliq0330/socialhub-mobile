import { createDefaultCreatorConfig } from './engine/config.ts';
import type { AvatarCreatorConfig } from './engine/types.ts';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const cache = new Map<string, AvatarCreatorConfig>();

/**
 * A FAKE avatar for a simulated demo player: the man or the woman, from its id (same id, same avatar). Demo bots are not real
 * people and have no stored avatar; only demo mode uses this. Real players' avatars come from the backend.
 */
export function demoCreatorConfig(seed: string): AvatarCreatorConfig {
  let c = cache.get(seed);
  if (!c) {
    c = createDefaultCreatorConfig(hash(seed) % 2 === 0 ? 'female' : 'male');
    cache.set(seed, c);
  }
  return c;
}
