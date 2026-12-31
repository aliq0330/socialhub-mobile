import type { Page } from '../../../shared/paging/pages.ts';
import type { ServiceResult } from '../../../shared/utils/result.ts';
import type {
  ChannelDraft,
  ChannelPreview,
  CommunityImage,
  Community,
  CommunityChannel,
  CommunityDraft,
  CommunityInvite,
  CommunityMember,
  CommunityWaiting,
  CommunityReport,
  CommunityRole,
  DiscoverSort,
  JoinRequest,
  MyInvite,
  CommunityCategory,
} from '../types/index.ts';

export type Source = 'mock' | 'supabase';

export interface CommunityService {
  readonly source: Source;

  discover(options: { search?: string; category?: CommunityCategory | null; sort?: DiscoverSort; offset?: number | null; size?: number }): Promise<ServiceResult<Page<Community>>>;
  mine(): Promise<ServiceResult<Community[]>>;
  /** By id or slug. Private communities I am not in come back as a minimal card (`full: false`). */
  get(ref: string): Promise<ServiceResult<Community>>;
  create(draft: CommunityDraft): Promise<ServiceResult<Community>>;
  update(id: string, changes: Partial<CommunityDraft> & { avatarPath?: string; coverPath?: string }): Promise<ServiceResult<true>>;
  close(id: string): Promise<ServiceResult<true>>;
  transferOwnership(id: string, userId: string): Promise<ServiceResult<true>>;

  join(id: string): Promise<ServiceResult<true>>;
  requestJoin(id: string, note?: string | null): Promise<ServiceResult<true>>;
  cancelRequest(id: string): Promise<ServiceResult<true>>;
  leave(id: string): Promise<ServiceResult<true>>;
  listRequests(id: string, offset: number | null): Promise<ServiceResult<Page<JoinRequest>>>;
  reviewRequest(requestId: string, approve: boolean): Promise<ServiceResult<true>>;

  /** The link token is returned once; only its hash is stored. */
  createInvite(id: string, ttlHours?: number, uses?: number | null): Promise<ServiceResult<string>>;
  revokeInvite(inviteId: string): Promise<ServiceResult<true>>;
  listInvites(id: string, offset: number | null): Promise<ServiceResult<Page<CommunityInvite>>>;
  previewInvite(token: string): Promise<ServiceResult<Community>>;
  joinByInvite(token: string): Promise<ServiceResult<string>>;
  inviteUser(id: string, userId: string): Promise<ServiceResult<true>>;
  myInvites(): Promise<ServiceResult<MyInvite[]>>;
  respondToInvite(inviteId: string, accept: boolean): Promise<ServiceResult<true>>;

  /** Who runs it first, banned people (for those who may see them) last. */
  listMembers(id: string, offset: number | null, search?: string): Promise<ServiceResult<Page<CommunityMember>>>;
  setRole(id: string, userId: string, role: Exclude<CommunityRole, 'owner'>): Promise<ServiceResult<true>>;
  kick(id: string, userId: string): Promise<ServiceResult<true>>;
  ban(id: string, userId: string): Promise<ServiceResult<true>>;
  unban(id: string, userId: string): Promise<ServiceResult<true>>;
  mute(id: string, userId: string, minutes: number): Promise<ServiceResult<true>>;

  listChannels(id: string): Promise<ServiceResult<CommunityChannel[]>>;
  channelPreviews(id: string): Promise<ServiceResult<ChannelPreview[]>>;
  /** Signed links for cover and logo paths (the bucket is private). Missing ones are left out. */
  imageUrls(paths: readonly string[]): Promise<ServiceResult<Record<string, string>>>;
  /** Stores a picture in the community's folder and returns its path, to be saved with `update`. */
  uploadImage(id: string, image: CommunityImage): Promise<ServiceResult<string>>;
  createChannel(id: string, draft: ChannelDraft): Promise<ServiceResult<string>>;
  updateChannel(channelId: string, changes: { name?: string; description?: string; access?: string; whoCanPost?: string }): Promise<ServiceResult<true>>;
  deleteChannel(channelId: string): Promise<ServiceResult<true>>;
  reorderChannels(id: string, orderedIds: string[]): Promise<ServiceResult<true>>;

  listReports(id: string, offset: number | null): Promise<ServiceResult<Page<CommunityReport>>>;
  /** How many requests and open reports wait; null for what my role may not see. */
  waiting(id: string): Promise<ServiceResult<CommunityWaiting>>;
  resolveReport(reportId: string, dismiss: boolean): Promise<ServiceResult<true>>;
}
