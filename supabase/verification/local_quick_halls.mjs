// 20270316000000_quick_halls.sql against a LOCAL throwaway Postgres 16 with every migration applied: the hall of a quick match, its time, its votes, who
// stays alone, who loses the line, and the question in a room of friends. Every person is their own login. Time is moved in the rows, not waited for.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> halls && node supabase/verification/local_quick_halls.mjs halls
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'halls';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270316000000_quick_halls';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const again = file(`migrations/${NAME}.sql`);
check('applies a second time', again === '', again);

const db = await liveDb(DB, 18765);
await db.admin('update public.chat_limits set max_count = 100000 where action <> \'game_active_rooms\';');
const sql = async (q) => { const out = await db.admin(`${q};`); try { return JSON.parse(out); } catch { return out; } };
const people = (n) => Promise.all(Array.from({ length: n }, (_, i) => db.person(`P${i}`)));
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const search = async (u, game) => ok(await db.client(u, 'game_queue_join', { game }));
const look = async (u, room) => ok(await db.client(u, 'game_state', { room }));
const all = async (list, room) => { let s; for (const u of list) s = await look(u, room); return s; };
const vote = (u, room, choice) => db.client(u, 'game_hall_vote', { room, choice });
/** The time of the hall is up. */
const due = (room) => db.admin(`update public.game_halls set until = now() - interval '1 second' where room_id = '${room}';`);
const away = (room, u, s = 21) => db.admin(`update public.game_room_participants set last_seen_at = now() - interval '${s} seconds', joined_at = now() - interval '5 minutes' where room_id = '${room}' and user_id = '${u}';`);
/** As many figures as there should be, and the sides level (which of two people comes first is open: they come in at the same moment). */
const level = (plan, n) => plan?.length === n && Math.abs([...plan].filter((x) => x === '1').length * 2 - n) <= 1;
const seconds = (s) => Math.round((Date.parse(s.lobby.hall.until) - Date.parse(s.server_now)) / 1000);
const clear = () => db.admin("update public.game_rooms set status = 'cancelled' where status in ('waiting','in_progress','completed'); update public.game_sessions set status = 'cancelled' where status = 'in_progress'; update public.game_matchmaking_queue set status = 'cancelled' where status = 'waiting';");
/** A quick hall with these people in it. */
const hall = async (list, game) => { let room; for (const u of list) { const q = await search(u, game); room = q.room_id ?? room; if (room) for (const o of list.slice(0, list.indexOf(u) + 1)) await look(o, room); } return room; };

console.log('== two people open a hall');
{
  const [a, b, c, d] = await people(4);
  const q = await search(a, 'dodgeball');
  check('alone one searches', q.status === 'waiting', q);
  const qb = await search(b, 'dodgeball');
  const room = qb.room_id;
  check('the second opens it', qb.status === 'matched' && (await db.client(a, 'game_queue_status')).value.room_id === room, qb);
  let s = await all([a, b], room);
  check('two minutes, eight places, both in', s.lobby.hall.phase === 'wait' && seconds(s) >= 118 && seconds(s) <= 120 && s.room.max_players === 8 && s.participants.every((p) => p.is_ready), s.lobby);
  for (const [fn, args] of [['game_start', { room }], ['game_kick', { room, target: b }], ['game_update_room', { room, room_name: 'Benim' }], ['game_transfer_host', { room, target: b }]]) {
    for (const u of [a, b]) check(`nobody owns it: ${fn}`, (await db.client(u, fn, { ...args, ...(args.target ? { target: u === a ? b : a } : {}) })).error === 'not_allowed');
  }
  check('no vote before the time', (await vote(a, room, 'bots')).error === 'too_late');
  check('nobody takes "I play" back', (await db.client(a, 'game_set_ready', { room, ready: false })).error === 'not_allowed');
  await db.admin(`update public.game_halls set until = now() + interval '50 seconds' where room_id = '${room}';`);
  const qc = await search(c, 'dodgeball');
  s = await all([a, b, c], room);
  check('a third comes into the same hall, the time goes on', qc.room_id === room && seconds(s) <= 50 && s.participants.length === 3, s.lobby);
  await due(room);
  s = await look(a, room);
  check('time is up: fifteen seconds to answer', s.room.status === 'waiting' && s.lobby.hall.phase === 'vote' && seconds(s) >= 13 && s.lobby.hall.options.join() === 'bots,plain,more', s.lobby);
  check('a stranger has no vote', (await vote(d, room, 'bots')).error === 'not_allowed');
  check('nor is there another answer', (await vote(a, room, 'now')).error === 'invalid_action');
  await vote(a, room, 'more'); await vote(b, room, 'bots'); await vote(b, room, 'more');
  s = await look(a, room);
  check('one can change the mind; the numbers are seen, not whose', s.lobby.hall.votes.more === 2 && !s.lobby.hall.votes.bots && s.lobby.hall.mine === 'more' && s.lobby.hall.voted.length === 2, s.lobby);
  await vote(c, room, 'bots');
  s = await look(c, room);
  check('all answered: a minute more at once', s.lobby.hall.phase === 'wait' && s.lobby.hall.round === 2 && seconds(s) >= 58 && seconds(s) <= 60, s.lobby);
  await due(room); await look(a, room);
  for (const u of [a, b, c]) await vote(u, room, 'more');
  s = await look(a, room);
  check('and once more', s.lobby.hall.phase === 'wait' && s.lobby.hall.round === 3, s.lobby);
  await due(room); s = await look(a, room);
  check('the third time only with or without', s.lobby.hall.options.join() === 'bots,plain', s.lobby);
  await vote(a, room, 'plain'); await vote(b, room, 'plain'); await vote(c, room, 'bots');
  s = await look(a, room);
  check('without the computer: two against one', s.room.status === 'in_progress' && level(s.room.settings.plan, 3) && s.session.players.length === 3, [s.room, s.lobby]);
  check('the log knows it without names', await sql(`select data->>'people' = '3' and data->>'figures' = '3' and data->>'round' = '3' from public.game_hall_log where room_id = '${room}' and kind = 'start'`) === 't');
  await clear();
}

console.log('== how votes count');
for (const [name, votes, end] of [
  ['nobody answers: with the computer', [], 'bots'], ['even between begin and wait: begin', ['more', 'more', 'bots', 'plain'], 'bots'],
  ['begin wins together, then plain', ['more', 'plain', 'plain', 'bots'], 'plain'], ['even with and without: with', ['bots', 'bots', 'plain', 'plain'], 'bots'],
  ['more than half wait', ['more', 'more', 'more', 'bots'], 'more'],
]) {
  const list = await people(4);
  const room = await hall(list, 'balloons');
  await due(room); await look(list[0], room);
  for (const [i, v] of votes.entries()) ok(await vote(list[i], room, v));
  if (!votes.length) { await due(room); await Promise.all(list.map((u) => look(u, room))); }
  const s = await look(list[0], room);
  check(name, end === 'more' ? s.lobby.hall?.phase === 'wait' : s.room.status === 'in_progress' && level(s.room.settings.plan, end === 'plain' ? 4 : 8), [s.room.status, s.room.settings, s.lobby]);
  check('one match only', await sql(`select count(*) from public.game_sessions where room_id = '${room}'`) === (end === 'more' ? 0 : 1));
  await clear();
}

console.log('== alone in the hall');
{
  const [a, b, c] = await people(3);
  const room = await hall([a, b], 'giantball');
  await due(room); await look(a, room); ok(await vote(b, room, 'bots'));
  ok(await db.client(b, 'game_leave_room', { room }));
  let s = await look(a, room);
  check('the vote stops, its votes are gone', s.lobby.hall.phase === 'alone' && s.lobby.hall.until === null && s.lobby.hall.voted.length === 0, s.lobby);
  check('one person cannot begin', (await vote(a, room, 'bots')).error === 'too_late' && (await db.client(a, 'game_start', { room })).error === 'not_allowed');
  await db.admin(`update public.game_halls set until = now() - interval '1 hour' where room_id = '${room}';`);
  s = await look(a, room);
  check('not even when the time runs out', s.room.status === 'waiting');
  await db.admin(`update public.game_halls set until = null where room_id = '${room}';`);
  check('somebody comes', (await search(c, 'giantball')).room_id === room);
  s = await all([a, c], room);
  check('two minutes from the beginning, the first question again', s.lobby.hall.phase === 'wait' && s.lobby.hall.round === 1 && seconds(s) >= 118, s.lobby);
  ok(await db.client(a, 'game_leave_room', { room })); ok(await db.client(c, 'game_leave_room', { room }));
  check('everybody left: the hall is closed', await sql(`select status = 'cancelled' from public.game_rooms where id = '${room}'`) === 't');
  check('nobody lost anything by leaving', await sql('select count(*) from public.game_results') === 0);
  await clear();
}

console.log('== a lost line');
{
  const [a, b, c, d] = await people(4);
  const room = await hall([a, b, c], 'copsrobbers');
  await away(room, a, 15);
  let s = await look(b, room);
  check('fifteen seconds: still in', s.participants.length === 3);
  await away(room, a);
  s = await look(b, room);
  check('twenty: out, and somebody present is the first now', s.participants.length === 2 && s.room.host_id !== a && s.lobby.hall.phase === 'wait', s.participants);
  s = await look(a, room);
  check('who comes back sees that they are out', s.me.status === 'left' && s.room.status === 'waiting', s.me);
  await away(room, b); await away(room, c);
  check('a newcomer is not sent into an empty hall', (await search(d, 'copsrobbers')).status === 'waiting' && await sql(`select status = 'cancelled' from public.game_rooms where id = '${room}'`) === 't');
  const old = await hall(await people(2), 'copsrobbers');
  await db.admin(`update public.game_matchmaking_queue set seen_at = now() - interval '21 seconds' where user_id = '${d}';`);
  check('the search ends with who looks at it', (await db.client(d, 'game_queue_status')).value.status !== 'waiting', old);
  await clear();
  const [e, f] = await people(2);
  await search(e, 'copsrobbers');
  await db.admin(`update public.game_matchmaking_queue set queued_at = now() - interval '40 minutes' where user_id = '${e}';`);
  check('and lasts as long as they do', (await db.client(e, 'game_queue_status')).value.status === 'waiting');
  await db.admin(`update public.game_matchmaking_queue set seen_at = now() - interval '21 seconds' where user_id = '${e}';`);
  check('nobody is put together with who has gone', (await search(f, 'copsrobbers')).status === 'waiting');
  await clear();
}

console.log('== two chairs');
for (const game of ['hockey', 'headball']) {
  const [a, b] = await people(2);
  await search(a, game);
  const room = (await search(b, game)).room_id;
  let s = await look(b, room);
  check(`${game}: it waits until both are in the room`, s.room.status === 'waiting', s.room.status);
  s = await look(a, room);
  check(`${game}: then it begins at once, without a question`, s.room.status === 'in_progress' && s.session.players.length === 2, s.lobby);
  await db.admin(`update public.game_sessions set status = 'completed' where room_id = '${room}'; update public.game_rooms set status = 'completed' where id = '${room}';`);
  ok(await db.client(b, 'game_rematch', { room }));
  s = await look(a, room);
  check(`${game}: again: whoever asks waits for the other`, s.room.status === 'waiting' && s.lobby.hall.phase === 'alone' && s.me.is_ready === false, s.lobby);
  ok(await db.client(a, 'game_set_ready', { room, ready: true }));
  s = await all([a, b], room);
  check(`${game}: both said yes`, s.room.status === 'in_progress', s.lobby);
  await clear();
}

{
  const [a, b] = await people(2);
  for (const u of [a, b]) await db.client(u, 'game_chips_me', { game: 'headball' });
  await db.admin(`insert into public.chip_wallets (user_id, game_id, balance) values ('${a}','headball',5000), ('${b}','headball',5000) on conflict (user_id, game_id) do update set balance = 5000;`);
  const stake = Number(await sql("select min(x) from (values (50),(100)) v(x)"));
  const table = async (u) => ok(await db.client(u, 'game_queue_join_table', { game: 'headball', stake }));
  await table(a);
  const room = (await table(b)).room_id;
  let s = await all([a, b], room);
  check('a chip table: begins the same way', s.room.status === 'in_progress' && s.room.stake === stake, [s.room.status, stake]);
  await db.admin(`update public.game_sessions set status = 'cancelled' where room_id = '${room}'; update public.game_rooms set status = 'completed' where id = '${room}'; update public.chip_wallets set balance = 0 where user_id = '${b}' and game_id = 'headball';`);
  ok(await db.client(a, 'game_rematch', { room })); ok(await db.client(b, 'game_set_ready', { room, ready: true }));
  s = await all([a, b], room);
  check('who can no longer pay does not begin again, and nobody sees an error', s.room.status === 'waiting' && s.participants.find((p) => p.user_id === b).is_ready === false && s.lobby.hall.phase === 'alone', s.participants);
  await clear();
}

console.log('== the two that need a crowd');
{
  const list = await people(8);
  const room = await hall(list.slice(0, 4), 'starship');
  let s = await look(list[0], room);
  check('three minutes in Gemideki Hain', seconds(s) > 170 && seconds(s) <= 180, s.lobby);
  await due(room); s = await look(list[0], room);
  check('four people: only with the computer, or wait', s.lobby.hall.options.join() === 'bots,more', s.lobby);
  check('without is refused', (await vote(list[0], room, 'plain')).error === 'invalid_action');
  await search(list[4], 'starship'); s = await look(list[4], room);
  check('the fifth makes it possible, during the vote', s.lobby.hall.phase === 'vote' && s.lobby.hall.options.join() === 'bots,plain,more', s.lobby);
  ok(await vote(list[4], room, 'plain')); ok(await vote(list[3], room, 'plain'));
  ok(await db.client(list[0], 'game_leave_room', { room }));
  s = await look(list[1], room);
  check('one goes: no longer, and the answers for it count as "begin"', s.lobby.hall.options.join() === 'bots,more');
  await vote(list[1], room, 'more'); await vote(list[2], room, 'bots');
  s = await look(list[1], room);
  check('seven figures with the computer', s.room.status === 'in_progress' && s.room.settings.company === 7, s.room);
  await clear();
  const r2 = await hall(list.slice(0, 5), 'starship');
  await due(r2); await look(list[0], r2); for (const u of list.slice(0, 5)) await vote(u, r2, 'plain');
  s = await look(list[0], r2);
  check('five without it: five figures', s.room.settings.company === 5, s.room);
  await clear();
  const r3 = await hall(list.slice(0, 2), 'korebe');
  await db.admin(`update public.game_halls set round = 3 where room_id = '${r3}';`);
  await due(r3); s = await look(list[0], r3);
  check('Körebe with two, the third time: nothing to ask, five figures', s.room.status === 'in_progress' && s.room.settings.company === 5, [s.room, s.lobby]);
  await clear();
  const r4 = await hall(list, 'dragon');
  s = await look(list[0], r4);
  check('eight in the dragon\'s hall: it begins at once', s.room.status === 'in_progress' && s.session.players.length === 8 && await sql(`select count(*) from public.game_hall_log where room_id = '${r4}' and kind = 'vote'`) === 0, s.lobby);
  await db.admin(`update public.game_sessions set status = 'completed' where room_id = '${r4}'; update public.game_rooms set status = 'completed' where id = '${r4}';`);
  ok(await db.client(list[3], 'game_rematch', { room: r4 }));
  s = await look(list[3], r4);
  check('anybody may open it again; the settings are the first ones', s.room.status === 'waiting' && s.room.settings.company === 8 && s.participants.filter((p) => p.is_ready).length === 1, s.room);
  ok(await db.client(list[5], 'game_rematch', { room: r4 }));
  s = await all(list, r4);
  check('the second yes starts the time', s.lobby.hall.phase === 'wait' && s.participants.filter((p) => p.is_ready).length === 2, s.lobby);
  await due(r4); await look(list[3], r4); await vote(list[3], r4, 'plain'); await vote(list[5], r4, 'plain');
  s = await look(list[3], r4);
  check('who said nothing is not taken along', s.session.players.length === 2 && s.room.settings.company === 2 && (await look(list[0], r4)).me.status === 'left', s.session.players.length);
  await clear();
}

console.log('== a room of friends');
{
  const [a, b, c, d, e] = await people(5);
  const make = async (game, list, settings = {}) => {
    const room = ok(await db.client(a, 'game_create_room', { game, room_name: 'Bizim', room_visibility: 'private', room_settings: settings }));
    const code = (await look(a, room)).room.code;
    for (const u of list) { ok(await db.client(u, 'game_join_by_code', { room_code: code })); ok(await db.client(u, 'game_set_ready', { room, ready: true })); }
    return room;
  };
  let room = await make('hideseek', [b, c]);
  let s = await look(a, room);
  check('no time runs', s.lobby.hall === undefined, s.lobby);
  check('only the owner starts', (await db.client(b, 'game_start', { room })).error === 'not_allowed');
  ok(await db.client(a, 'game_start', { room }));
  s = await look(b, room);
  check('places are empty: with or without, no more time', s.lobby.hall?.kind === 'own' && s.lobby.hall.options.join() === 'bots,plain' && s.lobby.hall.figures === 8, s.lobby);
  const until = s.lobby.hall.until;
  ok(await db.client(a, 'game_start', { room }));
  check('pressing again changes nothing', (await look(a, room)).lobby.hall.until === until);
  await vote(a, room, 'plain'); await vote(b, room, 'plain'); await vote(c, room, 'bots');
  s = await look(a, room);
  check('it begins as they chose', s.room.status === 'in_progress' && s.room.settings.plan === '010', s.room);
  await db.admin(`update public.game_sessions set status = 'completed' where room_id = '${room}'; update public.game_rooms set status = 'completed' where id = '${room}';`);
  check('again is still the owner\'s', (await db.client(b, 'game_rematch', { room })).error === 'not_allowed');
  ok(await db.client(a, 'game_rematch', { room }));
  s = await look(a, room);
  check('and the settings are the owner\'s again', s.room.settings.plan === undefined && s.lobby.hall === undefined, s.room);
  for (const u of [b, c]) ok(await db.client(u, 'game_set_ready', { room, ready: true }));
  ok(await db.client(a, 'game_start', { room }));
  ok(await db.client(d, 'game_join_by_code', { room_code: s.room.code }));
  check('somebody new comes during the vote: the owner starts again', (await look(a, room)).lobby.hall === undefined);
  ok(await db.client(d, 'game_set_ready', { room, ready: true }));
  ok(await db.client(a, 'game_start', { room }));
  ok(await db.client(a, 'game_update_room', { room, room_settings: {} }));
  check('so do other rules', (await look(a, room)).lobby.hall === undefined);
  await clear();
  room = await make('dodgeball', [b, c], { sides: 'together' });
  ok(await db.client(a, 'game_start', { room }));
  s = await look(a, room);
  check('people against the computer: nothing to ask', s.room.status === 'in_progress' && s.room.settings.plan === undefined, s.lobby);
  await clear();
  room = await make('dodgeball', [b, c, d], { size: 2 });
  ok(await db.client(a, 'game_start', { room }));
  check('no empty place: nothing to ask', (await look(a, room)).room.status === 'in_progress');
  await clear();
  room = await make('starship', [b, c, d], {});
  ok(await db.client(a, 'game_start', { room }));
  s = await look(a, room);
  check('four on the ship: only with the computer, so it begins', s.room.status === 'in_progress' && s.room.settings.company === 7, s.lobby);
  await clear();
  room = await make('starship', [b, c, d, e], { company: 8 });
  ok(await db.client(a, 'game_start', { room }));
  check('five: asked', (await look(a, room)).lobby.hall.figures === 8);
  await due(room); s = await look(b, room);
  check('nobody answers: with the computer, as many as the owner set', s.room.status === 'in_progress' && s.room.settings.company === 8, s.room);
  await clear();
}

console.log('== everybody at once');
{
  const list = await people(8);
  await Promise.all(list.map((u) => search(u, 'balloons')));
  const rooms = new Set((await Promise.all(list.map((u) => db.client(u, 'game_queue_status')))).map((r) => r.value.room_id));
  check('eight searches at the same moment: one hall', rooms.size === 1 && !rooms.has(null), [...rooms]);
  const [room] = rooms;
  await Promise.all(list.flatMap((u) => [db.client(u, 'game_state', { room }), db.client(u, 'game_state', { room })]));
  const s = await look(list[0], room);
  check('one match with all eight', s.room.status === 'in_progress' && s.session.players.length === 8 && await sql(`select count(*) from public.game_sessions where room_id = '${room}'`) === 1, s.room);
  await clear();
}

console.log('== what nobody may do');
{
  const [a] = await people(1);
  for (const fn of ['_hall_tick', '_hall_start', '_hall_people', '_hall_json']) check(`${fn} is closed`, await sql(`select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.proname = '${fn}'`) === 'f');
  for (const t of ['game_halls', 'game_hall_votes', 'game_hall_log', 'game_hall_conf']) check(`${t}: rows are on, nothing granted`, await sql(`select relrowsecurity and not has_table_privilege('authenticated', oid, 'select') from pg_class where oid = 'public.${t}'::regclass`) === 't');
  check('a room that is not there', (await vote(a, '00000000-0000-0000-0000-000000000001', 'bots')).error === 'not_allowed');
}
const back = [file(`rollback/${NAME}.down.sql`), file(`migrations/${NAME}.sql`)];
check('back and forth', back.join('') === '', back);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
