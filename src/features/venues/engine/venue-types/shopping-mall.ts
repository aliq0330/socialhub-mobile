import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const shoppingMall: VenueDefinition = {
  id: 'shopping-mall',
  version: '1.0.0',
  name: 'Shopping mall',
  description: 'A bright atrium with shops, a food court and benches.',
  category: 'social',
  visual: { icon: 'cart', accent: 1, tagline: 'Wander, window-shop, meet up', renderer: 'placeholder-2d', sceneAssetId: 'shopping-mall' },
  capacity: { min: 2, default: 30, max: 100 },
  hostRole: 'host',
  defaultRole: 'shopper',
  roles: [
    role('host', 'Host', 'Runs the meetup.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('shopper', 'Shopper', 'Just browsing.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('atrium', 'Atrium', 'floor', { isDefault: true }),
    zone('food-court', 'Food court', 'tables', { capacity: 30 }),
    zone('benches', 'Benches', 'bench', { capacity: 12 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
