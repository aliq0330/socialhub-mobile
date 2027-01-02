import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { Profile, ProfileCard, ProfileStats, ProfileUpdate, ServiceSource } from '../types/index.ts';

export interface ProfileService {
  readonly source: ServiceSource;
  /** `null` when the profile does not exist or its owner's privacy settings hide it from you. */
  getProfile(userId: string): Promise<ServiceResult<Profile | null>>;
  getProfileByUsername(username: string): Promise<ServiceResult<Profile | null>>;
  /** Name and picture of somebody whose page is closed to me, by the rules of the search: `null` for who is private, blocked or not there. */
  card(username: string): Promise<ServiceResult<ProfileCard | null>>;
  /** Only the owner can update. A refused update is an error, never a silent success. */
  updateProfile(userId: string, update: ProfileUpdate): Promise<ServiceResult<Profile>>;
  /** False for taken, reserved and malformed usernames. */
  isUsernameAvailable(username: string): Promise<ServiceResult<boolean>>;
  /** Null when the profile is hidden from me, and where the backend cannot count yet (demo, migration not applied). */
  stats(userId: string): Promise<ServiceResult<ProfileStats | null>>;
}
