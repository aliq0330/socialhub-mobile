/**
 * Where the Okey game server runs. The address is public (like the Supabase URL); the server checks the Supabase login of every
 * connection itself. Set `EXPO_PUBLIC_OKEY_SERVER_URL` in the EAS environment to point a build at another server (docs/OKEY.md).
 */
const FALLBACK_URL = 'wss://okey-server.onrender.com/ws';

export function okeyServerUrl(): string {
  const v = process.env.EXPO_PUBLIC_OKEY_SERVER_URL?.trim();
  return v && /^wss?:\/\//.test(v) ? v : FALLBACK_URL;
}
