import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { PrivacySettings, ServiceSource } from '../types/index.ts';

export type PrivacySettingsUpdate = Partial<Omit<PrivacySettings, 'updatedAt'>>;

export interface PrivacySettingsService {
  readonly source: ServiceSource;
  get(userId: string): Promise<ServiceResult<PrivacySettings>>;
  update(userId: string, update: PrivacySettingsUpdate): Promise<ServiceResult<PrivacySettings>>;
}
