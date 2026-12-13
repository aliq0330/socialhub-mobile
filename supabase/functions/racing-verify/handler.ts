import { verifySubmission } from './engine.bundle.js';

/*
 * racing-verify: the only way a SocialHub Racing result reaches the database (docs/RACING-GAME.md §3, ghost race).
 * The phone sends the tape of its finished race (every input + a car snapshot every 4 s) and the car it drove; this function asks
 * the database for the room's settings, the driver's grid slot and the car chosen in the lobby (racing_submit_open), replays the tape with the same engine the
 * phone runs (engine.bundle.js, built from src/features/games/games/racing/engine) and records the time, best lap and drift score of the
 * REPLAY (racing_submit_record), never numbers the phone claims. Both database functions are service-role only.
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

/** Largest request body: a 10-minute race is ~150 snapshots of 320 bytes plus its inputs, well under this. */
export const MAX_BODY = 512 * 1024;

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

/** The lobby's car from racing_submit_open (`{vehicle_id, paint}`), or null when the driver chose none. */
export function lobbyCar(v: unknown): { vehicleId: string; paint: number } | null {
  const c = v as { vehicle_id?: unknown; paint?: unknown } | null;
  if (!c || typeof c !== 'object' || typeof c.vehicle_id !== 'string') return null;
  return { vehicleId: c.vehicle_id, paint: typeof c.paint === 'number' ? c.paint : 0 };
}

function sameCar(a: { vehicleId: string; paint: number }, b: unknown): boolean {
  const c = b as { vehicleId?: unknown; paint?: unknown } | null;
  return !!c && typeof c === 'object' && c.vehicleId === a.vehicleId && (c.paint ?? 0) === a.paint;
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
  let body: { room?: unknown; car?: unknown; tape?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return reply(400, { error: 'invalid_action' });
  }
  if (!body || typeof body.room !== 'string' || !UUID.test(body.room)) return reply(400, { error: 'invalid_action' });

  // Rate limit, "can this driver still finish?", and the room's settings + the driver's slot, before the (costly) replay.
  const opened = await rpc(env, http, 'racing_submit_open', { p_user: user.id, p_room: body.room });
  if (!opened.ok) return reply(STATUS[opened.code] ?? 409, { error: opened.code });
  const info = (opened.data ?? {}) as { settings?: unknown; slot?: unknown; car?: unknown };

  // The car the driver chose in the lobby (locked when the race started) is the one replayed; a phone that drove another one is
  // refused. Without a lobby choice (an app from before phase 4) the phone's car is used, as in phase 2.
  const car = lobbyCar(info.car);
  if (car && !sameCar(car, body.car)) return reply(422, { error: 'rejected', reason: 'car_mismatch' });
  const verdict = verifySubmission(info.settings, info.slot, car ?? body.car, body.tape);
  if (!verdict.ok) return reply(422, { error: 'rejected', reason: verdict.reason });
  const r = verdict.result;
  if (!r.finished || r.timeMs === null) return reply(422, { error: 'rejected', reason: 'not_finished' });
  const vehicle = (car ?? (body.car as { vehicleId: string })).vehicleId;

  const recorded = await rpc(env, http, 'racing_submit_record', {
    p_user: user.id,
    p_room: body.room,
    p_time_ms: r.timeMs,
    p_best_lap_ms: r.bestLapMs ?? r.timeMs,
    p_drift_score: r.driftScore,
    p_vehicle: vehicle,
  });
  if (!recorded.ok) return reply(STATUS[recorded.code] ?? 409, { error: recorded.code, time_ms: r.timeMs });
  return reply(200, { ok: true, time_ms: r.timeMs, best_lap_ms: r.bestLapMs, drift_score: r.driftScore });
}
