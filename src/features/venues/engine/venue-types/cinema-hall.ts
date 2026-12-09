import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, zone } from './common.ts';

/** Seats, a screen with a movie-session state machine, and group chat. */
export const cinemaHall: VenueDefinition = {
  id: 'cinema-hall',
  version: '1.0.0',
  name: 'Cinema Hall',
  description: 'Watch together: seats, a screen, a projection booth and a group chat.',
  category: 'entertainment',
  featured: true,
  visual: { icon: 'film', accent: 1, tagline: 'Movie night, together', renderer: 'placeholder-2d', sceneAssetId: 'cinema-hall' },
  capacity: { min: 4, default: 60, max: 120 },
  hostRole: 'operator',
  defaultRole: 'viewer',
  roles: [
    role('operator', 'Projectionist', 'Controls the screening.', 90, [...CHAT, 'emote', 'media.control', 'room.moderate', 'roles.assign', 'phase.control'], { maxCount: 1 }),
    role('viewer', 'Viewer', 'Takes a seat and watches.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('booth', 'Projection booth', 'other', { capacity: 1, allowedRoles: ['operator'], isDefault: true }),
    zone('front-row', 'Front row', 'seating', { capacity: 12 }),
    zone('seats', 'Seats', 'seating', { capacity: 100, isDefault: true }),
  ],
  interactions: [
    interaction('laugh', 'Laugh', 'happy-outline', { cooldownMs: 3000 }),
    interaction('clap', 'Clap', 'thumbs-up-outline', { cooldownMs: 3000 }),
    interaction('pass-popcorn', 'Pass popcorn', 'fast-food-outline', { target: 'participant', cooldownMs: 5000 }),
  ],
  phases: {
    initial: 'lobby',
    phases: [
      { id: 'lobby', label: 'Lobby', next: ['previews', 'playing'] },
      { id: 'previews', label: 'Previews', next: ['playing'], permission: 'media.control' },
      { id: 'playing', label: 'Now playing', next: ['paused', 'intermission', 'ended'], permission: 'media.control' },
      { id: 'paused', label: 'Paused', next: ['playing', 'ended'], permission: 'media.control' },
      { id: 'intermission', label: 'Intermission', next: ['playing', 'ended'], permission: 'media.control' },
      { id: 'ended', label: 'Credits', next: [], permission: 'media.control' },
    ],
  },
  settings: [
    { key: 'movieTitle', label: 'Movie title', type: 'text', default: 'Untitled screening', maxLength: 80 },
    { key: 'allowChatDuringMovie', label: 'Allow chat during the movie', type: 'boolean', default: true },
  ],
  features: { textChat: true, voice: 'none', video: 'required' },
  modules: { optional: ['avatar', 'video', 'friends'] },
};
