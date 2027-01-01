import type { ComponentType } from 'react';

import type { StaffRole } from './types/index.ts';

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

/** A row that another module puts on the start of the staff panel, for staff of this rank and above. */
export const STAFF_ROWS_EXTENSION = 'moderation.staffRows';
export interface StaffRow {
  id: string;
  min: StaffRole;
  component: ComponentType;
}

/**
 * A module with parts of its own that an admin can open and close one by one (the games) hands their list to the staff panel through this
 * extension point, so the panel names no game.
 */
export const FEATURE_PARTS_EXTENSION = 'moderation.featureParts';
export interface FeaturePart {
  id: string;
  name: string;
}
export interface FeatureParts {
  module: string;
  groups: () => readonly { title: string; parts: readonly FeaturePart[] }[];
  Picture: ComponentType<{ gameId: string; size?: number }>;
  /** What else the module has for the staff on this page. */
  Extra?: ComponentType;
}
