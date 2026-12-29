export type CommunityVisibility = 'public' | 'private' | 'invite_only';
export type CommunityCategory = 'gaming' | 'music' | 'tech' | 'learning' | 'creators' | 'social' | 'sports' | 'art' | 'other';
export type CommunityRole = 'owner' | 'admin' | 'moderator' | 'member';
export type MemberStatus = 'none' | 'active' | 'banned';
export type ChannelType = 'text' | 'announcement' | 'voice' | 'event' | 'media';
export type ChannelAccess = 'everyone' | 'roles' | 'admins' | 'invited';
export type DiscoverSort = 'popular' | 'new';

export const CATEGORIES: readonly CommunityCategory[] = ['gaming', 'music', 'tech', 'learning', 'creators', 'social', 'sports', 'art', 'other'];

/** A community as the lists and the header show it. `full` is false for private/invite-only ones I cannot see into. */
export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  avatarPath: string | null;
  coverPath: string | null;
  category: CommunityCategory;
  visibility: CommunityVisibility;
  memberCount: number;
  createdAt: string;
  myRole: CommunityRole | null;
  myStatus: MemberStatus;
  /** `pending` while my join request is waiting for an admin. */
  requestStatus: string | null;
  /** Shown in the public list; undefined when the server does not say (before migration 20270303000000). */
  discoverable?: boolean;
  rules: string | null;
  ownerId: string | null;
  full: boolean;
}

export interface CommunityChannel {
  id: string;
  conversationId: string;
  name: string;
  description: string | null;
  type: ChannelType;
  position: number;
  access: ChannelAccess;
  allowedRoles: CommunityRole[];
  whoCanPost: string;
  reactionsEnabled: boolean;
  eventId: string | null;
  canPost: boolean;
  lastMessageAt: string | null;
  hasUnread: boolean;
  isMuted: boolean;
}

export interface CommunityMember {
  userId: string;
  role: CommunityRole;
  status: 'active' | 'banned';
  joinedAt: string;
  mutedUntil: string | null;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface CommunityWaiting {
  requests: number | null;
  reports: number | null;
}

export interface JoinRequest {
  id: string;
  userId: string;
  message: string | null;
  createdAt: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface CommunityInvite {
  id: string;
  expiresAt: string | null;
  usesLeft: number | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface MyInvite {
  id: string;
  community: Community;
  createdAt: string;
}

export interface CommunityReport {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  channelName: string | null;
  reporterName: string | null;
  messageId: string | null;
  messageContent: string | null;
  senderName: string | null;
}

export interface CommunityDraft {
  name: string;
  description?: string | null;
  category: CommunityCategory;
  visibility: CommunityVisibility;
  rules?: string | null;
  discoverable?: boolean;
}

export interface ChannelDraft {
  name: string;
  type: ChannelType;
  description?: string | null;
  access?: ChannelAccess;
}

/** What a channel's row shows: the last message and how much of it is unread. */
export interface ChannelPreview {
  channelId: string;
  senderName: string | null;
  content: string | null;
  type: string | null;
  unread: number;
  images: number;
}

/** A picture chosen on the device for a community's cover or logo. */
export interface CommunityImage {
  uri: string;
  mimeType: string;
}
