/**
 * The judge of the races end to end on this machine (docs/GAMES-SERVER.md): the real Worker in Cloudflare's own runtime (workerd), a real Postgres with
 * every migration, the real `okey-bank` handler. Two drivers and two riders finish whole races driven by the engines' own pilots.
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 races && node supabase/verification/local_referee.mjs races none
 *   node tools/games/race-live.mjs [database=races]        Needs: npm ci --prefix server/games
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { drive } from '../../src/features/games/games/racing/engine/__tests__/support.ts';
import { raceSettingsOf } from '../../src/features/games/games/racing/engine/verify.ts';
import { autopilot } from '../../src/features/games/games/subway/engine/autopilot.ts';
import { Ride } from '../../src/features/games/games/subway/engine/race.ts';
import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as oldJudge } from '../../supabase/functions/racing-verify/handler.ts';
import { Session, errCode, lit } from '../../supabase/verification/psql.mjs';

import { startWorker } from './worker.mjs';

const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'races'];
const [API, PORT] = [18690, 18691];
const SECRET = 'x'.repeat(48);
const NAME = '20270207000000_race_judge';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 600)); };
const db = new Session(ARGS);
const admin = async (sql) => { const { out, err } = await db.sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
/** One statement after the other: they share one line to the database. */
let line = Promise.resolve();
const call = (role, uid, fn, args) => (line = line.then(async () => {
  const { out, err } = await db.sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${v === null ? 'null' : lit(v)}`).join(', ')}); commit;`);
  const code = errCode(err);
  if (err) await db.sql('rollback;');
  if (code || err) return { error: code ?? 'permission denied for function' };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
}));
const file = (f) => { try { execFileSync('psql', [...ARGS, '-q', '-v', 'ON_ERROR_STOP=1', '-f', fileURLToPath(new URL(`../../supabase/${f}`, import.meta.url))], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };

const asked = [];
const userOf = (auth) => (auth ?? '').split('.')[1];
const token = (u) => `aaaa.${u}.${'x'.repeat(20)}`;
const answer = (c) => (c.error ? Response.json({ message: c.error }, { status: 400 }) : Response.json(c.value));
const service = async (input, init) => {
  const fn = String(input).split('/rpc/')[1];
  if (!fn) return Response.json({ id: userOf(init.headers.Authorization) });
  return answer(await call('service_role', null, fn, JSON.parse(init.body)));
};
let bankOpen = true;
const api = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => void (async () => {
    const uid = userOf(req.headers.authorization);
    asked.push(req.url.split('/').at(-1));
    let r;
    if (req.url === '/functions/v1/okey-bank') r = bankOpen ? await bank(new Request('http://x', { method: 'POST', headers: req.headers, body }), { url: 'http://db', serviceKey: 'k', secret: SECRET }, service) : new Response('{}', { status: 503 });
    else if (!uid) r = Response.json({ message: 'JWT expired' }, { status: 401 });
    else r = answer(await call('authenticated', uid, req.url.split('/rpc/')[1], JSON.parse(body)));
    res.statusCode = r.status;
    res.end(await r.text());
  })().catch((e) => { res.statusCode = 500; res.end(String(e)); }));
}).listen(API);

console.log('== the database');
await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
check('goes back and comes again', file(`rollback/${NAME}.down.sql`) === '' && file(`migrations/${NAME}.sql`) === '' && file(`migrations/${NAME}.sql`) === '');
for (const [role, may] of [['anon', 'f'], ['authenticated', 't']]) check(`${role} ${may === 't' ? 'can' : 'cannot'} ask race_open`, (await admin(`select has_function_privilege('${role}', 'public.race_open(text,text,uuid)', 'execute');`)) === may);
for (const fn of ['racing_submit_record(uuid,uuid,integer,integer,integer,text)', 'subway_submit_record(uuid,text,uuid,integer,integer,boolean,text,text,integer)', 'racing_submit_open(uuid,uuid)', 'subway_submit_open(uuid,text,uuid)']) check(`a phone still cannot call ${fn.split('(')[0]}`, (await admin(`select has_function_privilege('authenticated', 'public.${fn}', 'execute');`)) === 'f');

const worker = await startWorker(PORT, { SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET });
const people = [];
for (let i = 0; i < 3; i += 1) {
  const u = randomUUID();
  await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','r-${u.slice(0, 13)}@x.co','{"username":"r_${u.slice(0, 8)}${u.slice(9, 13)}","display_name":"R"}');`);
  people.push(u);
}
const [a, b, stranger] = people;
const send = async (game, uid, body, extra = {}) => {
  const r = await fetch(`http://127.0.0.1:${PORT}/race?game=${game}`, { method: 'POST', headers: uid ? { Authorization: `Bearer ${token(uid)}` } : {}, body: typeof body === 'string' ? body : JSON.stringify(body), ...extra });
  return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json().catch(() => ({}))) };
};
async function race(game, settings) {
  const made = await call('authenticated', a, 'game_create_room', { game, room_name: 'R', room_visibility: 'public', room_settings: settings });
  await call('authenticated', b, 'game_join_room', { room: made.value });
  await call('authenticated', b, 'game_set_ready', { room: made.value, ready: true });
  const s = await call('authenticated', a, 'game_start', { room: made.value });
  if (s.error) throw new Error(`${game}: ${s.error}`);
  return { room: made.value, session: s.value };
}
const state = async (r, uid = a) => (await call('authenticated', uid, 'game_state', { room: r.room })).value;
/** The green light was `seconds` ago. */
const green = async (r, seconds) => {
  await admin(`update public.game_sessions set deadline = now() - interval '1 second' where id = '${r.session}' and phase = 'countdown';`);
  await state(r);
  await admin(`update public.game_sessions set state = jsonb_set(state, '{start_at}', to_jsonb(now() - interval '${seconds} seconds')) where id = '${r.session}';`);
};

console.log('== SocialHub Racing');
{
  const r = await race('racing', { track: 'city_night', laps: 1, mode: 'classic', nitro: true });
  const order = (await state(r)).session.players.map((p) => p.id);
  const s = raceSettingsOf((await state(r)).session.view.settings ?? (await state(r)).room.settings);
  const run = (uid, speed) => { const car = { vehicleId: 'nomad_x', paint: 1 }; const d = drive(s, { ...car, slot: order.indexOf(uid) }, (t, i) => ({ ...i, throttle: i.throttle * speed })); return { car, tape: d.tape, ms: d.result.timeMs }; };
  const [mine, his] = [run(a, 1), run(b, 0.97)];
  const letter = (x, over = {}) => ({ room: r.room, car: x.car, tape: x.tape, ...over });
  check('a finish before the green light is refused', (await send('racing', a, letter(mine))).error === 'not_racing');
  await green(r, 10);
  const early = await send('racing', a, letter(mine));
  check('a race longer than the time that went by is refused, with our own code', early.status === 409 && early.error === 'too_fast', early);
  // A driver's own clock may be a few seconds behind the server's, not more.
  await green(r, 72);
  check('no login', (await send('racing', null, letter(mine))).status === 401);
  check('a stranger to the race', (await send('racing', stranger, letter(mine))).error === 'not_a_player');
  check("somebody else's tape", (await send('racing', b, letter(mine))).error === 'rejected');
  const other = { vehicleId: 'aurora_gt', paint: 0 };
  const borrowed = drive(s, { ...other, slot: order.indexOf(a) });
  await green(r, Math.ceil(borrowed.result.timeMs / 1000) + 3);
  check('a car one does not have is refused', (await send('racing', a, { room: r.room, car: other, tape: borrowed.tape })).error === 'item_locked');
  await green(r, 150);
  check('a race in slow motion is refused', (await send('racing', a, letter(mine))).error === 'behind_clock');
  await green(r, 72);
  asked.length = 0;
  const ok = await send('racing', a, letter(mine, { time_ms: 5000 }));
  check(`the replay is written: ${ok.time_ms} ms`, ok.status === 200 && ok.time_ms === mine.ms && ok.cors === '*', ok);
  check('the database was asked twice: once by the player, once through the bank', asked.join() === 'race_open,okey-bank', asked);
  check('a second finish is refused', (await send('racing', a, letter(mine))).error === 'already_finished');
  const [x, y] = await Promise.all([send('racing', b, letter(his)), send('racing', b, letter(his))]);
  check('sent twice at the same time: it counts once', [x, y].filter((z) => z.status === 200).length === 1, [x, y]);
  const end = await state(r);
  check('the race is over, the faster one first', end.room.status === 'completed' && end.results.length === 2 && end.results[0].user_id === (mine.ms < his.ms ? a : b), end.results);
  check('both runs are on the board', (await admin(`select string_agg(time_ms::text, ',' order by time_ms) from public.racing_runs where session_id = '${r.session}';`)) === [mine.ms, his.ms].sort((p, q) => p - q).join());
  for (const u of [a, b]) await call('authenticated', u, 'game_leave_room', { room: r.room });

  // An app from before this change, or a phone that cannot reach the judge.
  const q = await race('racing', { track: 'city_night', laps: 1, mode: 'classic', nitro: true });
  const seats = (await state(q)).session.players.map((p) => p.id);
  await green(q, 72);
  bankOpen = false;
  const at = (uid) => { const car = { vehicleId: 'nomad_x', paint: 1 }; return { room: q.room, car, tape: drive(s, { ...car, slot: seats.indexOf(uid) }).tape }; };
  check('the bank is shut: no result, and the phone is told to go the old way', (await send('racing', a, at(a))).status === 502);
  bankOpen = true;
  const old = await oldJudge(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${token(a)}` }, body: JSON.stringify(at(a)) }), { url: 'http://db', serviceKey: 'k' }, service);
  check('the Edge Function judges the same race', old.status === 200, await old.text());
  check('and the other driver goes the new way', (await send('racing', b, at(b))).status === 200);
  check('one race, two judges, one result each', (await state(q)).results.length === 2);
  for (const u of [a, b]) await call('authenticated', u, 'game_leave_room', { room: q.room });
}

console.log('== Rüzgâr Kuryeleri');
{
  const run = (setup) => { const g = new Ride(setup); const pilot = autopilot(); while (g.run.finish === undefined) { const u = pilot(g.run); if (u.jump) g.press('jump'); if (u.flip) g.press('flip'); g.advance(1 / 120 + 1e-9, { steer: u.steer }); } return { tape: g.tape(), ms: Math.round(g.run.finish * 1000) }; };
  const own = { course: 'volcano', level: 'hard', seed: 77 };
  const alone = run(own);
  const s = await send('subway', a, { mode: 'solo', room: null, tape: alone.tape, setup: own });
  check(`alone: ${s.time_ms} ms are on the board`, s.status === 200 && s.time_ms === alone.ms && s.recorded === true && s.best?.day === alone.ms, s);
  check('alone: other obstacles than the ones of the tape are refused', (await send('subway', a, { mode: 'solo', room: null, tape: alone.tape, setup: { ...own, seed: 78 } })).error === 'rejected');
  const r = await race('subway', { course: 'reef', difficulty: 'easy' });
  await green(r, 150);
  const road = (await call('authenticated', a, 'race_open', { p_game: 'subway', p_mode: 'race', p_room: r.room })).value;
  const slow = run({ course: road.course, level: road.level, seed: road.seed });
  check('a ride in slow motion, or the best of many tries, is refused', (await send('subway', a, { mode: 'race', room: r.room, tape: slow.tape })).error === 'behind_clock');
  await green(r, Math.ceil(slow.ms / 1000) + 3);
  const v = (await call('authenticated', a, 'race_open', { p_game: 'subway', p_mode: 'race', p_room: r.room })).value;
  const mine = run({ course: v.course, level: v.level, seed: v.seed });
  const both = await Promise.all([a, b].map((u) => send('subway', u, { mode: 'race', room: r.room, tape: mine.tape })));
  check('a race: both finish at the same time', both.every((x) => x.status === 200 && x.time_ms === mine.ms), both);
  check('the race is over', (await state(r)).room.status === 'completed');
  for (const u of [a, b]) await call('authenticated', u, 'game_leave_room', { room: r.room });
  await admin("update public.chat_limits set max_count = 1 where action = 'subway_submit';");
  check('too many runs are refused', (await send('subway', a, { mode: 'solo', room: null, tape: alone.tape, setup: own })).status === 429);
}

console.log('== the door');
check('another game, another method, rubbish, far too much', (await send('chess', a, {})).status === 400 && (await fetch(`http://127.0.0.1:${PORT}/race?game=racing`)).status === 405 && (await send('racing', a, '{no')).status === 400 && (await send('racing', a, 'x'.repeat(600_000))).status === 413);
const pre = await fetch(`http://127.0.0.1:${PORT}/race?game=racing`, { method: 'OPTIONS' });
check('the web app may ask', pre.status === 204 && pre.headers.get('access-control-allow-headers').includes('authorization'));
console.log(`     processor ${worker.cpu().toFixed(1)} s`);
worker.stop();
api.close();
db.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
