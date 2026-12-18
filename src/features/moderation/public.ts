/** Pure-TS surface of the moderation module (relative `.ts` imports, loadable by `node --test`): the client's mirror of the Phase 9 rules. */
export {
  REPORT_REASON_IDS,
  REPORT_STATUSES,
  REPORT_TARGET_KINDS,
  RESTRICTION_KINDS,
  canRestrict,
  canTransition,
  blocks,
  isKnownReason,
  nextStatuses,
} from './domain/policy.ts';
export type { ReportStatus, ReportTargetKind, RestrictionKind, StaffRole } from './types/index.ts';
