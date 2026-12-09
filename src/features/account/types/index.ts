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
  avatarUrl: string | null;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fields a user may change. `null` clears an optional field. */
export interface ProfileUpdate {
  username?: string;
  displayName?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
}

export interface NotificationPreferences {
  push: boolean;
  email: boolean;
  mentions: boolean;
  friendRequests: boolean;
  venueInvites: boolean;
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
  email: true,
  mentions: true,
  friendRequests: true,
  venueInvites: true,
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
  updatedAt: null,
};
