import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, zone } from './common.ts';

export const restaurant: VenueDefinition = {
  id: 'restaurant',
  version: '1.0.0',
  name: 'Restaurant',
  description: 'Dine together: a dining hall, a bar and a private room.',
  category: 'dining',
  visual: { icon: 'restaurant', accent: 3, tagline: 'A table for everyone', renderer: 'placeholder-2d', sceneAssetId: 'restaurant' },
  capacity: { min: 2, default: 20, max: 40 },
  hostRole: 'host',
  defaultRole: 'guest',
  roles: [
    role('host', 'Maitre d\'', 'Seats and looks after guests.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign'], { maxCount: 1 }),
    role('waiter', 'Waiter', 'Serves tables.', 50, [...CHAT, 'voice.speak', 'emote'], { maxCount: 4 }),
    role('guest', 'Guest', 'Here to eat and chat.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('dining-hall', 'Dining hall', 'tables', { isDefault: true }),
    zone('bar', 'Bar', 'bar', { capacity: 8 }),
    zone('private-room', 'Private room', 'lounge', { capacity: 8 }),
  ],
  interactions: [WAVE, interaction('raise-glass', 'Raise glass', 'wine-outline', { target: 'participant', cooldownMs: 4000 })],
  settings: [{ key: 'cuisine', label: 'Cuisine', type: 'choice', default: 'italian', options: ['italian', 'japanese', 'mexican', 'fusion'] }],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
