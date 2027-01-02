import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';

import { setActiveLanguage } from '../../../../core/i18n/translate.ts';
import { gameErrorText, mapGameError } from '../errors.ts';
import { SupabaseGamesService } from '../supabase/supabaseGamesService.ts';
import { unavailableGamesService } from '../unavailableGamesService.ts';

afterEach(() => setActiveLanguage('en'));

interface Call { name: string; args: Record<string, unknown> | undefined }
function fake(answer: (name: string) => { data?: unknown; error?: unknown } = () => ({})) {
  const calls: Call[] = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      return Promise.resolve({ data: null, error: null, ...answer(name) });
    },
  } as unknown as ConstructorParameters<typeof SupabaseGamesService>[0];
  return { calls, service: new SupabaseGamesService(client) };
}

/** Parameter names of every public game function in the migration. */
function signatures(): Map<string, string[]> {
  const sql = ['20260901000000_games_phase7.sql', '20261001000000_games_venue_chat.sql', '20261217000000_game_rewards.sql', '20261225000000_canli_design.sql', '20270203000000_lighter_lists.sql', '20270322000000_game_stats.sql', '20270401000000_wins_leaderboard.sql']
    .map((f) => readFileSync(new URL(`../../../../../supabase/migrations/${f}`, import.meta.url), 'utf8'))
    .join('\n');
  const out = new Map<string, string[]>();
  for (const m of sql.matchAll(/create or replace function public\.((?:game|okey)_[a-z_]+)\(([^)]*)\)/g)) {
    const params = m[2]!.split(',').map((p) => p.trim().split(/\s+/)[0]!).filter(Boolean);
    out.set(m[1]!, params);
  }
  return out;
}

describe('games service calls the database functions with their real parameter names', () => {
  it('every call matches a function of the migration', async () => {
    const { calls, service } = fake();
    await service.catalog();
    await service.listRooms('trivia');
    await service.myRooms();
    await service.friendsPlaying();
    await service.createRoom({ gameId: 'trivia', name: '  Room  ', visibility: 'friends', maxPlayers: 6, minPlayers: 2, settings: { rounds: 5 }, allowSpectators: false });
    await service.joinRoom('r1');
    await service.joinByCode(' abc234 ', true);
    await service.leaveRoom('r1');
    await service.setReady('r1', true);
    await service.kick('r1', 'u2');
    await service.updateRoom('r1', { settings: { rounds: 15 } });
    await service.start('r1');
    await service.rematch('r1');
    await service.state('r1');
    await service.act('r1', 'a1', { type: 'answer', choice: 2 });
    await service.invite('r1', 'u2');
    await service.myInvites();
    await service.respondInvite('i1', true);
    await service.queueJoin('memory');
    await service.queueStatus();
    await service.queueLeave();
    await service.leaderboard(null, 'week', 'friends');
    await service.history('2026-12-01T00:00:00Z');
    await service.matches({ gameId: 'chess', userId: null, kind: 'quick' }, null);
    await service.stats('u2');
    await service.statsOf('chess', null);
    await service.venueRooms('v1');
    await service.createVenueRoom('v1', { gameId: 'memory', name: ' Table ', visibility: 'private', maxPlayers: 4, settings: { difficulty: 'easy' } });
    await service.joinVenueRoom('r2');
    await service.shareToChat('r1', 'c1', 'm1');
    await service.chatInvite('m1');
    await service.joinFromChat('m1');
    await service.myReward('s1');
    await service.roomChat('r1', 4);
    await service.say('r1', 'selam', 'k1');
    await service.matchWait();
    await service.leaderboard('okey', 'month', 'global');
    await service.leaderboard('chess', 'week', 'friends');
    const sigs = signatures();
    for (const c of calls) {
      const params = sigs.get(c.name);
      assert.ok(params, `${c.name} is not defined in the migration`);
      for (const key of Object.keys(c.args ?? {})) assert.ok(params.includes(key), `${c.name}: unknown parameter ${key}`);
    }
    const byName = (n: string) => calls.find((c) => c.name === n)!.args;
    assert.deepEqual(byName('game_create_room'), { game: 'trivia', room_name: 'Room', room_visibility: 'friends', max_people: 6, min_people: 2, room_settings: { rounds: 5 }, spectators: false });
    assert.deepEqual(byName('game_join_by_code'), { room_code: 'ABC234', as_spectator: true });
    assert.deepEqual(byName('game_update_room'), { room: 'r1', room_name: null, room_visibility: null, max_people: null, room_settings: { rounds: 15 }, spectators: null });
    assert.deepEqual(byName('game_act'), { room: 'r1', action_id: 'a1', action: { type: 'answer', choice: 2 } });
    assert.deepEqual(byName('game_create_venue_room'), { venue_room: 'v1', game: 'memory', room_name: 'Table', room_visibility: 'private', max_people: 4, room_settings: { difficulty: 'easy' } });
    assert.deepEqual(byName('game_join_venue_room'), { room: 'r2', as_spectator: false });
    assert.deepEqual(byName('game_share_to_chat'), { room: 'r1', cid: 'c1', client_id: 'm1' });
    assert.deepEqual(byName('game_join_from_chat'), { message: 'm1' });
    assert.deepEqual(byName('game_my_reward'), { sid: 's1' });
    assert.deepEqual(byName('game_room_chat'), { room: 'r1', after_id: 4 });
    assert.deepEqual(byName('game_room_say'), { room: 'r1', body: 'selam', client_id: 'k1' });
    assert.deepEqual(byName('okey_leaderboard'), { period: 'month', scope: 'global', lim: 50 });
    assert.deepEqual(byName('game_wins_leaderboard'), { game: 'chess', period: 'week', scope: 'friends', lim: 50 });
  });

  it('the list of matches falls back to the older function while the server lacks the new one', async () => {
    const { calls, service } = fake((name) => (name === 'game_matches' ? { error: { code: 'PGRST202', message: 'no function' } } : { data: [{ session_id: 's', game_id: 'chess', opponents: [{ user: null }] }] }));
    const r = await service.history();
    assert.deepEqual(calls.map((c) => c.name), ['game_matches', 'game_history']);
    assert.ok(r.ok);
    assert.deepEqual([r.value[0]?.players, r.value[0]?.quick, r.value[0]?.open, r.value[0]?.counted], [2, null, true, true]);
    const old = await fake(() => ({ error: { code: 'PGRST202', message: 'no function' } })).service.stats(null);
    assert.ok(old.ok && old.value === null);
  });

  it('myReward maps the server answer and treats nothing booked as null', async () => {
    const some = fake(() => ({ data: { xp: 120, coins: 28, detail: { capped: false, first_today: true, place: 1 } } }));
    const r = await some.service.myReward('s1');
    assert.ok(r.ok);
    assert.deepEqual(r.value, { xp: 120, coins: 28, capped: false, firstToday: true, short: false, halved: false, roomFull: false, sameFull: false });
    const less = await fake(() => ({ data: { xp: 60, coins: 6, detail: { short: true, halved: true } } })).service.myReward('s1');
    assert.ok(less.ok);
    assert.deepEqual([less.value?.short, less.value?.halved], [true, true]);
    const none = fake(() => ({ data: null }));
    const n = await none.service.myReward('s1');
    assert.ok(n.ok);
    assert.equal(n.value, null);
    const junk = fake(() => ({ data: { xp: 'many' } }));
    const j = await junk.service.myReward('s1');
    assert.ok(j.ok);
    assert.equal(j.value, null);
  });

  it('a chat card carries only what the server sent, and joining sends only the message id', async () => {
    const { calls, service } = fake((name) => (name === 'game_chat_invite' ? { data: { message_id: 'm1', state: 'full', room_id: 'r1', game_id: 'trivia', room_name: 'Quiz', players: 4, max_players: 4, sender: { id: 'u1', username: 'ann', display_name: 'Ann', avatar_url: null } } } : {}));
    const r = await service.chatInvite('m1');
    assert.ok(r.ok);
    assert.equal(r.value.state, 'full');
    assert.equal(r.value.sender?.displayName, 'Ann');
    assert.ok(!('code' in r.value));
    await service.joinFromChat('m1');
    assert.deepEqual(calls.at(-1)!.args, { message: 'm1' });
  });

  it('maps the new venue errors to translated text', () => {
    assert.equal(mapGameError({ message: 'not_in_venue' }).code, 'not_in_venue');
    assert.notEqual(gameErrorText('venue_tables_full'), gameErrorText('unknown_code'));
  });

  it('sends only an intent for a move, never a score', async () => {
    const { calls, service } = fake(() => ({ data: { ok: true, error: null, state: { room: { status: 'in_progress' } } } }));
    const r = await service.act('r1', 'a2', { type: 'flip', index: 3 });
    assert.ok(r.ok && r.value.ok && r.value.snapshot.room.status === 'in_progress');
    assert.ok(!JSON.stringify(calls[0]!.args).includes('score'));
  });

  it('maps server codes to translated text and keeps the code', async () => {
    const { service } = fake(() => ({ error: { message: 'room_full' } }));
    const r = await service.joinRoom('r1');
    assert.ok(!r.ok && r.error.code === 'room_full' && r.error.message === 'The room is full.');
    setActiveLanguage('tr');
    assert.equal(gameErrorText('not_your_turn'), 'Sıra sende değil.');
    assert.equal(mapGameError({ message: 'too_late' }).code, 'too_late');
    assert.equal(gameErrorText('something_else'), 'Bir sorun oluştu. Tekrar dene.');
  });

  it('without a backend every call says so instead of inventing games', async () => {
    const r = await unavailableGamesService.catalog();
    assert.ok(!r.ok && r.error.code === 'not_configured');
    const s = await unavailableGamesService.state('r1');
    assert.ok(!s.ok);
  });
});

describe('subway calls', () => {
  const SETUP = { course: 'reef', level: 'easy', seed: 5 } as const;
  function withFunctions(answer: { data?: unknown; error?: unknown }) {
    const invoked: { name: string; body: unknown }[] = [];
    const rpcCalls: Call[] = [];
    const client = {
      rpc: (name: string, args?: Record<string, unknown>) => {
        rpcCalls.push({ name, args });
        return Promise.resolve({ data: { mode: 'solo', period: 'day', entries: [], me: null }, error: null });
      },
      functions: {
        invoke: (name: string, opts: { body: unknown }) => {
          invoked.push({ name, body: opts.body });
          return Promise.resolve({ data: null, error: null, ...answer });
        },
      },
    } as unknown as ConstructorParameters<typeof SupabaseGamesService>[0];
    return { invoked, rpcCalls, service: new SupabaseGamesService(client) };
  }

  it('sends only the mode, the room and the tape to subway-verify, never a time', async () => {
    const { invoked, service } = withFunctions({ data: { ok: true, time_ms: 38908, attempts: 1, won: true, recorded: true, best: { day: 38908 } } });
    const r = await service.submitSubway({ mode: 'race', roomId: 'r1', tape: [4, 10], setup: SETUP });
    assert.ok(r.ok && r.value.timeMs === 38908 && r.value.recorded);
    assert.equal(invoked[0]!.name, 'subway-verify');
    assert.deepEqual(invoked[0]!.body, { mode: 'race', room: 'r1', tape: [4, 10] });
    await service.submitSubway({ mode: 'solo', roomId: null, tape: [4, 10], setup: SETUP });
    assert.deepEqual(invoked[1]!.body, { mode: 'solo', room: null, tape: [4, 10], setup: SETUP }, 'alone the setup is the player\'s own');
  });

  it('turns the verifier refusal into its translated code', async () => {
    const context = new Response(JSON.stringify({ error: 'too_fast' }), { status: 409 });
    const { service } = withFunctions({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context } });
    const r = await service.submitSubway({ mode: 'race', roomId: 'r1', tape: [4, 10], setup: SETUP });
    assert.ok(!r.ok && r.error.code === 'too_fast' && r.error.message.includes('shorter'));
  });

  it('asks subway_leaderboard with the parameter names of the migration', async () => {
    const { rpcCalls, service } = withFunctions({});
    await service.subwayLeaderboard({ mode: 'race', period: 'year', course: 'glacier', level: 'hard' });
    const sql = readFileSync(new URL('../../../../../supabase/migrations/20270126000000_wind_couriers.sql', import.meta.url), 'utf8');
    const params = sql.match(/function public\.subway_leaderboard\(([^)]*)\)/)![1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
    assert.deepEqual(Object.keys(rpcCalls[0]!.args!), params);
    assert.deepEqual(rpcCalls[0]!.args, { mode: 'race', period: 'year', lim: 50, course: 'glacier', level: 'hard' });
  });

  it('without a backend: no submissions, no ghosts', async () => {
    assert.ok(!(await unavailableGamesService.submitSubway({ mode: 'solo', roomId: null, tape: [], setup: SETUP })).ok);
    const g = unavailableGamesService.subwayGhosts('r1', () => undefined);
    g.send({ v: 1, u: 'x', st: 'riding', s: [] });
    g.close();
  });
});

describe('the judge of the races on Cloudflare', () => {
  const tape = { v: 1, inputs: 'AA', ticks: 2, snaps: '' };
  const play = async (answer: () => Promise<Response>, token: string | null = 'login') => {
    const asked: string[] = [];
    const before = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => { asked.push(`${url} ${new Headers(init.headers).get('authorization')}`); return answer(); }) as unknown as typeof fetch;
    const client = {
      auth: { getSession: () => Promise.resolve({ data: { session: token ? { access_token: token } : null } }) },
      functions: { invoke: (name: string) => { asked.push(name); return Promise.resolve({ data: { ok: true, time_ms: 2 }, error: null }); } },
    } as unknown as ConstructorParameters<typeof SupabaseGamesService>[0];
    try {
      const r = await new SupabaseGamesService(client, null, undefined, null, 'https://g/race').submitRacing({ roomId: 'r1', car: { vehicleId: 'aurora_gt', paint: 0 }, tape });
      return { asked, r };
    } finally { globalThis.fetch = before; }
  };

  it('is asked first; its refusal is final; the Edge Function only stands in when it cannot be reached', async () => {
    const good = await play(async () => Response.json({ ok: true, time_ms: 7 }));
    assert.ok(good.r.ok && good.r.value.timeMs === 7);
    assert.deepEqual(good.asked, ['https://g/race?game=racing Bearer login']);
    const no = await play(async () => Response.json({ error: 'too_fast' }, { status: 409 }));
    assert.ok(!no.r.ok && no.r.error.code === 'too_fast' && no.asked.length === 1);
    const down = await play(() => Promise.reject(new TypeError('Network request failed')));
    assert.ok(down.r.ok && down.r.value.timeMs === 2);
    assert.equal(down.asked[1], 'racing-verify');
    assert.deepEqual((await play(async () => Response.json({}), null)).asked, ['racing-verify']);
  });
});

describe('racing calls', () => {
  function withFunctions(answer: { data?: unknown; error?: unknown }) {
    const invoked: { name: string; body: unknown }[] = [];
    const rpcCalls: Call[] = [];
    const client = {
      rpc: (name: string, args?: Record<string, unknown>) => {
        rpcCalls.push({ name, args });
        return Promise.resolve({ data: name === 'racing_history' ? [] : { entries: [], me: null }, error: null });
      },
      functions: {
        invoke: (name: string, opts: { body: unknown }) => {
          invoked.push({ name, body: opts.body });
          return Promise.resolve({ data: null, error: null, ...answer });
        },
      },
    } as unknown as ConstructorParameters<typeof SupabaseGamesService>[0];
    return { invoked, rpcCalls, service: new SupabaseGamesService(client) };
  }
  const tape = { v: 1, inputs: 'AA', ticks: 2, snaps: '' };

  it('sends only the room, the car and the tape to racing-verify, never a time', async () => {
    const { invoked, service } = withFunctions({ data: { ok: true, time_ms: 61234, best_lap_ms: 20000, drift_score: 12 } });
    const r = await service.submitRacing({ roomId: 'r1', car: { vehicleId: 'aurora_gt', paint: 2 }, tape });
    assert.ok(r.ok && r.value.timeMs === 61234 && r.value.driftScore === 12);
    assert.equal(invoked[0]!.name, 'racing-verify');
    assert.deepEqual(invoked[0]!.body, { room: 'r1', car: { vehicleId: 'aurora_gt', paint: 2 }, tape });
  });

  it('turns a refused replay into its translated code', async () => {
    const context = new Response(JSON.stringify({ error: 'rejected', reason: 'diverged' }), { status: 422 });
    const { service } = withFunctions({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context } });
    const r = await service.submitRacing({ roomId: 'r1', car: { vehicleId: 'aurora_gt', paint: 0 }, tape });
    assert.ok(!r.ok && r.error.code === 'rejected');
  });

  it('asks racing_leaderboard and racing_history with the parameter names of the migration', async () => {
    const { rpcCalls, service } = withFunctions({});
    await service.racingLeaderboard({ track: 'mountain_pass', laps: 5, mode: 'drift' }, 'day');
    await service.racingHistory();
    const sql = readFileSync(new URL('../../../../../supabase/migrations/20261213000000_racing_boards.sql', import.meta.url), 'utf8');
    const params = (fn: string) => sql.match(new RegExp(`function public\\.${fn}\\(([^)]*)\\)`))![1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
    assert.deepEqual(Object.keys(rpcCalls[0]!.args!), params('racing_leaderboard'));
    assert.deepEqual(rpcCalls[0]!.args, { track: 'mountain_pass', laps: 5, mode: 'drift', period: 'day', lim: 50 });
    assert.equal(rpcCalls[1]!.name, 'racing_history');
    assert.deepEqual(Object.keys(rpcCalls[1]!.args!), params('racing_history'));
  });

  it('sets the lobby car and hands over the host with the parameter names of the migration', async () => {
    const { rpcCalls, service } = withFunctions({});
    await service.racingSetCar('r1', { vehicleId: 'vortex_r', paint: 3 });
    await service.transferHost('r1', 'u2');
    const sql = readFileSync(new URL('../../../../../supabase/migrations/20261214000000_racing_lobby.sql', import.meta.url), 'utf8');
    const params = (fn: string) => sql.match(new RegExp(`function public\\.${fn}\\(([^)]*)\\)`))![1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
    assert.equal(rpcCalls[0]!.name, 'racing_set_car');
    assert.deepEqual(Object.keys(rpcCalls[0]!.args!), params('racing_set_car'));
    assert.deepEqual(rpcCalls[0]!.args, { room: 'r1', vehicle: 'vortex_r', paint: 3 });
    assert.equal(rpcCalls[1]!.name, 'game_transfer_host');
    assert.deepEqual(Object.keys(rpcCalls[1]!.args!), params('game_transfer_host'));
    assert.deepEqual(rpcCalls[1]!.args, { room: 'r1', target: 'u2' });
    assert.ok(!(await unavailableGamesService.racingSetCar('r1', { vehicleId: 'vortex_r', paint: 0 })).ok);
    assert.ok(!(await unavailableGamesService.transferHost('r1', 'u2')).ok);
  });

  it('changes sides with the parameter names of the migration', async () => {
    const { rpcCalls, service } = withFunctions({});
    await service.roomSide('r1', 1);
    await service.roomSide('r1', 0, 'u2');
    const sql = readFileSync(new URL('../../../../../supabase/migrations/20270402000000_room_sides.sql', import.meta.url), 'utf8');
    const params = sql.match(/function public\.game_room_side\(([^)]*)\)/)![1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
    assert.equal(rpcCalls[0]!.name, 'game_room_side');
    assert.deepEqual(Object.keys(rpcCalls[0]!.args!), params);
    assert.deepEqual(rpcCalls.map((c) => c.args), [{ room: 'r1', side: 1, target: null }, { room: 'r1', side: 0, target: 'u2' }]);
    assert.ok(!(await unavailableGamesService.roomSide('r1', 0)).ok);
  });

  it('turns the slow-motion refusal (behind_clock) into its own message', async () => {
    const context = new Response(JSON.stringify({ error: 'behind_clock' }), { status: 409 });
    const { service } = withFunctions({ error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context } });
    const r = await service.submitRacing({ roomId: 'r1', car: { vehicleId: 'aurora_gt', paint: 0 }, tape: { v: 1, inputs: '', ticks: 0, snaps: '' } });
    assert.ok(!r.ok && r.error.code === 'behind_clock' && r.error.message.includes('slow motion'), JSON.stringify(r));
  });

  it('without a backend: no submissions, no ghosts', async () => {
    assert.ok(!(await unavailableGamesService.submitRacing({ roomId: 'r1', car: { vehicleId: 'aurora_gt', paint: 0 }, tape })).ok);
    const g = unavailableGamesService.racingGhosts('r1', () => undefined);
    g.send({ u: 'x', c: 'aurora_gt', p: 0, s: 'driving', q: [0, 0, 0, 0, 0, 0, 0, 0, 1] });
    g.close();
  });
});

describe('live pictures of the games', () => {
  it('go through the relay when there is one, under the names the database decides about', () => {
    const opened: string[] = [];
    const client = { channel: () => assert.fail('Supabase Realtime is not used') } as never;
    const service = new SupabaseGamesService(client, (topic) => { opened.push(topic); return { send: () => undefined, close: () => undefined }; });
    service.subwayGhosts('r1', () => undefined).close();
    service.racingGhosts('r1', () => undefined).close();
    service.drawing('r1', 'u1', () => undefined).close();
    assert.deepEqual(opened, ['game:r1:ghost', 'game:r1:ghost', 'game:r1:draw:u1']);
  });
});

describe('a code that leads nowhere', () => {
  it('says so for a room and for a group, and leaves every other answer as it is', async () => {
    const said = async (message: string, type: 'room' | 'crew') => {
      const { service } = fake(() => ({ error: { message, code: 'P0001' } }));
      const r = type === 'room' ? await service.joinByCode('ZZZZZZ') : await service.crewDo({ type: 'join', code: 'ZZZZZZ' });
      assert.ok(!r.ok);
      return r.error.message;
    };
    assert.match(await said('not_found', 'room'), /No open room has this code/);
    assert.match(await said('not_found', 'crew'), /No group has this code/);
    assert.equal(await said('room_full', 'room'), mapGameError({ message: 'room_full', code: 'P0001' }).message);
    const { service } = fake(() => ({ error: { message: 'not_found', code: 'P0001' } }));
    const other = await service.joinRoom('r1');
    assert.ok(!other.ok && other.error.message === mapGameError({ message: 'not_found', code: 'P0001' }).message);
  });
});
