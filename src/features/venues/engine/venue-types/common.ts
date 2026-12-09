import type {
  InteractionDefinition,
  Permission,
  RoleDefinition,
  ZoneDefinition,
} from '../venue-core/types.ts';

/** Small builders so venue manifests stay readable. They return plain data. */

export const CHAT: Permission[] = ['chat.read', 'chat.send'];
export const STAFF: Permission[] = ['room.moderate', 'roles.assign', 'phase.control'];

export function role(
  id: string,
  label: string,
  description: string,
  rank: number,
  permissions: Permission[],
  options: { maxCount?: number; selectable?: boolean } = {},
): RoleDefinition {
  return {
    id,
    label,
    description,
    rank,
    permissions,
    selectable: options.selectable ?? false,
    ...(options.maxCount !== undefined ? { maxCount: options.maxCount } : {}),
  };
}

export function zone(
  id: string,
  label: string,
  kind: ZoneDefinition['kind'],
  options: { capacity?: number; allowedRoles?: string[]; isDefault?: boolean } = {},
): ZoneDefinition {
  return { id, label, kind, ...options };
}

export function interaction(
  id: string,
  label: string,
  icon: string,
  options: {
    permission?: Permission;
    target?: 'none' | 'participant';
    cooldownMs?: number;
    zones?: string[];
  } = {},
): InteractionDefinition {
  return {
    id,
    label,
    icon,
    permission: options.permission ?? 'emote',
    target: options.target ?? 'none',
    cooldownMs: options.cooldownMs ?? 2000,
    ...(options.zones ? { zones: options.zones } : {}),
  };
}

export const WAVE = interaction('wave', 'Wave', 'hand-left-outline');
export const CHEER = interaction('cheer', 'Cheer', 'happy-outline', { cooldownMs: 3000 });
