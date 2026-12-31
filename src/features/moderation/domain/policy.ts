/**
 * The client's mirror of the Phase 9 rules (migration 20261219000000_trust_safety_phase9.sql). The server decides every one of them again:
 * the mirror only hides buttons that would be refused, it never grants anything. `__tests__/policy.test.ts` compares the lists with the migration.
 * Pure TS (relative `.ts` imports) so `node --test` can load it.
 */
import type { ReportStatus, ReportTargetKind, RestrictionKind, SecuritySeverity, SecurityStatus, StaffRole } from '../types/index.ts';

export const REPORT_TARGET_KINDS: readonly ReportTargetKind[] = [
  'user', 'profile', 'message', 'conversation', 'community', 'community_member', 'room', 'room_participant', 'event', 'game_room', 'economy', 'post', 'comment',
];

export const REPORT_STATUSES: readonly ReportStatus[] = ['pending', 'under_review', 'escalated', 'action_taken', 'dismissed', 'closed'];
export const OPEN_REPORT_STATUSES: readonly ReportStatus[] = ['pending', 'under_review', 'escalated'];

export const RESTRICTION_KINDS: readonly RestrictionKind[] = ['suspended', 'chat', 'social', 'community', 'room', 'events', 'games', 'economy', 'report'];

export const SECURITY_KINDS = [
  'unauthorized_access', 'role_change', 'report_abuse', 'mass_reporting', 'spam_suspected', 'suspicious_reward', 'suspicious_wallet',
  'suspicious_session', 'restricted_attempt', 'account_takeover_suspected', 'abnormal_api_usage', 'game_cheating',
] as const;
export type SecurityKind = (typeof SECURITY_KINDS)[number];

export const SECURITY_SEVERITIES: readonly SecuritySeverity[] = ['low', 'medium', 'high', 'critical'];
export const SECURITY_STATUSES: readonly SecurityStatus[] = ['open', 'investigating', 'resolved', 'dismissed'];

/** The seeded reason taxonomy (the server's `report_reasons` table is the authority and can grow; unknown ids get a generic label). */
export const REPORT_REASON_IDS = [
  'spam', 'harassment', 'hate', 'violence', 'sexual', 'self_harm', 'impersonation', 'scam', 'cheating', 'economy_abuse', 'inappropriate_content', 'underage', 'other',
] as const;
export type KnownReasonId = (typeof REPORT_REASON_IDS)[number];

export function isKnownReason(id: string): id is KnownReasonId {
  return (REPORT_REASON_IDS as readonly string[]).includes(id);
}

/** Same values as the `mod_max_minutes` limit and the `minutes between 5 and 5256000` check. */
export const MODERATOR_MAX_MINUTES = 10080;
export const MIN_RESTRICTION_MINUTES = 5;
export const MAX_RESTRICTION_MINUTES = 5256000;

/** Durations offered in the restrict sheet; `null` = permanent. */
export const RESTRICTION_DURATIONS: readonly (number | null)[] = [60, 1440, 4320, 10080, 43200, null];

export const REPORT_DESCRIPTION_MAX = 1000;
export const APPEAL_MIN = 10;
export const APPEAL_MAX = 2000;
export const REASON_MIN = 3;
export const REASON_MAX = 500;
export const ADJUST_REASON_MIN = 10;
export const ADJUST_REASON_MAX = 200;

export function staffRank(role: StaffRole | null | undefined): number {
  return role === 'admin' ? 3 : role === 'moderator' ? 2 : role === 'support' ? 1 : 0;
}

export function isOpenReport(status: ReportStatus): boolean {
  return OPEN_REPORT_STATUSES.includes(status);
}

/** Mirror of `_report_transition_ok(old, new, role)`. */
export function canTransition(from: ReportStatus, to: ReportStatus, role: StaffRole): boolean {
  if (from === to) return false;
  if (from === 'pending' || from === 'under_review') return to === 'under_review' || to === 'escalated' || to === 'action_taken' || to === 'dismissed';
  if (from === 'escalated') return role === 'admin' && (to === 'under_review' || to === 'action_taken' || to === 'dismissed');
  if (from === 'action_taken' || from === 'dismissed') return to === 'closed' || (role === 'admin' && to === 'under_review');
  if (from === 'closed') return role === 'admin' && to === 'under_review';
  return false;
}

/** The status buttons a staff member sees on a report (pending is never a target). */
export function nextStatuses(from: ReportStatus, role: StaffRole): ReportStatus[] {
  return REPORT_STATUSES.filter((to) => to !== 'pending' && canTransition(from, to, role));
}

export function needsResolution(to: ReportStatus): boolean {
  return to === 'action_taken' || to === 'dismissed';
}

/** Mirror of the rank and limit checks of `admin_restrict_user` (the target's role and the caller's own role). */
export function canRestrict(actor: StaffRole, target: StaffRole | null, kind: RestrictionKind, minutes: number | null): boolean {
  if (staffRank(target) >= staffRank(actor)) return false;
  if (minutes !== null && (minutes < MIN_RESTRICTION_MINUTES || minutes > MAX_RESTRICTION_MINUTES)) return false;
  if (actor !== 'admin' && (minutes === null || minutes > MODERATOR_MAX_MINUTES || kind === 'economy')) return false;
  return true;
}

/** Restriction kinds a role may hand out. */
export function restrictableKinds(actor: StaffRole): RestrictionKind[] {
  return RESTRICTION_KINDS.filter((k) => actor === 'admin' || k !== 'economy');
}

export function durationsFor(actor: StaffRole): (number | null)[] {
  return RESTRICTION_DURATIONS.filter((m) => actor === 'admin' || (m !== null && m <= MODERATOR_MAX_MINUTES));
}

/** A restriction is in force now (the server sends `active` too; this is for time passing while a screen is open). */
export function isActiveNow(r: { revokedAt: string | null; startsAt: string; endsAt: string | null }, now: number = Date.now()): boolean {
  if (r.revokedAt) return false;
  if (Date.parse(r.startsAt) > now) return false;
  return r.endsAt === null || Date.parse(r.endsAt) > now;
}

/** An appeal can be filed while the restriction is in force and no appeal is pending (the server also caps rejected appeals). */
export function canAppeal(r: { active: boolean; appeal: { status: string } | null }): boolean {
  return r.active && r.appeal?.status !== 'pending';
}

/** Which restriction kind blocks an action (a suspension blocks all of them). */
export function blocks(kinds: readonly RestrictionKind[], action: RestrictionKind): boolean {
  return kinds.includes('suspended') || kinds.includes(action);
}
