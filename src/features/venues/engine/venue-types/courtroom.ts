import type { VenueDefinition } from '../venue-core/types.ts';
import { CHAT, interaction, role, zone } from './common.ts';

/** Judge, lawyers, participants and audience, with phase-based speaking rules. */
export const courtroom: VenueDefinition = {
  id: 'courtroom',
  version: '1.0.0',
  name: 'Courtroom',
  description: 'A mock-trial courtroom with a judge, lawyers, participants and a public gallery.',
  category: 'civic',
  featured: true,
  visual: { icon: 'hammer', accent: 3, tagline: 'Order in the court', renderer: 'placeholder-2d', sceneAssetId: 'courtroom' },
  capacity: { min: 6, default: 40, max: 80 },
  hostRole: 'judge',
  defaultRole: 'audience',
  roles: [
    role('judge', 'Judge', 'Presides over the session.', 100, [...CHAT, 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'phase.control', 'court.preside'], { maxCount: 1 }),
    role('lawyer', 'Lawyer', 'Argues for a side.', 60, [...CHAT, 'voice.speak', 'emote', 'court.object'], { maxCount: 4 }),
    role('participant', 'Participant', 'Defendant, plaintiff or witness.', 40, [...CHAT, 'voice.speak', 'emote'], { maxCount: 8 }),
    role('audience', 'Audience', 'Watches from the gallery.', 10, [...CHAT, 'emote'], { selectable: true }),
  ],
  zones: [
    zone('bench', 'Judge\'s bench', 'stage', { capacity: 1, allowedRoles: ['judge'], isDefault: true }),
    zone('counsel-tables', 'Counsel tables', 'tables', { capacity: 4, allowedRoles: ['lawyer'], isDefault: true }),
    zone('participant-area', 'Participant area', 'bench', { capacity: 8, allowedRoles: ['participant'], isDefault: true }),
    zone('gallery', 'Public gallery', 'seating', { isDefault: true }),
  ],
  interactions: [
    interaction('raise-hand', 'Raise hand', 'hand-right-outline', { cooldownMs: 10_000 }),
    interaction('objection', 'Objection!', 'alert-circle-outline', { permission: 'court.object', cooldownMs: 15_000 }),
    interaction('gavel', 'Gavel', 'hammer-outline', { permission: 'court.preside', cooldownMs: 3000 }),
  ],
  phases: {
    initial: 'pre-session',
    phases: [
      { id: 'pre-session', label: 'Before the session', next: ['in-session'] },
      { id: 'in-session', label: 'In session', next: ['recess', 'verdict'], restrict: { 'voice.speak': ['judge', 'lawyer', 'participant'], 'chat.send': ['judge', 'lawyer', 'participant'] } },
      { id: 'recess', label: 'Recess', next: ['in-session', 'adjourned'] },
      { id: 'verdict', label: 'Verdict', next: ['adjourned'], restrict: { 'voice.speak': ['judge'] } },
      { id: 'adjourned', label: 'Adjourned', next: [] },
    ],
  },
  settings: [
    { key: 'caseTitle', label: 'Case title', type: 'text', default: 'Case no. 1', maxLength: 80 },
    { key: 'publicGallery', label: 'Open public gallery', type: 'boolean', default: true },
  ],
  features: { textChat: true, voice: 'optional', video: 'optional' },
  modules: { optional: ['avatar', 'voice', 'video', 'moderation'] },
};
