/**
 * Typed access to public environment variables.
 *
 * Expo inlines `process.env.EXPO_PUBLIC_*` at build time, but only when the
 * variable is referenced by its full literal name, so do not destructure or
 * index `process.env` dynamically here.
 */

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const rawSupabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

/** Reads the `role` claim of a JWT without verifying it. Used only as a safety check. */
function readJwtRole(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = JSON.parse(globalThis.atob(padded)) as { role?: unknown };
    return typeof json.role === 'string' ? json.role : null;
  } catch {
    return null;
  }
}

/** True for keys that must never ship inside a mobile app. */
function isSecretKey(key: string): boolean {
  return key.startsWith('sb_secret_') || readJwtRole(key) === 'service_role';
}

function isValidUrl(url: string): boolean {
  return /^https?:\/\/[^\s/]+/i.test(url);
}

export type SupabaseConfigStatus =
  | { configured: true; url: string; anonKey: string }
  | { configured: false; reason: 'missing' | 'invalid-url' | 'secret-key-rejected' };

function resolveSupabaseConfig(): SupabaseConfigStatus {
  if (!rawSupabaseUrl || !rawSupabaseAnonKey) return { configured: false, reason: 'missing' };
  if (!isValidUrl(rawSupabaseUrl)) return { configured: false, reason: 'invalid-url' };
  if (isSecretKey(rawSupabaseAnonKey)) {
    // Refuse to use it: a service-role key in a client bundle is a critical leak.
    console.error(
      '[SocialHub] EXPO_PUBLIC_SUPABASE_ANON_KEY contains a secret/service-role key. ' +
        'It was ignored. Use the public anon/publishable key and rotate the exposed key.',
    );
    return { configured: false, reason: 'secret-key-rejected' };
  }
  return { configured: true, url: rawSupabaseUrl, anonKey: rawSupabaseAnonKey };
}

export const supabaseConfig = resolveSupabaseConfig();
export const isSupabaseConfigured = supabaseConfig.configured;
