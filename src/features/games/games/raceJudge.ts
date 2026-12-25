import { verifySubmission } from './racing/engine/verify.ts';
import { readSetup, verifyTape } from './subway/engine/race.ts';

/**
 * The judge of the two races, SocialHub Racing and Rüzgâr Kuryeleri (docs/GAMES-SERVER.md): the phone sends the tape of its finished run, the server
 * replays it with the phone's own engine and writes down what the REPLAY gives, never a number the phone claims. It runs on Cloudflare
 * (`server/games/src/races.ts`); the Edge Functions `racing-verify` and `subway-verify` do the same and are the way back.
 */
export type Answer = { ok: true; data: unknown } | { ok: false; code: string };
export interface RaceBank {
  /** `race_open`, asked with the player's own login: may this run still finish, and what was raced (the room's settings, never the phone's). */
  open(game: RaceGame, mode: 'solo' | 'race', room: string | null): Promise<Answer>;
  /** Writes the result; only the server can. */
  record(fn: 'racing_submit_record' | 'subway_submit_record', args: Record<string, unknown>): Promise<Answer>;
}
export type RaceGame = 'racing' | 'subway';
export interface Verdict { status: number; body: Record<string, unknown> }

/** Largest request: the tape of a ten-minute race is well under this. */
export const MAX_TAPE = 512 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS: Readonly<Record<string, number>> = { not_signed_in: 401, rate_limited: 429, not_a_player: 403, invalid_action: 400, server_error: 502 };

export const isRaceGame = (x: unknown): x is RaceGame => x === 'racing' || x === 'subway';
const refuse = (status: number, error: string, more: Record<string, unknown> = {}): Verdict => ({ status, body: { error, ...more } });
const refusedBy = (code: string, more: Record<string, unknown> = {}): Verdict => refuse(STATUS[code] ?? 409, code, more);

export async function judgeRun(game: RaceGame, raw: string, bank: RaceBank): Promise<Verdict> {
  if (raw.length > MAX_TAPE) return refuse(413, 'too_large');
  let body: { mode?: unknown; room?: unknown; car?: unknown; tape?: unknown; setup?: unknown } | null;
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return refuse(400, 'invalid_action');
  }
  if (!body || typeof body !== 'object') return refuse(400, 'invalid_action');
  const mode = game === 'racing' ? 'race' : body.mode;
  if (mode !== 'solo' && mode !== 'race') return refuse(400, 'invalid_action');
  const room = mode === 'race' && typeof body.room === 'string' && UUID.test(body.room) ? body.room : null;
  if (mode === 'race' && room === null) return refuse(400, 'invalid_action');

  // Who it is, how often they ask and whether this run can still finish come before the replay, which costs the most.
  const opened = await bank.open(game, mode, room);
  if (!opened.ok) return refusedBy(opened.code);
  const info = (opened.data ?? {}) as { user?: unknown; settings?: unknown; slot?: unknown; car?: { vehicle_id?: unknown; paint?: unknown } | null };
  if (typeof info.user !== 'string' || !UUID.test(info.user)) return refusedBy('server_error');
  return game === 'racing' ? racing(info, info.user, room!, body, bank) : subway(info, info.user, mode, room, body, bank);
}

async function racing(info: { settings?: unknown; slot?: unknown; car?: { vehicle_id?: unknown; paint?: unknown } | null }, user: string, room: string, body: { car?: unknown; tape?: unknown }, bank: RaceBank): Promise<Verdict> {
  // The car chosen in the waiting room is the one that is replayed; a phone that drove another one is refused.
  const lobby = typeof info.car?.vehicle_id === 'string' ? { vehicleId: info.car.vehicle_id, paint: typeof info.car.paint === 'number' ? info.car.paint : 0 } : null;
  const driven = body.car as { vehicleId?: unknown; paint?: unknown } | null | undefined;
  if (lobby && (driven?.vehicleId !== lobby.vehicleId || (driven.paint ?? 0) !== lobby.paint)) return refuse(422, 'rejected', { reason: 'car_mismatch' });
  const car = lobby ?? body.car;
  const verdict = verifySubmission(info.settings, info.slot, car, body.tape);
  if (!verdict.ok) return refuse(422, 'rejected', { reason: verdict.reason });
  const r = verdict.result;
  if (!r.finished || r.timeMs === null) return refuse(422, 'rejected', { reason: 'not_finished' });
  const written = await bank.record('racing_submit_record', {
    p_user: user, p_room: room, p_time_ms: r.timeMs, p_best_lap_ms: r.bestLapMs ?? r.timeMs, p_drift_score: r.driftScore, p_vehicle: (car as { vehicleId: string }).vehicleId,
  });
  if (!written.ok) return refusedBy(written.code, { time_ms: r.timeMs });
  return { status: 200, body: { ok: true, time_ms: r.timeMs, best_lap_ms: r.bestLapMs, drift_score: r.driftScore } };
}

async function subway(info: unknown, user: string, mode: 'solo' | 'race', room: string | null, body: { tape?: unknown; setup?: unknown }, bank: RaceBank): Promise<Verdict> {
  // Alone the player chose the course, the level and the seed; in a race the room did.
  const setup = readSetup(mode === 'race' ? info : body.setup);
  const verdict = verifyTape(body.tape, setup, { solo: mode === 'solo' });
  if (!setup || !verdict.ok) return refuse(422, 'rejected', { reason: verdict.error });
  const won = verdict.won === true;
  const written = await bank.record('subway_submit_record', {
    p_user: user, p_mode: mode, p_room: room, p_time_ms: verdict.timeMs, p_attempts: verdict.attempts, p_won: won, p_course: setup.course, p_level: setup.level, p_seed: setup.seed,
  });
  if (!written.ok) return refusedBy(written.code, { time_ms: verdict.timeMs });
  const data = (written.data ?? {}) as { recorded?: boolean; best?: unknown };
  return { status: 200, body: { ok: true, time_ms: verdict.timeMs, attempts: verdict.attempts, won, recorded: data.recorded === true, best: data.best ?? null } };
}
