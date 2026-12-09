/**
 * Client mirror of the server's role matrix (`chat_role_permissions`, migration 20260601000000).
 * It only decides which buttons to show. The server re-checks every action; a unit test keeps this
 * table identical to the SQL, so the two cannot drift apart silently.
 */
export type PermissionScope = 'group' | 'community';
export type Role = 'owner' | 'admin' | 'moderator' | 'member';

export const ROLE_RANK: Record<Role, number> = { owner: 4, admin: 3, moderator: 2, member: 1 };

export const ROLE_PERMISSIONS: Record<PermissionScope, Record<Role, readonly string[]>> = {
  group: {
    owner: ['edit_info', 'add_members', 'remove_members', 'assign_roles', 'transfer_ownership', 'delete_group', 'manage_invites', 'moderate_messages', 'mute_members', 'pin_messages'],
    admin: ['edit_info', 'add_members', 'remove_members', 'manage_invites', 'moderate_messages', 'mute_members', 'pin_messages'],
    moderator: ['moderate_messages', 'mute_members', 'pin_messages'],
    member: [],
  },
  community: {
    owner: ['manage_settings', 'delete_community', 'transfer_ownership', 'assign_roles', 'manage_members', 'manage_channels', 'manage_invites', 'review_requests', 'moderate_messages', 'mute_members', 'view_reports', 'post_announcements', 'pin_messages'],
    admin: ['manage_settings', 'manage_members', 'manage_channels', 'manage_invites', 'review_requests', 'moderate_messages', 'mute_members', 'view_reports', 'post_announcements', 'pin_messages'],
    moderator: ['manage_members', 'review_requests', 'moderate_messages', 'mute_members', 'view_reports', 'post_announcements', 'pin_messages'],
    member: [],
  },
};

export function can(scope: PermissionScope, role: Role | null | undefined, permission: string): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[scope][role].includes(permission);
}

/** Acting on someone else needs a strictly higher rank (the server enforces the same rule). */
export function outranks(actor: Role | null | undefined, target: Role | null | undefined): boolean {
  if (!actor || !target) return false;
  return ROLE_RANK[actor] > ROLE_RANK[target];
}

/** Roles `actor` may hand out: below their own rank, and only the owner may create admins. */
export function assignableRoles(scope: PermissionScope, actor: Role | null | undefined): Array<Exclude<Role, 'owner'>> {
  if (!can(scope, actor, 'assign_roles')) return [];
  return (['admin', 'moderator', 'member'] as const).filter((r) => outranks(actor, r));
}

export function isModerationRole(role: Role | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'moderator';
}
