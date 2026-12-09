import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, WAVE, zone } from './common.ts';

/** Registrar, two partners, witnesses and guests, with a ceremony state machine. */
export const weddingRegistryOffice: VenueDefinition = {
  id: 'wedding-registry-office',
  version: '1.0.0',
  name: 'Wedding Registry Office',
  description: 'A ceremony space with a registrar, a couple, witnesses and guests.',
  category: 'ceremony',
  featured: true,
  visual: { icon: 'heart', accent: 2, tagline: 'Say "I do" with everyone watching', renderer: 'placeholder-2d', sceneAssetId: 'wedding-registry-office' },
  capacity: { min: 4, default: 30, max: 60 },
  hostRole: 'registrar',
  defaultRole: 'guest',
  roles: [
    role('registrar', 'Marriage registrar', 'Officiates the ceremony and runs the room.', 90, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'phase.control', 'ceremony.officiate'], { maxCount: 1 }),
    role('partner', 'Partner', 'One of the two people getting married.', 50, [...CHAT, 'voice.speak', 'emote', 'ceremony.participate'], { maxCount: 2 }),
    role('witness', 'Witness', 'Signs the registry.', 40, [...CHAT, 'voice.speak', 'emote'], { maxCount: 2 }),
    role('guest', 'Guest', 'Watches and celebrates.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('ceremony-table', 'Ceremony table', 'stage', { capacity: 5, allowedRoles: ['registrar', 'partner', 'witness'], isDefault: true }),
    zone('guest-seating', 'Guest seating', 'seating', { isDefault: true }),
  ],
  interactions: [
    WAVE,
    interaction('applaud', 'Applaud', 'thumbs-up-outline', { cooldownMs: 2500 }),
    interaction('throw-confetti', 'Confetti', 'sparkles-outline', { cooldownMs: 6000 }),
    interaction('exchange-rings', 'Exchange rings', 'ellipse-outline', { permission: 'ceremony.participate', zones: ['ceremony-table'], cooldownMs: 5000 }),
    interaction('pronounce', 'Pronounce', 'megaphone-outline', { permission: 'ceremony.officiate', zones: ['ceremony-table'], cooldownMs: 5000 }),
  ],
  phases: {
    initial: 'waiting',
    phases: [
      { id: 'waiting', label: 'Waiting for guests', next: ['ceremony'] },
      { id: 'ceremony', label: 'Ceremony', next: ['vows'], requires: [{ role: 'registrar', min: 1 }, { role: 'partner', min: 2 }], restrict: { 'voice.speak': ['registrar', 'partner', 'witness'] } },
      { id: 'vows', label: 'Vows', next: ['signing'], restrict: { 'voice.speak': ['registrar', 'partner'] } },
      { id: 'signing', label: 'Signing the registry', next: ['celebration'], requires: [{ role: 'witness', min: 1 }] },
      { id: 'celebration', label: 'Celebration', next: ['ended'] },
      { id: 'ended', label: 'Ended', next: [] },
    ],
  },
  settings: [
    { key: 'ceremonyStyle', label: 'Ceremony style', type: 'choice', default: 'civil', options: ['civil', 'traditional', 'modern'] },
    { key: 'coupleNames', label: 'Couple names', type: 'text', default: '', maxLength: 80 },
  ],
  features: { textChat: true, voice: 'optional', video: 'optional' },
  modules: { optional: ['avatar', 'voice', 'video', 'friends'] },
};
