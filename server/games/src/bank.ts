import type { Env } from './env.ts';

const door = (env: Env, fn: string, args: unknown): Promise<Response> => fetch(env.BANK_URL ?? `${env.SUPABASE_URL}/functions/v1/okey-bank`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-okey-secret': env.OKEY_BANK_SECRET ?? '' },
  body: JSON.stringify({ fn, args }),
  signal: AbortSignal.timeout(8000),
});

/** A code of ours (`too_fast`) in an error answer, or null when there is only somebody else's text. */
export function codeOf(text: string, field: 'code' | 'message'): string | null {
  try {
    const m = (JSON.parse(text) as Record<string, unknown> | null)?.[field];
    return typeof m === 'string' && /^[a-z_]{3,40}$/.test(m) ? m : null;
  } catch {
    return null;
  }
}

/** Asks the database through the Edge Function `okey-bank`, the only door for the tables (its own secret; the service key stays inside Supabase). */
export async function askBank(env: Env, fn: string, args: unknown): Promise<unknown> {
  const r = await door(env, fn, args);
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 120)}`);
  return r.json();
}

/** The same, where a refusal of the database is an answer the player should read. */
export async function bankAnswer(env: Env, fn: string, args: unknown): Promise<{ ok: true; data: unknown } | { ok: false; code: string }> {
  const r = await door(env, fn, args);
  if (r.ok) return { ok: true, data: await r.json() };
  return { ok: false, code: codeOf(await r.text(), 'code') ?? 'server_error' };
}
