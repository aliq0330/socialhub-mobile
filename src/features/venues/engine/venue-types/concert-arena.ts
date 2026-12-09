import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, CHEER, interaction, role, WAVE, zone } from './common.ts';

/** Stage, DJ role, audience, VIP area and dancing interactions. */
export const concertArena: VenueDefinition = {
  id: 'concert-arena',
  version: '1.0.0',
  name: 'Concert Arena',
  description: 'A big live-music venue with a stage, DJs, a VIP area and a dance floor.',
  category: 'entertainment',
  featured: true,
  visual: { icon: 'musical-notes', accent: 0, tagline: 'Feel the bass with thousands', renderer: 'placeholder-2d', sceneAssetId: 'concert-arena' },
  capacity: { min: 10, default: 200, max: 500 },
  hostRole: 'organizer',
  defaultRole: 'audience',
  roles: [
    role('organizer', 'Organizer', 'Runs the show.', 100, [...CHAT, 'voice.speak', 'emote', 'stage.perform', 'media.control', 'room.moderate', 'roles.assign', 'phase.control'], { maxCount: 1 }),
    role('dj', 'DJ', 'Performs on stage.', 70, [...CHAT, 'voice.speak', 'emote', 'stage.perform', 'media.control'], { maxCount: 2 }),
    role('vip', 'VIP', 'Access to the VIP area.', 30, [...CHAT, 'emote'], { maxCount: 25 }),
    role('audience', 'Audience', 'Enjoys the show.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('stage', 'Stage', 'stage', { capacity: 4, allowedRoles: ['organizer', 'dj'], isDefault: true }),
    zone('vip-area', 'VIP area', 'vip', { capacity: 25, allowedRoles: ['organizer', 'dj', 'vip'] }),
    zone('dance-floor', 'Dance floor', 'floor', { isDefault: true }),
  ],
  interactions: [
    interaction('dance', 'Dance', 'musical-note-outline', { zones: ['dance-floor', 'vip-area'], cooldownMs: 1500 }),
    CHEER,
    WAVE,
    interaction('drop-beat', 'Drop the beat', 'flash-outline', { permission: 'stage.perform', zones: ['stage'], cooldownMs: 8000 }),
  ],
  phases: {
    initial: 'doors-open',
    phases: [
      { id: 'doors-open', label: 'Doors open', next: ['live'] },
      { id: 'live', label: 'Live', next: ['intermission', 'ended'], requires: [{ role: 'dj', min: 1 }], restrict: { 'voice.speak': ['organizer', 'dj'] } },
      { id: 'intermission', label: 'Intermission', next: ['live', 'ended'] },
      { id: 'ended', label: 'Show ended', next: [] },
    ],
  },
  settings: [
    { key: 'genre', label: 'Genre', type: 'choice', default: 'electronic', options: ['electronic', 'rock', 'pop', 'jazz', 'classical'] },
    { key: 'vipAreaOpen', label: 'VIP area open', type: 'boolean', default: true },
  ],
  features: { textChat: true, voice: 'optional', video: 'none' },
  modules: { optional: ['avatar', 'voice', 'rewards'] },
};
