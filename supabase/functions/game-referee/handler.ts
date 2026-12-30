import { isArena, judge, judgeChat } from './engine.bundle.js';

/*
 * game-referee: the judge of the games whose rules are a TypeScript engine (docs/GAME-REFEREE.md). A phone sends an intent
 * (`{room, action_id, action}`) or a tick (`{room}`: start the match, run overdue phases, take out players who left). This function loads
 * the match from the database (referee_open), runs the same engine the app and the tests run (engine.bundle.js) and stores the result
 * (referee_commit). Both database functions are service-role only. A version check makes two calls at once safe: the later one starts
 * again from the newer state. A game in a chat (docs/CHAT-GAMES.md) comes with `chat`, the id of its message, in place of `room`. Kept free of Deno APIs so node --test runs it with a fake fetch.
 */

export interface Env {
  /** SUPABASE_URL of the project (set by the Edge runtime). */
  url: string;
  /** The service-role key (set by the Edge runtime; never in the repository). */
  serviceKey: string;
  /** `https://host/arena` of the arena server (docs/ARENA.md): it plays the games of reflexes and says how a match ended. */
  arena?: string;
  /** The server before it, asked when the first one knows no result. */
  arenaBefore?: string;
  /** `https://host/table` of the table server (docs/TABLE-SERVER.md) and the secret both sides know: to ask for a match it holds. */
  table?: string;
  tableSecret?: string;
}

export const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** Largest request body: the longest intent is a drawn stroke of a few hundred points. */
export const MAX_BODY = 16 * 1024;
const ATTEMPTS = 6;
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

const STATUS: Record<string, number> = { rate_limited: 429, not_a_player: 403, not_found: 404, invalid_action: 400 };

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

/** Uniform in [0, 1) from the runtime's cryptographic source: nobody can predict a die or a shuffle. */
export function secureRandom(): number {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return ((a[0]! >>> 5) * 67108864 + (a[1]! >>> 6)) / 9007199254740992;
}

/** How a match of reflexes ended, from the arena server; null while it is still played, or when the server does not answer in time. */
async function report(env: Env, http: typeof fetch, room: string, session: string, game: string): Promise<unknown> {
  const ask = async (arena: string | undefined, ms: number): Promise<unknown> => {
    if (!arena) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await http(`${arena}/result?room=${encodeURIComponent(room)}&session=${encodeURIComponent(session)}&game=${encodeURIComponent(game)}`, { signal: ctrl.signal });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  const over = (r: unknown) => (r as { over?: unknown } | null)?.over === true;
  const said = await ask(env.arena, 6000);
  if (over(said)) return said;
  const before = await ask(env.arenaBefore, 2500);
  return over(before) ? before : said;
}

/** Is the result needed now: someone reports the end, the time is up, or a player has left? */
function wantsReport(match: unknown, action: unknown, now: number): boolean {
  const m = (match ?? {}) as { deadline?: unknown; players?: unknown[]; active?: unknown[]; state?: { engine?: unknown } };
  if (m.state?.engine === undefined) return false;
  return (action as { type?: unknown } | null)?.type === 'report' || (typeof m.deadline === 'number' && m.deadline <= now) || (m.active?.length ?? 0) < (m.players?.length ?? 0);
}

/** The table server gives a match back (it writes the state into the database first). False: it could not. */
async function takeBack(env: Env, http: typeof fetch, session: string, at: string): Promise<boolean> {
  if (!env.table || !env.tableSecret) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await http(`${env.table}/back?session=${encodeURIComponent(session)}&at=${encodeURIComponent(at)}`, { method: 'POST', headers: { 'x-okey-secret': env.tableSecret }, signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

interface Opened {
  /** The match is on the table server, on the object `at`. */
  held?: unknown;
  at?: unknown;
  session?: unknown;
  duplicate?: unknown;
  match?: unknown;
  game_id?: unknown;
  version?: unknown;
  now_ms?: unknown;
}

/** One move or tick of a game in a chat: chat_judge_open -> the engine -> chat_judge_commit. */
async function handleChat(env: Env, http: typeof fetch, rand: () => number, user: string, chat: string, actionId: string | null, action: unknown): Promise<Response> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const opened = await rpc(env, http, 'chat_judge_open', { p_user: user, p_message: chat, p_action_id: actionId, p_attempt: attempt });
    if (!opened.ok) return reply(STATUS[opened.code] ?? 409, { error: opened.code });
    const o = (opened.data ?? {}) as Opened & { kind?: unknown; seed?: unknown; want?: unknown };
    let out: { step: unknown; error: string | null; waiting: string[] } = { step: null, error: null, waiting: [] };
    if (o.duplicate === true) out.error = 'duplicate';
    else if (!o.session) out.error = action === null ? null : 'not_in_progress';
    // A tick of a duel that is dealt has nothing to do: no clock runs there.
    else out = judgeChat(o.game_id, { kind: o.kind, seed: String(o.seed), want: typeof o.want === 'string' ? o.want : null, match: o.match }, action === null ? null : { actor: user, action }, { now: Number(o.now_ms), rand });
    const good = out.error === null && action !== null;
    const done = await rpc(env, http, 'chat_judge_commit', {
      p_user: user, p_message: chat, p_version: o.version ?? null, p_action_id: good ? actionId : null, p_step: out.step, p_action: good ? action : null, p_waiting: out.waiting, p_now: o.now_ms ?? null,
    });
    if (!done.ok) return reply(STATUS[done.code] ?? 409, { error: done.code });
    const d = (done.data ?? {}) as { conflict?: unknown; state?: unknown };
    if (d.conflict === true) {
      await new Promise((r) => setTimeout(r, 15 + rand() * 40 * (attempt + 1)));
      continue;
    }
    return reply(200, { ok: out.error === null, error: out.error, state: d.state ?? null });
  }
  return reply(409, { error: 'server_busy' });
}

export async function handle(req: Request, env: Env, http: typeof fetch = fetch, rand: () => number = secureRandom): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!env.url || !env.serviceKey) return reply(500, { error: 'server_error' });

  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(auth)) return reply(401, { error: 'not_signed_in' });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { error: 'too_large' });
  let body: { room?: unknown; chat?: unknown; action_id?: unknown; action?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply(400, { error: 'invalid_action' });
  }
  const chat = body && typeof body.chat === 'string' && UUID.test(body.chat) ? body.chat : null;
  if (!body || (chat === null && (typeof body.room !== 'string' || !UUID.test(body.room)))) return reply(400, { error: 'invalid_action' });
  const action = body.action === undefined || body.action === null ? null : body.action;
  if (action !== null) {
    if (typeof action !== 'object' || Array.isArray(action) || typeof (action as { type?: unknown }).type !== 'string') return reply(400, { error: 'invalid_action' });
    if (typeof body.action_id !== 'string' || !UUID.test(body.action_id)) return reply(400, { error: 'invalid_action' });
  }

  const who = await http(`${env.url}/auth/v1/user`, { headers: { Authorization: auth, apikey: env.serviceKey } });
  if (!who.ok) return reply(401, { error: 'not_signed_in' });
  const user = (await who.json()) as { id?: unknown };
  if (typeof user.id !== 'string' || !UUID.test(user.id)) return reply(401, { error: 'not_signed_in' });
  const actionId = action === null ? null : (body.action_id as string);
  if (chat !== null) return handleChat(env, http, rand, user.id, chat, actionId, action);
  const room = body.room as string;

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    // Rate limit (first attempt only), membership, and the match as stored.
    const opened = await rpc(env, http, 'referee_open', { p_user: user.id, p_room: room, p_action_id: actionId, p_attempt: attempt });
    if (!opened.ok) return reply(STATUS[opened.code] ?? 409, { error: opened.code });
    const o = (opened.data ?? {}) as Opened;
    if (typeof o.held === 'string') {
      if (await takeBack(env, http, o.held, String(o.at))) continue;
      // Only a match that stays out of reach for a minute goes on without its last moves.
      const lost = await rpc(env, http, 'table_lost', { p_session: o.held });
      if (lost.ok && lost.data === true) continue;
      return reply(503, { error: 'server_busy' });
    }
    let step: unknown = null;
    let error: string | null = null;
    let talk: unknown;
    if (o.duplicate === true) error = 'duplicate';
    else if (!o.session) error = action === null ? null : 'not_in_progress';
    else {
      const said = isArena(o.game_id) && wantsReport(o.match, action, Number(o.now_ms)) ? await report(env, http, room, String(o.session), String(o.game_id)) : undefined;
      const out = judge(o.game_id, o.match, action === null ? null : { actor: user.id, action }, { now: Number(o.now_ms), rand, report: said });
      step = out.step;
      error = out.error;
      talk = out.talk;
    }
    const done = await rpc(env, http, 'referee_commit', {
      p_user: user.id, p_room: room, p_session: o.session ?? null, p_version: o.version ?? null,
      p_action_id: error === null ? actionId : null, p_step: step,
    });
    if (!done.ok) return reply(STATUS[done.code] ?? 409, { error: done.code });
    const d = (done.data ?? {}) as { conflict?: unknown; state?: unknown };
    if (d.conflict === true) {
      await new Promise((r) => setTimeout(r, 15 + rand() * 40 * (attempt + 1)));
      continue;
    }
    // What is written goes only to those who may hear its writer; a word that is lost comes again with the next move.
    if (talk !== undefined) await rpc(env, http, 'game_talk_set', { p_room: room, p_session: o.session, p_talk: talk });
    return reply(200, { ok: error === null, error, state: d.state ?? null });
  }
  return reply(409, { error: 'server_busy' });
}
