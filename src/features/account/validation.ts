import type { ImageKind } from './types/index.ts';
import { translate } from '../../core/i18n/translate.ts';

/**
 * Client-side input rules. They give instant feedback only: the database and Supabase Auth
 * enforce the same rules, so skipping this layer never lets bad data in.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MAX = 60;
export const BIO_MAX = 280;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const IMAGE_MIME_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_MAX_BYTES: Record<ImageKind, number> = {
  avatar: 5 * 1024 * 1024,
  cover: 8 * 1024 * 1024,
};

/** Keep in sync with `public.is_reserved_username` in the migration. */
const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator', 'mod', 'staff', 'team',
  'official', 'socialhub', 'security', 'abuse', 'null', 'undefined', 'me', 'you', 'user', 'users',
  'settings', 'login', 'logout', 'signup', 'api',
]);

/** Lower-case, trimmed, without a leading "@". The form stored in the database. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

/** Returns an error message, or `null` when valid. */
export function validateUsername(raw: string): string | null {
  const name = normalizeUsername(raw);
  if (name.length === 0) return translate('profile.validateUsername.chooseUsername');
  if (name.length < USERNAME_MIN) return translate('profile.validation.useLeastCharacters', { min: USERNAME_MIN });
  if (name.length > USERNAME_MAX) return translate('profile.validation.useMostCharacters', { max: USERNAME_MAX });
  if (!/^[a-z0-9_]+$/.test(name)) return translate('profile.validateUsername.useOnlyLettersNumbersUnderscores');
  if (RESERVED_USERNAMES.has(name)) return translate('profile.validateUsername.usernameReserved');
  return null;
}

export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (email.length === 0) return translate('profile.validateEmail.enterEmailAddress');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return translate('profile.validateEmail.enterValidEmailAddress');
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN) return translate('profile.validation.useLeastCharacters', { min: PASSWORD_MIN });
  if (password.length > PASSWORD_MAX) return translate('profile.validation.useMostCharacters', { max: PASSWORD_MAX });
  if (!/[A-Za-z]/.test(password)) return translate('profile.validatePassword.includeLeastOneLetter');
  if (!/[0-9]/.test(password)) return translate('profile.validatePassword.includeLeastOneNumber');
  return null;
}

/** 0..1, for the bar under a new password: one quarter each for length, a letter, a digit and a long or mixed password. */
export function passwordStrength(password: string): number {
  if (!password) return 0;
  const marks = [password.length >= PASSWORD_MIN, /[A-Za-z]/.test(password), /[0-9]/.test(password), password.length >= 12 || /[^A-Za-z0-9]/.test(password)];
  return marks.filter(Boolean).length / marks.length;
}

export function validateDisplayName(raw: string): string | null {
  const name = raw.trim();
  if (name.length === 0) return translate('profile.validateDisplayName.enterName');
  if (name.length > DISPLAY_NAME_MAX) return translate('profile.validation.useMostCharacters', { max: DISPLAY_NAME_MAX });
  return null;
}

export function validateBio(raw: string): string | null {
  return raw.trim().length > BIO_MAX ? translate('profile.validation.useMostCharacters', { max: BIO_MAX }) : null;
}

/** `sizeBytes: null` (unknown) passes; the server enforces the real limit. */
export function validateImage(image: { mimeType: string | null; sizeBytes: number | null }, kind: ImageKind): string | null {
  if (!image.mimeType || !IMAGE_MIME_TYPES.includes(image.mimeType.toLowerCase())) {
    return translate('profile.validateImage.chooseJPEGPNGWebPImage');
  }
  const limit = IMAGE_MAX_BYTES[kind];
  if (image.sizeBytes !== null && image.sizeBytes > limit) {
    return translate('profile.validation.imageTooLargeLimitMB', { value: Math.round(limit / (1024 * 1024)) });
  }
  return null;
}

export function extensionForMime(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}
