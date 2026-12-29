// 20270204000000_game_tables.sql and 20270205000000_more_tables.sql (docs/TABLE-SERVER.md) against a LOCAL throwaway Postgres with every migration applied: who may call what, who judges
// a match, results, rollback. Whole matches with the real server: tools/games/table-live.mjs. Not for production.
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 gt && node supabase/verification/local_referee.mjs gt none && node supabase/verification/local_game_tables.mjs gt
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { TABLE_GAMES } from '../../src/features/games/table/wire.ts';

import { Session, errCode, lit } from './psql.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'gt'];
const NAME = '20270204000000_game_tables';
const MORE = '20270205000000_more_tables';
/** Three games more: local_last_sql_games.mjs. */
const LAST = '20270206000000_last_sql_games';
/** Okey came to the tables with its own migration (local_okey_rooms.mjs): it stays when the others go back. */
const OKEY = '20270208000000_okey_rooms';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 400)); };
const db = new Session(ARGS);
const db2 = new Session(ARGS);
const admin = async (sql, on = db) => { const { out, err } = await on.sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const call = async (role, uid, fn, args) => {
  const list = Object.entries(args).map(([k, v]) => `${k} => ${Array.isArray(v) ? `array[${v.map(lit).join(',')}]::uuid[]` : lit(v)}`).join(', ');
  const { out, err } = await db.sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select public.${fn}(${list}); commit;`);
  const code = errCode(err);
  await db.sql('rollback;');
  if (code) return { error: code };
  if (out === 't' || out === 'f') return { value: out === 't' };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
};
const server = async (fn, args) => { const r = await call('service_role', null, fn, args); if (r.error) throw new Error(`${fn}: ${r.error}`); return r.value; };
const file = (f) => { try { execFileSync('psql', [...ARGS, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };

check('they apply again without an error', file(`migrations/${NAME}.sql`) === '' && file(`migrations/${MORE}.sql`) === '' && file(`migrations/${LAST}.sql`) === '');
await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
const users = Array.from({ length: 4 }, () => randomUUID());
for (const [i, u] of users.entries()) await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','gt${i}-${u.slice(0, 6)}@x.co','{"username":"gt_${i}_${u.slice(0, 6)}","display_name":"G ${i}"}');`);
const [a, b, c, stranger] = users;
async function match(game, players) {
  const made = await call('authenticated', players[0], 'game_create_room', { game, room_name: 'G', room_visibility: 'public', room_settings: {} });
  for (const p of players.slice(1)) { await call('authenticated', p, 'game_join_room', { room: made.value }); await call('authenticated', p, 'game_set_ready', { room: made.value, ready: true }); }
  const s = await call('authenticated', players[0], 'game_start', { room: made.value });
  if (s.error) throw new Error(s.error);
  return { room: made.value, session: s.value };
}
const judge = (m) => admin(`select coalesce(judge, '-') || ' ' || coalesce(table_at, '-') || ' ' || status || ' ' || version from public.game_sessions where id = '${m.session}';`);
const step = (extra = {}) => ({ state: { settings: {}, engine: { x: 1 }, gone: [], scores: { [a]: 3, [b]: 5 }, views: { _: { v: 0 }, [a]: { v: 1 }, [b]: { v: 2 } } }, phase: 'play', round: 2, deadline: Date.now() + 60_000, event: 'CARD_PLAYED', payload: {}, ...extra });
const put = (m, mode, s = step(), at = 't0') => server('table_put', { p_session: m.session, p_at: at, p_mode: mode, p_version: 40, p_step: s, p_present: [a, b] });
const refer = (m, u = a) => server('referee_open', { p_user: u, p_room: m.room, p_action_id: null, p_attempt: 0 });
const leave = async (players, m) => { for (const p of players) await call('authenticated', p, 'game_leave_room', { room: m.room }); };

console.log('== who may call what');
for (const fn of ['table_open(uuid,text)', 'table_who(uuid,text)', 'table_put(uuid,text,text,integer,jsonb,uuid[])', 'table_lost(uuid)', '_table_members(uuid)', 'referee_open(uuid,uuid,uuid,integer)']) {
  for (const role of ['anon', 'authenticated']) check(`${role} cannot execute ${fn}`, (await admin(`select has_function_privilege('${role}', 'public.${fn}', 'execute');`)) === 'f');
}
for (const role of ['anon', 'authenticated']) check(`${role} has nothing on table_games`, (await admin(`select has_table_privilege('${role}', 'public.table_games', 'select,insert,update,delete');`)) === 'f');
check('RLS is on', (await admin("select relrowsecurity from pg_class where oid = 'public.table_games'::regclass;")) === 't');
const games = () => admin("select string_agg(game_id, ',' order by game_id) from public.table_games where is_on;");
check('exactly the games the app knows', (await games()) === [...TABLE_GAMES].sort().join(','), await games());

console.log('== the table server judges');
let m = await match('pisti', [a, b]);
let o = await server('table_open', { p_room: m.room, p_at: 't0' });
check('gets the whole match with everybody in the room', o.match?.session === m.session && o.match.players.length === 2 && o.match.active.length === 2 && o.match.members[a] === 'player' && o.match.phase === 'setup' && !('views' in o.match.state), o);
check('the same object may ask again, another one is sent there', !!(await server('table_open', { p_room: m.room, p_at: 't0' })).match && (await server('table_open', { p_room: m.room, p_at: 't1' })).at === 't0');
check('the referee function is told who has it', JSON.stringify(await refer(m)) === JSON.stringify({ at: 't0', held: m.session }), await refer(m));
check('odd names are refused', (await call('service_role', null, 'table_open', { p_room: m.room, p_at: 'x' })).error === 'invalid_action');
check('who is there', JSON.stringify((await server('table_who', { p_session: m.session, p_at: 't0' })).active) === JSON.stringify([a, b]) && (await server('table_who', { p_session: m.session, p_at: 't1' })).live === false);
check('another object cannot write', (await put(m, 'end', step({ done: true }), 't1')).gone === true && (await judge(m)).startsWith('table t0 in_progress'));
await admin(`update public.game_room_participants set last_seen_at = now() - interval '10 minutes' where room_id = '${m.room}';`);
check('the end is written once', (await put(m, 'end')).ok === true && (await put(m, 'end')).gone === true);
{
  const s = (await call('authenticated', a, 'game_state', { room: m.room })).value;
  check('results as always: places, the winner, versions that only grow', s.room.status === 'completed' && s.results.find((r) => r.user_id === b).outcome === 'win' && s.results.find((r) => r.user_id === a).outcome === 'loss' && s.session.version === 42, s.session.version);
  check('everybody sees the own last view', s.session.view.v === 1 && !JSON.stringify(s).includes('"engine"'));
  check('the host is still the host: who was at the table counts as present', s.room.host_id === a, s.room);
}
await leave([a, b], m);

console.log('== put away and taken up again');
m = await match('batak', [a, b, c]);
await server('table_open', { p_room: m.room, p_at: 't0' });
check('put away', (await put(m, 'free')).ok === true && (await judge(m)) === 'free - in_progress 41', await judge(m));
o = await server('table_open', { p_room: m.room, p_at: 't5' });
check('any object goes on from the stored state', o.match?.version === 41 && o.match.state.engine.x === 1 && o.match.phase === 'play' && o.match.round === 2, o);
await call('authenticated', c, 'game_leave_room', { room: m.room });
o = await server('table_who', { p_session: m.session, p_at: 't5' });
check('somebody left: the table hears it, and still has the match', o.live === true && o.active.length === 2 && !(c in o.members), o);
await call('authenticated', a, 'game_leave_room', { room: m.room });
await call('authenticated', b, 'game_leave_room', { room: m.room });
check('everybody left: cancelled, nothing can be written any more', (await server('table_who', { p_session: m.session, p_at: 't5' })).live === false && (await put(m, 'end', step(), 't5')).gone === true);

console.log('== the referee function judges');
m = await match('king', [a, b]);
check('asked first: it is the judge to the end', !!(await refer(m)).match && JSON.stringify(await server('table_open', { p_room: m.room, p_at: 't0' })) === '{}' && (await judge(m)).startsWith('referee'));
check('a stranger gets nothing', (await call('service_role', null, 'referee_open', { p_user: stranger, p_room: m.room, p_action_id: null, p_attempt: 0 })).error === 'not_a_player');
await leave([a, b], m);
m = await match('king', [a, b]);
await server('table_open', { p_room: m.room, p_at: 't0' });
check('given back: it goes on with the newest state, for good', (await put(m, 'back')).ok === true && (await refer(m)).match.state.engine.x === 1 && JSON.stringify(await server('table_open', { p_room: m.room, p_at: 't0' })) === '{}');
await leave([a, b], m);
m = await match('king', [a, b]);
await server('table_open', { p_room: m.room, p_at: 't0' });
const lost = () => server('table_lost', { p_session: m.session });
check('out of reach: not at once', (await lost()) === false && (await lost()) === false);
await admin(`update public.game_sessions set table_lost_at = now() - interval '61 seconds' where id = '${m.session}';`);
check('out of reach for a minute: taken, and the server that comes back is told so', (await lost()) === true && !!(await refer(m)).match && (await put(m, 'end')).gone === true);
await leave([a, b], m);
await admin("update public.table_games set is_on = false where game_id = 'pisti';");
m = await match('pisti', [a, b]);
check('switched off: the old way', JSON.stringify(await server('table_open', { p_room: m.room, p_at: 't0' })) === '{}' && !!(await refer(m)).match);
await admin("update public.table_games set is_on = true where game_id = 'pisti';");
await leave([a, b], m);
m = await match('checkers', [a, b]);
check('a board game is held in the same way', (await server('table_open', { p_room: m.room, p_at: 't0' })).match?.game === 'checkers' && (await refer(m)).held === m.session);
await leave([a, b], m);
m = await match('hockey', [a, b]);
check('any other game: the old way, and nothing is written about it', JSON.stringify(await server('table_open', { p_room: m.room, p_at: 't0' })) === '{}' && !!(await refer(m)).match && (await judge(m)).startsWith('- -'), await judge(m));
await leave([a, b], m);

console.log('== both at the same moment');
let one = 0;
for (let i = 0; i < 12; i += 1) {
  m = await match('pisti', [a, b]);
  const [x, y] = await Promise.all([
    admin(`select public.table_open('${m.room}', 't0');`, db), admin(`select public.referee_open('${a}', '${m.room}', null, 0);`, db2),
  ]);
  const [t, r] = [JSON.parse(x), JSON.parse(y)];
  if (!!t.match !== !!r.match && (!!r.held === !!t.match)) one += 1;
  await leave([a, b], m);
}
check('always exactly one of the two gets it', one === 12, one);

console.log('== rollback');
m = await match('chess', [a, b]);
await server('table_open', { p_room: m.room, p_at: 't0' });
check('the last three and the seventeen go back', file(`rollback/${LAST}.down.sql`) === '' && file(`rollback/${MORE}.down.sql`) === '' && (await games()) === 'batak,bluff,colorstorm,king,okey,pisti,rummy51', await games());
check('a match that runs there still ends there, a new one goes to the referee', (await put(m, 'end')).ok === true);
await leave([a, b], m);
m = await match('chess', [a, b]);
check('new matches: the old way', JSON.stringify(await server('table_open', { p_room: m.room, p_at: 't0' })) === '{}' && !!(await refer(m)).match);
await leave([a, b], m);
m = await match('bluff', [a, b]);
await server('table_open', { p_room: m.room, p_at: 't0' });
check('goes', file(`rollback/${NAME}.down.sql`) === '');
check('a held match is cancelled, the referee judges new ones', (await call('authenticated', a, 'game_state', { room: m.room })).value.room.status === 'cancelled' && !!(await refer(await match('bluff', [a, b]))).match);
check('nothing is left', (await admin("select count(*) from information_schema.columns where table_name = 'game_sessions' and column_name in ('judge','table_at','table_lost_at');")) === '0' && (await admin("select to_regclass('public.table_games') is null;")) === 't');
check('and they apply again', file(`migrations/${NAME}.sql`) === '' && file(`migrations/${MORE}.sql`) === '' && file(`migrations/${LAST}.sql`) === '' && file(`migrations/${OKEY}.sql`) === '' && (await games()) === [...TABLE_GAMES].sort().join(','));

console.log(`\n${passed} passed, ${failed} failed`);
db.close();
db2.close();
process.exit(failed ? 1 : 0);
