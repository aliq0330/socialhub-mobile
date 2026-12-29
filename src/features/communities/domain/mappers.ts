import type {
  ChannelAccess,
  ChannelPreview,
  ChannelType,
  Community,
  CommunityCategory,
  CommunityChannel,
  CommunityInvite,
  CommunityMember,
  CommunityReport,
  CommunityRole,
  CommunityVisibility,
  JoinRequest,
  MemberStatus,
  MyInvite,
} from '../types/index.ts';
import { CATEGORIES } from '../types/index.ts';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ROLES: readonly CommunityRole[] = ['owner', 'admin', 'moderator', 'member'];
const role = (v: unknown): CommunityRole | null => (typeof v === 'string' && (ROLES as readonly string[]).includes(v) ? (v as CommunityRole) : null);
const VIS: readonly CommunityVisibility[] = ['public', 'private', 'invite_only'];
const CHANNEL_TYPES: readonly ChannelType[] = ['text', 'announcement', 'voice', 'event', 'media'];
const ACCESS: readonly ChannelAccess[] = ['everyone', 'roles', 'admins', 'invited'];

export function mapCommunity(raw: unknown): Community {
  const c = obj(raw);
  const category = str(c.category) as CommunityCategory | null;
  const vis = str(c.visibility) as CommunityVisibility | null;
  const status = str(c.my_status);
  return {
    id: str(c.id) ?? '',
    name: str(c.name) ?? '',
    slug: str(c.slug) ?? '',
    description: str(c.description),
    avatarPath: str(c.avatar_path),
    coverPath: str(c.cover_path),
    category: category && CATEGORIES.includes(category) ? category : 'other',
    visibility: vis && VIS.includes(vis) ? vis : 'public',
    memberCount: num(c.member_count) ?? 0,
    createdAt: str(c.created_at) ?? '',
    myRole: role(c.my_role),
    myStatus: (status === 'active' || status === 'banned' ? status : 'none') as MemberStatus,
    requestStatus: str(c.request_status),
    ...(typeof c.discoverable === 'boolean' ? { discoverable: c.discoverable } : {}),
    rules: str(c.rules),
    ownerId: str(c.owner_id),
    full: c.full !== false,
  };
}

export function mapChannel(raw: unknown): CommunityChannel {
  const c = obj(raw);
  const type = str(c.type) as ChannelType | null;
  const access = str(c.access) as ChannelAccess | null;
  return {
    id: str(c.id) ?? '',
    conversationId: str(c.conversation_id) ?? '',
    name: str(c.name) ?? '',
    description: str(c.description),
    type: type && CHANNEL_TYPES.includes(type) ? type : 'text',
    position: num(c.position) ?? 0,
    access: access && ACCESS.includes(access) ? access : 'everyone',
    allowedRoles: arr(c.allowed_roles).map(role).filter((r): r is CommunityRole => r !== null),
    whoCanPost: str(c.who_can_post) ?? 'everyone',
    reactionsEnabled: c.reactions_enabled !== false,
    eventId: str(c.event_id),
    canPost: c.can_post === true,
    lastMessageAt: str(c.last_message_at),
    hasUnread: c.has_unread === true,
    isMuted: c.is_muted === true,
  };
}

export function mapMember(raw: unknown): CommunityMember {
  const m = obj(raw);
  return {
    userId: str(m.user_id) ?? '',
    role: role(m.role) ?? 'member',
    status: m.status === 'banned' ? 'banned' : 'active',
    joinedAt: str(m.joined_at) ?? '',
    mutedUntil: str(m.muted_until),
    username: str(m.username) ?? '',
    displayName: str(m.display_name),
    avatarUrl: str(m.avatar_url),
  };
}

export function mapJoinRequest(raw: unknown): JoinRequest {
  const r = obj(raw);
  return { id: str(r.id) ?? '', userId: str(r.user_id) ?? '', message: str(r.message), createdAt: str(r.created_at) ?? '', username: str(r.username) ?? '', displayName: str(r.display_name), avatarUrl: str(r.avatar_url) };
}

export function mapInvite(raw: unknown): CommunityInvite {
  const i = obj(raw);
  const max = num(i.max_uses);
  return { id: str(i.id) ?? '', expiresAt: str(i.expires_at), usesLeft: max === null ? null : Math.max(0, max - (num(i.use_count) ?? 0)), revokedAt: str(i.revoked_at), createdAt: str(i.created_at) ?? '' };
}

export function mapMyInvite(raw: unknown): MyInvite {
  const i = obj(raw);
  return { id: str(i.id) ?? '', community: mapCommunity(i.community), createdAt: str(i.created_at) ?? '' };
}

export function mapReport(raw: unknown): CommunityReport {
  const r = obj(raw);
  const m = obj(r.message);
  const sender = obj(m.sender);
  return {
    id: str(r.id) ?? '',
    reason: str(r.reason) ?? 'other',
    details: str(r.details),
    status: str(r.status) ?? 'open',
    createdAt: str(r.created_at) ?? '',
    channelName: str(r.channel_name),
    reporterName: str(r.reporter_name),
    messageId: str(m.id),
    messageContent: str(m.content),
    senderName: str(sender.display_name) ?? str(sender.username),
  };
}

export function mapPreview(raw: unknown): ChannelPreview {
  const p = obj(raw);
  return {
    channelId: str(p.channel_id) ?? '',
    senderName: str(p.sender_name),
    content: str(p.content),
    type: str(p.message_type),
    unread: num(p.unread) ?? 0,
    images: num(p.images) ?? 0,
  };
}

/** The venue picture a community without its own cover shows. */
export const CATEGORY_VENUES: Record<CommunityCategory, string> = {
  gaming: 'game-arcade', music: 'concert-arena', tech: 'cinema-hall', learning: 'cafe', creators: 'park',
  social: 'cafe', sports: 'stadium', art: 'festival', other: 'park',
};

/** Tab icon and accent for a category. */
export const CATEGORY_ICONS: Record<CommunityCategory, string> = {
  gaming: 'game-controller', music: 'musical-notes', tech: 'code-slash', learning: 'school', creators: 'camera',
  social: 'people', sports: 'football', art: 'color-palette', other: 'sparkles',
};

export function accentIndex(name: string, palette = 5): number {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h) % palette;
}
