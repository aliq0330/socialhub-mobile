import type {
  InteractionDefinition,
  RoleDefinition,
  SettingDefinition,
  VenueDefinition,
  VenueFeatures,
  ZoneDefinition,
} from '../venue-core/types.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export interface CustomVenueInput {
  id: string;
  name: string;
  description: string;
  icon?: string;
  accent?: number;
  tagline?: string;
  capacity?: Partial<VenueDefinition['capacity']>;
  roles?: readonly RoleDefinition[];
  hostRole?: string;
  defaultRole?: string;
  zones?: readonly ZoneDefinition[];
  interactions?: readonly InteractionDefinition[];
  settings?: readonly SettingDefinition[];
  features?: Partial<VenueFeatures>;
  modules?: VenueDefinition['modules'];
  sceneAssetId?: string;
}

const DEFAULT_ROLES: readonly RoleDefinition[] = [
  {
    id: 'host',
    label: 'Host',
    description: 'Runs the room.',
    rank: 100,
    maxCount: 1,
    selectable: false,
    permissions: ['chat.read', 'chat.send', 'voice.speak', 'emote', 'room.moderate', 'roles.assign', 'room.configure'],
  },
  {
    id: 'guest',
    label: 'Guest',
    description: 'Anyone who joins.',
    rank: 10,
    selectable: true,
    permissions: ['chat.read', 'chat.send', 'emote'],
  },
];

/**
 * Builds a valid `custom` venue from a small description, filling in sensible
 * defaults (host + guest roles, one open area, a wave). This is how "future
 * custom venues" are added without writing engine code.
 */
export function createCustomVenue(input: CustomVenueInput): VenueDefinition {
  return {
    id: input.id,
    version: '1.0.0',
    name: input.name,
    description: input.description,
    category: 'custom',
    visual: {
      icon: input.icon ?? 'cube-outline',
      accent: input.accent ?? 0,
      tagline: input.tagline ?? input.description,
      renderer: 'placeholder-2d',
      ...(input.sceneAssetId ? { sceneAssetId: input.sceneAssetId } : {}),
    },
    capacity: { min: 2, default: 20, max: 100, ...input.capacity },
    hostRole: input.hostRole ?? 'host',
    defaultRole: input.defaultRole ?? 'guest',
    roles: input.roles ?? DEFAULT_ROLES,
    zones: input.zones ?? [{ id: 'main', label: translate('venues.createCustomVenue.mainArea'), kind: 'other', isDefault: true }],
    interactions:
      input.interactions ?? [{ id: 'wave', label: translate('common.shared.wave'), icon: 'hand-left-outline', permission: 'emote', target: 'none', cooldownMs: 2000 }],
    settings: input.settings ?? [],
    features: { textChat: true, voice: 'optional', video: 'none', ...input.features },
    ...(input.modules ? { modules: input.modules } : {}),
  };
}
