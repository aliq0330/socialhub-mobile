// 20270224000000_hosted_rooms.sql against a LOCAL throwaway Postgres 16 with every earlier migration applied: rooms people run themselves, seats, helpers,
// spectators, waiting for a place, weddings, the group's chat, and what the voice server and the relay are told. Every person is their own login.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> hosted && node supabase/verification/local_hosted_rooms.mjs hosted
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'hosted';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270224000000_hosted_rooms';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const up = [file(`migrations/${NAME}.sql`), file(`migrations/${NAME}.sql`)];
check('applies twice', up.join('') === '', up);

const db = await liveDb(DB, 18766);
await db.admin("update public.chat_limits set max_count = 100000;");
const as = async (u, fn, args = {}) => { const r = await db.client(u, fn, args); return r.error ? { error: r.error } : r.value; };
const people = (n, name = 'P') => Promise.all(Array.from({ length: n }, () => db.person(name)));
const sql = async (q) => { const out = await db.admin(q.trimEnd().endsWith(';') ? q : `${q};`); try { return JSON.parse(out); } catch { return out; } };
const open = (u, venue = 'cafe', o = {}) => as(u, 'room_open', { venue, room_name: o.name ?? 'Benim odam', access_mode: o.access ?? 'public', request: o.request ?? randomUUID(), ...(o.args ?? {}) });
const enter = (u, rid, watch = false, pw) => as(u, 'enter_room', { rid, watch, ...(pw ? { room_password: pw } : {}) });
const seat = (u, rid, act, target, n) => as(u, 'room_seat', { rid, act, ...(target ? { target } : {}), ...(n ? { n } : {}) });
const voice = (u, topic) => as(u, 'voice_access', { topic });
const back = (rid, minutes) => db.admin(`update public.virtual_rooms set alone_at = alone_at - interval '${minutes} minutes' where id = '${rid}';`);
const status = (rid) => sql(`select status from public.virtual_rooms where id = '${rid}'`);

console.log('== opening');
let a; let b; let c; let d; let x; let rid;
{
  [a, b, c, d, x] = await people(5);
  const key = randomUUID();
  const r = await open(a, 'cafe', { request: key });
  rid = r.room_id;
  check('opening is free and I run it', !!rid && r.host_id === a && r.watching === false, r);
  check('the numbers of the café: 12 inside, 28 watch, 8 seats, three hours', JSON.stringify(await sql(`select jsonb_build_array(max_capacity, watch_max, seats, paid, round(extract(epoch from expires_at - created_at) / 3600)) from public.virtual_rooms where id = '${rid}'`)) === '[12,28,8,false,3]');
  check('the answer was lost: the same room', (await open(a, 'cafe', { request: key })).room_id === rid);
  check('one room per person', (await open(a, 'nightclub')).error === 'too_many_rooms');
  let s = await as(a, 'room_seats', { rid });
  check('the first seat is mine', s.me.seat === 1 && s.seated.length === 1 && s.seated[0].n === 1 && s.seated[0].id === a && s.inside === 1 && s.watchers === 0, s);
  check('a stranger may not look', (await as(x, 'room_seats', { rid })).error === 'not_in_venue');
  check('no strange number of seats', (await open(b, 'cafe', { args: { seats: 5 } })).error === 'invalid_input');
  await db.admin(`select public._economy_ensure_user('${b}'); update public.wallets set balance = 0 where user_id = '${b}';`);
  check('a password without coins', (await open(b, 'cafe', { access: 'password', args: { room_password: 'sifre', expected: 100 } })).error === 'not_enough_coins');
  check('a stale price is refused', (await open(b, 'cafe', { access: 'password', args: { room_password: 'sifre', expected: 1 } })).error === 'price_changed');
  check('a password cannot be set through the settings', (await as(a, 'update_room', { rid, new_access: 'password', new_password: 'sifre' })).error === 'password_costs');
}

console.log('== who runs it');
{
  await enter(b, rid); await enter(c, rid); await enter(d, rid);
  check('only the owner chooses helpers', (await as(b, 'set_moderator', { rid, target: c, make_moderator: true })).error === 'forbidden');
  await as(a, 'set_moderator', { rid, target: b, make_moderator: true });
  await as(a, 'set_moderator', { rid, target: c, make_moderator: true });
  check('two helpers at most', (await as(a, 'set_moderator', { rid, target: d, make_moderator: true })).error === 'helpers_full');
  await as(a, 'leave_room', { rid });
  check('the owner goes: the first helper runs it', await sql(`select host_id from public.virtual_rooms where id = '${rid}'`) === b);
  let s = await as(b, 'room_seats', { rid });
  check('with the first seat', s.me.seat === 1 && s.helpers.length === 1, s);
  await enter(a, rid);
  s = await as(a, 'room_seats', { rid });
  check('the owner is back: it is theirs again, the seat too', s.host === a && s.me.seat === 1 && s.helpers.includes(b) && s.seated.length === 2, s);
  await as(b, 'leave_room', { rid }); await as(c, 'leave_room', { rid }); await as(a, 'leave_room', { rid });
  check('nobody who runs it: it stays open for a while', await status(rid) === 'open' && await sql(`select alone_at is not null from public.virtual_rooms where id = '${rid}'`) === 't');
  const st = await sql(`select session_id from public.room_participants where room_id = '${rid}' and user_id = '${d}' and left_at is null`);
  const h = await as(d, 'heartbeat_room', { rid, session: st });
  check('whoever is inside sees since when', !!h.alone_at && h.status === 'open' && h.participants === 1, h);
  await enter(a, rid);
  check('the owner comes back in time', await sql(`select alone_at is null from public.virtual_rooms where id = '${rid}'`) === 't');
  await as(a, 'leave_room', { rid });
  await back(rid, 4);
  await as(x, 'room_page', { venue: 'cafe' });
  check('after three minutes it closes', await status(rid) === 'closed');
  check('and tells those inside', (await as(d, 'heartbeat_room', { rid, session: st })).error === 'room_closed');
}

console.log('== seats');
{
  const r = await open(a, 'game-arcade', { args: { seats: 4, free: false } });
  rid = r.room_id;
  await enter(b, rid); await enter(c, rid); await enter(d, rid); await enter(x, rid);
  check('one has to ask', (await seat(b, rid, 'take')).error === 'seat_ask');
  let s = await seat(b, rid, 'ask');
  check('the hand is up', s.me.hand && s.hands.length === 1 && s.hands[0].id === b, s);
  check('a guest gives no seats', (await seat(c, rid, 'give', b)).error === 'forbidden');
  s = await seat(a, rid, 'give', b);
  check('the owner gives one', s.hands.length === 0 && s.seated.find((p) => p.id === b)?.n === 2, s);
  check('everybody may sit down', (await as(a, 'room_set', { rid, free: true })).free === true);
  check('the first seat is not for guests', (await seat(c, rid, 'take', null, 1)).error === 'seat_none');
  check('nor a taken one', (await seat(c, rid, 'take', null, 2)).error === 'seat_none');
  s = await seat(c, rid, 'take', null, 4);
  check('a chosen one', s.me.seat === 4, s);
  s = await seat(d, rid, 'take');
  check('or any', s.me.seat === 3, s);
  check('full', (await seat(x, rid, 'take')).error === 'seat_none');
  s = await seat(a, rid, 'lock', null, 4);
  check('a locked seat is empty', s.locked.includes(4) && !s.seated.some((p) => p.id === c) && (await seat(c, rid, 'take')).error === 'seat_none', s);
  await seat(a, rid, 'unlock', null, 4); await seat(c, rid, 'take', null, 4);
  s = await seat(a, rid, 'mute', d);
  check('muted on the seat', s.seated.find((p) => p.id === d).muted === true);
  let v = await voice(d, `room:${rid}`);
  check('the voice server hears it', v.ok && !v.talkers.includes(d) && [a, b, c].every((u) => v.talkers.includes(u)) && !v.talkers.includes(x) && v.here.length === 5, v);
  await as(a, 'set_moderator', { rid, target: b, make_moderator: true });
  check('a helper mutes a guest', (await seat(b, rid, 'unmute', d)).seated.find((p) => p.id === d).muted === false);
  check('but not the owner', (await seat(b, rid, 'mute', a)).error === 'forbidden');
  check('and does not set the seats', (await as(b, 'room_set', { rid, seats: 8 })).error === 'forbidden');
  check('a helper may silence all', (await as(b, 'room_set', { rid, hush: true })).hush === true && (await voice(a, `room:${rid}`)).talkers.length === 0);
  await as(b, 'room_set', { rid, hush: false });
  s = await as(a, 'room_set', { rid, seats: 2 });
  check('fewer seats: nobody is thrown off', s.seats === 2 && s.seated.length === 4, s);
  await seat(c, rid, 'leave');
  check('a surplus seat does not come back', (await seat(c, rid, 'take')).error === 'seat_none');
  s = await seat(a, rid, 'off', d);
  check('taken off', !s.seated.some((p) => p.id === d));
  const rev = s.rev;
  const st = await sql(`select session_id from public.room_participants where room_id = '${rid}' and user_id = '${a}' and left_at is null`);
  check('the heartbeat carries the number of the last change', (await as(a, 'heartbeat_room', { rid, session: st })).rev === rev);
  await as(a, 'mute_user', { rid, target: b, minutes: 5 });
  v = await voice(b, `room:${rid}`);
  check('muted in the room = silent on the seat', v.say === false && !v.talkers.includes(b), v);
  await as(b, 'leave_room', { rid });
  check('leaving frees the seat', !(await as(a, 'room_seats', { rid })).seated.some((p) => p.id === b));
  await as(a, 'kick_user', { rid, target: x });
  check('put out of the room', (await enter(x, rid)).error === 'banned' && (await voice(x, `room:${rid}`)).ok === false);
}

console.log('== spectators');
{
  const [w1, w2, late] = await people(3, 'W');
  let r = await enter(w1, rid, true);
  check('in as a spectator', r.watching === true, r);
  let s = await as(w1, 'room_seats', { rid });
  check('counted apart', s.watchers === 1 && s.me.watching && s.inside === 3, s);
  check('not in the list of people', !(await sql(`select count(*) from public.room_participants where room_id = '${rid}' and watching and seat is not null`)) && (await as(a, 'room_watchers', { rid })).map((p) => p.id).includes(w1));
  check('no seat, no hand', (await seat(w1, rid, 'take')).error === 'watching_only' && (await seat(w1, rid, 'ask')).error === 'watching_only');
  check('no table', (await as(w1, 'place_play', { venue_room: rid, spot_id: 'hoops-1' })).error === 'watching_only');
  check('hears', (await voice(w1, `room:${rid}`)).ok === true);
  check('the relay knows who is who', await as(w1, 'room_channel_role', { topic: `room:${rid}` }) === 'watch' && await as(a, 'room_channel_role', { topic: `room:${rid}` }) === 'in' && !(await as(late, 'room_channel_role', { topic: `room:${rid}` })));
  check('writes', !(await as(w1, 'post_message', { rid, message: 'selam' })).error);
  check('once in three seconds', (await as(w1, 'post_message', { rid, message: 'selam' })).error === 'rate_limited');
  await as(a, 'room_set', { rid, watch_chat: false });
  await db.admin(`update public.room_messages set created_at = now() - interval '5 seconds' where user_id = '${w1}';`);
  check('unless the owner does not want it', (await as(w1, 'post_message', { rid, message: 'selam' })).error === 'watch_quiet');
  await db.admin(`update public.virtual_rooms set max_capacity = 4 where id = '${rid}';`);
  await enter(w2, rid);
  check('the room is full', (await enter(late, rid)).error === 'room_full');
  check('watching still works', (await enter(late, rid, true)).watching === true);
  check('and no way in from there', (await enter(w1, rid)).error === 'room_full' && (await as(w1, 'room_seats', { rid })).me.watching === true);
  await as(w1, 'room_wait', { rid });
  await as(w2, 'leave_room', { rid });
  check('told when a place is free', await sql(`select count(*) from public.notification_events where user_id = '${w1}' and type = 'room_place'`) === 1);
  r = await enter(w1, rid);
  check('from the spectators into the room', r.watching === false && (await as(a, 'room_seats', { rid })).watchers === 1, r);
  await db.admin(`update public.virtual_rooms set watch_max = 1 where id = '${rid}';`);
  check('spectator places are limited too', (await enter(w2, rid, true)).error === 'watch_full');
  const st = await sql(`select session_id from public.room_participants where room_id = '${rid}' and user_id = '${late}' and left_at is null`);
  await as(a, 'room_set', { rid, watch: false });
  check('no spectators any more: they are told', (await as(late, 'heartbeat_room', { rid, session: st })).error === 'watch_off' && (await enter(late, rid, true)).error === 'watch_off');
  const page = await as(w2, 'room_page', { venue: 'game-arcade' });
  const row = page.value.rooms.find((q) => q.id === rid);
  check('the list shows owner, people, spectators and seats', row.participant_count === 4 && row.watchers === 0 && row.watch_max === 0 && row.seats === 2 && row.host_name === 'P', row);
  await db.admin(`insert into public.user_blocks (blocker_id, blocked_id) values ('${a}', '${late}');`);
  check('blocked by the owner: neither in nor watching', (await enter(late, rid)).error === 'not_allowed' && (await enter(late, rid, true)).error === 'not_allowed');
  await as(a, 'close_room', { rid });
}

console.log('== coins, long rooms, older apps');
{
  const [r1, r2, r3] = await people(3, 'R');
  await db.admin(`select public._economy_ensure_user('${r1}'); update public.wallets set balance = 5000 where user_id = '${r1}';`);
  const start = await sql(`select balance from public.wallets where user_id = '${r1}'`);
  const got = await open(r1, 'cafe', { access: 'password', args: { room_password: 'sifre', expected: 100 } });
  check('a password costs 100', !!got.room_id && start - await sql(`select balance from public.wallets where user_id = '${r1}'`) === 100, got);
  check('and is asked for, also from spectators', (await enter(r2, got.room_id)).error === 'password_required' && (await enter(r2, got.room_id, true, 'yanlis')).error === 'wrong_password' && (await enter(r2, got.room_id, true, 'sifre')).watching === true);
  const t = await as(r1, 'extend_room', { rid: got.room_id, hours: 2, request: randomUUID(), expected: 180 });
  check('two more hours', Date.parse(t.expires_at) - Date.parse(t.now) > 4.9 * 3600e3, t);
  check('not longer than an evening', (await as(r1, 'extend_room', { rid: got.room_id, hours: 2, request: randomUUID(), expected: 180 })).error === 'room_too_long');
  await as(r1, 'leave_room', { rid: got.room_id }); await as(r2, 'leave_room', { rid: got.room_id });
  await db.admin(`update public.virtual_rooms set updated_at = now() - interval '1 hour' where id = '${got.room_id}';`);
  await as(r3, 'room_page', { venue: 'cafe' });
  check('a room with paid time waits for its owner', await status(got.room_id) === 'open');
  check('and has to be closed by them first', (await open(r1, 'nightclub')).error === 'too_many_rooms');
  const old = await as(r2, 'open_private_room', { venue: 'cinema-hall', room_name: 'Eski', capacity: 25, access_mode: 'friends', hours: 1, request: randomUUID(), expected: 100 });
  check('an older app opens the same free room', !!old.room_id && await sql(`select max_capacity from public.virtual_rooms where id = '${old.room_id}'`) === 20 && await sql(`select count(*) from public.wallets where user_id = '${r2}' and balance < 0`) === 0, old);
  await as(r2, 'update_room', { rid: old.room_id, new_access: 'public' });
  const quick = await as(r3, 'quick_join', { venue: 'cinema-hall', capacity: 25 });
  check('an older app’s "enter" finds a room somebody runs', quick.room_id === old.room_id, quick);
  const own = await as(x, 'quick_join', { venue: 'nightclub', capacity: 25 });
  check('or opens their own', own.host_id === x && await sql(`select seats from public.virtual_rooms where id = '${own.room_id}'`) === 6, own);
  check('no rooms without an owner', await sql("select count(*) from public.virtual_rooms where kind = 'open' and status <> 'closed'") === 0);
  await as(x, 'leave_room', { rid: own.room_id });
}

console.log('== the DJ, a home, a wedding');
{
  const [h, dj, g] = await people(3, 'D');
  const club = await open(h, 'nightclub', { args: { seats: 6 } });
  await enter(dj, club.room_id);
  await as(dj, 'club_do', { venue_room: club.room_id, act: 'join', value: '["brain_dance"]' });
  let s = await as(h, 'room_seats', { rid: club.room_id });
  check('the DJ gets a seat', s.seated.some((p) => p.id === dj), s);
  await as(dj, 'club_do', { venue_room: club.room_id, act: 'leave' });
  s = await as(h, 'room_seats', { rid: club.room_id });
  check('and gives it back', !s.seated.some((p) => p.id === dj), s);
  await enter(g, club.room_id, true);
  check('spectators do not queue at the desk', (await as(g, 'club_do', { venue_room: club.room_id, act: 'join', value: '["brain_dance"]' })).error === 'watching_only');
  await db.admin(`insert into public.homes (owner_id, name, doc) values ('${g}', 'Ev', '{}');`);
  const home = await as(g, 'home_enter', { owner: g });
  if (home.room_id) {
    check('a home: eight people, no seats, everybody talks', await sql(`select max_capacity * 10 + seats from public.virtual_rooms where id = '${home.room_id}'`) === 80 && (await voice(g, `room:${home.room_id}`)).talkers === null, home);
    check('nobody watches a home', (await enter(h, home.room_id, true)).error !== undefined);
  } else check('a home opens', false, home);

  const [p, q, w, guest, other] = await people(5, 'N');
  const cid = await sql(`insert into public.couples (a, b, ring) values ('${p}', '${q}', (select min(ring) from (values ('silver')) r(ring))) returning id`);
  const wid = await sql(`insert into public.weddings (id, couple_id, planner, starts_at, access, witness_1) values (gen_random_uuid(), '${cid}', '${p}', now(), 'public', '${w}') returning id`);
  await db.admin(`insert into public.couple_members (couple_id, user_id) values ('${cid}', '${p}'), ('${cid}', '${q}'); insert into public.wedding_guests (wedding_id, user_id) values ('${wid}', '${guest}');`);
  const hall = await as(p, 'wedding_enter', { wedding: wid });
  check('the couple opens the hall', !!hall.room_id, { cid, wid, hall });
  if (hall.room_id) {
    const room = hall.room_id;
    await as(q, 'wedding_enter', { wedding: wid }); await as(w, 'wedding_enter', { wedding: wid });
    s = await as(p, 'room_seats', { rid: room });
    check('20 places, 8 seats, theirs are taken by themselves', s.cap === 20 && s.seats === 8 && s.watch.max === 30 && [p, q, w].every((u, i) => s.seated.find((z) => z.id === u)?.n === i + 1), s);
    await as(other, 'wedding_enter', { wedding: wid });
    s = await seat(other, room, 'take');
    check('a guest sits behind them', s.me.seat === 5 && (await seat(other, room, 'take', null, 4)).error === 'seat_none', s);
    await db.admin(`select public._wedding_step('${wid}', 'speech', now());`);
    let v = await voice(other, `room:${room}`);
    check('during the ceremony only the party is heard', !v.talkers.includes(other) && v.talkers.length === 3 && (await as(other, 'room_seats', { rid: room })).ceremony === true, v);
    await db.admin(`select public._wedding_step('${wid}', 'party', now());`);
    v = await voice(other, `room:${room}`);
    check('afterwards everybody on a seat', v.talkers.includes(other), v);
    await db.admin(`update public.virtual_rooms set max_capacity = 5 where id = '${room}';`);
    const [y] = await people(1, 'Y');
    check('the last place is kept for an invited guest', (await as(y, 'wedding_enter', { wedding: wid })).error === 'room_full');
    check('who gets in; the other one watches', (await as(guest, 'wedding_enter', { wedding: wid })).watching === false && (await as(y, 'wedding_watch', { wedding: wid })).watching === true);
  }
}

console.log('== the group');
{
  const [l, m, o] = await people(3, 'G');
  const made = await as(l, 'game_crew_create');
  const id = made.crew.id;
  await as(l, 'game_crew_post', { message: 'önce' });
  await as(m, 'game_crew_join', { crew_code: made.crew.code });
  const msg = await as(l, 'game_crew_post', { message: '  hazır mıyız?  ' });
  check('a message', msg.body === 'hazır mıyız?' && msg.user_id === l, msg);
  await sql(`insert into public.avatars (user_id, character_type, body_model_id, creator_config) values ('${l}', 'creator3d', 'creator3d.male', '{"schemaVersion":3,"sex":"male"}'::jsonb)`);
  check('the group sees each other as they are, friends or not', (await as(m, 'game_crew_avatars'))[l]?.sex === 'male' && Object.keys(await as(o, 'game_crew_avatars')).length === 0);
  const read = await as(m, 'game_crew_chat');
  check('read from the moment one came', read.length === 1 && read[0].id === msg.id, read);
  check('and only what is new', (await as(m, 'game_crew_chat', { after: msg.id })).length === 0);
  check('nobody else', (await as(o, 'game_crew_post', { message: 'x' })).error === 'crew_none' && (await as(o, 'game_crew_chat')).length === 0);
  check('the topic is the group’s', await as(m, 'can_use_crew_topic', { topic: `crew:${id}` }) === true && await as(o, 'can_use_crew_topic', { topic: `crew:${id}` }) === false);
  const v = await voice(m, `crew:${id}`);
  check('its voice: everybody talks', v.ok && v.talkers === null && v.here.length === 2 && v.say && (await voice(o, `crew:${id}`)).ok === false, v);
  await open(m, 'cafe');
  const s = await as(l, 'game_crew_glance');
  check('who is in a venue just now', s.crew.members.find((z) => z.user_id === m).at === 'venue' && s.crew.members.find((z) => z.user_id === l).at === null, s.crew.members);
  check('looking from elsewhere counts as here, not as sitting in the group', await sql(`select last_seen_at < app_at from public.game_crew_members where user_id = '${l}'`) === 't' || s.crew.members.every((z) => z.here));
  check('the old call still answers', (await as(l, 'game_crew_state')).crew.id === id);
}

console.log('== who may not');
{
  const priv = await sql(`select coalesce(jsonb_agg(p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('_enter_room','_open_hosted','_seat_greet','_room_talkers','_room_seats_json','_room_changed','_reconcile_room','_crew_json','_crew_state','_wedding_in','_room_state','_join_room','_open_private','_sweep_rooms') and has_function_privilege('authenticated', p.oid, 'execute')`);
  check('no helper can be called by a phone', priv.length === 0, priv);
  const anon = await sql(`select coalesce(jsonb_agg(p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('room_open','enter_room','room_seat','room_seats','room_set','room_watchers','room_wait','room_password','wedding_enter','wedding_watch','game_crew_glance','game_crew_post','game_crew_chat','game_crew_avatars','game_crew_state','voice_access','room_channel_role') and has_function_privilege('anon', p.oid, 'execute')`);
  check('nothing without a login', anon.length === 0, anon);
  check('tables stay closed', await sql("select has_table_privilege('authenticated','public.room_waits','select') or has_table_privilege('authenticated','public.game_crew_messages','select') or has_column_privilege('authenticated','public.virtual_rooms','rev','select')") === 'f');
}
db.close?.();
const down = file(`rollback/${NAME}.down.sql`);
check('the rollback runs', down === '', down);
check('and leaves nothing', await sql("select count(*) from information_schema.columns where table_schema = 'public' and column_name in ('watching','seat_free','watch_max','app_at')") === 0 && !(await as(a, 'room_page', { venue: 'cafe' })).error);
check('it can be applied again', file(`migrations/${NAME}.sql`) === '');
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
