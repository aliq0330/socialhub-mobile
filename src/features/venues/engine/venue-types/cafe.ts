import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, zone } from './common.ts';

export const cafe: VenueDefinition = {
  id: 'cafe',
  version: '1.0.0',
  name: 'Cafe',
  description: 'A cosy place for small talk: counter, tables and a terrace.',
  category: 'social',
  featured: true,
  visual: { icon: 'cafe', accent: 4, tagline: 'Grab a seat, stay a while', renderer: 'placeholder-2d', sceneAssetId: 'cafe' },
  capacity: { min: 2, default: 12, max: 24 },
  hostRole: 'owner',
  defaultRole: 'regular',
  roles: [
    role('owner', 'Owner', 'Looks after the cafe.', 80, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'], { maxCount: 1 }),
    role('regular', 'Regular', 'Here for a chat.', 10, [...CHAT, 'voice.speak', 'emote'], { selectable: true }),
  ],
  zones: [
    zone('counter', 'Counter', 'bar', { capacity: 6 }),
    zone('tables', 'Tables', 'tables', { capacity: 16, isDefault: true }),
    zone('terrace', 'Terrace', 'other', { capacity: 8 }),
  ],
  interactions: [WAVE, interaction('cheers', 'Cheers', 'cafe-outline', { target: 'participant', cooldownMs: 4000 })],
  settings: [
    { key: 'ambience', label: 'Ambience', type: 'choice', default: 'lofi', options: ['quiet', 'lofi', 'jazz', 'lively'] },
    { key: 'topic', label: 'Table topic', type: 'text', default: '', maxLength: 60 },
  ],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'friends'] },
};
