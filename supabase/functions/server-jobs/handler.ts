/*
 * server-jobs: what the server does by itself (docs/SERVER-JOBS.md).
 *   { "job": "push" }      the database calls it when a person with a registered phone gets a notification: takes the waiting ones, writes the sentence in
 *                          the person's language and hands them to Expo's push service;
 *   { "job": "tidy" }      every twenty minutes: asks Expo which phones no longer take notifications, and once a day deletes post files that belong to nothing;
 *   { "job": "register" }  the deploy, once: writes this function's own address into the database.
 * No caller has to prove anything: a call only starts work that is due anyway, the database gives every row to one caller only, and the answer holds
 * nothing but counts. Kept free of Deno APIs so node --test runs it with a fake fetch.
 */
import { TEXTS } from './texts.ts';

export interface Env {
  url: string;
  serviceKey: string;
  /** Only when "enhanced security" is switched on for push in the Expo account. */
  expoToken: string;
}

const EXPO = 'https://exp.host/--/api/v2/push';
/** Expo takes at most this many messages in one request. */
export const PUSH_BATCH = 100;
/** Storage removes at most this many paths per request. */
export const FILE_BATCH = 100;
const BUCKETS = new Set(['post-images', 'post-videos', 'bug-reports']);

type Http = typeof fetch;
type Json = Record<string, unknown>;

/** The service key from the runtime: the legacy service_role key, or the first of the new secret keys. */
export function serviceKeyFrom(get: (name: string) => string | undefined): string {
  const legacy = get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    return Object.values(JSON.parse(get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>)[0] ?? '';
  } catch {
    return '';
  }
}

const reply = (status: number, body: Json) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const admin = (env: Env) => ({ apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, 'Content-Type': 'application/json' });

async function rpc(env: Env, http: Http, name: string, args: Json = {}): Promise<unknown> {
  const res = await http(`${env.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: admin(env), body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** The sentence of a notification, as the bell of the app would say it. */
export function sentence(type: string, params: Json, language: string): string {
  const texts = (TEXTS as Readonly<Record<string, Readonly<Record<string, string>>>>)[language] ?? TEXTS.tr;
  const words: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) words[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  if ('building_name' in words && !words.building_name) words.building_name = texts.unnamed_building ?? '';
  return (texts[type] ?? texts.unknown ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => words[k] ?? '').replace(/\s{2,}/g, ' ').trim();
}

interface Due { id: string; type: string; params: Json; conversation_id: string | null; phones: { token: string; language: string }[] }
interface Ticket { status?: string; id?: string; details?: { error?: string } }

async function push(env: Env, http: Http): Promise<Json> {
  const due = (await rpc(env, http, 'push_claim', { lim: PUSH_BATCH })) as Due[];
  const messages = due.flatMap((n) =>
    n.phones.map((p) => ({
      notice: n.id,
      message: {
        to: p.token, title: 'Catpa', body: sentence(n.type, n.params, p.language), sound: 'default', channelId: 'default',
        data: { id: n.id, type: n.type, params: n.params, conversationId: n.conversation_id },
      },
    })),
  );
  let sent = 0;
  for (let i = 0; i < messages.length; i += PUSH_BATCH) {
    const part = messages.slice(i, i + PUSH_BATCH);
    let tickets: Ticket[] | null = null;
    try {
      const res = await http(`${EXPO}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(env.expoToken ? { Authorization: `Bearer ${env.expoToken}` } : {}) },
        body: JSON.stringify(part.map((m) => m.message)),
      });
      const data = res.ok ? ((await res.json()) as { data?: unknown }).data : null;
      if (Array.isArray(data) && data.length === part.length) tickets = data as Ticket[];
    } catch {
      // not reached: the rows wait again
    }
    if (!tickets) {
      await rpc(env, http, 'push_release', { ids: [...new Set(part.map((m) => m.notice))] });
      continue;
    }
    const ok = tickets.flatMap((t, k) => (t.status === 'ok' && t.id ? [{ id: t.id, token: part[k]!.message.to }] : []));
    const gone = tickets.flatMap((t, k) => (t.details?.error === 'DeviceNotRegistered' ? [part[k]!.message.to] : []));
    await rpc(env, http, 'push_sent', { tickets: ok, gone });
    sent += ok.length;
  }
  return { waiting: due.length, sent };
}

async function receipts(env: Env, http: Http): Promise<number> {
  const due = (await rpc(env, http, 'push_receipts_due')) as { id: string; token: string }[];
  if (due.length === 0) return 0;
  const res = await http(`${EXPO}/getReceipts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(env.expoToken ? { Authorization: `Bearer ${env.expoToken}` } : {}) },
    body: JSON.stringify({ ids: due.map((d) => d.id) }),
  });
  if (!res.ok) return 0;
  const said = ((await res.json()) as { data?: Record<string, Ticket> }).data ?? {};
  const gone = due.filter((d) => said[d.id]?.details?.error === 'DeviceNotRegistered').map((d) => d.token);
  if (gone.length > 0) await rpc(env, http, 'push_sent', { tickets: [], gone });
  return gone.length;
}

async function files(env: Env, http: Http): Promise<number> {
  if ((await rpc(env, http, 'files_turn')) !== true) return 0;
  const lost = ((await rpc(env, http, 'files_lost', { lim: 1000 })) as { bucket: string; path: string }[]).filter((f) => BUCKETS.has(f.bucket) && f.path !== '' && !f.path.includes('..'));
  let removed = 0;
  for (const bucket of BUCKETS) {
    const paths = lost.filter((f) => f.bucket === bucket).map((f) => f.path);
    for (let i = 0; i < paths.length; i += FILE_BATCH) {
      const res = await http(`${env.url}/storage/v1/object/${bucket}`, { method: 'DELETE', headers: admin(env), body: JSON.stringify({ prefixes: paths.slice(i, i + FILE_BATCH) }) });
      const done = res.ok ? ((await res.json().catch(() => [])) as unknown) : [];
      removed += Array.isArray(done) ? done.length : 0;
    }
  }
  return removed;
}

export async function handle(req: Request, env: Env, http: Http = fetch): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!env.url || !env.serviceKey) return reply(500, { error: 'server_error' });
  const raw = await req.text();
  let job: unknown;
  try {
    job = raw.length <= 200 ? (JSON.parse(raw) as { job?: unknown } | null)?.job : null;
  } catch {
    job = null;
  }
  try {
    if (job === 'push') return reply(200, await push(env, http));
    if (job === 'tidy') {
      const phones = await receipts(env, http);
      return reply(200, { phones, files: await files(env, http) });
    }
    if (job === 'register') {
      await rpc(env, http, 'jobs_register', { job_url: `${env.url}/functions/v1/server-jobs` });
      return reply(200, { ok: true });
    }
    return reply(400, { error: 'invalid_input' });
  } catch (e) {
    console.error('server-jobs', String(job), e instanceof Error ? e.message : 'failed');
    return reply(502, { error: 'server_error' });
  }
}
