import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, CHEER, interaction, role, WAVE, zone } from './common.ts';

export const stadium: VenueDefinition = {
  id: 'stadium',
  version: '1.0.0',
  name: 'Stadium',
  description: 'Match-day atmosphere with stands, a VIP box and a commentator.',
  category: 'sports',
  visual: { icon: 'football', accent: 4, tagline: 'Roar with the crowd', renderer: 'placeholder-2d', sceneAssetId: 'stadium' },
  capacity: { min: 20, default: 300, max: 500 },
  hostRole: 'announcer',
  defaultRole: 'fan',
  roles: [
    role('announcer', 'Announcer', 'Commentates and runs the match room.', 90, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'phase.control'], { maxCount: 1 }),
    role('steward', 'Steward', 'Keeps the stands orderly.', 60, [...CHAT, 'emote', 'room.moderate'], { maxCount: 6 }),
    role('vip', 'VIP', 'Box seats.', 30, [...CHAT, 'emote'], { maxCount: 20 }),
    role('fan', 'Fan', 'Supports the team.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('pitch-side', 'Pitch side', 'field', { capacity: 10, allowedRoles: ['announcer', 'steward'], isDefault: true }),
    zone('vip-box', 'VIP box', 'vip', { capacity: 20, allowedRoles: ['announcer', 'steward', 'vip'] }),
    zone('stands', 'Stands', 'seating', { isDefault: true }),
  ],
  interactions: [CHEER, WAVE, interaction('chant', 'Chant', 'megaphone-outline', { zones: ['stands'], cooldownMs: 5000 })],
  phases: {
    initial: 'pre-match',
    phases: [
      { id: 'pre-match', label: 'Pre-match', next: ['first-half'] },
      { id: 'first-half', label: 'First half', next: ['half-time'] },
      { id: 'half-time', label: 'Half-time', next: ['second-half'] },
      { id: 'second-half', label: 'Second half', next: ['full-time'] },
      { id: 'full-time', label: 'Full-time', next: [] },
    ],
  },
  settings: [
    { key: 'homeTeam', label: 'Home team', type: 'text', default: 'Home', maxLength: 30 },
    { key: 'awayTeam', label: 'Away team', type: 'text', default: 'Away', maxLength: 30 },
  ],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'games'] },
};
