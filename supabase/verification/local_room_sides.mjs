// 20270331000000_room_sides.sql against a LOCAL throwaway Postgres 16 with every migration applied: who comes in gets a side, one changes it, the owner
// changes two people over, the match begins with the sides everybody saw, and what nobody may do. Every person is their own login.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> sides && node supabase/verification/local_room_sides.mjs sides
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createDefaultCreatorConfig } from '../../src/features/avatar/creator3d/engine/config.ts';
import { toStoredDocument } from '../../src/features/avatar/creator3d/services/creatorService.ts';
import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'sides';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270331000000_room_sides';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const again = file(`migrations/${NAME}.sql`);
check('applies a second time', again === '', again);

const db = await liveDb(DB, 18766);
await db.admin('update public.chat_limits set max_count = 100000 where action <> \'game_active_rooms\';');
const sql = async (q) => { const out = await db.admin(`${q};`); try { return JSON.parse(out); } catch { return out; } };
const people = (n) => Promise.all(Array.from({ length: n }, (_, i) => db.person(`P${i}`)));
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const look = async (u, room) => ok(await db.client(u, 'game_state', { room }));
const side = (u, room, n, target) => db.client(u, 'game_room_side', { room, side: n, ...(target ? { target } : {}) });
/** A room of the first person with everybody in it, in the order of the list. */
const open = async (list, game, max = 8, settings = {}) => {
  const room = await sql(`insert into public.game_rooms (game_id, name, host_id, visibility, status, min_players, max_players, settings, code) values ('${game}', 'Oda', '${list[0]}', 'public', 'waiting', 2, ${max}, public._game_settings('${game}', '${JSON.stringify(settings)}'), public._game_code()) returning to_jsonb(id)`);
  await db.admin(`insert into public.game_room_participants (room_id, user_id, role, is_ready, status) values ('${room}', '${list[0]}', 'player', true, 'joined');`);
  for (const u of list.slice(1)) ok(await db.client(u, 'game_join_room', { room }));
  return room;
};
const ready = async (list, room) => { for (const u of list.slice(1)) ok(await db.client(u, 'game_set_ready', { room, ready: true })); };
const clear = () => db.admin("update public.game_rooms set status = 'cancelled' where status in ('waiting','in_progress','completed'); update public.game_sessions set status = 'cancelled' where status = 'in_progress'; update public.game_matchmaking_queue set status = 'cancelled' where status = 'waiting';");
const teams = (s, list) => list.map((u) => s.lobby.sides.teams[u]).join('');
/** Which side each of them plays for, by the plan the match was started with. */
const played = (s, list) => list.map((u) => s.room.settings.plan[s.session.players.findIndex((p) => p.id === u)]).join('');
const vote = async (list, room, choice) => { for (const u of list) ok(await db.client(u, 'game_hall_vote', { room, choice })); };

console.log('== coming in and changing');
{
  const p = await people(5);
  const [a, b, c, d, x] = p;
  const room = await open([a, b, c, d], 'dodgeball');
  let s = await look(a, room);
  check('one here, one there', teams(s, [a, b, c, d]) === '0101' && s.lobby.sides.choose === true && s.lobby.sides.places.join() === '4,4', s.lobby);
  ok(await side(b, room, 0));
  s = await look(c, room);
  check('b goes over to the others, everybody sees it', teams(s, [a, b, c, d]) === '0001', s.lobby);
  check('the same side again is no error', !(await side(b, room, 0)).error);
  check('b may not send c away', (await side(b, room, 1, c)).error === 'not_allowed');
  check('a stranger may nothing', (await side(x, room, 1)).error === 'not_allowed' && (await side(x, room, 1, a)).error === 'not_allowed');
  check('there is no third side', (await side(b, room, 2)).error === 'invalid_action');
  ok(await side(a, room, 1, c));
  s = await look(a, room);
  check('the owner sends c over', teams(s, [a, b, c, d]) === '0011', s.lobby);
  await ready([a, b, c, d], room);
  ok(await side(d, room, 0));
  s = await look(a, room);
  check('changing keeps "ready"', s.participants.every((q) => q.is_ready) && teams(s, [a, b, c, d]) === '0010', s.participants);
  ok(await db.client(x, 'game_join_room', { room }));
  check('who comes now goes where fewer are', teams(await look(a, room), [x]) === '1');
  ok(await db.client(x, 'game_leave_room', { room }));
  ok(await db.client(a, 'game_start', { room }));
  check('the question comes, the sides stay', teams(await look(a, room), [a, b, c, d]) === '0010');
  await vote([a, b, c, d], room, 'bots');
  s = await look(a, room);
  check('with the computer: eight, four here and four there, everybody where they stood', s.room.status === 'in_progress' && s.room.settings.plan.length === 8 && [...s.room.settings.plan].filter((q) => q === '1').length === 4 && played(s, [a, b, c, d]) === '0010', s.room.settings);
  check('the match itself got the same plan', await sql(`select to_jsonb(state->'settings'->>'plan' = '${s.room.settings.plan}') from public.game_sessions where room_id = '${room}'`) === true);
  check('nobody changes during the match', (await side(a, room, 1)).error === 'not_allowed');
  await clear();
}
console.log('== full sides');
{
  const p = await people(4);
  const [a, b, c, d] = p;
  const room = await open(p, 'giantball', 4);
  check('two places on each side', (await look(a, room)).lobby.sides.places.join() === '2,2');
  check('a full side is full', (await side(b, room, 0)).error === 'room_full');
  ok(await side(a, room, 1));
  const s = await look(a, room);
  check('the owner changes places with the one who came last', teams(s, p) === '1100', s.lobby);
  ok(await side(a, room, 0, b));
  check('and changes two others over, staying where they are', teams(await look(a, room), p) === '1001', (await look(a, room)).lobby);
  ok(await db.client(d, 'game_leave_room', { room }));
  ok(await side(c, room, 1));
  ok(await db.client(d, 'game_join_room', { room }));
  check('whoever comes back finds their side full and goes to the other', teams(await look(a, room), p) === '1010', (await look(a, room)).lobby);
  await clear();
}
console.log('== nobody is left without a rival');
{
  const p = await people(3);
  let room = await open(p, 'dodgeball');
  ok(await side(p[1], room, 0));
  await ready(p, room);
  ok(await db.client(p[0], 'game_start', { room }));
  await vote(p, room, 'plain');
  let s = await look(p[0], room);
  check('all on one side and no computer: the last one goes over', s.room.settings.plan.length === 3 && played(s, p) === '001', s.room);
  await clear();
  const q = await people(4);
  room = await open(q, 'forbidden');
  ok(await side(q[1], room, 0));
  s = await look(q[0], room);
  check('the word game shows its sides too', teams(s, q) === '0001', s.lobby);
  await ready(q, room);
  ok(await db.client(q[0], 'game_start', { room }));
  s = await sql(`select jsonb_build_object('plan', settings->>'plan') from public.game_rooms where id = '${room}'`);
  check('one explains, one guesses: two on each side', s.plan === '0011', s);
  await clear();
}
console.log('== three against one is what they chose');
{
  const p = await people(4);
  const room = await open(p, 'balloons');
  ok(await side(p[1], room, 0));
  await ready(p, room);
  ok(await db.client(p[0], 'game_start', { room }));
  await vote(p, room, 'plain');
  const s = await look(p[0], room);
  check('it is played like that', played(s, p) === '0001' && s.room.settings.plan.length === 4, s.room.settings);
  await clear();
}
console.log('== rooms without sides');
{
  const p = await people(3);
  let room = await open(p, 'dodgeball', 8, { sides: 'together' });
  check('together against the computer: nothing to choose', (await look(p[0], room)).lobby.sides === undefined);
  await ready(p, room);
  ok(await db.client(p[0], 'game_start', { room }));
  check('and no plan', (await look(p[0], room)).room.settings.plan === undefined);
  await clear();
  room = await open(p, 'korebe', 5);
  check('a game without teams has none', (await look(p[0], room)).lobby.sides === undefined && (await side(p[0], room, 1)).error === 'not_allowed');
  await clear();
}
console.log('== the faces of the room');
{
  const p = await people(4);
  const room = await open(p.slice(0, 3), 'chess', 3);
  const stored = toStoredDocument({ ...createDefaultCreatorConfig('male'), top: 'male_top_utility_jacket', hair: 'male_hair_brown_short' }, 'P');
  for (const u of p) await db.admin(`insert into public.avatars (user_id, character_type, body_model_id, creator_config) values ('${u}', 'male', 'male_base', '${JSON.stringify(stored)}') on conflict (user_id) do update set creator_config = excluded.creator_config;`);
  const faces = ok(await db.client(p[0], 'game_room_faces', { room }));
  check('strangers in one room see each other', p.slice(0, 3).every((u) => faces[u]?.sex === 'male' && faces[u].top === stored.top) && !faces[p[3]], faces);
  check('only what the picture is drawn from', Object.keys(faces[p[1]]).every((k) => ['sex', 'faceId', 'skinTone', 'top', 'bottom', 'hair', 'hairColor', 'beard', 'mustache', 'beardColor', 'glasses', 'frameColor', 'lensColor'].includes(k)) && stored.schemaVersion !== undefined, faces[p[1]]);
  check('nobody from outside sees them', Object.keys(ok(await db.client(p[3], 'game_room_faces', { room }))).length === 0);
  await db.admin(`insert into public.user_blocks (blocker_id, blocked_id) values ('${p[1]}', '${p[0]}');`);
  check('whoever blocked me stays without a face', ok(await db.client(p[0], 'game_room_faces', { room }))[p[1]] === undefined);
  await clear();
}
console.log('== a quick match');
{
  const p = await people(3);
  let room;
  for (const u of p) { room = ok(await db.client(u, 'game_queue_join', { game: 'dodgeball' })).room_id ?? room; if (room) for (const o of p.slice(0, p.indexOf(u) + 1)) await look(o, room); }
  const s = await look(p[0], room);
  check('the sides are shown, nobody chooses', s.lobby.sides.choose === false && Object.keys(s.lobby.sides.teams).length === 3 && (await side(p[0], room, 1)).error === 'not_allowed', s.lobby);
  await db.admin(`update public.game_room_participants set team = 0 where room_id = '${room}';`);
  await db.admin(`select public._hall_start('${room}', false);`);
  const plan = (await look(p[0], room)).room.settings.plan;
  check('and are level at the start', plan.length === 3 && [1, 2].includes([...plan].filter((x) => x === '1').length), plan);
  await clear();
}
console.log('== what nobody may do');
for (const fn of ['_room_side', '_room_side_in', '_room_sides_json', '_game_sides_plan', '_game_lobby_of']) check(`${fn} is closed`, await sql(`select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.proname = '${fn}'`) === 'f');
check('game_room_side is closed to guests', await sql("select has_function_privilege('anon', 'public.game_room_side(uuid,int,uuid)', 'execute')") === 'f');
const back = [file(`rollback/${NAME}.down.sql`), file(`migrations/${NAME}.sql`)];
check('back and forth', back.join('') === '', back);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
