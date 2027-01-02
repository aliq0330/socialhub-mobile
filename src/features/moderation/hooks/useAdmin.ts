import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { flushAnalytics } from '@/core/analytics';
import { readRecords } from '@/core/gl';
import { newId } from '@/shared/utils/id';

import type { MatchNumbers, ReportQueueFilter, ReportStatus, RestrictInput, SecurityStatus, StaffRole, UserStatus } from '../types';
import { moderationKeys, need, unwrap, useModerationUser, useRefreshModeration } from './useModeration';

const PAGE = 25;
const STALE = 15_000;

/** Staff queries share one prefix per signed-in user, so signing out or an action invalidates all of them. */
function useAdminKey(...parts: readonly unknown[]) {
  const { user, live } = useModerationUser();
  return { key: [...moderationKeys.admin(user), ...parts] as const, live };
}

const byCreated = <T extends { createdAt: string }>(last: readonly T[]) => (last.length >= PAGE ? last[last.length - 1]?.createdAt : undefined);
const byId = <T extends { id: number }>(last: readonly T[]) => (last.length >= PAGE ? last[last.length - 1]?.id : undefined);

export function useAdminDashboard() {
  const { key, live } = useAdminKey('dashboard');
  return useQuery({ queryKey: key, queryFn: () => need().dashboard(), enabled: live, staleTime: STALE });
}

export function useAdminUsers(q: string, status: UserStatus | null) {
  const { key, live } = useAdminKey('users', q, status);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().searchUsers(q, status, PAGE, pageParam), initialPageParam: null as string | null,
    getNextPageParam: byCreated, enabled: live, staleTime: STALE,
  });
}

export function useAdminUser(userId: string) {
  const { key, live } = useAdminKey('user', userId);
  return useQuery({ queryKey: key, queryFn: () => need().userDetail(userId), enabled: live && !!userId, staleTime: STALE });
}

export function useAdminReports(filter: ReportQueueFilter) {
  const status = filter === 'escalated' ? 'escalated' : filter === 'all' ? 'all' : 'open';
  const assigned = filter === 'mine' ? 'me' : filter === 'unassigned' ? 'none' : 'any';
  const { key, live } = useAdminKey('reports', filter);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().reports(status, assigned, PAGE, pageParam), initialPageParam: null as string | null,
    getNextPageParam: byCreated, enabled: live, staleTime: STALE,
  });
}

export function useAdminReport(reportId: string) {
  const { key, live } = useAdminKey('report', reportId);
  return useQuery({ queryKey: key, queryFn: () => need().reportDetail(reportId), enabled: live && !!reportId, staleTime: STALE });
}

/** Appeals come oldest first (a queue), up to the server's page cap of 100; older decided ones are not paged. */
export function useAdminAppeals(status: 'pending' | 'all') {
  const { key, live } = useAdminKey('appeals', status);
  return useQuery({ queryKey: key, queryFn: () => need().appeals(status, 100, null), enabled: live, staleTime: STALE });
}

export function useSecurityEvents(status: 'open' | 'all') {
  const { key, live } = useAdminKey('security', status);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().securityEvents(status, PAGE, pageParam), initialPageParam: null as number | null,
    getNextPageParam: byId, enabled: live, staleTime: STALE,
  });
}

export function useAuditLog(action: string | null) {
  const { key, live } = useAdminKey('audit', action);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().audit(action, PAGE, pageParam), initialPageParam: null as number | null,
    getNextPageParam: byId, enabled: live, staleTime: STALE,
  });
}

export function useModerationActions() {
  const { key, live } = useAdminKey('actions');
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().actions(null, PAGE, pageParam), initialPageParam: null as number | null,
    getNextPageParam: byId, enabled: live, staleTime: STALE,
  });
}

export function useAdminRooms() {
  const { key, live } = useAdminKey('rooms');
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().rooms(PAGE, pageParam), initialPageParam: null as string | null,
    getNextPageParam: byCreated, enabled: live, staleTime: STALE,
  });
}

export function useAdminRoom(roomId: string) {
  const { key, live } = useAdminKey('room', roomId);
  return useQuery({ queryKey: key, queryFn: () => need().roomDetail(roomId), enabled: live && !!roomId, staleTime: STALE });
}

export function useAdminCommunities(q: string) {
  const { key, live } = useAdminKey('communities', q);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().communities(q, PAGE, pageParam), initialPageParam: null as string | null,
    getNextPageParam: byCreated, enabled: live, staleTime: STALE,
  });
}

export function useAdminCommunity(communityId: string) {
  const { key, live } = useAdminKey('community', communityId);
  return useQuery({ queryKey: key, queryFn: () => need().communityDetail(communityId), enabled: live && !!communityId, staleTime: STALE });
}

export function usePerfSummary(hours: number) {
  const { key, live } = useAdminKey('perf', hours);
  // what this phone has just measured goes first, so that the match before is already counted
  return useQuery({ queryKey: key, queryFn: async () => { await flushAnalytics(); return need().perf(hours); }, enabled: live, staleTime: STALE });
}

/** The last 3D views of this phone, kept on it. */
export function usePhoneRecords() {
  return useQuery({ queryKey: ['phone', 'gl-records'], queryFn: readRecords, staleTime: 0, gcTime: 0 });
}

export function usePlanUsage() {
  const { key, live } = useAdminKey('usage');
  return useQuery({ queryKey: key, queryFn: () => need().usage(), enabled: live, staleTime: STALE });
}

export function useMatch(days: number) {
  const { key, live } = useAdminKey('match', days);
  return useQuery({ queryKey: key, queryFn: () => need().match(days), enabled: live, staleTime: STALE });
}

export function useSetMatch() {
  const { key } = useAdminKey('match');
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { gameId: string; numbers: MatchNumbers | null }) => unwrap(need().setMatch(v.gameId, v.numbers)),
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });
}

export function useEconomyOverview() {
  const { key, live } = useAdminKey('economy');
  return useQuery({ queryKey: key, queryFn: () => need().economy(), enabled: live, staleTime: STALE });
}

export function useWalletTxs(userId: string | null) {
  const { key, live } = useAdminKey('walletTxs', userId);
  return useInfiniteQuery({
    queryKey: key, queryFn: ({ pageParam }) => need().walletTxs(userId, PAGE, pageParam), initialPageParam: null as number | null,
    getNextPageParam: byId, enabled: live, staleTime: STALE,
  });
}

export function useRewardConfigs(enabled: boolean) {
  const { key, live } = useAdminKey('rewardConfigs');
  return useQuery({ queryKey: key, queryFn: () => need().rewardConfigs(), enabled: live && enabled, staleTime: STALE });
}

export function useStaffList() {
  const { key, live } = useAdminKey('staff');
  return useQuery({ queryKey: key, queryFn: () => need().staff(), enabled: live, staleTime: STALE });
}

export function useDemoStatus() {
  const { key, live } = useAdminKey('demo');
  return useQuery({ queryKey: key, queryFn: () => need().demoStatus(), enabled: live, staleTime: STALE });
}

/** Every staff action re-reads all moderation data afterwards (the server's answer is the only truth). */
function useAdminAction<V, R>(fn: (v: V) => Promise<R>) {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: fn, onSettled: () => void refresh() });
}

export const useRestrictUser = () => useAdminAction((v: RestrictInput) => unwrap(need().restrict(v)));
export const useRevokeRestriction = () => useAdminAction((v: { id: string; reason: string }) => unwrap(need().revokeRestriction(v.id, v.reason)));
export const useAssignReport = () => useAdminAction((v: { reportId: string; assignee: string | null }) => unwrap(need().assignReport(v.reportId, v.assignee)));
export const useAddReportNote = () => useAdminAction((v: { reportId: string; body: string }) => unwrap(need().addNote(v.reportId, v.body)));
export const useSetReportStatus = () =>
  useAdminAction((v: { reportId: string; status: ReportStatus; resolution: string | null }) => unwrap(need().setReportStatus(v.reportId, v.status, v.resolution)));
export const useRemoveContent = () =>
  useAdminAction((v: { kind: 'post' | 'comment'; id: string; reason: string; reportId: string | null }) => unwrap(need().removeContent(v.kind, v.id, v.reason, v.reportId)));
export const useReviewAppeal = () => useAdminAction((v: { appealId: string; approve: boolean; decision: string }) => unwrap(need().reviewAppeal(v.appealId, v.approve, v.decision)));
export const useUpdateSecurityEvent = () =>
  useAdminAction((v: { id: number; status: Exclude<SecurityStatus, 'open'>; resolution: string | null }) => unwrap(need().updateSecurityEvent(v.id, v.status, v.resolution)));
export const useRunSecurityScan = () => useAdminAction(() => unwrap(need().runSecurityScan()));
export const useCloseRoom = () => useAdminAction((v: { roomId: string; reason: string }) => unwrap(need().closeRoom(v.roomId, v.reason)));
export const useCloseCommunity = () => useAdminAction((v: { communityId: string; reason: string }) => unwrap(need().closeCommunity(v.communityId, v.reason)));
export const useSetStaffRole = () => useAdminAction((v: { userId: string; role: StaffRole | null }) => unwrap(need().setStaffRole(v.userId, v.role)));

/** Demo content on or off. Feeds, events, communities and people change with it, so everything cached is read again. */
export function useSetDemo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (on: boolean) => unwrap(need().setDemo(on)), onSettled: () => void qc.invalidateQueries() });
}

/**
 * Coin adjustment with an idempotency key: the key is made when the sheet opens and kept for retries, so a lost answer followed by a retry
 * books once. The caller asks for a new key (`newAdjustKey`) for the next adjustment.
 */
export const useAdjustCoins = () =>
  useAdminAction((v: { userId: string; coins: number; reason: string; requestId: string }) => unwrap(need().adjustCoins(v.userId, v.coins, v.reason, v.requestId)));
export const newAdjustKey = newId;
