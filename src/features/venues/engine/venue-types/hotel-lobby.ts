import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const hotelLobby: VenueDefinition = {
  id: 'hotel-lobby',
  version: '1.0.0',
  name: 'Hotel',
  description: 'A lobby, a lounge and a rooftop terrace.',
  category: 'social',
  visual: { icon: 'bed', accent: 0, tagline: 'Check in with friends', renderer: 'placeholder-2d', sceneAssetId: 'hotel-lobby' },
  capacity: { min: 2, default: 20, max: 50 },
  hostRole: 'concierge',
  defaultRole: 'guest',
  roles: [
    role('concierge', 'Concierge', 'Looks after the hotel.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('guest', 'Guest', 'Staying a while.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('lobby', 'Lobby', 'floor', { isDefault: true }),
    zone('lounge', 'Lounge', 'lounge', { capacity: 16 }),
    zone('rooftop', 'Rooftop', 'other', { capacity: 14 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
