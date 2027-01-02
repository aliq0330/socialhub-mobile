import type { SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';
import { fail, ok, type ServiceResult } from '@/shared/utils/result';

import { mapModerationError, moderationError } from '../errors';
import {
  deniedCode, mapAccountStatus, mapActions, mapAdminUsers, mapAppeals, mapAudit, mapCommunities, mapCommunityDetail, mapDashboard, mapDemoCounts, mapEconomyOverview, mapRewardConfigs,
  mapMatch, mapMatchNumbers, mapMuted, mapMyReports, mapPerf, mapUsage, mapReasons, mapReportDetail, mapReportRows, mapRestrictions, mapRoomDetail, mapRooms, mapSwitches, mapSecurityEvents, mapStaff, mapStaffRole,
  mapSubmit, mapUserDetail, mapWalletTxs,
} from './mappers';
import { readPage, type Page } from '@/shared/paging';
import type {
  AccountStatus, AdminAppeal, AdminCommunity, AdminCommunityDetail, AdminReportDetail, AdminReportRow, AdminRoom, AdminRoomDetail, AdminUserDetail,
  AdminUserRow, AuditEntry, DashboardStats, DemoCounts, EconomyOverview, FeatureSwitches, GameSwitchState, MatchGame, MatchNumbers, ModerationActionEntry, MutedPerson, MyReport, PerfSummary, PlanUsage, ReportReason, ReportStatus, ReportTargetKind,
  RestrictInput, Restriction, SecurityEvent, SecurityStatus, StaffMember, StaffRole, SubmitReportInput, SubmitReportResult, UserStatus, WalletTx,
  RewardConfig,
} from '../types';

/**
 * Phase 9 trust & safety. Every decision (who may report what, who is staff, what a restriction blocks) is made by SECURITY DEFINER functions;
 * the phone sends ids and text and never a role. Reads throw a mapped error (queries); actions return a ServiceResult (buttons).
 */
export interface ModerationService {
  // everyone
  reasons(kind: ReportTargetKind): Promise<ReportReason[]>;
  submitReport(input: SubmitReportInput): Promise<ServiceResult<SubmitReportResult>>;
  myReports(limit: number, before: string | null): Promise<MyReport[]>;
  /** `days` = how long; null = until lifted. */
  mute(userId: string, days?: number | null): Promise<ServiceResult<void>>;
  unmute(userId: string): Promise<ServiceResult<void>>;
  mutedPage(offset: number | null): Promise<ServiceResult<Page<MutedPerson>>>;
  isMuted(userId: string): Promise<boolean>;
  accountStatus(): Promise<AccountStatus>;
  history(): Promise<Restriction[]>;
  appeal(restrictionId: string, body: string): Promise<ServiceResult<void>>;
  staffRole(): Promise<StaffRole | null>;
  // staff (the server refuses anyone else and records the attempt)
  dashboard(): Promise<DashboardStats>;
  searchUsers(q: string, status: UserStatus | null, limit: number, before: string | null): Promise<AdminUserRow[]>;
  userDetail(userId: string): Promise<AdminUserDetail>;
  restrict(input: RestrictInput): Promise<ServiceResult<void>>;
  revokeRestriction(restrictionId: string, reason: string): Promise<ServiceResult<void>>;
  reports(status: string, assigned: 'any' | 'me' | 'none', limit: number, before: string | null): Promise<AdminReportRow[]>;
  reportDetail(reportId: string): Promise<AdminReportDetail>;
  assignReport(reportId: string, assignee: string | null): Promise<ServiceResult<void>>;
  addNote(reportId: string, body: string): Promise<ServiceResult<void>>;
  setReportStatus(reportId: string, status: ReportStatus, resolution: string | null): Promise<ServiceResult<void>>;
  appeals(status: 'pending' | 'all', limit: number, before: string | null): Promise<AdminAppeal[]>;
  reviewAppeal(appealId: string, approve: boolean, decision: string): Promise<ServiceResult<void>>;
  securityEvents(status: string, limit: number, before: number | null): Promise<SecurityEvent[]>;
  updateSecurityEvent(id: number, status: Exclude<SecurityStatus, 'open'>, resolution: string | null): Promise<ServiceResult<void>>;
  runSecurityScan(): Promise<ServiceResult<number>>;
  audit(action: string | null, limit: number, before: number | null): Promise<AuditEntry[]>;
  actions(target: string | null, limit: number, before: number | null): Promise<ModerationActionEntry[]>;
  rooms(limit: number, before: string | null): Promise<AdminRoom[]>;
  roomDetail(roomId: string): Promise<AdminRoomDetail>;
  closeRoom(roomId: string, reason: string): Promise<ServiceResult<void>>;
  communities(q: string, limit: number, before: string | null): Promise<AdminCommunity[]>;
  communityDetail(communityId: string): Promise<AdminCommunityDetail>;
  closeCommunity(communityId: string, reason: string): Promise<ServiceResult<void>>;
  economy(): Promise<EconomyOverview>;
  /** How smoothly the 3D games ran on which phones, over the last days. */
  perf(hours: number): Promise<PerfSummary>;
  usage(): Promise<PlanUsage>;
  match(days: number): Promise<MatchGame[]>;
  /** `null`: back to the numbers the game began with. */
  setMatch(gameId: string, numbers: MatchNumbers | null): Promise<ServiceResult<MatchNumbers>>;
  switches(): Promise<FeatureSwitches>;
  setFeature(id: string, on: boolean, note: string): Promise<ServiceResult<FeatureSwitches>>;
  setGame(id: string, state: GameSwitchState, note: string): Promise<ServiceResult<FeatureSwitches>>;
  rewardConfigs(): Promise<RewardConfig[]>;
  walletTxs(userId: string | null, limit: number, before: number | null): Promise<WalletTx[]>;
  adjustCoins(userId: string, coins: number, reason: string, requestId: string): Promise<ServiceResult<void>>;
  /** Removes a reported (or any) post or comment. The server records the reason and tells its author. */
  removeContent(kind: 'post' | 'comment', id: string, reason: string, reportId: string | null): Promise<ServiceResult<void>>;
  /** Short-lived links to the files of a reported post (staff only: the storage policies check the role). */
  signedUrls(items: ReadonlyArray<{ bucket: string; path: string }>): Promise<Record<string, string>>;
  staff(): Promise<StaffMember[]>;
  setStaffRole(userId: string, role: StaffRole | null): Promise<ServiceResult<void>>;
  /** How much demo content there is (admins). */
  demoStatus(): Promise<DemoCounts>;
  /** Loads the demo content, replacing what is there; or removes all of it. */
  setDemo(on: boolean): Promise<ServiceResult<DemoCounts>>;
}

type Rpc = Pick<SupabaseClient, 'rpc'> & Partial<Pick<SupabaseClient, 'storage'>>;
const none = () => undefined;

export class SupabaseModerationService implements ModerationService {
  private readonly client: Rpc;

  constructor(client: Rpc) {
    this.client = client;
  }

  private async read<T>(fn: string, args: Record<string, unknown> | undefined, map: (raw: unknown) => T): Promise<T> {
    let res;
    try {
      res = await this.client.rpc(fn, args);
    } catch (error) {
      throw Object.assign(new Error(mapModerationError(error).message), { code: mapModerationError(error).code });
    }
    if (res.error) {
      const e = mapModerationError(res.error);
      throw Object.assign(new Error(e.message), { code: e.code });
    }
    const denied = deniedCode(res.data);
    if (denied) {
      const e = moderationError(denied);
      throw Object.assign(new Error(e.message), { code: e.code });
    }
    return map(res.data);
  }

  private async act<T>(fn: string, args: Record<string, unknown> | undefined, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const { data, error } = await this.client.rpc(fn, args);
      if (error) {
        const e = mapModerationError(error);
        return fail(e.code, e.message);
      }
      const denied = deniedCode(data);
      if (denied) {
        const e = moderationError(denied);
        return fail(e.code, e.message);
      }
      return ok(map(data));
    } catch (error) {
      const e = mapModerationError(error);
      return fail(e.code, e.message);
    }
  }

  reasons = (kind: ReportTargetKind) => this.read('report_reasons_for', { kind }, mapReasons);
  submitReport = (i: SubmitReportInput) =>
    this.act('submit_report', {
      target_kind: i.targetKind, target_id: i.targetId, reason_id: i.reasonId, description: i.description?.trim() || null, context_id: i.contextId ?? null,
      evidence_ids: i.evidenceIds && i.evidenceIds.length > 0 ? [...i.evidenceIds] : null,
    }, mapSubmit);
  myReports = (limit: number, before: string | null) => this.read('my_reports', { lim: limit, before_created: before }, mapMyReports);
  mute = (userId: string, days: number | null = null) => this.act('mute_person', days === null ? { target: userId } : { target: userId, days }, none);
  unmute = (userId: string) => this.act('unmute_person', { target: userId }, none);
  mutedPage = async (offset: number | null) => {
    const page = await readPage(this.client, { name: 'muted_people_page', offset, old: { name: 'list_muted_people' }, map: (row: unknown) => mapMuted([row]), mapError: mapModerationError });
    return page.ok ? ok({ items: page.value.items.flat(), next: page.value.next }) : page;
  };
  isMuted = (userId: string) => this.read('is_muted_by_me', { target: userId }, (raw) => raw === true);
  accountStatus = () => this.read('my_account_status', undefined, mapAccountStatus);
  history = () => this.read('my_moderation_history', { lim: 50 }, mapRestrictions);
  appeal = (restrictionId: string, body: string) => this.act('submit_appeal', { restriction_id: restrictionId, body: body.trim() }, none);
  staffRole = () => this.read('my_staff_role', undefined, mapStaffRole);

  dashboard = () => this.read('admin_dashboard', undefined, mapDashboard);
  searchUsers = (q: string, status: UserStatus | null, limit: number, before: string | null) =>
    this.read('admin_search_users', { q: q.trim() || null, status_filter: status, lim: limit, before_created: before }, mapAdminUsers);
  userDetail = (userId: string) => this.read('admin_user_detail', { uid: userId }, mapUserDetail);
  restrict = (i: RestrictInput) =>
    this.act('admin_restrict_user', { uid: i.userId, kind: i.kind, minutes: i.minutes, reason: i.reason.trim(), report_id: i.reportId ?? null }, none);
  revokeRestriction = (restrictionId: string, reason: string) => this.act('admin_revoke_restriction', { restriction_id: restrictionId, reason: reason.trim() }, none);
  reports = (status: string, assigned: 'any' | 'me' | 'none', limit: number, before: string | null) =>
    this.read('admin_list_reports', { status_filter: status, kind_filter: null, assigned, lim: limit, before_created: before }, mapReportRows);
  reportDetail = (reportId: string) => this.read('admin_report_detail', { report_id: reportId }, mapReportDetail);
  assignReport = (reportId: string, assignee: string | null) => this.act('admin_assign_report', { report_id: reportId, assignee }, none);
  addNote = (reportId: string, body: string) => this.act('admin_add_report_note', { report_id: reportId, body: body.trim() }, none);
  setReportStatus = (reportId: string, status: ReportStatus, resolution: string | null) =>
    this.act('admin_set_report_status', { report_id: reportId, new_status: status, resolution: resolution?.trim() || null }, none);
  appeals = (status: 'pending' | 'all', limit: number, before: string | null) =>
    this.read('admin_list_appeals', { status_filter: status, lim: limit, before_created: before }, mapAppeals);
  reviewAppeal = (appealId: string, approve: boolean, decision: string) =>
    this.act('admin_review_appeal', { appeal_id: appealId, approve, decision: decision.trim() }, none);
  securityEvents = (status: string, limit: number, before: number | null) =>
    this.read('admin_list_security_events', { status_filter: status, severity_filter: null, lim: limit, before_id: before }, mapSecurityEvents);
  updateSecurityEvent = (id: number, status: Exclude<SecurityStatus, 'open'>, resolution: string | null) =>
    this.act('admin_update_security_event', { event_id: id, new_status: status, resolution: resolution?.trim() || null }, none);
  runSecurityScan = () => this.act('admin_run_security_scan', undefined, (raw) => {
    const n = raw && typeof raw === 'object' ? (raw as { new_events?: unknown }).new_events : 0;
    return typeof n === 'number' ? n : 0;
  });
  audit = (action: string | null, limit: number, before: number | null) =>
    this.read('admin_list_audit', { action_filter: action, actor: null, lim: limit, before_id: before }, mapAudit);
  actions = (target: string | null, limit: number, before: number | null) =>
    this.read('admin_list_moderation_actions', { target, scope_filter: null, lim: limit, before_id: before }, mapActions);
  rooms = (limit: number, before: string | null) => this.read('admin_list_rooms', { lim: limit, before_created: before }, mapRooms);
  roomDetail = (roomId: string) => this.read('admin_room_detail', { rid: roomId }, mapRoomDetail);
  closeRoom = (roomId: string, reason: string) => this.act('admin_close_room', { rid: roomId, reason: reason.trim() }, none);
  communities = (q: string, limit: number, before: string | null) =>
    this.read('admin_list_communities', { q: q.trim() || null, lim: limit, before_created: before }, mapCommunities);
  communityDetail = (communityId: string) => this.read('admin_community_detail', { cid: communityId }, mapCommunityDetail);
  closeCommunity = (communityId: string, reason: string) => this.act('admin_close_community', { cid: communityId, reason: reason.trim() }, none);
  economy = () => this.read('admin_economy_overview', undefined, mapEconomyOverview);
  match = (days: number) => this.read('admin_match', { days }, mapMatch);
  setMatch = (gameId: string, n: MatchNumbers | null) =>
    this.act('admin_set_match', { game: gameId, numbers: n && { wait_s: n.wait, extra_s: n.extra, extras: n.extras, vote_s: n.vote, open_at: n.openAt, alone_s: n.alone } }, (raw) => mapMatchNumbers((raw as { numbers?: unknown } | null)?.numbers));
  usage = () => this.read('admin_usage', {}, mapUsage);
  switches = () => this.read('admin_features', undefined, mapSwitches);
  setFeature = (id: string, on: boolean, note: string) => this.act('admin_set_feature', { feature: id, enabled: on, note: note.trim() || null }, mapSwitches);
  setGame = (id: string, state: GameSwitchState, note: string) => this.act('admin_set_game', { game: id, state, note: note.trim() || null }, mapSwitches);
  perf = (hours: number) => this.read('admin_perf_since', { hours }, mapPerf);
  rewardConfigs = () => this.read('admin_list_reward_configs', undefined, mapRewardConfigs);
  walletTxs = (userId: string | null, limit: number, before: number | null) =>
    this.read('admin_list_wallet_transactions', { uid: userId, type_filter: null, lim: limit, before_id: before }, mapWalletTxs);
  adjustCoins = (userId: string, coins: number, reason: string, requestId: string) =>
    this.act('admin_economy_adjust', { uid: userId, coins, reason: reason.trim(), request_id: requestId }, none);
  removeContent = (kind: 'post' | 'comment', id: string, reason: string, reportId: string | null) =>
    this.act(kind === 'post' ? 'admin_remove_post' : 'admin_remove_comment', { p_id: id, p_reason: reason.trim(), p_report_id: reportId }, none);
  signedUrls = async (items: ReadonlyArray<{ bucket: string; path: string }>) => {
    const out: Record<string, string> = {};
    const storage = this.client.storage;
    if (!storage) return out;
    const byBucket = new Map<string, string[]>();
    for (const i of items) byBucket.set(i.bucket, [...(byBucket.get(i.bucket) ?? []), i.path]);
    for (const [bucket, paths] of byBucket) {
      try {
        const { data } = await storage.from(bucket).createSignedUrls(paths, 600);
        for (const row of data ?? []) if (row.path && row.signedUrl) out[`${bucket}/${row.path}`] = row.signedUrl;
      } catch {
        // No preview for a file that cannot be signed.
      }
    }
    return out;
  };
  staff = () => this.read('admin_list_staff', undefined, mapStaff);
  setStaffRole = (userId: string, role: StaffRole | null) => this.act('admin_set_staff_role', { uid: userId, new_role: role }, none);
  demoStatus = () => this.read('admin_demo_status', undefined, mapDemoCounts);
  setDemo = (on: boolean) => this.act(on ? 'admin_demo_load' : 'admin_demo_remove', undefined, mapDemoCounts);
}

/** The one place that chooses the backend; null = no backend (screens say so; there is no mock moderation: it would pretend to protect people). */
export const moderationService: ModerationService | null =
  isSupabaseConfigured && supabase && supabaseConfig.configured ? new SupabaseModerationService(supabase) : null;

export { moderationError };
