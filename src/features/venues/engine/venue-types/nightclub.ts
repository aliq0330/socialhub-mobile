import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, zone } from './common.ts';

export const nightclub: VenueDefinition = {
  id: 'nightclub',
  version: '1.0.0',
  name: 'Nightclub',
  description: 'Dance floor, DJ booth, bar and a VIP lounge, with bouncers keeping it friendly.',
  category: 'entertainment',
  featured: true,
  visual: { icon: 'wine', accent: 0, tagline: 'The night is young', renderer: 'placeholder-2d', sceneAssetId: 'nightclub' },
  capacity: { min: 10, default: 80, max: 150 },
  hostRole: 'owner',
  defaultRole: 'guest',
  roles: [
    role('owner', 'Owner', 'Runs the club.', 100, [...CHAT, 'voice.speak', 'emote', 'stage.perform', 'media.control', 'room.moderate', 'roles.assign', 'phase.control'], { maxCount: 1 }),
    role('dj', 'DJ', 'Plays the music.', 70, [...CHAT, 'voice.speak', 'emote', 'stage.perform', 'media.control'], { maxCount: 2 }),
    role('bouncer', 'Bouncer', 'Keeps the place safe.', 60, [...CHAT, 'emote', 'room.moderate'], { maxCount: 3 }),
    role('vip', 'VIP', 'Lounge access.', 30, [...CHAT, 'emote'], { maxCount: 20 }),
    role('guest', 'Guest', 'Out for the night.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('dj-booth', 'DJ booth', 'stage', { capacity: 2, allowedRoles: ['owner', 'dj'], isDefault: true }),
    zone('dance-floor', 'Dance floor', 'floor', { isDefault: true }),
    zone('vip-lounge', 'VIP lounge', 'lounge', { capacity: 20, allowedRoles: ['owner', 'dj', 'bouncer', 'vip'] }),
    zone('bar', 'Bar', 'bar', { capacity: 12 }),
  ],
  interactions: [
    interaction('dance', 'Dance', 'musical-note-outline', { zones: ['dance-floor', 'vip-lounge'], cooldownMs: 1500 }),
    interaction('toast', 'Toast', 'beer-outline', { target: 'participant', zones: ['bar', 'vip-lounge'], cooldownMs: 4000 }),
    WAVE,
  ],
  settings: [
    { key: 'musicStyle', label: 'Music style', type: 'choice', default: 'house', options: ['house', 'techno', 'hip-hop', 'latin', 'retro'] },
    { key: 'dressCode', label: 'Dress code', type: 'text', default: 'Come as you are', maxLength: 60 },
  ],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'moderation'] },
};
