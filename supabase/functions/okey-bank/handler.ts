/**
 * The only door between the tables on Cloudflare (`server/games/`: Okey, the table server, the judge of the races) and the database: the few things
 * a table needs, and nothing else. The
 * service key stays inside Supabase; the Worker shows a secret of its own (`OKEY_BANK_SECRET`, made by the deploy workflow and set on both sides).
 * POST `{ fn, args }`. Phones never call this. Platform-neutral: tested with `node --test`.
 */
export interface Env {
  url: string;
  /** Set by the Edge runtime; never in the repository. */
  serviceKey: string;
  secret: string;
}

export const MAX_BODY = 512 * 1024;
const FUNCTIONS = ['okey_chips_refusal', 'okey_chips_hold', 'okey_chips_refund', 'okey_record_game', 'table_open', 'table_who', 'table_put', 'game_talk_set', 'arena_signals', 'racing_submit_record', 'subway_submit_record'];
/** Rows of a finished game's move log; a second try of the same rows changes nothing. */
const EVENTS = 'events';
const COLUMNS = ['game_id', 'seq', 'hand_no', 'seat', 'actor', 'action', 'at'];

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function serviceKeyFrom(get: (name: string) => string | undefined): string {
  const legacy = get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    return Object.values(JSON.parse(get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>)[0] ?? '';
  } catch {
    return '';
  }
}

/** Compares fingerprints, so the time it takes says nothing about the secret. */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  let diff = 0;
  for (let i = 0; i < 32; i += 1) diff |= x![i]! ^ y![i]!;
  return diff === 0;
}

/** A code our own functions raise (`too_fast`); any other text of the database stays inside. */
function codeOf(text: string): string | null {
  try {
    const m = (JSON.parse(text) as { message?: unknown } | null)?.message;
    return typeof m === 'string' && /^[a-z_]{3,40}$/.test(m) ? m : null;
  } catch {
    return null;
  }
}

export async function handle(req: Request, env: Env, http: typeof fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  // Without a proper secret the door stays shut.
  if (!env.url || !env.serviceKey || env.secret.length < 32) return reply(503, { error: 'not_configured' });
  if (!(await same(req.headers.get('x-okey-secret') ?? '', env.secret))) return reply(401, { error: 'unauthorized' });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { error: 'too_large' });
  let body: { fn?: unknown; args?: unknown } | null;
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply(400, { error: 'bad_request' });
  }
  const headers = { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, 'Content-Type': 'application/json' };
  if (body?.fn === EVENTS && Array.isArray(body.args)) {
    const rows = (body.args as Record<string, unknown>[]).map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r?.[c] ?? null])));
    const r = await http(`${env.url}/rest/v1/okey_game_events?on_conflict=game_id,seq`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify(rows) });
    return reply(r.ok ? 200 : 502, r.ok ? null : { error: 'database', status: r.status });
  }
  if (typeof body?.fn !== 'string' || !FUNCTIONS.includes(body.fn) || !body.args || typeof body.args !== 'object' || Array.isArray(body.args)) return reply(400, { error: 'bad_request' });
  const r = await http(`${env.url}/rest/v1/rpc/${body.fn}`, { method: 'POST', headers, body: JSON.stringify(body.args) });
  const text = await r.text();
  if (!r.ok) return reply(502, { error: 'database', status: r.status, code: codeOf(text) });
  return reply(200, text ? JSON.parse(text) : null);
}
