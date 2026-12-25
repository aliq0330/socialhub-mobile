import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import type { ServiceResult } from '@/shared/utils/result';

import { moderationService, type ModerationService } from '../services/moderationService';
import { usePaged } from '@/shared/paging';
import { friendKeys } from '@/features/friends';
import type { ReportTargetKind, SubmitReportInput } from '../types';

export const moderationKeys = {
  all: ['moderation'] as const,
  reasons: (k: string) => ['moderation', 'reasons', k] as const,
  myReports: (u: string | null) => ['moderation', 'myReports', u ?? 'none'] as const,
  muted: (u: string | null) => ['moderation', 'muted', u ?? 'none'] as const,
  isMuted: (u: string | null, t: string) => ['moderation', 'isMuted', u ?? 'none', t] as const,
  status: (u: string | null) => ['moderation', 'status', u ?? 'none'] as const,
  history: (u: string | null) => ['moderation', 'history', u ?? 'none'] as const,
  staffRole: (u: string | null) => ['moderation', 'staffRole', u ?? 'none'] as const,
  admin: (u: string | null) => ['moderation', 'admin', u ?? 'none'] as const,
};

/** `live` = a real signed-in account on a configured backend. Without one there is no moderation at all (never a pretend one). */
export function useModerationUser(): { user: string | null; live: boolean } {
  const user = useCurrentUserId();
  return { user, live: !!moderationService && !!user && user !== DEMO_USER_ID };
}

export function need(): ModerationService {
  if (!moderationService) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
  return moderationService;
}

/** Unwraps an action result into a thrown Error that carries the stable code (`err.code`) and the translated text (`err.message`). */
export async function unwrap<T>(p: Promise<ServiceResult<T>>): Promise<T> {
  const r = await p;
  if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
  return r.value;
}

export function errorCode(e: unknown): string | null {
  return e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : null;
}

/** Everything moderation shows is read again after an action (nothing is patched on the phone). */
export function useRefreshModeration(): () => Promise<void> {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: moderationKeys.all }), [qc]);
}

const PAGE = 20;

export function useReportReasons(kind: ReportTargetKind, enabled = true) {
  const { live } = useModerationUser();
  return useQuery({ queryKey: moderationKeys.reasons(kind), queryFn: () => need().reasons(kind), enabled: live && enabled, staleTime: 10 * 60_000 });
}

export function useSubmitReport() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (input: SubmitReportInput) => unwrap(need().submitReport(input)), onSettled: () => void refresh() });
}

export function useMyReports() {
  const { user, live } = useModerationUser();
  return useInfiniteQuery({
    queryKey: moderationKeys.myReports(user),
    queryFn: ({ pageParam }) => need().myReports(PAGE, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length >= PAGE ? last[last.length - 1]?.createdAt : undefined),
    enabled: live,
  });
}

export function useMutedPeople() {
  const { user, live } = useModerationUser();
  return usePaged({ queryKey: moderationKeys.muted(user), load: (at) => need().mutedPage(at), idOf: (p) => p.id, enabled: live });
}

export function useIsMuted(userId: string) {
  const { user, live } = useModerationUser();
  return useQuery({ queryKey: moderationKeys.isMuted(user, userId), queryFn: () => need().isMuted(userId), enabled: live && userId !== user });
}

export function useSetMuted() {
  const refresh = useRefreshModeration();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { userId: string; muted: boolean; days?: number | null }) => unwrap(v.muted ? need().mute(v.userId, v.days) : need().unmute(v.userId)),
    // The number of muted people stands with the friends' numbers.
    onSettled: () => void Promise.all([refresh(), qc.invalidateQueries({ queryKey: friendKeys.all })]),
  });
}

/** My restrictions in force and my staff role. Polled gently so a suspension or a lifted restriction shows without a restart. */
export function useAccountStatus() {
  const { user, live } = useModerationUser();
  return useQuery({ queryKey: moderationKeys.status(user), queryFn: () => need().accountStatus(), enabled: live, staleTime: 60_000, refetchInterval: 5 * 60_000 });
}

export function useModerationHistory() {
  const { user, live } = useModerationUser();
  return useQuery({ queryKey: moderationKeys.history(user), queryFn: () => need().history(), enabled: live });
}

export function useSubmitAppeal() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (v: { restrictionId: string; body: string }) => unwrap(need().appeal(v.restrictionId, v.body)), onSettled: () => void refresh() });
}

/** The caller's platform staff role as the server sees it (null for everyone else). Only decides what is shown: every staff call is checked again. */
export function useStaffRole() {
  const { user, live } = useModerationUser();
  return useQuery({ queryKey: moderationKeys.staffRole(user), queryFn: () => need().staffRole(), enabled: live, staleTime: 5 * 60_000 });
}
