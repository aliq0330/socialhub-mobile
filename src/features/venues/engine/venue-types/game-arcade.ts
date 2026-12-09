import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const gameArcade: VenueDefinition = {
  id: 'game-arcade',
  version: '1.0.0',
  name: 'Game arcade',
  description: 'Cabinets, a prize counter and a tournament floor.',
  category: 'entertainment',
  visual: { icon: 'game-controller', accent: 2, tagline: 'Insert coin, find a rival', renderer: 'placeholder-2d', sceneAssetId: 'game-arcade' },
  capacity: { min: 2, default: 20, max: 50 },
  hostRole: 'organizer',
  defaultRole: 'player',
  roles: [
    role('organizer', 'Organizer', 'Runs the arcade night.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('player', 'Player', 'Here to play.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('cabinets', 'Cabinets', 'floor', { isDefault: true }),
    zone('tournament', 'Tournament floor', 'stage', { capacity: 16 }),
    zone('lounge', 'Lounge', 'lounge', { capacity: 10 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
