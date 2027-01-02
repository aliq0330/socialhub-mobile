/**
 * Phase 9 moderation types. The database (migration 20261219000000_trust_safety_phase9.sql) is the authority for every value here;
 * `domain/policy.ts` mirrors the lists and a test compares them with the migration.
 */

export type ReportTargetKind =
  | 'user' | 'profile' | 'message' | 'conversation' | 'community' | 'community_member'
  | 'room' | 'room_participant' | 'event' | 'game_room' | 'economy' | 'post' | 'comment';

export type ReportStatus = 'pending' | 'under_review' | 'escalated' | 'action_taken' | 'dismissed' | 'closed';

export type RestrictionKind = 'suspended' | 'chat' | 'social' | 'community' | 'room' | 'events' | 'games' | 'economy' | 'report';

/** `support` sees the panel, accounts and reports and may leave a note; only moderators and admins act. */
export type StaffRole = 'admin' | 'moderator' | 'support';

export type SecuritySeverity = 'low' | 'medium' | 'high' | 'critical';
export type SecurityStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';
export type AppealStatus = 'pending' | 'approved' | 'rejected';
export type UserStatus = 'active' | 'restricted' | 'suspended';

export interface Person {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ReportReason {
  id: string;
  severity: number;
}

/** What the person who reported something sees about it (no notes, no assignee, no reporter list). */
export interface MyReport {
  id: string;
  targetKind: ReportTargetKind;
  reasonId: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  target: Person | null;
}

export interface SubmitReportInput {
  targetKind: ReportTargetKind;
  targetId: string;
  reasonId: string;
  description?: string;
  /** Required for community_member (the community) and room_participant (the room). */
  contextId?: string;
  /** Extra messages of the same conversation (at most 5). */
  evidenceIds?: readonly string[];
}

export interface SubmitReportResult {
  id: string;
  duplicate: boolean;
}

export interface AppealSummary {
  id: string;
  status: AppealStatus;
  createdAt: string;
  decision: string | null;
  reviewedAt: string | null;
}

export interface Restriction {
  id: string;
  kind: RestrictionKind;
  startsAt: string;
  endsAt: string | null;
  reason: string;
  createdAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  active: boolean;
  appeal: AppealSummary | null;
  /** Staff views only. */
  createdBy?: Person | null;
  reportId?: string | null;
}

export interface AccountStatus {
  staffRole: StaffRole | null;
  suspended: boolean;
  restrictions: Restriction[];
}

export interface MutedPerson extends Person {
  mutedAt: string;
  /** When the mute ends by itself; absent = until lifted. */
  expiresAt?: string;
}

// ---- staff (admin panel) ----

export interface DashboardStats {
  role: StaffRole;
  usersTotal: number;
  /** Accounts in a room right now. */
  usersInside: number;
  usersActive24h: number;
  usersNew7d: number;
  usersSuspended: number;
  usersRestricted: number;
  reportsPending: number;
  reportsInReview: number;
  reportsEscalated: number;
  appealsPending: number;
  communitiesActive: number;
  roomsActive: number;
  eventsActive: number;
  securityOpen: number;
  securityHigh: number;
  actions24h: number;
  generatedAt: string;
}

export interface AdminUserRow extends Person {
  createdAt: string;
  status: UserStatus;
  staffRole: StaffRole | null;
  openReports: number;
}

export interface ModerationActionEntry {
  id: number;
  scope: 'platform' | 'room' | 'community' | 'chat';
  scopeId: string | null;
  action: string;
  reason: string | null;
  actor: Person | null;
  target: Person | null;
  createdAt: string;
}

export interface AdminUserDetail {
  person: Person;
  bio: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  status: UserStatus;
  staffRole: StaffRole | null;
  restrictions: Restriction[];
  reportsAgainst: Array<{ id: string; targetKind: ReportTargetKind; reasonId: string; status: ReportStatus; priority: number; createdAt: string }>;
  reportsBy: number;
  friends: number;
  actions: ModerationActionEntry[];
  securityEvents: number;
  wallet: { balance: number; totalEarned: number; totalSpent: number } | null;
}

export interface AdminReportRow {
  id: string;
  targetKind: ReportTargetKind;
  targetId: string;
  contextId: string | null;
  reasonId: string;
  status: ReportStatus;
  priority: number;
  source: 'app' | 'chat_report';
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  description: string | null;
  resolution: string | null;
  reporter: Person | null;
  targetUser: Person | null;
  assignedTo: Person | null;
  reportsOnTarget: number;
}

export interface Evidence {
  id: string;
  kind: string;
  refId: string | null;
  snapshot: Record<string, unknown>;
  createdAt: string;
}

export interface ReportNote {
  id: string;
  author: Person | null;
  body: string;
  createdAt: string;
}

export interface HistoryEntry {
  action: string;
  actor: Person | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

export interface AdminReportDetail extends AdminReportRow {
  evidence: Evidence[];
  notes: ReportNote[];
  history: HistoryEntry[];
  targetStatus: UserStatus | null;
}

export interface AdminAppeal {
  id: string;
  status: AppealStatus;
  body: string;
  createdAt: string;
  decision: string | null;
  reviewedAt: string | null;
  user: Person | null;
  reviewedBy: Person | null;
  restriction: Restriction;
}

export interface SecurityEvent {
  id: number;
  kind: string;
  severity: SecuritySeverity;
  user: Person | null;
  resourceKind: string | null;
  resourceId: string | null;
  detail: Record<string, unknown>;
  status: SecurityStatus;
  resolution: string | null;
  resolvedBy: Person | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  action: string;
  actor: Person | null;
  resourceKind: string;
  resourceId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
  /** The account acted on, when the entry is about one. */
  target: Person | null;
}

export interface AdminRoom {
  id: string;
  name: string;
  venueId: string;
  status: string;
  access: string;
  maxCapacity: number;
  createdAt: string;
  host: Person | null;
  participants: number;
  moderators: number;
  bans: number;
  openReports: number;
}

export interface AdminRoomDetail {
  id: string;
  name: string;
  venueId: string;
  status: string;
  access: string;
  createdAt: string;
  host: Person | null;
  participants: Array<Person & { joinedAt: string; mutedUntil: string | null; moderator: boolean }>;
  bans: Array<Person & { reason: string | null; expiresAt: string | null }>;
  history: ModerationActionEntry[];
}

export interface AdminCommunity {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  memberCount: number;
  createdAt: string;
  closedAt: string | null;
  owner: Person | null;
  staff: number;
  banned: number;
  openReports: number;
}

export interface AdminCommunityDetail {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  memberCount: number;
  createdAt: string;
  closedAt: string | null;
  owner: Person | null;
  staff: Array<Person & { role: string }>;
  restricted: Array<Person & { status: string; mutedUntil: string | null }>;
  history: ModerationActionEntry[];
}

export interface EconomyFlag {
  id: number;
  kind: string;
  gameId: string | null;
  day: string;
  user: Person | null;
}

export interface EconomyOverview {
  available: boolean;
  coinsInCirculation: number;
  wallets: number;
  tx24h: number;
  earned24h: number;
  spent24h: number;
  gifts24h: number;
  adminAdjustments30d: number;
  flags7d: number;
  topEarners24h: Array<Person & { earned: number }>;
  recentFlags: EconomyFlag[];
  /** Items on sale or unlockable. */
  items: number;
}

/** How smoothly 3D ran on one graphics chip (staff panel, "3D performance"). */
export interface PerfChip {
  chip: string;
  samples: number;
  fps: number;
  /** Share of the samples (%) that stayed under four fifths of the wanted pace. */
  slow: number;
  /** Stops a minute (a picture of a tenth of a second or more). */
  stops: number;
  /** The level the picture was mostly drawn at. */
  level: string | null;
}
export interface PerfArea extends Omit<PerfChip, 'chip' | 'level'> {
  /** A game ('dragon', 'dragon:lobby'), 'world', 'map' or 'home'. */
  area: string;
  installs: number;
  /** The longest picture (ms) in nine of ten samples, and how long the view took to open (ms). */
  longestMs: number;
  loadMs: number;
  /** When the last sample was taken. */
  lastAt: string | null;
  chips: PerfChip[];
}
export interface PerfSummary { samples: number; installs: number; areas: PerfArea[] }

/** What the free plan holds and how much of it is used (sums only). */
export type GameSwitchState = 'on' | 'staff' | 'off';

/** The switches of the staff panel (`admin_features`): what is closed for everybody, and what the closed pages say. */
export interface FeatureSwitches {
  disabled: readonly string[];
  games: Readonly<Record<string, GameSwitchState>>;
  /** By module id or `game:<game id>`. */
  notes: Readonly<Record<string, string>>;
}

export interface PlanUsage {
  databaseBytes: number;
  storageBytes: number;
  files: number;
  activeMonth: number;
  phones: number;
  buckets: { name: string; files: number; bytes: number }[];
  tables: { name: string; bytes: number }[];
  filesCheckedAt: string | null;
}

/** The numbers of a game's quick-match hall that an admin may change (docs/GAME-HALLS.md). Seconds, except `extras` and `openAt`. */
export interface MatchNumbers {
  wait: number;
  extra: number;
  extras: number;
  vote: number;
  openAt: number;
  alone: number;
}

export interface MatchHall {
  matches: number;
  /** Real people in a match, on average. */
  people: number | null;
  withBots: number;
  waited: number | null;
  votes: number;
  bots: number;
  plain: number;
  more: number;
  /** Went out of the hall themselves / their line was lost. */
  left: number;
  lost: number;
  seats: number;
  numbers: MatchNumbers;
  standard: MatchNumbers;
}

/** How quick match did in one game. `hall` is null in the games that are not on the arena server. */
export interface MatchGame {
  gameId: string;
  searches: number;
  people: number;
  found: number;
  gaveUp: number;
  wait: number | null;
  /** Busiest first, hours of Türkiye. */
  hours: { hour: number; n: number }[];
  hall: MatchHall | null;
}

/** What one game pays, as configured now. */
export interface RewardConfig {
  gameId: string;
  version: number;
  eligible: boolean;
  participationXp: number;
  winXp: number;
  coinParticipation: number;
  coinWin: number;
  dailyCoinCap: number | null;
}

export interface WalletTx {
  id: number;
  user: Person | null;
  amount: number;
  balanceAfter: number;
  type: string;
  gameId: string | null;
  createdAt: string;
}

export interface StaffMember extends Person {
  role: StaffRole;
  since: string;
}

export interface RestrictInput {
  userId: string;
  kind: RestrictionKind;
  /** null = permanent (admins only). */
  minutes: number | null;
  reason: string;
  reportId?: string | null;
}

export type ReportQueueFilter = 'open' | 'escalated' | 'mine' | 'unassigned' | 'all';

/** The demo content that is loaded now (all zero: none). */
export interface DemoCounts {
  accounts: number;
  posts: number;
  comments: number;
  communities: number;
  events: number;
}
