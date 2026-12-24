import type { Env } from './env.ts';

/** The account behind a login, or null. The key is public; Supabase checks the token. */
export async function userOf(env: Env, token: string): Promise<string | null> {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const u = (await r.json()) as { id?: unknown };
  return typeof u.id === 'string' ? u.id : null;
}
