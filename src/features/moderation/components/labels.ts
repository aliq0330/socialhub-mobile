import { useTDynamic } from '@/core/i18n';

import type { ReportStatus, ReportTargetKind, RestrictionKind, SecuritySeverity, StaffRole, UserStatus } from '../types';

/** Translated names of the moderation enums. Unknown ids from a newer server fall back to a generic text instead of a raw id. */
export function useModerationLabels() {
  const td = useTDynamic();
  return {
    reason: (id: string) => td(`moderation.reason.${id}`, td('moderation.reason.other')),
    /** The one-word form used in lists and badges. */
    reasonShort: (id: string) => td(`moderation.reasonShort.${id}`, td(`moderation.reason.${id}`, td('moderation.reason.other'))),
    kind: (k: ReportTargetKind) => td(`moderation.kind.${k}`, k),
    status: (s: ReportStatus) => td(`moderation.status.${s}`, s),
    restriction: (k: RestrictionKind) => td(`moderation.restriction.${k}`, k),
    restrictionName: (k: RestrictionKind) => td(`moderation.restrictionName.${k}`, k),
    restrictionHint: (k: RestrictionKind) => td(`moderation.restrictionHint.${k}`, ''),
    userStatus: (s: UserStatus) => td(`moderation.userStatus.${s}`, s),
    role: (r: StaffRole) => td(`moderation.role.${r}`, r),
    severity: (s: SecuritySeverity) => td(`moderation.severity.${s}`, s),
    securityKind: (k: string) => td(`moderation.securityKind.${k}`, k),
    action: (a: string) => td(`moderation.action.${a}`, a),
    txType: (k: string) => td(`rewards.wallet.type.${k}`, k),
  };
}

export function statusTone(s: ReportStatus): 'warning' | 'info' | 'danger' | 'primary' | 'neutral' {
  if (s === 'pending') return 'warning';
  if (s === 'under_review') return 'info';
  if (s === 'escalated') return 'danger';
  if (s === 'action_taken') return 'primary';
  return 'neutral';
}

export function severityTone(s: SecuritySeverity): 'danger' | 'warning' | 'info' | 'neutral' {
  return s === 'critical' || s === 'high' ? 'danger' : s === 'medium' ? 'warning' : 'neutral';
}
