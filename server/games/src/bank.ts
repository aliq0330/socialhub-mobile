import type { Env } from './env.ts';

/** Asks the database through the Edge Function `okey-bank`, the only door for the tables (its own secret; the service key stays inside Supabase). */
export async function askBank(env: Env, fn: string, args: unknown): Promise<unknown> {
  const r = await fetch(env.BANK_URL ?? `${env.SUPABASE_URL}/functions/v1/okey-bank`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-okey-secret': env.OKEY_BANK_SECRET ?? '' },
    body: JSON.stringify({ fn, args }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 120)}`);
  return r.json();
}
