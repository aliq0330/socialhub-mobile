/*
 * account-delete: the only way an account is deleted (App Store guideline 5.1.1(v), Google Play account deletion policy).
 * The app sends the signed-in person's session and the username they typed back. This function, with the service role that exists
 * only on Supabase (never in the app or the repository):
 *   1. asks Auth who the caller is (the user id never comes from the request body),
 *   2. account_delete_begin: checks the typed username, hands over groups/communities, closes hosted rooms, blanks the person's
 *      messages and lists their files,
 *   3. removes those files from Storage,
 *   4. deletes the Auth user; every table cascades or anonymises (supabase/migrations/20261220000000_release_phase10.sql),
 *   5. account_delete_finish records the outcome (it refuses "completed" while the Auth user still exists).
 * A failure in 3 or 4 is recorded as failed and the person can try again; nothing is reported as done unless it is.
 * Kept free of Deno APIs so node --test runs it with a fake fetch.
 */

export interface Env {
  /** SUPABASE_URL of the project (set by the Edge runtime). */
  url: string;
  /** The service-role key (set by the Edge runtime; never in the repository). */
  serviceKey: string;
}

export const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const MAX_BODY = 2048;
/** Storage removes at most this many paths per request. */
export const STORAGE_BATCH = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKETS = new Set(['avatars', 'profile-covers', 'chat-images', 'chat-videos', 'chat-audio', 'chat-files', 'post-images', 'post-videos']);

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** The service key from the runtime: the legacy service_role key, or the first of the new secret keys. */
export function serviceKeyFrom(get: (name: string) => string | undefined): string {
  const legacy = get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    return Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

const STATUS: Record<string, number> = { confirm_mismatch: 400, invalid_input: 400, rate_limited: 429, not_found: 404 };

function admin(env: Env): Record<string, string> {
  return { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, 'Content-Type': 'application/json' };
}

async function rpc(env: Env, http: typeof fetch, name: string, args: Record<string, unknown>): Promise<{ ok: true; data: unknown } | { ok: false; code: string }> {
  const res = await http(`${env.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: admin(env), body: JSON.stringify(args) });
  const text = await res.text();
  if (res.ok) return { ok: true, data: text ? JSON.parse(text) : null };
  let code = 'server_error';
  try {
    const m = (JSON.parse(text) as { message?: unknown }).message;
    if (typeof m === 'string' && /^[a-z_]{3,40}$/.test(m)) code = m;
  } catch {
    // not JSON: keep server_error
  }
  return { ok: false, code };
}

export interface StoredObject {
  bucket: string;
  path: string;
}

/** The begin step's file list, keeping only well-formed entries in the buckets this function may empty. */
export function objectsFrom(data: unknown): StoredObject[] {
  const list = (data as { objects?: unknown } | null)?.objects;
  if (!Array.isArray(list)) return [];
  const out: StoredObject[] = [];
  for (const o of list) {
    const b = (o as { bucket?: unknown }).bucket;
    const p = (o as { path?: unknown }).path;
    if (typeof b === 'string' && BUCKETS.has(b) && typeof p === 'string' && p.length > 0 && p.length <= 1024 && !p.includes('..')) {
      out.push({ bucket: b, path: p });
    }
  }
  return out;
}

/** Removes the files bucket by bucket, in batches. Returns how many Storage confirmed, or null when a request failed. */
export async function removeObjects(env: Env, http: typeof fetch, objects: StoredObject[]): Promise<number | null> {
  const byBucket = new Map<string, string[]>();
  for (const o of objects) byBucket.set(o.bucket, [...(byBucket.get(o.bucket) ?? []), o.path]);
  let removed = 0;
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += STORAGE_BATCH) {
      const res = await http(`${env.url}/storage/v1/object/${encodeURIComponent(bucket)}`, {
        method: 'DELETE',
        headers: admin(env),
        body: JSON.stringify({ prefixes: paths.slice(i, i + STORAGE_BATCH) }),
      });
      if (!res.ok) return null;
      const done = (await res.json().catch(() => [])) as unknown;
      removed += Array.isArray(done) ? done.length : 0;
    }
  }
  return removed;
}

export async function handle(req: Request, env: Env, http: typeof fetch = fetch): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!env.url || !env.serviceKey) return reply(500, { error: 'server_error' });

  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(auth)) return reply(401, { error: 'not_signed_in' });
  const who = await http(`${env.url}/auth/v1/user`, { headers: { Authorization: auth, apikey: env.serviceKey } });
  if (!who.ok) return reply(401, { error: 'not_signed_in' });
  const user = (await who.json()) as { id?: unknown };
  if (typeof user.id !== 'string' || !UUID.test(user.id)) return reply(401, { error: 'not_signed_in' });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { error: 'too_large' });
  let body: { confirm?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply(400, { error: 'invalid_input' });
  }
  if (!body || typeof body.confirm !== 'string' || body.confirm.length === 0 || body.confirm.length > 64) {
    return reply(400, { error: 'invalid_input' });
  }

  const begun = await rpc(env, http, 'account_delete_begin', { p_user: user.id, p_confirm: body.confirm });
  if (!begun.ok) return reply(STATUS[begun.code] ?? 409, { error: begun.code });
  const request = (begun.data as { request_id?: unknown } | null)?.request_id;
  if (typeof request !== 'string') return reply(500, { error: 'server_error' });

  const fail = async (reason: string, removed: number): Promise<Response> => {
    await rpc(env, http, 'account_delete_finish', { p_request: request, p_ok: false, p_objects: removed, p_error: reason });
    return reply(502, { error: 'deletion_failed', reason });
  };

  const removed = await removeObjects(env, http, objectsFrom(begun.data));
  if (removed === null) return fail('storage_failed', 0);

  const gone = await http(`${env.url}/auth/v1/admin/users/${user.id}`, {
    method: 'DELETE',
    headers: admin(env),
    body: JSON.stringify({ should_soft_delete: false }),
  });
  if (!gone.ok) return fail('auth_delete_failed', removed);

  const finished = await rpc(env, http, 'account_delete_finish', { p_request: request, p_ok: true, p_objects: removed, p_error: null });
  const status = finished.ok ? (finished.data as { status?: unknown } | null)?.status : null;
  if (status !== 'completed') return reply(502, { error: 'deletion_failed', reason: 'not_confirmed' });
  return reply(200, { ok: true, files_removed: removed });
}
