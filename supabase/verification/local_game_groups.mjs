// 20270221000000_game_groups.sql against a LOCAL throwaway Postgres 16 with every earlier migration applied: groups, their choices, the search in its
// stages, the sides of a match, closed places, and what nobody may do. Every person is their own login. Time is moved in the rows, not waited for.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> crews && node supabase/verification/local_game_groups.mjs crews
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'crews';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270221000000_game_groups';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const up = [file(`migrations/${NAME}.sql`), file(`migrations/${NAME}.sql`)];
check('applies twice', up.join('') === '', up);

const db = await liveDb(DB, 18764);
await db.admin("update public.chat_limits set max_count = 100000 where action in ('game_crew','game_crew_act','game_invite','game_queue');");
const as = async (u, fn, args = {}) => { const r = await db.client(u, `game_crew_${fn}`, args); return r.error ? { error: r.error } : r.value; };
const people = (n, name = 'P') => Promise.all(Array.from({ length: n }, () => db.person(name)));
const friends = async (a, b) => db.admin(`insert into public.friendships(requester_id, addressee_id, status) values('${a}','${b}','accepted');`);
const sql = async (q) => { const out = await db.admin(q.trimEnd().endsWith(';') ? q : `${q};`); try { return JSON.parse(out); } catch { return out; } };
/** A group of these people for a game, everybody ready. */
const crew = async (list, game, opts = {}) => {
  const made = await as(list[0], 'create');
  for (const u of list.slice(1)) await as(u, 'join', { crew_code: made.crew.code });
  await as(list[0], 'set', { game, fill: opts.fill ?? true, bots: opts.bots ?? true });
  for (const u of list.slice(1)) await as(u, 'say', { ready: true });
  return made.crew.id;
};
const older = (id, seconds) => db.admin(`update public.game_crews set search_at = now() - interval '${seconds} seconds', ask_at = ask_at - interval '${seconds} seconds' where id = '${id}';`);
const queue = async (u, game) => (await db.client(u, 'game_queue_join', { game })).value;
const room = async (id) => sql(`select jsonb_build_object('status', r.status, 'visibility', r.visibility, 'max', r.max_players, 'settings', r.settings, 'sides', r.sides, 'players', s.players, 'state', s.state, 'phase', s.phase,
  'teams', (select jsonb_object_agg(p.user_id, p.team) from public.game_room_participants p where p.room_id = r.id)) from public.game_rooms r left join public.game_sessions s on s.room_id = r.id and s.status = 'in_progress' where r.id = '${id}';`);
/** The people of the two sides, by the plan the match was started with. */
const sidesOf = (r) => [0, 1].map((n) => r.players.filter((_, i) => r.settings.plan[i] === String(n)).toSorted());
const same = (a, b) => JSON.stringify([...a].toSorted()) === JSON.stringify([...b].toSorted());
const clear = () => db.admin("update public.game_rooms set status = 'completed' where status in ('waiting','in_progress'); update public.game_sessions set status = 'cancelled' where status = 'in_progress'; delete from public.game_crews; update public.game_matchmaking_queue set status = 'cancelled' where status = 'waiting';");

console.log('== a group and its people');
{
  const [a, b, c, d, e, x] = await people(6);
  await friends(a, b);
  let s = await as(a, 'state');
  check('nobody begins with a group', s.crew === null && s.invites.length === 0, s);
  s = await as(a, 'create');
  check('a new group: I lead, both options on', s.crew.leader_id === a && s.crew.fill_seats && s.crew.allow_bots && s.crew.members.length === 1 && /^[A-Z2-9]{6}$/.test(s.crew.code), s);
  check('making one again gives the same', (await as(a, 'create')).crew.id === s.crew.id);
  check('a stranger cannot be invited', (await as(a, 'invite', { target: x })).error === 'not_friends');
  await as(a, 'invite', { target: b });
  let sb = await as(b, 'state');
  check('a friend sees the invitation', sb.crew === null && sb.invites.length === 1 && sb.invites[0].sender.id === a && sb.invites[0].people === 1, sb);
  check('and a notification', await sql(`select count(*) from public.notification_events where user_id = '${b}' and type = 'crew_invite'`) === 1);
  check('nobody else can answer it', (await as(x, 'respond', { invite: sb.invites[0].id, accept: true })).error === 'invitation_expired');
  sb = await as(b, 'respond', { invite: sb.invites[0].id, accept: true });
  check('accepted: two people', sb.crew.members.length === 2 && sb.invites.length === 0, sb);
  for (const u of [c, d]) await as(u, 'join', { crew_code: s.crew.code.toLowerCase() });
  check('the fifth finds it full', (await as(e, 'join', { crew_code: s.crew.code })).error === 'crew_full');
  check('a wrong code', (await as(e, 'join', { crew_code: 'ZZZZZZ' })).error === 'not_found');
  check('only the leader chooses', (await as(b, 'set', { game: 'dodgeball' })).error === 'crew_leader' && (await as(b, 'remove', { target: c })).error === 'crew_leader' && (await as(b, 'go')).error === 'crew_leader');
  check('no game yet', (await as(a, 'go')).error === 'crew_no_game');
  s = await as(b, 'say', { wish: 'okey' });
  check('others may suggest one', s.crew.members.find((m) => m.user_id === b).wish === 'okey', s);
  check('a made-up game is refused', (await as(a, 'set', { game: 'nightfall' })).error === 'unknown_game' && (await as(b, 'say', { wish: 'x' })).error === 'unknown_game');
  s = await as(a, 'set', { game: 'dodgeball' });
  check('not before all are ready', s.crew.game_id === 'dodgeball' && (await as(a, 'go')).error === 'players_not_ready');
  for (const u of [b, c, d]) s = await as(u, 'say', { ready: true });
  check('all ready', s.crew.members.filter((m) => m.ready).length === 3);
  s = await as(a, 'set', { game: 'giantball' });
  check('another game: ready again', s.crew.members.every((m) => !m.ready));
  s = await as(a, 'remove', { target: d });
  check('the leader takes somebody out', s.crew.members.length === 3 && (await as(d, 'state')).crew === null);
  await as(a, 'leave');
  sb = await as(b, 'state');
  check('the leader goes, the next one leads', sb.crew.leader_id === b && sb.crew.members.length === 2, sb);
  await db.admin(`update public.game_crew_members set last_seen_at = now() - interval '4 minutes' where user_id = '${b}';`);
  check('a leader who is gone hands over', (await as(c, 'state')).crew.leader_id === c);
  await as(c, 'remove');
  check('closed for all', (await as(b, 'state')).crew === null && await sql('select count(*) from public.game_crews') === 0);
  await db.admin(`insert into public.user_blocks(blocker_id, blocked_id) values('${a}','${x}');`);
  const code = (await as(a, 'create')).crew.code;
  check('blocked people do not meet in a group', (await as(x, 'join', { crew_code: code })).error === 'not_found');
}
await clear();

console.log('== four against four');
{
  const [one, two] = [await people(4), await people(4)];
  const [x, y] = [await crew(one, 'copsrobbers'), await crew(two, 'copsrobbers')];
  let s = await as(one[0], 'go');
  check('searching', s.crew.status === 'searching' && s.crew.ask === false && s.crew.room === null, s);
  await as(two[0], 'go');
  // everybody asks at the same moment
  const all = await Promise.all([...one, ...two].map((u) => as(u, 'state')));
  const after = await Promise.all([...one, ...two].map((u) => as(u, 'state')));
  const ids = new Set(after.map((v) => v.crew.room?.id));
  check('one match for both, whoever asked first', ids.size === 1 && !ids.has(undefined) && all.every((v) => !v.error), { all: all.map((v) => v.error), ids: [...ids] });
  const r = await room([...ids][0]);
  const sides = sidesOf(r);
  check('each group is one side', (same(sides[0], one) && same(sides[1], two)) || (same(sides[0], two) && same(sides[1], one)), { r, one, two });
  check('it plays already, private, eight seats', r.status === 'in_progress' && r.visibility === 'private' && r.settings.plan.length === 8 && r.max === 8 && r.state.settings.plan === r.settings.plan, r);
  check('the groups are still there, for the next match', (await sql(`select count(*) from public.game_crews where id in ('${x}','${y}') and status = 'open'`)) === 2 && after.every((v) => v.crew.members.length === 4 && v.crew.members.every((m) => !m.ready)));
  check('a stranger cannot come in', (await db.client(await db.person(), 'game_join_room', { room: [...ids][0] })).error !== undefined);
}
await clear();

console.log('== a closed place: three against four');
{
  const [one, two] = [await people(3), await people(4)];
  await crew(one, 'dodgeball', { fill: false });
  await crew(two, 'dodgeball');
  const lone = await db.person();
  await as(one[0], 'go');
  await queue(lone, 'dodgeball');
  await as(two[0], 'go');
  const s = await as(one[1], 'state');
  const r = await room(s.crew.room.id);
  const sides = sidesOf(r).toSorted((a, b) => a.length - b.length);
  check('seven seats, no computer and no stranger', r.settings.plan.length === 7 && r.players.length === 7 && r.max === 7 && same(sides[0], one) && same(sides[1], two), r);
  check('who waits alone was not taken', (await sql(`select status from public.game_matchmaking_queue where user_id = '${lone}'`)) === 'waiting');
}
await clear();

console.log('== the missing place is filled');
{
  const [one, two] = [await people(3), await people(4)];
  const x = await crew(one, 'giantball');
  await crew(two, 'giantball');
  await as(one[0], 'go'); await as(two[0], 'go');
  let s = await as(one[0], 'state');
  check('it waits a moment for a person', s.crew.status === 'searching', s);
  const lone = await db.person();
  const q = await queue(lone, 'giantball');
  const r = await room(q.room_id);
  const sides = sidesOf(r).toSorted((a, b) => Number(b.includes(one[0])) - Number(a.includes(one[0])));
  check('somebody who came alone plays with the three', q.status === 'matched' && same(sides[0], [...one, lone]) && same(sides[1], two) && r.settings.plan.length === 8, r);
  await clear();
  const again = [await crew(one, 'giantball'), await crew(two, 'giantball')];
  await as(one[0], 'go'); await as(two[0], 'go');
  await older(again[0], 16); await older(again[1], 16);
  s = await as(one[0], 'state');
  const r2 = await room(s.crew.room.id);
  check('nobody came: the computer sits there, on the side of the three', r2.players.length === 7 && r2.settings.plan.length === 8 && same(sidesOf(r2).find((v) => v.includes(one[0])), one) && r2.settings.plan[7] === r2.settings.plan[r2.players.indexOf(one[0])], r2);
  void x;
}
await clear();

console.log('== no rival group');
{
  const one = await people(4);
  const x = await crew(one, 'hideseek');
  await as(one[0], 'go');
  const alone = await people(3);
  for (const u of alone) await queue(u, 'hideseek');
  check('for twenty seconds only groups', (await as(one[0], 'state')).crew.status === 'searching');
  check('and people alone wait with it', await sql(`select count(*) from public.game_matchmaking_queue where status = 'waiting' and game_id = 'hideseek'`) === 3);
  await older(x, 21);
  let s = await as(one[1], 'state');
  const r = await room(s.crew.room.id);
  check('then people who came alone are the rival side, the computer fills it', same(sidesOf(r).find((v) => v.includes(one[0])), one) && same(sidesOf(r).find((v) => !v.includes(one[0])), alone) && r.settings.plan.length === 8, r);
  await clear();

  const y = await crew(one, 'hideseek');
  await as(one[0], 'go');
  check('the computer only after the question', (await as(one[0], 'answer', { computer: true })).error === 'not_allowed');
  await older(y, 46);
  s = await as(one[0], 'state');
  check('after 45 seconds the group is asked, and nothing starts by itself', s.crew.ask === true && s.crew.status === 'searching', s);
  check('only the leader answers', (await as(one[1], 'answer', { computer: true })).error === 'crew_leader');
  s = await as(one[0], 'answer', { computer: false });
  check('no: it goes on searching and asks later', s.crew.ask === false && s.crew.status === 'searching', s);
  await older(y, 46);
  s = await as(one[0], 'answer', { computer: true });
  const r2 = await room(s.crew.room.id);
  check('yes: four against four computers', r2.players.length === 4 && r2.settings.plan.length === 8 && sidesOf(r2).some((v) => same(v, one)), r2);
  await clear();

  const three = one.slice(0, 3);
  const z = await crew(three, 'copsrobbers', { fill: false });
  await as(one[0], 'go'); await older(z, 46);
  s = await as(one[0], 'answer', { computer: true });
  const r3 = await room(s.crew.room.id);
  check('three with a closed place against the computer: seven seats', r3.settings.plan.length === 7 && [...r3.settings.plan].filter((c) => c === r3.settings.plan[0]).length === 3, r3);
  await clear();

  const w = await crew(one, 'hideseek', { bots: false });
  await as(one[0], 'go'); await older(w, 46);
  s = await as(one[0], 'state');
  check('without the option nobody is asked and the server refuses', s.crew.ask === false && (await as(one[0], 'answer', { computer: true })).error === 'not_allowed', s);
  for (const u of alone.slice(0, 2)) await queue(u, 'hideseek');
  await db.admin(`update public.game_crews set search_at = now() - interval '30 seconds' where id = '${w}';`);
  check('two people alone are no whole side then', (await as(one[0], 'state')).crew.status === 'searching');
  s = await as(one[1], 'stop');
  check('anybody may stop the search', s.crew.status === 'open', s);
  await as(one[0], 'go');
  await as(one[3], 'leave');
  check('somebody leaves: the search ends', (await as(one[0], 'state')).crew.status === 'open');
}
await clear();

console.log('== Yasak Kelime has no computer players');
{
  const [one, two] = [await people(3), await people(2)];
  await crew(one, 'forbidden'); const y = await crew(two, 'forbidden');
  await as(one[0], 'go'); await as(two[0], 'go');
  await db.admin("update public.game_crews set search_at = now() - interval '50 seconds', ask_at = now() - interval '5 seconds' where status = 'searching';");
  const s = await as(two[0], 'state');
  const r = await room(s.crew.room.id);
  check('two groups play as they are', r.settings.plan.length === 5 && r.players.length === 5 && sidesOf(r).some((v) => same(v, one)) && sidesOf(r).some((v) => same(v, two)) && r.phase === 'setup', r);
  await clear();
  const z = await crew(two, 'forbidden');
  await as(two[0], 'go'); await older(z, 50);
  check('nobody is asked about the computer', (await as(two[0], 'state')).crew.ask === false);
  await as(two[0], 'answer', { computer: true });
  check('and it does not start against it', (await as(two[0], 'state')).crew.status === 'searching');
  void y;
}
await clear();

console.log('== blocked people never meet');
{
  const [one, two] = [await people(2), await people(2)];
  await db.admin(`insert into public.user_blocks(blocker_id, blocked_id) values('${one[1]}','${two[1]}');`);
  const [x, y] = [await crew(one, 'dodgeball', { fill: false }), await crew(two, 'dodgeball', { fill: false })];
  await as(one[0], 'go'); await as(two[0], 'go');
  check('two groups with a block between them', (await as(two[0], 'state')).crew.status === 'searching');
  await queue(two[1], 'dodgeball');
  await older(x, 25); await older(y, 25);
  check('nor through the queue', (await as(one[0], 'state')).crew.status === 'searching');
}
await clear();

console.log('== games without sides');
{
  const four = await people(4);
  await crew(four, 'okey');
  let s = await as(four[0], 'go');
  const r = await sql(`select jsonb_build_object('status', status, 'visibility', visibility, 'host', host_id, 'max', max_players, 'n', (select count(*) from public.game_room_participants where room_id = game_rooms.id and status = 'joined' and is_ready)) from public.game_rooms where id = '${s.crew.room.id}'`);
  check('everybody sits in one private room, the leader is its host', r.status === 'waiting' && r.visibility === 'private' && r.host === four[0] && r.n === 4, r);
  const seen = await Promise.all(four.map((u) => as(u, 'state')));
  check('and every phone is told', seen.every((v) => v.crew.room?.id === s.crew.room.id));
  check('the leader can start it at once', (await db.client(four[0], 'game_start', { room: s.crew.room.id })).error === undefined);
  await clear();
  await crew(four, 'chess');
  check('a game for two is too small for four', (await as(four[0], 'go')).error === 'crew_big');
  await clear();
  const two = four.slice(0, 2);
  await crew(two, 'vampire');
  check('a game for many needs more', (await as(two[0], 'go')).error === 'crew_small');
  await as(two[0], 'set', { game: 'racing' });
  await as(two[1], 'say', { ready: true });
  s = await as(two[0], 'go');
  check('a race counts down by itself', await sql(`select auto_start_at is not null from public.game_rooms where id = '${s.crew.room.id}'`) === 't');
  await clear();
  await as(two[0], 'create');
  await as(two[0], 'set', { game: 'dodgeball' });
  check('alone is no group', (await as(two[0], 'go')).error === 'crew_small');
}
await clear();

console.log('== play again');
{
  const [one, two] = [await people(4), await people(3)];
  await crew(one, 'dodgeball'); await crew(two, 'dodgeball', { fill: false });
  await as(one[0], 'go'); await as(two[0], 'go');
  const id = (await as(one[0], 'state')).crew.room.id;
  await db.admin(`update public.game_sessions set status = 'completed' where room_id = '${id}'; update public.game_rooms set status = 'completed' where id = '${id}';`);
  const host = await sql(`select host_id from public.game_rooms where id = '${id}'`);
  const his = one.includes(host) ? one : two;
  await db.client(host, 'game_rematch', { room: id });
  await db.client(his[1], 'game_leave_room', { room: id });
  // new settings of the host may not wash the sides away
  await db.client(host, 'game_update_room', { room: id, room_settings: { wins: 1, plan: '1111' } });
  for (const u of [...one, ...two]) if (u !== his[1]) await db.client(u, 'game_set_ready', { room: id, ready: true });
  const start = await db.client(host, 'game_start', { room: id });
  const r = await room(id);
  const sides = sidesOf(r);
  check('the sides stay, one place of whoever left is played by the computer', !start.error && r.settings.wins === 1 && same(sides.find((v) => v.includes(host)), his.filter((u) => u !== his[1])) && r.settings.plan.length === 7, { start, r });
}
await clear();

console.log('== quick match alone is as it was');
{
  const [a, b] = await people(2);
  await queue(a, 'dodgeball');
  const q = await queue(b, 'dodgeball');
  const r = await room(q.room_id);
  check('two people alone meet at once', q.status === 'matched' && r.status === 'waiting' && r.visibility === 'public' && r.sides === null, { q, r });
  await clear();
  const lone = await people(2);
  const one = await people(4);
  const x = await crew(one, 'dodgeball', { bots: false });
  await as(one[0], 'go');
  await queue(lone[0], 'dodgeball'); await queue(lone[1], 'dodgeball');
  await db.admin("update public.game_matchmaking_queue set queued_at = now() - interval '31 seconds' where status = 'waiting';");
  const v = await db.client(lone[0], 'game_queue_status');
  check('a searching group holds nobody longer than 30 seconds', v.value.status === 'matched' && (await as(one[0], 'state')).crew.status === 'searching', v);
  void x;
}
await clear();

console.log('== who may do what');
{
  const [a, b] = await people(2);
  await crew([a, b], 'dodgeball');
  for (const t of ['game_crews', 'game_crew_members', 'game_crew_invites']) {
    const r = await db.admin(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${a}', true); select count(*) from public.${t}; commit;`).catch((e) => e.message);
    check(`${t}: no table is read directly`, /permission denied/.test(String(r)), r);
    await db.admin('rollback;').catch(() => {});
  }
  const inner = await db.client(a, '_crew_match', { gid: 'dodgeball' });
  check('the matcher is not for clients', /permission denied/.test(inner.error ?? ''), inner);
  check('without a login nothing works', /permission denied/.test((await db.call('anon', null, 'game_crew_state')).error ?? ''));
  await db.admin(`insert into public.user_restrictions(user_id, kind, reason) values('${b}','games','other');`).catch((e) => console.log('   ', e.message));
  check('somebody who may not play stops nobody silently', (await as(a, 'go')).error === 'players_not_ready');
  check('and cannot say ready', (await as(b, 'say', { ready: true })).error === 'account_restricted');
  check('an unknown invitation', (await as(a, 'respond', { invite: randomUUID(), accept: true })).error === 'invitation_expired');
}
await clear();

const before = await sql("select md5(string_agg(manifest::text, '' order by id)) from public.games where not manifest ? 'crew'");
check('the rollback runs twice', [file(`rollback/${NAME}.down.sql`), file(`rollback/${NAME}.down.sql`)].join('') === '', file(`rollback/${NAME}.down.sql`));
check('nothing of it is left', await sql("select (to_regclass('public.game_crews') is null) and not exists (select 1 from pg_proc where proname ~ '^_crew_|^game_crew_') and not exists (select 1 from public.games where manifest ? 'crew')") === 't');
{
  const [a, b] = await people(2);
  await queue(a, 'dodgeball');
  const q = await queue(b, 'dodgeball');
  const s = await db.client(await sql(`select host_id from public.game_rooms where id = '${q.room_id}'`), 'game_start', { room: q.room_id });
  check('rooms and quick match go on as before', q.status === 'matched' && !s.error, { q, s });
}
check('applies again after it', file(`migrations/${NAME}.sql`) === '');
void before;
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
