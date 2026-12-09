import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, CHEER, zone } from './common.ts';

export const beach: VenueDefinition = {
  id: 'beach',
  version: '1.0.0',
  name: 'Beach',
  description: 'Sand, a shoreline and a beach bar.',
  category: 'outdoor',
  visual: { icon: 'sunny', accent: 3, tagline: 'Toes in the sand', renderer: 'placeholder-2d', sceneAssetId: 'beach' },
  capacity: { min: 2, default: 30, max: 80 },
  hostRole: 'organizer',
  defaultRole: 'visitor',
  roles: [
    role('organizer', 'Organizer', 'Hosts the beach day.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('visitor', 'Visitor', 'Soaking up the sun.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('sand', 'Sand', 'field', { isDefault: true }),
    zone('shore', 'Shoreline', 'other', { capacity: 20 }),
    zone('beach-bar', 'Beach bar', 'bar', { capacity: 10 }),
  ],
  interactions: [WAVE, CHEER],
  settings: [],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
