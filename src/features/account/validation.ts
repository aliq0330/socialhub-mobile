import type { ImageKind } from './types/index.ts';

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
  if (name.length === 0) return 'Choose a username.';
  if (name.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (name.length > USERNAME_MAX) return `Use at most ${USERNAME_MAX} characters.`;
  if (!/^[a-z0-9_]+$/.test(name)) return 'Use only letters, numbers and underscores.';
  if (RESERVED_USERNAMES.has(name)) return 'That username is reserved.';
  return null;
}

export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (email.length === 0) return 'Enter your email address.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (!/[A-Za-z]/.test(password)) return 'Include at least one letter.';
  if (!/[0-9]/.test(password)) return 'Include at least one number.';
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const name = raw.trim();
  if (name.length === 0) return 'Enter a name.';
  if (name.length > DISPLAY_NAME_MAX) return `Use at most ${DISPLAY_NAME_MAX} characters.`;
  return null;
}

export function validateBio(raw: string): string | null {
  return raw.trim().length > BIO_MAX ? `Use at most ${BIO_MAX} characters.` : null;
}

/** `sizeBytes: null` (unknown) passes; the server enforces the real limit. */
export function validateImage(image: { mimeType: string | null; sizeBytes: number | null }, kind: ImageKind): string | null {
  if (!image.mimeType || !IMAGE_MIME_TYPES.includes(image.mimeType.toLowerCase())) {
    return 'Choose a JPEG, PNG or WebP image.';
  }
  const limit = IMAGE_MAX_BYTES[kind];
  if (image.sizeBytes !== null && image.sizeBytes > limit) {
    return `The image is too large. The limit is ${Math.round(limit / (1024 * 1024))} MB.`;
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
