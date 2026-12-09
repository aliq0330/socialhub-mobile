import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, CHEER, interaction, role, WAVE, zone } from './common.ts';

export const park: VenueDefinition = {
  id: 'park',
  version: '1.0.0',
  name: 'Park',
  description: 'Open-air hangout: a lawn, a pond and a pavilion.',
  category: 'outdoor',
  visual: { icon: 'leaf', accent: 0, tagline: 'Fresh air, good company', renderer: 'placeholder-2d', sceneAssetId: 'park' },
  capacity: { min: 2, default: 40, max: 100 },
  hostRole: 'organizer',
  defaultRole: 'visitor',
  roles: [
    role('organizer', 'Organizer', 'Hosts the gathering.', 70, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('visitor', 'Visitor', 'Out for a stroll.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('lawn', 'Lawn', 'field', { isDefault: true }),
    zone('pond', 'Pond', 'other', { capacity: 12 }),
    zone('pavilion', 'Pavilion', 'bench', { capacity: 20 }),
  ],
  interactions: [WAVE, CHEER, interaction('high-five', 'High five', 'hand-right-outline', { target: 'participant', cooldownMs: 3000 })],
  settings: [{ key: 'weather', label: 'Weather', type: 'choice', default: 'sunny', options: ['sunny', 'cloudy', 'sunset', 'night'] }],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'games'] },
};
