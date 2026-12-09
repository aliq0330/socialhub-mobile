import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { ServiceSource, UserSettings } from '../types/index.ts';

export type UserSettingsUpdate = Partial<Omit<UserSettings, 'updatedAt'>>;

export interface UserSettingsService {
  readonly source: ServiceSource;
  get(userId: string): Promise<ServiceResult<UserSettings>>;
  update(userId: string, update: UserSettingsUpdate): Promise<ServiceResult<UserSettings>>;
}
