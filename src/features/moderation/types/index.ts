export type ReportReason = 'spam' | 'harassment' | 'hate' | 'nudity' | 'violence' | 'other';
export type ReportTargetKind = 'post' | 'user' | 'message' | 'community' | 'room';

export interface Report {
  id: string;
  targetKind: ReportTargetKind;
  targetId: string;
  reason: ReportReason;
  details?: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
}
