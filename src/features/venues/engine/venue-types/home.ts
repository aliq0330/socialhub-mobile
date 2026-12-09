import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const home: VenueDefinition = {
  id: 'home',
  version: '1.0.0',
  name: 'Home',
  description: 'Your own living space: a lounge, a kitchen and a balcony.',
  category: 'social',
  visual: { icon: 'home', accent: 4, tagline: 'Invite people over', renderer: 'placeholder-2d', sceneAssetId: 'home' },
  capacity: { min: 2, default: 8, max: 15 },
  hostRole: 'owner',
  defaultRole: 'guest',
  roles: [
    role('owner', 'Owner', 'Lives here.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('guest', 'Guest', 'Invited over.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('living-room', 'Living room', 'lounge', { isDefault: true }),
    zone('kitchen', 'Kitchen', 'tables', { capacity: 6 }),
    zone('balcony', 'Balcony', 'other', { capacity: 4 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
