import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { handle, MAX_BODY, secureRandom, serviceKeyFrom } from '../../../../../supabase/functions/game-referee/handler.ts';
import { bundle, OUT } from '../../../../../tools/games/build-referee.mjs';
import { SERVER_GAMES } from '../../games/serverGames.ts';
import { GAME_DEFINITIONS } from '../../games/definitions.ts';

const A = '11111111-2222-4333-8444-555555555555';
const B = '22222222-2222-4333-8444-555555555555';
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ACTION = 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests' };

interface Call { name: string; body: Record<string, unknown>; auth: string }

/** A fake Supabase holding one match; `conflicts` commits are answered with "changed meanwhile". */
function fake(opts: { opened?: { status: number; body: unknown }; conflicts?: number } = {}) {
  const calls: Call[] = [];
  let conflicts = opts.conflicts ?? 0;
  const match = { session: 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee', game_id: 'ludo', version: 3, now_ms: 1_800_000_000_000, match: { players: [A, B], active: [A, B], phase: 'setup', round: 0, deadline: 1_800_000_000_000, state: { settings: {} } } };
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (url.endsWith('/auth/v1/user')) return headers.Authorization === 'Bearer good' ? new Response(JSON.stringify({ id: A })) : new Response('{}', { status: 401 });
    const name = url.split('/rpc/')[1] ?? '';
    calls.push({ name, body: JSON.parse(String(init?.body)) as Record<string, unknown>, auth: headers.Authorization ?? '' });
    if (name === 'referee_open') return opts.opened ? new Response(JSON.stringify(opts.opened.body), { status: opts.opened.status }) : new Response(JSON.stringify(match));
    if (conflicts > 0) {
      conflicts -= 1;
      return new Response('{"conflict":true}');
    }
    return new Response('{"state":{"room":{}}}');
  }) as typeof fetch;
  return { http, calls };
}
const post = (body: unknown, token = 'good') => new Request('https://x/functions/v1/game-referee', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: typeof body === 'string' ? body : JSON.stringify(body) });

describe('game-referee function', () => {
  it('has the engines of today (npm run referee:build)', async () => {
    assert.ok(readFileSync(OUT, 'utf8') === (await bundle()), 'an engine changed: run npm run referee:build and commit the bundle');
  });

  it('judges exactly the games whose manifest says so', () => {
    assert.deepEqual(GAME_DEFINITIONS.filter((d) => d.manifest.referee).map((d) => d.manifest.id).sort(), SERVER_GAMES.map((g) => g.id).sort());
  });

  it('tells the database who may read whom in a game with secrets, and nothing in the others (docs/MATCH-TALK.md)', async () => {
    const people = [1, 2, 3, 4, 5, 6].map((n) => `${n}1111111-2222-4333-8444-555555555555`);
    const session = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const opened = (game: string, players: string[], settings: object) => ({ status: 200, body: { session, game_id: game, version: 1, now_ms: 1_800_000_000_000, match: { players, active: players, phase: 'setup', round: 0, deadline: 1_800_000_000_000, state: { settings } } } });
    const village = fake({ opened: opened('vampire', people, { seats: 6, roles: 'classic', reveal: 'on', seconds: 45 }) });
    const r = await handle(post({ room: ROOM }), ENV, village.http);
    assert.equal(r.status, 200, await r.clone().text());
    const said = village.calls.find((c) => c.name === 'game_talk_set');
    assert.ok(said);
    assert.equal(said.body.p_room, ROOM);
    assert.equal(said.body.p_session, session);
    assert.deepEqual(Object.keys(said.body.p_talk as object).toSorted(), [...people].toSorted());
    assert.equal(said.auth, `Bearer ${ENV.serviceKey}`);
    assert.doesNotMatch(await r.text(), /"talk"/, 'the phones are not told who the others hear');
    const plain = fake();
    await handle(post({ room: ROOM }), ENV, plain.http);
    assert.ok(!plain.calls.some((c) => c.name === 'game_talk_set'));
  });

  it('refuses bad requests before the database is asked', async () => {
    const { http, calls } = fake();
    assert.equal((await handle(new Request('https://x', { method: 'OPTIONS' }), ENV, http)).status, 200);
    assert.equal((await handle(new Request('https://x'), ENV, http)).status, 405);
    assert.equal((await handle(post({ room: ROOM }, 'stolen'), ENV, http)).status, 401);
    assert.equal((await handle(post('{no'), ENV, http)).status, 400);
    assert.equal((await handle(post({ room: 'x' }), ENV, http)).status, 400);
    assert.equal((await handle(post({ room: ROOM, action: { type: 'roll' } }), ENV, http)).status, 400, 'a move needs its id');
    assert.equal((await handle(post({ room: ROOM, action: [], action_id: ACTION }), ENV, http)).status, 400);
    assert.equal((await handle(post('x'.repeat(MAX_BODY + 1)), ENV, http)).status, 413);
    assert.equal(calls.length, 0);
  });

  it('a tick deals the match and stores a view per player, with the service key', async () => {
    const { http, calls } = fake();
    const res = await handle(post({ room: ROOM }), ENV, http);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, error: null, state: { room: {} } });
    const commit = calls.find((c) => c.name === 'referee_commit')!;
    assert.equal(commit.auth, `Bearer ${ENV.serviceKey}`);
    assert.equal(commit.body.p_version, 3);
    const step = commit.body.p_step as { phase: string; state: { views: Record<string, unknown> } };
    assert.equal(step.phase, 'roll');
    assert.deepEqual(Object.keys(step.state.views).sort(), [A, B, '_'].sort());
  });

  it('asks the table server for a match it holds, and takes it only when that has failed for a minute', async () => {
    const HELD = { held: 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee', at: 't3' };
    const secret = 's'.repeat(40);
    const run = async (gives: number[], lost: boolean[]) => {
      const { http: base, calls } = fake();
      const asked: string[] = [];
      let held = true;
      const http = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith('https://tables')) {
          asked.push(`${init?.method} ${url} ${(init?.headers as Record<string, string>)['x-okey-secret'] === secret}`);
          const status = gives.shift() ?? 500;
          if (status === 200) held = false;
          if (status === 0) throw new Error('no network');
          return new Response('', { status });
        }
        if (url.endsWith('/rpc/referee_open') && held) return new Response(JSON.stringify(HELD));
        if (url.endsWith('/rpc/table_lost')) { const l = lost.shift() ?? false; if (l) held = false; return new Response(JSON.stringify(l)); }
        return base(input, init);
      }) as typeof fetch;
      const res = await handle(post({ room: ROOM }), { ...ENV, table: 'https://tables/table', tableSecret: secret }, http);
      return { status: res.status, asked, commits: calls.filter((c) => c.name === 'referee_commit').length };
    };
    assert.deepEqual(await run([200], []), { status: 200, asked: [`POST https://tables/table/back?session=${HELD.held}&at=t3 true`], commits: 1 });
    assert.deepEqual([(await run([409], [false])).status, (await run([0], [false])).commits], [503, 0]);
    assert.equal((await run([0], [true])).commits, 1);
  });

  it('answers a refused move with its code and does not book its id', async () => {
    const { http, calls } = fake();
    const res = await handle(post({ room: ROOM, action_id: ACTION, action: { type: 'move', pawn: 0 } }), ENV, http, () => 0);
    const out = (await res.json()) as { ok: boolean; error: string };
    assert.equal(out.ok, false);
    assert.equal(out.error, 'wrong_phase');
    assert.equal(calls.find((c) => c.name === 'referee_commit')!.body.p_action_id, null);
  });

  it('asks the arena itself how a match of reflexes ended, and never the phone', async () => {
    const m = { players: [A, B], active: [A, B], phase: 'play', round: 1, deadline: 1_900_000_000_000, state: { settings: {}, engine: { players: [A, B], begun: 1, result: null, how: null, tries: 0 }, scores: { [A]: 0, [B]: 0 } } };
    const run = async (result: unknown, over: Record<string, unknown> = {}, action: unknown = { type: 'report', won: 0, result: { over: true, score: [9, 0], won: 0, how: 'played', stats: {} } }) => {
      const { http, calls } = fake({ opened: { status: 200, body: { session: 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee', game_id: 'hockey', version: 3, now_ms: 1_800_000_000_000, match: { ...m, ...over } } } });
      const asked: string[] = [];
      const both = (async (u: string, i?: RequestInit) => {
        if (!u.startsWith('https://arena')) return http(u, i);
        asked.push(u);
        if (result === 'down') throw new Error('down');
        return new Response(JSON.stringify(result));
      }) as unknown as typeof fetch;
      const res = (await (await handle(post(action ? { room: ROOM, action_id: ACTION, action } : { room: ROOM }), { ...ENV, arena: 'https://arena' }, both)).json()) as { error: string | null };
      return { asked, error: res.error, step: calls.find((c) => c.name === 'referee_commit')!.body.p_step as { done?: boolean } | null };
    };
    const real = { over: true, score: [2, 7], won: 1, how: 'played', stats: { hits: [3, 4] } };
    const good = await run(real);
    assert.deepEqual(good.asked, [`https://arena/result?room=${ROOM}&session=dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee&game=hockey`]);
    assert.ok(good.step && JSON.stringify(good.step).includes('"score":[2,7]') && !JSON.stringify(good.step).includes('[9,0]'));
    for (const early of [{ over: false }, 'down']) assert.equal((await run(early)).error, 'wrong_phase');
    assert.equal((await run(real, {}, null)).asked.length, 0, 'an ordinary look does not bother the arena');
    assert.equal((await run(real, { active: [A] }, null)).asked.length, 1, 'someone left');
  });

  it('starts again when the match changed meanwhile, counts the rate limit once, and gives up at some point', async () => {
    const { http, calls } = fake({ conflicts: 2 });
    assert.equal((await handle(post({ room: ROOM }), ENV, http)).status, 200);
    assert.deepEqual(calls.filter((c) => c.name === 'referee_open').map((c) => c.body.p_attempt), [0, 1, 2]);
    assert.equal((await handle(post({ room: ROOM }), ENV, fake({ conflicts: 99 }).http)).status, 409);
  });

  it('passes the database refusals on', async () => {
    for (const [code, status] of [['rate_limited', 429], ['not_a_player', 403]] as const) {
      const res = await handle(post({ room: ROOM }), ENV, fake({ opened: { status: 400, body: { message: code } } }).http);
      assert.equal(res.status, status);
    }
    const dup = await handle(post({ room: ROOM, action_id: ACTION, action: { type: 'roll' } }), ENV, fake({ opened: { status: 200, body: { duplicate: true } } }).http);
    assert.equal(((await dup.json()) as { error: string }).error, 'duplicate');
  });

  it('draws random numbers in range from the cryptographic source', () => {
    const xs = Array.from({ length: 2000 }, secureRandom);
    assert.ok(xs.every((x) => x >= 0 && x < 1));
    assert.ok(Math.abs(xs.reduce((a, b) => a + b, 0) / xs.length - 0.5) < 0.05);
    assert.equal(serviceKeyFrom((n) => (n === 'SUPABASE_SECRET_KEYS' ? '{"default":"new"}' : undefined)), 'new');
  });
});
