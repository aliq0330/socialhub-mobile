// 20270226000000_leave_or_close.sql against a LOCAL throwaway Postgres 16 with every earlier migration applied: what leaving does to a room, and what closing does.
//   createdb -h /tmp -p 5544 -U postgres lc && node supabase/verification/local_referee.mjs lc none && node supabase/verification/local_leave_or_close.mjs lc
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'lc';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270226000000_leave_or_close';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const up = [file(`migrations/${NAME}.sql`), file(`migrations/${NAME}.sql`)];
check('applies twice', up.join('') === '', up);

const db = await liveDb(DB, 18767);
await db.admin('update public.chat_limits set max_count = 100000;');
const as = async (u, fn, args = {}) => { const r = await db.client(u, fn, args); return r.error ? { error: r.error } : r.value; };
const people = (n) => Promise.all(Array.from({ length: n }, () => db.person('P')));
const room = async (rid) => JSON.parse(await db.admin(`select jsonb_build_object('status', status, 'host', host_id, 'alone', alone_at is not null) from public.virtual_rooms where id = '${rid}';`));
const open = async (u, args = {}) => (await as(u, 'room_open', { venue: 'cafe', room_name: 'Oda', access_mode: 'public', request: randomUUID(), ...args })).room_id;
const enter = (u, rid, watch = false) => as(u, 'enter_room', { rid, watch });
const leave = (u, rid) => as(u, 'leave_room', { rid });

const [a, b, c] = await people(3);
let rid = await open(a);
await leave(a, rid);
check('alone: leaving closes it', (await room(rid)).status === 'closed', await room(rid));
rid = await open(a);
check('and another one can be opened at once', !!rid);
await enter(b, rid);
await leave(b, rid);
check('a guest who leaves changes nothing', (await room(rid)).status === 'open' && (await room(rid)).host === a);
await enter(b, rid);
await leave(a, rid);
let r = await room(rid);
check('a guest is inside, no helper: it waits for its owner', r.status === 'open' && r.host === a && r.alone, r);
await enter(a, rid);
r = await room(rid);
check('who comes back in time', r.host === a && !r.alone, r);
await as(a, 'set_moderator', { rid, target: b, make_moderator: true });
await leave(a, rid);
check('with a helper: the helper runs it', (await room(rid)).host === b);
await enter(a, rid);
check('the owner is back: theirs again', (await room(rid)).host === a);
await enter(c, rid, true);
await leave(b, rid);
await leave(a, rid);
r = await room(rid);
check('only a spectator: it waits', r.status === 'open' && r.alone, r);
await enter(a, rid);
await as(a, 'close_room', { rid });
check('closed for everybody', (await room(rid)).status === 'closed' && await db.admin(`select count(*) from public.room_participants where room_id = '${rid}' and left_at is null;`).then(Number) === 0);
check('only its host closes it', await open(b).then(async (x) => { const e = (await as(a, 'close_room', { rid: x })).error; await leave(b, x); return e === 'forbidden'; }));

rid = await open(a);
await db.admin(`update public.room_participants set last_seen_at = now() - interval '10 minutes' where room_id = '${rid}';`);
await as(b, 'room_page', { venue: 'cafe' });
r = await room(rid);
check('a lost line is not leaving: it waits', r.status === 'open' && r.alone, r);
await enter(a, rid);
await leave(a, rid);

await db.admin(`select public._economy_ensure_user('${a}'); update public.wallets set balance = 5000 where user_id = '${a}';`);
rid = await open(a, { access_mode: 'password', room_password: 'sifre', expected: 100 });
check('the phone hears that coins were paid', (await as(a, 'room_seats', { rid })).paid === true);
await leave(a, rid);
check('a paid room waits for its owner', (await room(rid)).status === 'open');
rid = await open(c);
check('and that none were', (await as(c, 'room_seats', { rid })).paid === false);
check('no phone calls the inner parts, nobody without a login leaves', (await db.admin("select has_function_privilege('authenticated','public._room_seats_json(uuid,uuid)','execute') or has_function_privilege('anon','public.leave_room(uuid)','execute');")).trim() === 'f');

db.close?.();
check('the rollback runs', file(`rollback/${NAME}.down.sql`) === '');
await leave(c, rid);
check('and leaves it as it was', (await room(rid)).status === 'open');
check('it can be applied again', file(`migrations/${NAME}.sql`) === '');
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
