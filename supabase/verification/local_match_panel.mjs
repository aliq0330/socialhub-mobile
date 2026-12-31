// 20270317000000_match_panel.sql against a LOCAL throwaway Postgres 16 with every migration applied: the sums of the page Eşleşme, who may look and
// change, and that a new number is the one the next hall uses.
//   createdb -h /tmp -p 5544 -U postgres -T <migrated db> panel && node supabase/verification/local_match_panel.mjs panel
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'panel';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NAME = '20270317000000_match_panel';
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const again = file(`migrations/${NAME}.sql`);
check('applies a second time', again === '', again);
const db = await liveDb(DB, 18768);
await db.admin("update public.chat_limits set max_count = 100000 where action <> 'game_active_rooms'; delete from public.game_matchmaking_queue; delete from public.game_hall_log;");
const sql = async (q) => { const out = await db.admin(`${q};`); try { return JSON.parse(out); } catch { return out; } };
const [boss, mod, a, b, c, d] = await Promise.all(['Boss', 'Mod', 'A', 'B', 'C', 'D'].map((n) => db.person(n)));
await db.admin(`insert into public.platform_staff (user_id, role) values ('${boss}','admin'), ('${mod}','moderator');`);
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const page = async (u, days = 1) => (await db.client(u, 'admin_match', { days })).value;
const set = (u, game, numbers) => db.client(u, 'admin_set_match', { game, numbers });
const game = (p, id) => p.games.find((g) => g.game_id === id);
const search = async (u, g) => ok(await db.client(u, 'game_queue_join', { game: g })).room_id;
const look = async (u, room) => ok(await db.client(u, 'game_state', { room }));

console.log('== who may');
check('a user sees nothing', (await page(a)).error === 'forbidden');
check('and changes nothing', (await set(a, 'dodgeball', { wait_s: 30 })).value.error === 'forbidden');
let p = await page(mod);
check('a moderator looks: the ten games, empty', p.games.length === 10 && p.games.every((g) => g.searches === 0 && g.hall.matches === 0 && g.wait_s === null), p.games.length);
check('but does not change', (await set(mod, 'dodgeball', { wait_s: 30 })).value.error === 'forbidden');
check('only these periods', (await db.client(boss, 'admin_match', { days: 3 })).error === 'invalid_input');

console.log('== the sums');
{
  await search(a, 'dodgeball');
  await db.admin(`update public.game_matchmaking_queue set queued_at = now() - interval '40 seconds' where user_id = '${a}';`);
  const room = await search(b, 'dodgeball');
  await db.admin(`update public.game_matchmaking_queue set queued_at = matched_at - interval '20 seconds' where user_id = '${b}';`);
  await search(c, 'dodgeball');
  for (const u of [a, b, c]) await look(u, room);
  ok(await db.client(c, 'game_leave_room', { room }));
  await db.admin(`update public.game_halls set until = now() where room_id = '${room}';`); await look(a, room);
  ok(await db.client(a, 'game_hall_vote', { room, choice: 'bots' })); ok(await db.client(b, 'game_hall_vote', { room, choice: 'plain' }));
  check('the match began with the computer', (await look(a, room)).room.status === 'in_progress');
  await search(d, 'dodgeball'); await db.client(d, 'game_queue_leave');
  const g = game(await page(mod), 'dodgeball');
  check('four searched, three found, one gave up', g.searches === 4 && g.people === 4 && g.found === 3 && g.gave_up === 1, g);
  check('the average wait', g.wait_s >= 19 && g.wait_s <= 21, g.wait_s);
  check('one match, two people, with the computer; the votes; one left', g.hall.matches === 1 && g.hall.people === 2 && g.hall.with_bots === 1 && g.hall.bots === 1 && g.hall.plain === 1 && g.hall.more === 0 && g.hall.left === 1 && g.hall.lost === 0, g.hall);
  check('the hours', g.hours.reduce((n, h) => n + h.n, 0) === 4 && g.hours[0].hour === await sql("select extract(hour from now() at time zone 'Europe/Istanbul')::int"), g.hours);
  check('the busiest game stands first', (await page(mod)).games[0].game_id === 'dodgeball');
  check('no name in it', !JSON.stringify(await page(boss, 30)).includes(a));
  await db.admin("update public.game_matchmaking_queue set queued_at = now() - interval '3 days', matched_at = matched_at - interval '3 days'; update public.game_hall_log set at = now() - interval '3 days';");
  check('three days ago: not today, but in the week', game(await page(mod), 'dodgeball').searches === 0 && game(await page(mod, 7), 'dodgeball').hall.matches === 1);
  await search(a, 'chess');
  check('another game shows once somebody searches: without a hall', game(await page(mod), 'chess')?.hall === null, (await page(mod)).games.map((x) => x.game_id));
}

console.log('== the numbers');
{
  let r = await set(boss, 'giantball', { wait_s: 45, vote_s: 20, extras: 0 });
  check('an admin changes three', r.value.numbers.wait_s === 45 && r.value.numbers.vote_s === 20 && r.value.numbers.extras === 0 && r.value.numbers.extra_s === 60, r);
  const log = await sql("select jsonb_build_object('who', actor_id, 'd', detail) from public.admin_audit_log where action = 'match_settings' order by id desc limit 1");
  check('who and what is written down', log.who === boss && log.d.from.wait_s === 120 && log.d.to.wait_s === 45 && !('extra_s' in log.d.to), log);
  await search(b, 'giantball'); const room = await search(c, 'giantball');
  await look(b, room); let s = await look(c, room);
  const left = () => Math.round((Date.parse(s.lobby.hall.until) - Date.parse(s.server_now)) / 1000);
  check('the next hall waits 45 seconds', left() >= 43 && left() <= 45, s.lobby);
  await set(boss, 'giantball', { wait_s: 300 });
  s = await look(c, room);
  check('a clock that runs stays', left() <= 45);
  await db.admin(`update public.game_halls set until = now() where room_id = '${room}';`); s = await look(c, room);
  check('no more time at all: only with or without, twenty seconds', s.lobby.hall.options.join() === 'bots,plain' && left() >= 18, s.lobby);
  for (const bad of [{ wait_s: 10 }, { wait_s: 301 }, { vote_s: 9 }, { extras: 6 }, { open_at: 1 }, { fill_to: 3 }, { wait_s: 'x' }, { wait_s: -5 }, { wait_s: 1.5 }]) check(`refused: ${JSON.stringify(bad)}`, (await set(boss, 'giantball', bad)).error === 'invalid_input');
  check('two chairs cannot wait for three people', (await set(boss, 'hockey', { open_at: 3 })).error === 'invalid_input');
  check('a game without a hall', (await set(boss, 'chess', { wait_s: 60 })).error === 'not_found');
  await set(boss, 'korebe', { open_at: 3 });
  const three = [await search(a, 'korebe'), await search(b, 'korebe'), await search(d, 'korebe')];
  check('three people open the hall when it says so', three[0] === null && three[1] === null && three[2] !== null, three);
  r = await set(boss, 'giantball', null);
  check('back to the beginning', JSON.stringify(r.value.numbers) === JSON.stringify(game(await page(boss), 'giantball').hall.standard), r);
  check('Gemideki Hain begins with three minutes', (await set(boss, 'starship', null)).value.numbers.wait_s === 180);
}
const back = [file(`rollback/${NAME}.down.sql`), file(`migrations/${NAME}.sql`)];
check('back and forth', back.join('') === '', back);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
