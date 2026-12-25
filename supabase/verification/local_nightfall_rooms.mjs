// 20270209000000_nightfall_rooms.sql against a LOCAL throwaway Postgres: NIGHTFALL as a game of the shared rooms, its result taken only from the arena
// server through the real Edge Function handler; quick match, no spectators, coins; back and forth with its rollback.
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 nfr && node supabase/verification/local_referee.mjs nfr none && node supabase/verification/local_nightfall_rooms.mjs nfr
// The match itself, with the real server and people as independent processes: tools/nightfall/room-live.mjs.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb, token } from '../../tools/games/live-db.mjs';
import { handle } from '../functions/game-referee/handler.ts';

const DB = process.argv[2] ?? 'nfr';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 700)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const UP = 'migrations/20270209000000_nightfall_rooms.sql';
check('applies twice', file(UP) === '' && file(UP) === '');
const db = await liveDb(DB, 18760);

/** What the pretend arena server says about a match. */
let result = { over: false };
const asked = [];
const http = async (url, init) => { if (String(url).startsWith('http://arena')) { asked.push(String(url)); return Response.json(result); } return db.service(url, init); };
const referee = async (u, room, action) => (await handle(new Request('http://f', { method: 'POST', headers: { Authorization: `Bearer ${token(u)}` }, body: JSON.stringify({ room, ...(action ? { action, action_id: randomUUID() } : {}) }) }), { url: 'http://db', serviceKey: 'k', arena: 'http://arena/arena' }, http)).json();
const table = async (n, settings = {}) => {
  const people = await Promise.all(Array.from({ length: n }, () => db.person()));
  const room = await db.room('nightfall', people, settings);
  const session = await db.start(room, people);
  await referee(people[0], room);
  await db.admin(`update public.game_sessions set started_at = now() - interval '10 minutes' where id = '${session}';`);
  return { people, room, session };
};

const a = await table(3, { map: 'bazaar', size: 2, wins: 4 });
const stranger = await db.person();
check('nobody can watch: a spectator would see both teams', (await db.client(stranger, 'game_join_room', { room: a.room, as_spectator: true })).error !== undefined);
check('a client cannot write a result', (await db.client(a.people[0], 'game_submit_action', { room: a.room, action: { type: 'report', scores: [9, 0, 0] }, action_id: randomUUID() })).error !== undefined);
check('no result before the server says so', (await referee(a.people[0], a.room, { type: 'report' })).error === 'wrong_phase' && asked.length === 1, asked);
check('the referee asks about this match of this room', asked[0]?.includes(a.room) && asked[0]?.includes(a.session) && asked[0]?.includes('game=nightfall'), asked);
result = { over: true, how: 'played', won: 0, score: [22, 8, 15, 4], side: [0, 2], stats: { rounds: [4, 1, 4, 1] } };
const reports = await Promise.all(a.people.map((p) => referee(p, a.room, { type: 'report' })));
const state = (await db.client(a.people[0], 'game_state', { room: a.room })).value;
console.log('    ', JSON.stringify(reports.map((r) => r.error ?? 'ok')), JSON.stringify(state.results.map((r) => [a.people.indexOf(r.user_id), r.score, r.outcome])));
check('everybody reports, one result counts', reports.filter((r) => r.ok).length === 1 && state.results.length === 3 && state.room.status === 'completed', reports);
check('the side of seats 0 and 2 has won', state.results.filter((r) => r.outcome === 'win').map((r) => a.people.indexOf(r.user_id)).sort().join() === '0,2', state.results);
check('three people get coins and XP once', (await db.admin(`select count(*) from public.reward_events where session_id = '${a.session}';`)) === '3');
result = { over: false };

const b = await table(2, { size: 1 });
await db.client(b.people[1], 'game_leave_room', { room: b.room });
await referee(b.people[0], b.room);
const left = (await db.client(b.people[0], 'game_state', { room: b.room })).value;
check('who stays wins when the only other one leaves', left.room.status === 'completed' && left.results.find((r) => r.user_id === b.people[0])?.outcome === 'win', left.results);

const [q1, q2] = await Promise.all([db.person(), db.person()]);
await db.client(q1, 'game_queue_join', { game: 'nightfall' });
const q = await db.client(q2, 'game_queue_join', { game: 'nightfall' });
const matched = JSON.parse(await db.admin(`select coalesce(jsonb_agg(room_id), '[]') from public.game_matchmaking_queue where user_id in ('${q1}', '${q2}') and status = 'matched';`));
check('quick match puts two people into one room', matched.length === 2 && matched[0] === matched[1] && matched[0] !== null, [q, matched]);
check('missions and achievements are there', (await db.admin("select (select count(*) from public.missions where game_id = 'nightfall' and is_active) || '/' || (select count(*) from public.achievements where game_id = 'nightfall' and is_active);")) === '9/9');

const c = await table(2, { size: 1 });
check('rollback: no new rooms, running matches end without a result', file('rollback/20270209000000_nightfall_rooms.down.sql') === '' && (await db.client(q1, 'game_create_room', { game: 'nightfall', room_name: 'X', room_visibility: 'public', room_settings: {} })).error !== undefined
  && (await db.admin(`select status from public.game_sessions where id = '${c.session}';`)) !== 'in_progress' && (await db.admin(`select count(*) from public.game_results where session_id = '${a.session}';`)) === '3');
check('and forward again', file(UP) === '' && !(await db.client(await db.person(), 'game_create_room', { game: 'nightfall', room_name: 'X', room_visibility: 'public', room_settings: {} })).error);
db.stop();
console.log(failed ? `\n${failed} failed` : `\nall ${passed} passed`);
process.exit(failed ? 1 : 0);
