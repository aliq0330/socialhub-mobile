// 20270208000000_okey_rooms.sql against a LOCAL throwaway Postgres: Okey as a game of the shared rooms. Whole matches by independent users through the real
// Edge Function handler; the book (statistics, history, ranking), coins, chips and the quick match by one setting; back and forth with its rollback.
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 okeyr && node supabase/verification/local_referee.mjs okeyr none && node supabase/verification/local_okey_rooms.mjs okeyr
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { serverGame } from '../../src/features/games/games/serverGames.ts';
import { handle } from '../functions/game-referee/handler.ts';

import { Session, errCode, lit } from './psql.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'okeyr'];
const NAME = '20270208000000_okey_rooms';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 600)); };
const db = new Session(ARGS);
const admin = async (sql) => { const { out, err } = await db.sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const json = async (sql) => JSON.parse(await admin(sql));
const call = async (role, uid, fn, args) => {
  const { out, err } = await db.sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}); commit;`);
  const code = errCode(err);
  await db.sql('rollback;');
  if (code) return { error: code };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
};
const me = (uid, fn, args = {}) => call('authenticated', uid, fn, args);
const file = (f) => { try { execFileSync('psql', [...ARGS, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const http = async (url, init) => {
  if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: init.headers.Authorization.slice(7) }));
  const r = await call('service_role', null, /rpc\/(\w+)$/.exec(url)[1], JSON.parse(init.body));
  return r.error ? new Response(JSON.stringify({ message: r.error }), { status: 400 }) : new Response(JSON.stringify(r.value ?? null));
};
const referee = async (uid, room, action = null) => (await handle(new Request('http://f', { method: 'POST', headers: { Authorization: `Bearer ${uid}` }, body: JSON.stringify(action ? { room, action, action_id: randomUUID() } : { room }) }), { url: 'http://db', serviceKey: 'local' }, http)).json();

check('applies twice', file(`migrations/${NAME}.sql`) === '' && file(`migrations/${NAME}.sql`) === '');
await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action not in ('chips_free', 'game_active_rooms');");
const people = Array.from({ length: 8 }, () => randomUUID());
for (const [i, u] of people.entries()) await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','ok${i}-${u.slice(0, 6)}@x.co','{"username":"ok_${i}_${u.slice(0, 6)}","display_name":"Okey ${i}"}');`);
const okey = serverGame('okey');

/** Starts a room and plays it to the end (or until `stop`), everybody through their own login. */
async function room(players, settings, { stake = 0, visibility = 'public' } = {}) {
  const c = stake > 0
    ? await me(players[0], 'game_create_table', { game: 'okey', room_name: 'Masa', room_visibility: visibility, max_people: 4, room_settings: settings, spectators: true, stake })
    : await me(players[0], 'game_create_room', { game: 'okey', room_name: 'Masa', room_visibility: visibility, room_settings: settings });
  if (c.error) return c;
  for (const p of players.slice(1)) { const j = await me(p, 'game_join_room', { room: c.value }); if (j.error) return j; await me(p, 'game_set_ready', { room: c.value, ready: true }); }
  const s = await me(players[0], 'game_start', { room: c.value });
  if (s.error) return s;
  await referee(players[0], c.value);
  return { room: c.value, session: s.value };
}
const see = async (m, u) => (await me(u, 'game_state', { room: m.room })).value;
async function play(m, players, moves = 1e9) {
  let refused = null;
  for (let i = 0; i < 3000 && moves > 0; i += 1) {
    const s = await see(m, players[0]);
    if (s.room.status !== 'in_progress') break;
    const seats = s.session.view.seats;
    const turn = s.session.phase === 'break' ? players : players.filter((p) => seats[s.session.view.table.turn] === p);
    let moved = false;
    for (const p of turn) {
      const mine = p === players[0] ? s : await see(m, p);
      const a = okey.bot(mine.session.view, p, 'medium', Math.random);
      if (!a) continue;
      const r = await referee(p, m.room, a);
      if (!r.ok) refused = r.error; else moved = true;
      moves -= 1;
      if (s.session.phase !== 'break') break;
    }
    if (refused) break;
    if (!moved) { await admin(`update public.game_sessions set deadline = now() - interval '1 second' where id = '${m.session}' and status = 'in_progress';`); await referee(players[0], m.room); }
  }
  return refused;
}
const older = (m, minutes) => admin(`update public.game_sessions set started_at = now() - interval '${minutes} minutes' where id = '${m.session}';`);
const leave = async (m, players) => { for (const p of players) await me(p, 'game_leave_room', { room: m.room }); };
const book = (m) => json(`select coalesce((select row_to_json(g)::text from public.okey_games g where g.id = '${m.session}'), 'null');`);

console.log('== a match of four: the result, the book, the coins');
const four = people.slice(0, 4);
const m1 = await room(four, { mode: 'e101', sides: 'pairs', fold: 'on', assist: 'off', hands: 3 });
check('starts', !m1.error, m1);
await older(m1, 12);
check('is played by the rules to the end', (await play(m1, four)) === null);
{
  const end = await see(m1, four[0]);
  check('is over, with a result for everybody', end.room.status === 'completed' && end.results.length === 4, end.room);
  const g = await book(m1);
  check('stands in the book with its rules', g?.mode === 'e101' && g.team && g.fold && !g.assisted && g.hands === 3 && g.complete && !g.with_bots && g.combo_key === 'e101:team:fold:nohelp', g);
  const rows = await json(`select jsonb_agg(p order by p.seat) from public.okey_game_players p where p.game_id = '${m1.session}';`);
  check('the same people won in the book and in the result', rows.every((r) => r.won === (end.results.find((x) => x.user_id === r.user_id).outcome !== 'loss')), [rows, end.results]);
  check('partners win or lose together', rows[0].won === rows[2].won && rows[1].won === rows[3].won);
  check('every hand is kept', (await admin(`select count(*) from public.okey_game_history where game_id = '${m1.session}';`)) === '3');
  check('everybody has their numbers, once', (await json(`select jsonb_agg(s) from public.okey_player_stats s;`)).every((s) => s.games === 1 && s.hands_played === 3 && !s.with_bots));
  const mine = (await me(four[1], 'okey_my_history', {})).value;
  check('and sees the match in the history, with names', mine.length === 1 && mine[0].players.every((p) => p.name.startsWith('Okey ')), mine);
  const coins = await json(`select coalesce(jsonb_agg(jsonb_build_object('u', user_id, 'c', coins, 'won', detail->>'won')), '[]') from public.reward_events where session_id = '${m1.session}';`);
  check('coins and XP come once per person, of a long game', coins.length === 4 && coins.every((c) => c.c >= 25), coins);
  const board = async () => (await me(four[0], 'okey_leaderboard', { period: 'week', scope: 'global' })).value;
  check('a room of friends is not in the ranking', (await board()).length === 0);
  await admin(`update public.player_matches set quick = true, ranked = true where match_id = '${m1.session}';`);
  check('a match found by quick match is', (await board()).length === 4);
  await admin(`update public.game_sessions set phase = 'done' where id = '${m1.session}';`);
  check('a later change of the row books nothing again', (await admin(`select count(*) from public.okey_games;`)) === '1');
}
await leave(m1, four);

console.log('== two people and the computer');
const two = people.slice(0, 2);
const m2 = await room(two, { mode: 'classic', hands: 1, bots: 'hard' });
await older(m2, 12);
check('is played to the end', (await play(m2, two)) === null);
{
  const g = await book(m2);
  const rows = await json(`select jsonb_agg(p order by p.seat) from public.okey_game_players p where p.game_id = '${m2.session}';`);
  check('the computers stand in the book as computers', g?.with_bots && g.bot_fill === 'hard' && rows.filter((r) => r.is_bot && r.bot_level === 'hard' && r.user_id === null).length === 2, rows);
  check('it is kept apart from matches between people', (await json(`select jsonb_agg(s) from public.okey_player_stats s where s.user_id = '${two[0]}';`)).filter((s) => s.with_bots).length === 1);
  check('and does not count for the ranking', (await me(two[0], 'okey_leaderboard', { period: 'week', scope: 'global' })).value.find((r) => r.is_me)?.games === 1);
  check('two people earn like at Batak', (await admin(`select count(*) from public.reward_events where session_id = '${m2.session}';`)) === '2');
}
await leave(m2, two);

console.log('== somebody leaves');
const m3 = await room(two, { mode: 'e101', hands: 5 });
await play(m3, two, 6);
await me(two[1], 'game_leave_room', { room: m3.room });
await referee(two[0], m3.room);
{
  const end = await see(m3, two[0]);
  check('the one who stayed has won', end.room.status === 'completed' && end.results.find((r) => r.user_id === two[0]).outcome === 'win', end.results);
  const g = await book(m3);
  check('an unfinished match is in the book as such and in nobody\'s numbers', g?.complete === false && (await admin(`select count(*) from public.okey_player_stats where combo_key like 'e101:solo%';`)) === '0', g);
}
await leave(m3, two);

console.log('== chip tables');
const chips = async (u) => (await me(u, 'chips_me', { game: 'okey' })).value;
{
  const start = await chips(four[0]);
  const stake = start.tables[0].stake;
  const before = {};
  for (const p of four) before[p] = (await chips(p)).balance;
  const short = await me(people[4], 'game_create_table', { game: 'okey', room_name: 'x', room_visibility: 'public', max_people: 2, room_settings: {}, spectators: true, stake });
  check('a chip table is for four people', (await json(`select row_to_json(r) from public.game_rooms r where id = '${short.value}';`)).min_players === 4, short);
  await me(people[4], 'game_leave_room', { room: short.value });
  const m = await room(four, { mode: 'classic', hands: 1 }, { stake });
  check('everybody pays the entry when it starts', !m.error && (await Promise.all(four.map(chips))).every((c, i) => c.balance === before[four[i]] - stake), m);
  await play(m, four);
  const after = await Promise.all(four.map(async (p) => (await chips(p)).balance - before[p]));
  check('and the pot is paid out once, to the best (who shares a place shares the prize)', after.some((n) => n > 0) && after.reduce((a, b) => a + b, 0) <= 0 && after.every((n) => n >= -stake), after);
  await leave(m, four);
  // a phone that asks for its chips while the match runs
  const m5 = await room(four, { mode: 'classic', hands: 1 }, { stake });
  await admin(`update public.chip_holds set created_at = now() - interval '7 hours' where match_id = '${m5.session}';`);
  const held = (await chips(four[0])).balance;
  await admin(`select public._chips_recover('${four[0]}', 'okey');`);
  check('a running match keeps the entries, however old', (await chips(four[0])).balance === held);
  await leave(m5, four);
  const old = randomUUID();
  const held5 = await call('service_role', null, 'okey_chips_hold', { match: old, players: `{${four.join(',')}}`, entry: stake });
  const oldHeld = await admin(`select count(*) from public.chip_holds where match_id = '${old}' and status = 'held';`);
  if (oldHeld !== '0') {
    await admin(`update public.chip_holds set created_at = now() - interval '7 hours' where match_id = '${old}';`);
    await admin(`select public._chips_recover('${four[0]}', 'okey');`);
    check('a table of the old server is given back after six hours', (await admin(`select count(*) from public.chip_holds where match_id = '${old}' and status = 'held';`)) === '0');
  } else check('a table of the old server could be held', false, held5);
}

console.log('== quick match: classic and 101 never meet');
{
  const [p, q, r, s] = people.slice(4);
  const join = (u, choice) => me(u, 'game_queue_join_as', { game: 'okey', stake: 0, choice });
  const a = await join(p, 'e101');
  const b = await join(q, 'classic');
  check('two different wishes wait', a.value?.status === 'waiting' && b.value?.status === 'waiting', [a, b]);
  check('a wish that does not exist is refused', (await join(s, 'nonsense')).error === 'invalid_settings');
  const c = await join(r, 'e101');
  const got = await json(`select row_to_json(x) from public.game_rooms x where id = '${c.value?.room_id}';`);
  check('the same wish meets, and the room has it', c.value?.status === 'matched' && got.settings.mode === 'e101', c);
  check('the one with the other wish still waits', (await me(q, 'game_queue_status')).value.status === 'waiting');
  const d = await me(s, 'game_queue_join', { game: 'okey' });
  check('an older app without a wish gets the default game', d.value?.status === 'matched' && (await json(`select row_to_json(x) from public.game_rooms x where id = '${d.value.room_id}';`)).settings.mode === 'classic', d);
  for (const u of [p, r]) await me(u, 'game_leave_room', { room: c.value.room_id });
  for (const u of [q, s]) await me(u, 'game_leave_room', { room: d.value.room_id });
  const e = await me(p, 'game_queue_join_as', { game: 'batak', stake: 0, choice: 'whatever' });
  const f = await me(q, 'game_queue_join', { game: 'batak' });
  check('games without such a setting match as before', e.value?.status === 'waiting' && f.value?.status === 'matched', [e, f]);
  for (const u of [p, q]) await me(u, 'game_leave_room', { room: f.value.room_id });
}

console.log('== the old server, privileges, back and forth');
{
  const [a, b, c, d] = people.slice(4);
  const id = randomUUID();
  const now = Date.now();
  const payload = { id, settings: { game: { mode: 'classic', team: false, fold: false, assisted: true, hands: 1 }, botFill: null }, comboKey: 'classic:solo:nofold:help', complete: true, startedAt: now - 700_000, endedAt: now, scores: [2, 0, 0, 0], winners: [0],
    hands: [{ handNo: 1, finisher: 0, kind: 'normal', multiplier: 1, deltas: [2, 0, 0, 0] }], seats: [a, b, c, d].map((u, seat) => ({ seat, userId: u, name: `N${seat}`, isBot: false, botLevel: null, tookOver: false, absent: false })) };
  await call('service_role', null, 'okey_record_game', { p: payload });
  await call('service_role', null, 'okey_record_game', { p: payload });
  check('a match of the old server is booked once, with coins', (await admin(`select count(*) from public.okey_games where id = '${id}';`)) === '1' && (await admin(`select count(*) from public.reward_events where detail->>'match' = '${id}';`)) === '4');
  for (const fn of ['_okey_store(jsonb)', '_okey_finished()', '_game_wish(text,text)', '_game_queue_enter(text,integer,text)', 'okey_record_game(jsonb)']) {
    check(`no client can call ${fn}`, (await admin(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') or has_function_privilege('anon', 'public.${fn}', 'execute');`)) === 'f');
  }
  check('only signed-in people can look for a match', (await admin("select has_function_privilege('authenticated', 'public.game_queue_join_as(text,integer,text)', 'execute')::text || has_function_privilege('anon', 'public.game_queue_join_as(text,integer,text)', 'execute')::text;")) === 'truefalse');
  const m = await room(two, {});
  check('goes back while a match runs', file(`rollback/${NAME}.down.sql`) === '');
  check('that match is cancelled, the book stays', (await admin(`select status from public.game_sessions where id = '${m.session}';`)) === 'cancelled' && Number(await admin('select count(*) from public.okey_games;')) >= 4);
  check('Okey is no room game then', (await me(a, 'game_create_room', { game: 'okey', room_name: 'x', room_visibility: 'public', room_settings: {} })).error === 'unknown_game');
  const q = await me(a, 'game_queue_join', { game: 'batak' });
  check('the quick match of the others works as before', q.value?.status === 'waiting', q);
  await me(a, 'game_queue_leave');
  check('and forward again', file(`migrations/${NAME}.sql`) === '' && !(await room(two, {})).error);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
