import { readSetup, verifyTape } from './engine.bundle.js';

/*
 * subway-verify: the only way a time of Rüzgâr Kuryeleri (game id `subway`) reaches the database (docs/SUBWAY-GAME.md).
 * The phone sends the input tape of a finished run; this function replays it with the same simulation the phone runs
 * (engine.bundle.js, built from src/features/games/games/subway/engine) and records the time the replay gives, never a time
 * the phone claims. Database writes go through two service-role functions (subway_submit_open / subway_submit_record) that
 * signed-in clients cannot call. Kept free of Deno APIs so node --test runs it with a fake fetch.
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

/** Largest request body: a tape of a few hundred button changes fits many times over. */
export const MAX_BODY = 256 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

const STATUS: Record<string, number> = { rate_limited: 429, not_a_player: 403, invalid_action: 400 };

async function rpc(env: Env, http: typeof fetch, name: string, args: Record<string, unknown>): Promise<{ ok: true; data: unknown } | { ok: false; code: string }> {
  const res = await http(`${env.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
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
  let body: { mode?: unknown; room?: unknown; tape?: unknown; setup?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply(400, { error: 'invalid_action' });
  }
  const mode = body.mode;
  if (mode !== 'solo' && mode !== 'race') return reply(400, { error: 'invalid_action' });
  const room = mode === 'race' ? body.room : null;
  if (mode === 'race' && (typeof room !== 'string' || !UUID.test(room))) return reply(400, { error: 'invalid_action' });

  // Rate limit and "can this rider still finish?" before the replay, which is the expensive part.
  const opened = await rpc(env, http, 'subway_submit_open', { p_user: user.id, p_mode: mode, p_room: room });
  if (!opened.ok) return reply(STATUS[opened.code] ?? 409, { error: opened.code });

  // Alone the player chose the course, the level and the seed; in a race the room did, and only the database knows which.
  const setup = readSetup(mode === 'race' ? opened.data : body.setup);
  const verdict = verifyTape(body.tape, setup, { solo: mode === 'solo' });
  if (!setup || !verdict.ok) return reply(422, { error: 'rejected', reason: verdict.error });

  const recorded = await rpc(env, http, 'subway_submit_record', {
    p_user: user.id,
    p_mode: mode,
    p_room: room,
    p_time_ms: verdict.timeMs,
    p_attempts: verdict.attempts,
    p_won: verdict.won === true,
    p_course: setup.course,
    p_level: setup.level,
    p_seed: setup.seed,
  });
  if (!recorded.ok) return reply(STATUS[recorded.code] ?? 409, { error: recorded.code, time_ms: verdict.timeMs });
  const data = (recorded.data ?? {}) as { recorded?: boolean; best?: unknown };
  return reply(200, { ok: true, time_ms: verdict.timeMs, attempts: verdict.attempts, won: verdict.won === true, recorded: data.recorded === true, best: data.best ?? null });
}
