import { fail, ok, type Result } from '../venue-core/result.ts';
import type {
  Participant,
  Permission,
  PhaseId,
  RoleDefinition,
  RoleId,
  RoomStatus,
  VenueDefinition,
} from '../venue-core/types.ts';

/** Permissions that a moderator can strip from someone by muting them. */
export const MUTABLE_PERMISSIONS: readonly Permission[] = ['chat.send', 'voice.speak', 'video.share'];

export function getRole(definition: VenueDefinition, roleId: RoleId): RoleDefinition | undefined {
  return definition.roles.find((role) => role.id === roleId);
}

export function roleHasPermission(role: RoleDefinition, permission: Permission): boolean {
  return role.permissions.includes(permission);
}

export function countRoles(participants: Iterable<Pick<Participant, 'roleId'>>): Record<RoleId, number> {
  const counts: Record<RoleId, number> = {};
  for (const p of participants) counts[p.roleId] = (counts[p.roleId] ?? 0) + 1;
  return counts;
}

/** Can `roleId` take one more holder, given the current counts? */
export function hasRoleCapacity(role: RoleDefinition, counts: Record<RoleId, number>): boolean {
  return role.maxCount === undefined || (counts[role.id] ?? 0) < role.maxCount;
}

/**
 * Rules for changing someone's role:
 * - the actor must hold `roles.assign`,
 * - the actor must outrank the target's CURRENT role (no acting on equals/superiors),
 * - the new role must not outrank the actor (no promoting above yourself),
 * - the host role cannot be assigned (use host transfer),
 * - the new role must have a free slot.
 */
export function checkRoleAssignment(args: {
  definition: VenueDefinition;
  actor: Participant;
  target: Participant;
  newRoleId: RoleId;
  counts: Record<RoleId, number>;
}): Result<RoleDefinition> {
  const { definition, actor, target, newRoleId, counts } = args;
  const actorRole = getRole(definition, actor.roleId);
  const targetRole = getRole(definition, target.roleId);
  const newRole = getRole(definition, newRoleId);
  if (!actorRole || !targetRole) return fail('invalid-role', 'Participant has an unknown role.');
  if (!newRole) return fail('invalid-role', `${definition.name} has no role "${newRoleId}".`);
  if (!roleHasPermission(actorRole, 'roles.assign')) {
    return fail('permission-denied', `${actorRole.label} cannot assign roles.`);
  }
  if (actor.userId === target.userId) return fail('invalid-target', 'You cannot change your own role.');
  if (actorRole.rank <= targetRole.rank) {
    return fail('permission-denied', `${actorRole.label} does not outrank ${targetRole.label}.`);
  }
  if (newRole.id === definition.hostRole) return fail('role-unavailable', 'The host role can only be transferred.');
  if (newRole.rank > actorRole.rank) return fail('permission-denied', `You cannot grant a role above your own.`);
  if (target.roleId !== newRole.id && !hasRoleCapacity(newRole, counts)) {
    return fail('role-full', `${newRole.label} is already at its limit.`);
  }
  return ok(newRole);
}

/** Next host when the host leaves: highest rank first, then who has been there longest. */
export function pickSuccessor(definition: VenueDefinition, candidates: readonly Participant[]): Participant | null {
  const rank = (p: Participant) => getRole(definition, p.roleId)?.rank ?? 0;
  const real = candidates.filter((p) => !p.simulated);
  const pool = real.length > 0 ? real : candidates;
  const sorted = [...pool].sort((a, b) => rank(b) - rank(a) || a.joinedAt - b.joinedAt);
  return sorted[0] ?? null;
}

/**
 * THE rule for "may this person do X right now?". Used by `VenueRoom` and by
 * UIs (on a snapshot), so a button is enabled exactly when the engine would
 * accept the action. Accounts for: membership, room status, role permissions,
 * mute, and phase-based restrictions.
 */
export function evaluatePermission(
  definition: VenueDefinition,
  state: { status: RoomStatus; phase: PhaseId | null },
  participant: Pick<Participant, 'roleId' | 'muted'> | undefined,
  permission: Permission,
): Result<true> {
  if (!participant) return fail('not-in-room', 'You are not in this room.');
  if (state.status === 'closed') return fail('room-closed', 'This room is closed.');
  const role = getRole(definition, participant.roleId);
  if (!role || !roleHasPermission(role, permission)) {
    return fail('permission-denied', `${role?.label ?? 'Your role'} cannot do that.`);
  }
  if (participant.muted && MUTABLE_PERMISSIONS.includes(permission)) return fail('muted', 'You have been muted.');
  const restricted = definition.phases?.phases.find((p) => p.id === state.phase)?.restrict?.[permission];
  if (restricted && !restricted.includes(participant.roleId)) {
    return fail('phase-restricted', `Only ${restricted.join(', ')} can do that during this phase.`);
  }
  return ok(true);
}
