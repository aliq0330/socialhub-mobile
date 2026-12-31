// 20270326000000_okey_rules.sql against a LOCAL throwaway Postgres with every migration applied: the two new choices of a 101 room, and the quick match of one hand.
// node supabase/verification/run_all.mjs okey_rules
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { Session, errCode, lit } from './psql.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'okeyrules'];
const NAME = '20270326000000_okey_rules';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 600)); };
const db = new Session(ARGS);
const admin = async (sql) => { const { out, err } = await db.sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const me = async (uid, fn, args = {}) => {
  const { out, err } = await db.sql(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid}', true); end $c$; select public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}); commit;`);
  const code = errCode(err);
  await db.sql('rollback;');
  if (code) return { error: code };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
};
const file = (f) => { try { execFileSync('psql', [...ARGS, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const settingsOf = async (room) => JSON.parse(await admin(`select settings from public.game_rooms where id = '${room}';`));
const people = Array.from({ length: 12 }, () => randomUUID());
for (const [i, u] of people.entries()) await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','or${i}-${u.slice(0, 6)}@x.co','{"username":"or_${i}_${u.slice(0, 6)}","display_name":"Okey ${i}"}');`);

/** The settings a room of one's own gets (the room is left again). */
const own = async (settings) => {
  const r = await me(people[0], 'game_create_room', { game: 'okey', room_name: 'Masa', room_visibility: 'public', room_settings: settings });
  if (r.error) return r;
  const s = await settingsOf(r.value);
  await me(people[0], 'game_leave_room', { room: r.value });
  return s;
};
/** Four people look for the same game (a full table); the settings of the room they meet in. */
const quick = async (four, choice) => {
  const ask = (u) => (choice === null ? me(u, 'game_queue_join', { game: 'okey' }) : me(u, 'game_queue_join_as', { game: 'okey', stake: 0, choice }));
  let last = null;
  for (const u of four) last = await ask(u);
  if (last.value?.status !== 'matched') return last;
  const s = await settingsOf(last.value.room_id);
  for (const u of four) await me(u, 'game_leave_room', { room: last.value.room_id });
  return s;
};

const plain = await own({ mode: 'e101' });
check('a room of one\'s own: normal penalties, no records, three hands', plain.penalty === 'normal' && plain.record === 'off' && Number(plain.hands) === 3, plain);
const extra = await own({ mode: 'e101', penalty: 'extra', record: 'on', hands: 5 });
check('both can be asked for', extra.penalty === 'extra' && extra.record === 'on' && Number(extra.hands) === 5, extra);
check('nothing else', (await own({ mode: 'e101', penalty: 'double' })).error === 'invalid_settings');
for (const [i, choice] of ['e101', 'classic', null].entries()) {
  const s = await quick(people.slice(i * 4, i * 4 + 4), choice);
  check(`quick match ${choice ?? 'of an older app'}: one hand, one\'s own points, nothing extra`, s.mode === (choice ?? 'classic') && Number(s.hands) === 1 && (s.sides ?? 'single') === 'single' && (s.penalty ?? 'normal') === 'normal' && (s.record ?? 'off') === 'off', s);
}
check('a game without such a row is asked as before', (await admin("select public._game_wish('batak', 'x');")) === '{}');
check('no client can call _game_wish', (await admin("select has_function_privilege('authenticated', 'public._game_wish(text,text)', 'execute') or has_function_privilege('anon', 'public._game_wish(text,text)', 'execute');")) === 'f');

check('goes back', file(`rollback/${NAME}.down.sql`) === '');
check('then a room knows nothing of the new choices and a quick match has the usual hands', (await own({ mode: 'e101', penalty: 'extra' })).penalty === undefined && (await admin("select public._game_wish('okey', 'e101') ? 'hands';")) === 'f');
check('and forward again, twice', file(`migrations/${NAME}.sql`) === '' && file(`migrations/${NAME}.sql`) === '' && (await own({ mode: 'e101', record: 'on' })).record === 'on');
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
