import { judgeRun, isRaceGame, type Answer } from '../../../src/features/games/games/raceJudge.ts';

import { bankAnswer, codeOf } from './bank.ts';
import type { Env } from './env.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });

/** The door of the race judge: only looks at the outside of the letter, then wakes one object for it. */
export async function raceDoor(request: Request, env: Env, game: string | null): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!isRaceGame(game)) return reply(400, { error: 'invalid_action' });
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') ?? '')) return reply(401, { error: 'not_signed_in' });
  if (!(await env.DOOR.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return reply(429, { error: 'rate_limited' });
  // Without the secret no result could be written: the phone goes to the Edge Function.
  if (!env.OKEY_BANK_SECRET) return reply(503, { error: 'server_error' });
  return env.RACES.get(env.RACES.newUniqueId()).fetch(`https://race/?game=${game}`, { method: 'POST', headers: { Authorization: request.headers.get('Authorization')! }, body: request.body });
}

/**
 * Replays one finished race and writes its result (docs/GAMES-SERVER.md). An object only because an object may think longer than the 10 ms a Worker of the
 * free plan may; it keeps nothing and is gone after its answer.
 */
export class Races implements DurableObject {
  private readonly env: Env;

  constructor(_ctx: DurableObjectState, env: Env) {
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const game = new URL(request.url).searchParams.get('game');
    if (!isRaceGame(game)) return reply(400, { error: 'invalid_action' });
    const { env } = this;
    try {
      const { status, body } = await judgeRun(game, await request.text(), {
        open: async (p_game, p_mode, p_room): Promise<Answer> => {
          const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/race_open`, {
            method: 'POST',
            headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: request.headers.get('Authorization') ?? '', 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_game, p_mode, p_room }),
            signal: AbortSignal.timeout(6000),
          });
          if (r.ok) return { ok: true, data: await r.json() };
          return { ok: false, code: r.status === 401 ? 'not_signed_in' : (codeOf(await r.text(), 'message') ?? 'server_error') };
        },
        record: (fn, args) => bankAnswer(env, fn, args),
      });
      return reply(status, body);
    } catch (e) {
      console.error('race', game, String(e));
      return reply(502, { error: 'server_error' });
    }
  }
}
