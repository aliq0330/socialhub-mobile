export type ThemePreference = 'dark' | 'light' | 'system';

/** What the UI may know about the signed-in user. Tokens never leave the service layer. */
export interface AuthUser {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
}

export interface AuthSession {
  user: AuthUser;
  /** Unix seconds, when known. */
  expiresAt: number | null;
}

export type AuthEvent =
  | 'INITIAL_SESSION'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | 'PASSWORD_RECOVERY';

export type OAuthProvider = 'google' | 'apple';

export interface Profile {
  id: string;
  username: string;
  displayName: string | null;
  bio: string | null;
  /** Optional town. Absent where the backend has no such column yet. */
  city?: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fields a user may change. `null` clears an optional field. */
export interface ProfileUpdate {
  username?: string;
  city?: string | null;
  displayName?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

/** What everybody who can search for somebody sees of them, also when the profile itself is for friends only. */
export interface ProfileCard {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** Friends we share. */
  mutual: number;
}

/** The numbers on a profile page, and (for a friend who shows it) the place they are in right now. */
export interface ProfileStats {
  friends: number;
  events: number;
  level: number;
  mutual: number;
  venueId: string | null;
  roomId: string | null;
}

export interface NotificationPreferences {
  /** The master switch: with it off only news about the account itself (a restriction, a removed post) arrives. */
  push: boolean;
  messages: boolean;
  groups: boolean;
  communities: boolean;
  mentions: boolean;
  friendRequests: boolean;
  venueInvites: boolean;
  gameInvites: boolean;
  eventReminders: boolean;
  /** Likes, comments and posts with a hashtag I follow. */
  posts: boolean;
  /** Gifts and new levels. */
  rewards: boolean;
}

export interface UserSettings {
  theme: ThemePreference;
  language: string;
  /** When the user explicitly chose `language`; null = never chosen (the app follows the device language). */
  languageChosenAt: string | null;
  notificationPreferences: NotificationPreferences;
  updatedAt: string | null;
}

export type ProfileVisibility = 'public' | 'friends' | 'private';
export type MessagePolicy = 'everyone' | 'friends' | 'nobody';

export interface PrivacySettings {
  profileVisibility: ProfileVisibility;
  showOnlineStatus: boolean;
  allowFriendRequests: boolean;
  allowMessages: MessagePolicy;
  /** Who may send me a room or event invitation. */
  allowInvites: MessagePolicy;
  /** Friends who see me online may also see which place I am in. */
  showLocation: boolean;
  /** People who are not my friends can find me by searching. */
  searchable: boolean;
  /** Everybody sees my profile frame; off: only people who may see my profile. */
  showFrame: boolean;
  /** Who may see my game statistics; missing while the server does not know the setting. */
  showGameStats?: ProfileVisibility;
  updatedAt: string | null;
}

export type ImageKind = 'avatar' | 'cover';

/** An image chosen on the device, before upload. */
export interface PickedImage {
  uri: string;
  mimeType: string | null;
  sizeBytes: number | null;
}

export interface UploadedImage {
  bucket: string;
  /** Path inside the bucket: `<user id>/<file>`. */
  path: string;
  publicUrl: string;
}

/** Where data comes from, so the UI never presents demo data as an account. */
export type ServiceSource = 'supabase' | 'mock';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  push: true,
  messages: true,
  groups: true,
  communities: true,
  mentions: true,
  friendRequests: true,
  venueInvites: true,
  gameInvites: true,
  eventReminders: true,
  posts: true,
  rewards: true,
};

/** Mirrors the column defaults in the database migration. */
export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  language: 'en',
  languageChosenAt: null,
  notificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
  updatedAt: null,
};

/** Restrictive on purpose; mirrors the database defaults. */
export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  profileVisibility: 'friends',
  showOnlineStatus: false,
  allowFriendRequests: true,
  allowMessages: 'friends',
  allowInvites: 'friends',
  showLocation: true,
  searchable: true,
  showFrame: true,
  showGameStats: 'friends',
  updatedAt: null,
};
