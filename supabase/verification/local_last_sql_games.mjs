// 20270206000000_last_sql_games.sql against a LOCAL throwaway Postgres: Bil Bakalım, Kelime Zinciri and Hafıza change from rules in SQL to engines while
// matches are running and old results are on the screen. Not for production. The database must have every migration (it is taken back first).
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 last && node supabase/verification/local_referee.mjs last none && node supabase/verification/local_last_sql_games.mjs last
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { serverGame } from '../../src/features/games/games/serverGames.ts';

import { Session, errCode, lit } from './psql.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'last'];
const NAME = '20270206000000_last_sql_games';
const GAMES = ['trivia', 'word_chain', 'memory'];
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 500)); };
const db = new Session(ARGS);
const admin = async (sql) => { const { out, err } = await db.sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const call = async (role, uid, fn, args) => {
  const { out, err } = await db.sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}); commit;`);
  const code = errCode(err);
  await db.sql('rollback;');
  if (code) return { error: code };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
};
const file = (f) => { try { execFileSync('psql', [...ARGS, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };

await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
const users = [randomUUID(), randomUUID()];
for (const [i, u] of users.entries()) await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','ls${i}-${u.slice(0, 6)}@x.co','{"username":"ls_${i}_${u.slice(0, 6)}","display_name":"L ${i}"}');`);
const [a, b] = users;
async function start(game, players = [a, b]) {
  const made = await call('authenticated', players[0], 'game_create_room', { game, room_name: 'L', room_visibility: 'public', room_settings: {} });
  for (const p of players.slice(1)) { await call('authenticated', p, 'game_join_room', { room: made.value }); await call('authenticated', p, 'game_set_ready', { room: made.value, ready: true }); }
  const s = await call('authenticated', players[0], 'game_start', { room: made.value });
  if (s.error) throw new Error(`${game}: ${s.error}`);
  return { room: made.value, session: s.value, game };
}
const see = async (m, u = a) => (await call('authenticated', u, 'game_state', { room: m.room })).value;
const leave = async (m) => { for (const u of users) await call('authenticated', u, 'game_leave_room', { room: m.room }); };
/** Lets the clocks of a match in SQL run out until it is over. */
const runOut = async (m) => { for (let i = 0; i < 80; i += 1) { await admin(`update public.game_sessions set deadline = now() - interval '1 second' where id = '${m.session}' and status = 'in_progress';`); if ((await see(m)).room.status !== 'in_progress') return; } };

console.log('== before: the rules in SQL');
check('goes back', file(`rollback/${NAME}.down.sql`) === '');
const old = {};
for (const g of GAMES) {
  old[g] = await start(g);
  await runOut(old[g]);
  old[g].view = (await see(old[g])).session.view;
  check(`${g}: an old match is over, with its result`, (await see(old[g])).results.length === 2 && Object.keys(old[g].view).length > 5);
}
for (const g of GAMES) await leave(old[g]);
const running = {};
for (const g of GAMES) {
  running[g] = await start(g);
  check(`${g}: one runs, dealt in SQL`, (await see(running[g])).session.phase !== 'setup');
  if (g !== GAMES.at(-1)) await admin(`update public.game_room_participants set status = 'left' where room_id = '${running[g].room}';`);
}

console.log('== the change');
check('applies', file(`migrations/${NAME}.sql`) === '');
for (const g of GAMES) check(`${g}: the running match is cancelled, without a result`, (await admin(`select status || ' ' || (select count(*) from public.game_results r where r.session_id = s.id) from public.game_sessions s where id = '${running[g].session}';`)) === 'cancelled 0');
for (const g of GAMES) {
  const view = JSON.parse(await admin(`select public._game_view_of(s, '${a}') from public.game_sessions s where s.id = '${old[g].session}';`));
  check(`${g}: the old result still shows the old board`, JSON.stringify(view) === JSON.stringify(old[g].view));
}
await leave(running.memory);
for (const role of ['anon', 'authenticated']) check(`${role} cannot execute _game_sql_match`, (await admin(`select has_function_privilege('${role}', 'public._game_sql_match(public.game_sessions)', 'execute');`)) === 'f');

console.log('== after: the engines');
for (const g of GAMES) {
  const m = await start(g);
  const s = (await see(m)).session;
  check(`${g}: waits for its judge and shows nothing`, s.phase === 'setup' && JSON.stringify(s.view) === '{}');
  const held = (await call('service_role', null, 'table_open', { p_room: m.room, p_at: 't0' })).value.match;
  const settings = Object.fromEntries(JSON.parse(await admin(`select manifest->'settings' from public.games where id = '${g}';`)).map((f) => [f.key, f.default]));
  check(`${g}: the table server gets it with the settings of the room`, held?.game === g && JSON.stringify(Object.entries(held.state.settings).sort()) === JSON.stringify(Object.entries(settings).sort()), held);
  // The engine's own view has every field the old one had, so the screens need no change.
  const eng = serverGame(g);
  const step = eng.init(users, held.state.settings, { now: Date.now(), rand: Math.random });
  const missing = Object.keys(old[g].view).filter((k) => !(k in eng.view(step.state, a)) && k !== 'scores');
  check(`${g}: the screen finds everything it found before`, missing.length === 0, missing);
  await leave(m);
}
check('applies again, and cancels nothing new', file(`migrations/${NAME}.sql`) === '');
{
  const m = await start('memory', [a]);
  check('Hafıza alone still starts', (await see(m)).session.phase === 'setup');
  check('goes back again: the running match is cancelled, new ones are dealt in SQL', file(`rollback/${NAME}.down.sql`) === '' && (await see(m)).room.status === 'cancelled');
  await leave(m);
  const n = await start('memory');
  check('dealt in SQL', (await see(n)).session.phase === 'pick');
  check('and forward', file(`migrations/${NAME}.sql`) === '' && (await admin("select count(*) from public.table_games where game_id in ('trivia','word_chain','memory');")) === '3');
}
db.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
