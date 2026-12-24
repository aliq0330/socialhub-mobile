/**
 * Typed access to public environment variables.
 *
 * Expo inlines `process.env.EXPO_PUBLIC_*` at build time, but only when the
 * variable is referenced by its full literal name, so do not destructure or
 * index `process.env` dynamically here.
 */

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const rawSupabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
const rawAssetBaseUrl = process.env.EXPO_PUBLIC_ASSET_BASE_URL?.trim() ?? '';
const rawMovementProvider = process.env.EXPO_PUBLIC_MOVEMENT_PROVIDER?.trim() ?? '';
const rawRoomsUrl = process.env.EXPO_PUBLIC_ROOMS_URL?.trim() ?? '';
const rawGamesLiveProvider = process.env.EXPO_PUBLIC_GAMES_LIVE_PROVIDER?.trim() ?? '';
const rawHintsProvider = process.env.EXPO_PUBLIC_HINTS_PROVIDER?.trim() ?? '';
const rawErrorReportingDsn = process.env.EXPO_PUBLIC_ERROR_REPORTING_DSN?.trim() ?? '';
const rawAppEnv = process.env.EXPO_PUBLIC_APP_ENV?.trim() ?? '';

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

/**
 * Optional CDN / object-store address for public files (`src/core/assets`). Empty or invalid = files are served from Supabase Storage.
 * Only https is accepted.
 */
export const assetBaseUrl: string | null = /^https:\/\/[^\s/]+/i.test(rawAssetBaseUrl) ? rawAssetBaseUrl : null;

/** Which realtime transport moves players in a room (`src/features/world/services/transportProvider.ts`). Empty = `cloudflare`. */
export const movementProviderRequest: string = rawMovementProvider;

/** Address of the room relay on Cloudflare (`server/rooms/`). Public; only `wss` is accepted, anything else means the deployed one. */
export const roomsUrl: string = /^wss:\/\/[^\s/]+/i.test(rawRoomsUrl) ? rawRoomsUrl : 'wss://socialhub-rooms.aliq0330.workers.dev';

/** Who carries the live pictures of the games (ghosts of a race, a live drawing): the relay above, or `supabase` as the way back. */
export const gamesLiveProvider: 'cloudflare' | 'supabase' = rawGamesLiveProvider.toLowerCase() === 'supabase' ? 'supabase' : 'cloudflare';

/**
 * Who brings the database's hints (new message, typing, a game changed: `src/core/relay/live.ts`): the relay above with Supabase Realtime
 * as its stand-in, or `supabase` alone.
 */
export const hintsProvider: 'cloudflare' | 'supabase' = rawHintsProvider.toLowerCase() === 'supabase' ? 'supabase' : 'cloudflare';

/** DSN of the error-reporting service (a public identifier, not a secret). Empty = none; reports then only go to the start-up trail. */
export const errorReportingDsn: string | null = /^https:\/\/[^\s/]+/i.test(rawErrorReportingDsn) ? rawErrorReportingDsn : null;

/** `development` | `staging` | `production` as set for the build (EAS environment variable). Empty = not set; see `appEnv.ts`. */
export const appEnvRequest: string = rawAppEnv;

/** The Supabase address exactly as configured (also when it was refused), for the start-up environment check. */
export const supabaseUrlRequest: string = rawSupabaseUrl;
