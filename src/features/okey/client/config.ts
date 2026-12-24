import { GAMES_URL } from '../../../core/relay/addresses.ts';

/**
 * Where the Okey game server runs. The address is public (like the Supabase URL); the server checks the Supabase login of every
 * connection itself. Order: the address the person saved in the lobby > `EXPO_PUBLIC_OKEY_SERVER_URL` of the build > the default
 * (docs/OKEY.md).
 */
export const DEFAULT_SERVER_URL = `${GAMES_URL}/okey`;

let saved: string | null = null;

/** True for a WebSocket address (`ws://` or `wss://`, a host, no spaces). */
export function isServerUrl(v: string): boolean {
  return /^wss?:\/\/[^\s/]+(\/\S*)?$/.test(v.trim());
}

/** Sets (or clears, with null) the address saved on this phone. Invalid values are ignored. */
export function setSavedServerUrl(v: string | null): void {
  saved = v !== null && isServerUrl(v) ? v.trim() : null;
}
export function savedServerUrl(): string | null { return saved; }

/** The address someone set (on this phone or in the build); null = the default. */
function configuredServerUrl(): string | null {
  if (saved) return saved;
  const env = process.env.EXPO_PUBLIC_OKEY_SERVER_URL?.trim();
  return env && isServerUrl(env) ? env : null;
}

export function okeyServerUrl(): string {
  return configuredServerUrl() ?? DEFAULT_SERVER_URL;
}
