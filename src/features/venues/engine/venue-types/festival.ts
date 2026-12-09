import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const festival: VenueDefinition = {
  id: 'festival',
  version: '1.0.0',
  name: 'Festival grounds',
  description: 'Main stage, food trucks and a chill-out lawn.',
  category: 'entertainment',
  visual: { icon: 'musical-notes', accent: 1, tagline: 'Three stages, one crowd', renderer: 'placeholder-2d', sceneAssetId: 'festival' },
  capacity: { min: 2, default: 50, max: 100 },
  hostRole: 'organizer',
  defaultRole: 'attendee',
  roles: [
    role('organizer', 'Organizer', 'Runs the festival.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('attendee', 'Attendee', 'In the crowd.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('main-stage', 'Main stage', 'stage', { capacity: 8 }),
    zone('crowd', 'Crowd', 'floor', { isDefault: true }),
    zone('food-trucks', 'Food trucks', 'tables', { capacity: 25 }),
    zone('chill-lawn', 'Chill-out lawn', 'field', { capacity: 30 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
