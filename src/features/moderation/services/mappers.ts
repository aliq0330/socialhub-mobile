/** Server JSON (snake_case, untrusted shape) -> typed moderation views. A missing or unknown field gets a safe default. Pure TS. */
import { REPORT_STATUSES, REPORT_TARGET_KINDS, RESTRICTION_KINDS, SECURITY_SEVERITIES, SECURITY_STATUSES } from '../domain/policy.ts';
import type {
  AccountStatus, AdminAppeal, AdminCommunity, AdminCommunityDetail, AdminReportDetail, AdminReportRow, AdminRoom, AdminRoomDetail, AdminUserDetail,
  AdminUserRow, AppealStatus, AppealSummary, AuditEntry, DashboardStats, DemoCounts, EconomyOverview, Evidence, FeatureSwitches, GameSwitchState, MatchGame, MatchNumbers, HistoryEntry, ModerationActionEntry, MutedPerson, PerfSummary, PlanUsage,
  MyReport, Person, ReportNote, RewardConfig, ReportReason, ReportStatus, ReportTargetKind, Restriction, RestrictionKind, SecurityEvent, SecuritySeverity, SecurityStatus,
  StaffMember, StaffRole, SubmitReportResult, UserStatus, WalletTx,
} from '../types/index.ts';

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const int = (v: unknown, fb = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : fb);
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);
const nstr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const pick = <T extends string>(list: readonly T[], v: unknown, fb: T): T => (list.includes(v as T) ? (v as T) : fb);

const kind = (v: unknown): ReportTargetKind => pick(REPORT_TARGET_KINDS, v, 'user');
const rstatus = (v: unknown): ReportStatus => pick(REPORT_STATUSES, v, 'pending');
const rkind = (v: unknown): RestrictionKind => pick(RESTRICTION_KINDS, v, 'suspended');
const role = (v: unknown): StaffRole | null => (v === 'admin' || v === 'moderator' || v === 'support' ? v : null);
const ustatus = (v: unknown): UserStatus => (v === 'suspended' || v === 'restricted' ? v : 'active');
const appealStatus = (v: unknown): AppealStatus => (v === 'approved' || v === 'rejected' ? v : 'pending');
const severity = (v: unknown): SecuritySeverity => pick(SECURITY_SEVERITIES, v, 'low');
const secStatus = (v: unknown): SecurityStatus => pick(SECURITY_STATUSES, v, 'open');

/** `{ error: 'forbidden' }` is how a staff function says no without rolling back its own audit log (see the migration). */
export function deniedCode(raw: unknown): string | null {
  const r = obj(raw);
  return typeof r.error === 'string' ? r.error : null;
}

export function mapPerson(v: unknown): Person | null {
  const p = obj(v);
  if (typeof p.id !== 'string') return null;
  return { id: p.id, username: nstr(p.username), displayName: nstr(p.display_name), avatarUrl: nstr(p.avatar_url) };
}

/** A name for a person card: display name, then @username, then a short id (deleted profiles keep their id only). */
export function personLabel(p: Person | null): string {
  if (!p) return '—';
  return p.displayName || (p.username ? `@${p.username}` : p.id.slice(0, 8));
}

export function mapReasons(raw: unknown): ReportReason[] {
  return arr(raw).map(obj).filter((r) => typeof r.id === 'string').map((r) => ({ id: r.id as string, severity: int(r.severity, 1) }));
}

export function mapSubmit(raw: unknown): SubmitReportResult {
  const r = obj(raw);
  return { id: str(r.id), duplicate: r.duplicate === true };
}

export function mapMyReports(raw: unknown): MyReport[] {
  return arr(raw).map(obj).filter((r) => typeof r.id === 'string').map((r) => ({
    id: r.id as string, targetKind: kind(r.target_kind), reasonId: str(r.reason_id, 'other'), status: rstatus(r.status),
    createdAt: str(r.created_at), updatedAt: str(r.updated_at), target: mapPerson(r.target),
  }));
}

function mapAppealSummary(v: unknown): AppealSummary | null {
  const a = obj(v);
  if (typeof a.id !== 'string') return null;
  return { id: a.id, status: appealStatus(a.status), createdAt: str(a.created_at), decision: nstr(a.decision), reviewedAt: nstr(a.reviewed_at) };
}

export function mapRestriction(v: unknown): Restriction {
  const r = obj(v);
  const out: Restriction = {
    id: str(r.id), kind: rkind(r.kind), startsAt: str(r.starts_at), endsAt: nstr(r.ends_at), reason: str(r.reason), createdAt: str(r.created_at),
    revokedAt: nstr(r.revoked_at), revokeReason: nstr(r.revoke_reason), active: r.active === true, appeal: mapAppealSummary(r.appeal),
  };
  if ('created_by' in r) out.createdBy = mapPerson(r.created_by);
  if ('report_id' in r) out.reportId = nstr(r.report_id);
  return out;
}

export function mapRestrictions(raw: unknown): Restriction[] {
  return arr(raw).map(mapRestriction).filter((r) => r.id !== '');
}

export function mapAccountStatus(raw: unknown): AccountStatus {
  const r = obj(raw);
  return { staffRole: role(r.staff_role), suspended: r.suspended === true, restrictions: mapRestrictions(r.restrictions) };
}

export function mapMuted(raw: unknown): MutedPerson[] {
  return arr(raw).map((v) => {
    const p = mapPerson(v);
    return p ? { ...p, mutedAt: str(obj(v).muted_at), ...(typeof obj(v).expires_at === 'string' ? { expiresAt: obj(v).expires_at as string } : {}) } : null;
  }).filter((p): p is MutedPerson => p !== null);
}

export function mapStaffRole(raw: unknown): StaffRole | null {
  return role(raw);
}

// ---- staff ----

export function mapDashboard(raw: unknown): DashboardStats {
  const r = obj(raw);
  return {
    role: role(r.role) ?? 'moderator', usersTotal: int(r.users_total), usersInside: int(r.users_inside), usersActive24h: int(r.users_active_24h), usersNew7d: int(r.users_new_7d),
    usersSuspended: int(r.users_suspended), usersRestricted: int(r.users_restricted), reportsPending: int(r.reports_pending), reportsInReview: int(r.reports_in_review),
    reportsEscalated: int(r.reports_escalated), appealsPending: int(r.appeals_pending), communitiesActive: int(r.communities_active), roomsActive: int(r.rooms_active),
    eventsActive: int(r.events_active), securityOpen: int(r.security_open), securityHigh: int(r.security_high), actions24h: int(r.actions_24h),
    generatedAt: str(r.generated_at),
  };
}

export function mapAdminUsers(raw: unknown): AdminUserRow[] {
  return arr(raw).map((v) => {
    const p = mapPerson(v);
    if (!p) return null;
    const r = obj(v);
    return { ...p, createdAt: str(r.created_at), status: ustatus(r.status), staffRole: role(r.staff_role), openReports: int(r.open_reports) };
  }).filter((u): u is AdminUserRow => u !== null);
}

function mapAction(v: unknown): ModerationActionEntry {
  const a = obj(v);
  const scope = a.scope === 'room' || a.scope === 'community' || a.scope === 'chat' ? a.scope : 'platform';
  return {
    id: int(a.id), scope, scopeId: nstr(a.scope_id), action: str(a.action), reason: nstr(a.reason), actor: mapPerson(a.actor), target: mapPerson(a.target),
    createdAt: str(a.created_at),
  };
}

export function mapActions(raw: unknown): ModerationActionEntry[] {
  return arr(raw).map(mapAction);
}

export function mapUserDetail(raw: unknown): AdminUserDetail {
  const r = obj(raw);
  const w = r.wallet && typeof r.wallet === 'object' ? obj(r.wallet) : null;
  return {
    person: mapPerson(r.person) ?? { id: '', username: null, displayName: null, avatarUrl: null },
    bio: nstr(r.bio), createdAt: str(r.created_at), lastSeenAt: nstr(r.last_seen_at), status: ustatus(r.status), staffRole: role(r.staff_role),
    restrictions: mapRestrictions(r.restrictions),
    reportsAgainst: arr(r.reports_against).map(obj).map((x) => ({
      id: str(x.id), targetKind: kind(x.target_kind), reasonId: str(x.reason_id, 'other'), status: rstatus(x.status), priority: int(x.priority, 2), createdAt: str(x.created_at),
    })),
    reportsBy: int(r.reports_by), friends: int(r.friends), actions: mapActions(r.actions), securityEvents: int(r.security_events),
    wallet: w ? { balance: int(w.balance), totalEarned: int(w.total_earned), totalSpent: int(w.total_spent) } : null,
  };
}

export function mapReportRow(v: unknown): AdminReportRow {
  const r = obj(v);
  return {
    id: str(r.id), targetKind: kind(r.target_kind), targetId: str(r.target_id), contextId: nstr(r.context_id), reasonId: str(r.reason_id, 'other'),
    status: rstatus(r.status), priority: int(r.priority, 2), source: r.source === 'chat_report' ? 'chat_report' : 'app', createdAt: str(r.created_at),
    updatedAt: str(r.updated_at), resolvedAt: nstr(r.resolved_at), description: nstr(r.description), resolution: nstr(r.resolution),
    reporter: mapPerson(r.reporter), targetUser: mapPerson(r.target_user), assignedTo: mapPerson(r.assigned_to), reportsOnTarget: int(r.reports_on_target, 1),
  };
}

export function mapReportRows(raw: unknown): AdminReportRow[] {
  return arr(raw).map(mapReportRow).filter((r) => r.id !== '');
}

const detail = (v: unknown): Record<string, unknown> => obj(v);

export function mapReportDetail(raw: unknown): AdminReportDetail {
  const r = obj(raw);
  const evidence: Evidence[] = arr(r.evidence).map(obj).map((e) => ({
    id: str(e.id), kind: str(e.kind), refId: nstr(e.ref_id), snapshot: detail(e.snapshot), createdAt: str(e.created_at),
  }));
  const notes: ReportNote[] = arr(r.notes).map(obj).map((n) => ({ id: str(n.id), author: mapPerson(n.author), body: str(n.body), createdAt: str(n.created_at) }));
  const history: HistoryEntry[] = arr(r.history).map(obj).map((h) => ({ action: str(h.action), actor: mapPerson(h.actor), detail: detail(h.detail), createdAt: str(h.created_at) }));
  return { ...mapReportRow(raw), evidence, notes, history, targetStatus: r.target_status === null || r.target_status === undefined ? null : ustatus(r.target_status) };
}

export function mapAppeals(raw: unknown): AdminAppeal[] {
  return arr(raw).map(obj).filter((a) => typeof a.id === 'string').map((a) => ({
    id: a.id as string, status: appealStatus(a.status), body: str(a.body), createdAt: str(a.created_at), decision: nstr(a.decision), reviewedAt: nstr(a.reviewed_at),
    user: mapPerson(a.user), reviewedBy: mapPerson(a.reviewed_by), restriction: mapRestriction(a.restriction),
  }));
}

export function mapSecurityEvents(raw: unknown): SecurityEvent[] {
  return arr(raw).map(obj).map((s) => ({
    id: int(s.id), kind: str(s.kind), severity: severity(s.severity), user: mapPerson(s.user), resourceKind: nstr(s.resource_kind), resourceId: nstr(s.resource_id),
    detail: detail(s.detail), status: secStatus(s.status), resolution: nstr(s.resolution), resolvedBy: mapPerson(s.resolved_by), resolvedAt: nstr(s.resolved_at),
    createdAt: str(s.created_at),
  }));
}

export function mapAudit(raw: unknown): AuditEntry[] {
  return arr(raw).map(obj).map((l) => ({
    id: int(l.id), action: str(l.action), actor: mapPerson(l.actor), resourceKind: str(l.resource_kind), resourceId: nstr(l.resource_id), detail: detail(l.detail),
    createdAt: str(l.created_at), target: mapPerson(l.target),
  }));
}

export function mapRooms(raw: unknown): AdminRoom[] {
  return arr(raw).map(obj).filter((r) => typeof r.id === 'string').map((r) => ({
    id: r.id as string, name: str(r.name), venueId: str(r.venue_id), status: str(r.status), access: str(r.access), maxCapacity: int(r.max_capacity),
    createdAt: str(r.created_at), host: mapPerson(r.host), participants: int(r.participants), moderators: int(r.moderators), bans: int(r.bans),
    openReports: int(r.open_reports),
  }));
}

export function mapRoomDetail(raw: unknown): AdminRoomDetail {
  const r = obj(raw);
  return {
    id: str(r.id), name: str(r.name), venueId: str(r.venue_id), status: str(r.status), access: str(r.access), createdAt: str(r.created_at), host: mapPerson(r.host),
    participants: arr(r.participants).map((v) => {
      const p = mapPerson(v);
      const x = obj(v);
      return p ? { ...p, joinedAt: str(x.joined_at), mutedUntil: nstr(x.muted_until), moderator: x.moderator === true } : null;
    }).filter((p): p is AdminRoomDetail['participants'][number] => p !== null),
    bans: arr(r.bans).map((v) => {
      const p = mapPerson(v);
      const x = obj(v);
      return p ? { ...p, reason: nstr(x.reason), expiresAt: nstr(x.expires_at) } : null;
    }).filter((p): p is AdminRoomDetail['bans'][number] => p !== null),
    history: mapActions(r.history),
  };
}

export function mapCommunities(raw: unknown): AdminCommunity[] {
  return arr(raw).map(obj).filter((c) => typeof c.id === 'string').map((c) => ({
    id: c.id as string, name: str(c.name), slug: str(c.slug), visibility: str(c.visibility), memberCount: int(c.member_count), createdAt: str(c.created_at),
    closedAt: nstr(c.closed_at), owner: mapPerson(c.owner), staff: int(c.staff), banned: int(c.banned), openReports: int(c.open_reports),
  }));
}

export function mapCommunityDetail(raw: unknown): AdminCommunityDetail {
  const c = obj(raw);
  return {
    id: str(c.id), name: str(c.name), slug: str(c.slug), visibility: str(c.visibility), memberCount: int(c.member_count), createdAt: str(c.created_at),
    closedAt: nstr(c.closed_at), owner: mapPerson(c.owner),
    staff: arr(c.staff).map((v) => {
      const p = mapPerson(v);
      return p ? { ...p, role: str(obj(v).role) } : null;
    }).filter((p): p is AdminCommunityDetail['staff'][number] => p !== null),
    restricted: arr(c.restricted).map((v) => {
      const p = mapPerson(v);
      const x = obj(v);
      return p ? { ...p, status: str(x.status), mutedUntil: nstr(x.muted_until) } : null;
    }).filter((p): p is AdminCommunityDetail['restricted'][number] => p !== null),
    history: mapActions(c.history),
  };
}

export function mapEconomyOverview(raw: unknown): EconomyOverview {
  const r = obj(raw);
  return {
    available: r.available === true, coinsInCirculation: int(r.coins_in_circulation), wallets: int(r.wallets), tx24h: int(r.tx_24h), earned24h: int(r.earned_24h),
    spent24h: int(r.spent_24h), gifts24h: int(r.gifts_24h), adminAdjustments30d: int(r.admin_adjustments_30d), flags7d: int(r.flags_7d), items: int(r.items),
    topEarners24h: arr(r.top_earners_24h).map((v) => {
      const p = mapPerson(v);
      return p ? { ...p, earned: int(obj(v).earned) } : null;
    }).filter((p): p is EconomyOverview['topEarners24h'][number] => p !== null),
    recentFlags: arr(r.recent_flags).map(obj).map((f) => ({ id: int(f.id), kind: str(f.kind), gameId: nstr(f.game_id), day: str(f.day), user: mapPerson(f.user) })),
  };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function mapPerf(raw: unknown): PerfSummary {
  const r = obj(raw);
  const pace = (x: J) => ({ samples: int(x.samples), fps: num(x.fps), slow: int(x.slow), stops: num(x.stops) });
  return {
    samples: int(r.samples), installs: int(r.installs),
    areas: arr(r.areas).map(obj).filter((a) => typeof a.area === 'string').map((a) => ({
      area: a.area as string, installs: int(a.installs), ...pace(a), longestMs: int(a.ms), loadMs: int(a.load), lastAt: nstr(a.last),
      chips: arr(a.chips).map(obj).map((c) => ({ chip: str(c.chip, 'unknown'), ...pace(c), level: nstr(c.level) })),
    })),
  };
}

export function mapSwitches(raw: unknown): FeatureSwitches {
  const r = obj(raw);
  const games: Record<string, GameSwitchState> = {};
  for (const [id, state] of Object.entries(obj(r.games))) if (state === 'staff' || state === 'off') games[id] = state;
  const notes: Record<string, string> = {};
  for (const [key, words] of Object.entries(obj(r.notes))) if (typeof words === 'string') notes[key] = words;
  return { disabled: arr(r.disabled_features).filter((x): x is string => typeof x === 'string'), games, notes };
}

export function mapUsage(raw: unknown): PlanUsage {
  const r = obj(raw);
  return {
    databaseBytes: num(r.database_bytes), storageBytes: num(r.storage_bytes), files: int(r.files), activeMonth: int(r.active_month), phones: int(r.phones),
    buckets: arr(r.buckets).map(obj).map((b) => ({ name: str(b.name), files: int(b.files), bytes: num(b.bytes) })),
    tables: arr(r.tables).map(obj).map((x) => ({ name: str(x.name), bytes: num(x.bytes) })),
    filesCheckedAt: nstr(r.files_checked_at),
  };
}

export function mapMatchNumbers(raw: unknown): MatchNumbers {
  const r = obj(raw);
  return { wait: int(r.wait_s), extra: int(r.extra_s), extras: int(r.extras), vote: int(r.vote_s), openAt: int(r.open_at), alone: int(r.alone_s) };
}

export function mapMatch(raw: unknown): MatchGame[] {
  const maybe = (v: unknown) => (typeof v === 'number' ? v : null);
  return arr(obj(raw).games).map(obj).filter((g) => typeof g.game_id === 'string').map((g) => {
    const h = g.hall ? obj(g.hall) : null;
    return {
      gameId: g.game_id as string, searches: int(g.searches), people: int(g.people), found: int(g.found), gaveUp: int(g.gave_up), wait: maybe(g.wait_s),
      hours: arr(g.hours).map(obj).map((x) => ({ hour: int(x.hour), n: int(x.n) })),
      hall: h && {
        matches: int(h.matches), people: maybe(h.people), withBots: int(h.with_bots), waited: maybe(h.waited_s), votes: int(h.votes), bots: int(h.bots), plain: int(h.plain), more: int(h.more),
        left: int(h.left), lost: int(h.lost), seats: int(h.seats), numbers: mapMatchNumbers(h.numbers), standard: mapMatchNumbers(h.standard),
      },
    };
  });
}

export function mapWalletTxs(raw: unknown): WalletTx[] {
  return arr(raw).map(obj).map((t) => ({
    id: int(t.id), user: mapPerson(t.user), amount: int(t.amount), balanceAfter: int(t.balance_after), type: str(t.type), gameId: nstr(t.game_id), createdAt: str(t.created_at),
  }));
}

export function mapRewardConfigs(raw: unknown): RewardConfig[] {
  return arr(raw).map(obj).filter((c) => typeof c.game_id === 'string').map((c) => ({
    gameId: c.game_id as string, version: int(c.version, 1), eligible: c.eligible !== false, participationXp: int(c.participation_xp), winXp: int(c.win_xp),
    coinParticipation: int(c.coin_participation), coinWin: int(c.coin_win), dailyCoinCap: typeof c.daily_coin_cap === 'number' ? c.daily_coin_cap : null,
  }));
}

export function mapStaff(raw: unknown): StaffMember[] {
  return arr(raw).map((v) => {
    const p = mapPerson(v);
    const x = obj(v);
    const r = role(x.role);
    return p && r ? { ...p, role: r, since: str(x.since) } : null;
  }).filter((s): s is StaffMember => s !== null);
}

/** The cursor of the next page: the last row's created_at (or id) when the page was full, else none. */
export function nextCursor<T>(rows: readonly T[], pageSize: number, key: (row: T) => string | number): string | number | undefined {
  return rows.length >= pageSize && rows.length > 0 ? key(rows[rows.length - 1] as T) : undefined;
}

export function mapDemoCounts(raw: unknown): DemoCounts {
  const r = obj(raw);
  return { accounts: int(r.accounts), posts: int(r.posts), comments: int(r.comments), communities: int(r.communities), events: int(r.events) };
}
