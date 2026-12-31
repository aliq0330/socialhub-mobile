import { nameMatches, readPage } from '../../../../shared/paging/readPage.ts';
import { chatError, mapChatError } from '../../../../shared/utils/messagingErrors.ts';
import { call, callVoid, mapResult, type RpcClient } from '../../../../shared/utils/rpc.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapChannel, mapPreview, mapCommunity, mapInvite, mapJoinRequest, mapMember, mapMyInvite, mapReport } from '../../domain/mappers.ts';
import type { CommunityService } from '../communityService.ts';
import type { Community, CommunityDraft, CommunityImage, CommunityWaiting } from '../../types/index.ts';
import type { CommunityImages } from '../communityImages.ts';

/** A channel takes the names for its mentions from the first page, so it is a little longer than others. */
const MEMBERS_AT_ONCE = 50;

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Communities over the database functions of migration 20260602000000. Roles, visibility, bans, invites and channel
 * access are enforced by the database; nothing here decides who may do what.
 */
export class SupabaseCommunityService implements CommunityService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

  private readonly images: CommunityImages | null;

  constructor(client: RpcClient, images: CommunityImages | null = null) {
    this.client = client;
    this.images = images;
  }

  discover(options: { search?: string; category?: string | null; sort?: 'popular' | 'new'; offset?: number | null; size?: number }) {
    const args = { search: options.search?.trim() || null, cat: options.category ?? null, sort: options.sort ?? 'popular' };
    return this.page('discover_communities', args, options.offset ?? null, mapCommunity, { name: 'discover_communities', args }, options.size);
  }

  private page<T>(name: string, args: Record<string, unknown>, offset: number | null, map: (raw: unknown) => T, old: { name: string; args?: Record<string, unknown>; keep?: (raw: unknown) => boolean }, size?: number) {
    return readPage<unknown, T>(this.client, { name, args, offset, size, old, map, mapError: mapChatError });
  }

  mine() {
    return mapResult(call<unknown>(this.client, 'my_communities'), (raw) => list(raw).map(mapCommunity));
  }

  get(ref: string) {
    return mapResult(call<unknown>(this.client, 'get_community', { ref }), mapCommunity);
  }

  /** The database answers with `{id, slug}` only, so the full card is read back: the caller gets what a member would see. */
  async create(draft: CommunityDraft) {
    const created = await call<{ id?: string }>(this.client, 'create_community', {
      com_name: draft.name.trim(),
      com_slug: null,
      com_description: draft.description?.trim() || null,
      com_category: draft.category,
      com_visibility: draft.visibility,
      com_rules: draft.rules?.trim() || null,
      com_discoverable: draft.discoverable ?? true,
    });
    if (!created.ok) return created;
    const id = created.value?.id;
    if (!id) return fail<Community>('unknown', chatError('unknown').message);
    return this.get(id);
  }

  update(id: string, changes: Partial<CommunityDraft> & { avatarPath?: string; coverPath?: string }) {
    return callVoid(this.client, 'update_community', {
      cid: id,
      com_name: changes.name?.trim() ?? null,
      com_description: changes.description ?? null,
      com_category: changes.category ?? null,
      com_visibility: changes.visibility ?? null,
      com_rules: changes.rules ?? null,
      com_discoverable: changes.discoverable ?? null,
      com_avatar_path: changes.avatarPath ?? null,
      com_cover_path: changes.coverPath ?? null,
    });
  }

  close(id: string) { return callVoid(this.client, 'close_community', { cid: id }); }
  transferOwnership(id: string, userId: string) { return callVoid(this.client, 'transfer_community_ownership', { cid: id, target: userId }); }

  join(id: string) { return callVoid(this.client, 'join_community', { cid: id }); }
  requestJoin(id: string, note: string | null = null) { return callVoid(this.client, 'request_join', { cid: id, note }); }
  cancelRequest(id: string) { return callVoid(this.client, 'cancel_join_request', { cid: id }); }
  leave(id: string) { return callVoid(this.client, 'leave_community', { cid: id }); }
  listRequests(id: string, offset: number | null) { return this.page('join_requests_page', { cid: id }, offset, mapJoinRequest, { name: 'list_join_requests', args: { cid: id } }); }
  reviewRequest(requestId: string, approve: boolean) { return callVoid(this.client, 'review_join_request', { request_id: requestId, approve }); }

  createInvite(id: string, ttlHours = 72, uses: number | null = null) { return call<string>(this.client, 'create_community_invite', { cid: id, ttl_hours: ttlHours, uses }); }
  revokeInvite(inviteId: string) { return callVoid(this.client, 'revoke_community_invite', { invite_id: inviteId }); }
  listInvites(id: string, offset: number | null) { return this.page('community_invites_page', { cid: id }, offset, mapInvite, { name: 'list_community_invites', args: { cid: id } }); }
  previewInvite(token: string) { return mapResult(call<unknown>(this.client, 'preview_community_invite', { token }), mapCommunity); }
  joinByInvite(token: string) { return call<string>(this.client, 'join_community_by_invite', { token }); }
  inviteUser(id: string, userId: string) { return callVoid(this.client, 'invite_to_community', { cid: id, target: userId }); }
  myInvites() { return mapResult(call<unknown>(this.client, 'list_my_community_invites'), (raw) => list(raw).map(mapMyInvite)); }
  respondToInvite(inviteId: string, accept: boolean) { return callVoid(this.client, 'respond_community_invite', { invite_id: inviteId, accept }); }

  listMembers(id: string, offset: number | null, search?: string) {
    const old = { name: 'list_community_members', args: { cid: id, lim: 100, off: 0 }, keep: (r: unknown) => nameMatches(r as { display_name?: string; username?: string }, search) };
    return this.page('community_members_page', { cid: id, search: search?.trim() || null }, offset, mapMember, old, MEMBERS_AT_ONCE);
  }
  setRole(id: string, userId: string, role: string) { return callVoid(this.client, 'set_community_role', { cid: id, target: userId, new_role: role }); }
  kick(id: string, userId: string) { return callVoid(this.client, 'kick_community_member', { cid: id, target: userId }); }
  ban(id: string, userId: string) { return callVoid(this.client, 'ban_community_member', { cid: id, target: userId }); }
  unban(id: string, userId: string) { return callVoid(this.client, 'unban_community_member', { cid: id, target: userId }); }
  mute(id: string, userId: string, minutes: number) { return callVoid(this.client, 'mute_community_member', { cid: id, target: userId, minutes }); }

  listChannels(id: string) { return mapResult(call<unknown>(this.client, 'list_channels', { cid: id }), (raw) => list(raw).map(mapChannel)); }
  channelPreviews(id: string) { return mapResult(call<unknown>(this.client, 'community_channel_previews', { cid: id }), (raw) => list(raw).map(mapPreview)); }
  async imageUrls(paths: readonly string[]) {
    return ok(this.images && paths.length > 0 ? await this.images.urls(paths) : {});
  }
  async uploadImage(id: string, image: CommunityImage) {
    const path = this.images ? await this.images.upload(id, image) : null;
    return path ? ok(path) : fail<string>('unknown', chatError('unknown').message);
  }
  createChannel(id: string, draft: { name: string; type: string; description?: string | null; access?: string }) {
    return call<string>(this.client, 'create_channel', { cid: id, ch_name: draft.name.trim(), ch_type: draft.type, ch_description: draft.description?.trim() || null, ch_access: draft.access ?? 'everyone' });
  }
  updateChannel(channelId: string, changes: { name?: string; description?: string; access?: string; whoCanPost?: string }) {
    return callVoid(this.client, 'update_channel', { chid: channelId, ch_name: changes.name ?? null, ch_description: changes.description ?? null, ch_access: changes.access ?? null, poster: changes.whoCanPost ?? null });
  }
  deleteChannel(channelId: string) { return callVoid(this.client, 'delete_channel', { chid: channelId }); }
  reorderChannels(id: string, orderedIds: string[]) { return callVoid(this.client, 'reorder_channels', { cid: id, ordered_ids: orderedIds }); }

  listReports(id: string, offset: number | null) { return this.page('community_reports_page', { cid: id }, offset, mapReport, { name: 'list_community_reports', args: { cid: id, report_status: 'open' } }); }
  async waiting(id: string): Promise<ServiceResult<CommunityWaiting>> {
    const counts = await call<Partial<CommunityWaiting>>(this.client, 'community_waiting', { cid: id });
    if (counts.ok) return ok({ requests: counts.value?.requests ?? null, reports: counts.value?.reports ?? null });
    if (counts.error.code !== 'missing') return counts;
    const [requests, reports] = await Promise.all([this.listRequests(id, null), this.listReports(id, null)]);
    return ok({ requests: requests.ok ? requests.value.items.length : null, reports: reports.ok ? reports.value.items.length : null });
  }
  resolveReport(reportId: string, dismiss: boolean) { return callVoid(this.client, 'resolve_chat_report', { report_id: reportId, dismiss }); }
}
