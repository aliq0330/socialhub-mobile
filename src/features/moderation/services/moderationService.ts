import type { Report } from '../types';

/** Contract only. No implementation exists yet (module status: planned). */
export interface ModerationService {
  submitReport(report: Omit<Report, 'id' | 'createdAt'>): Promise<void>;
  blockUser(userId: string): Promise<void>;
}
