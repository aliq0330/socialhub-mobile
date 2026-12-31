/**
 * The table server end to end on this machine (docs/TABLE-SERVER.md): the real Worker in Cloudflare's own runtime (workerd), a real Postgres with
 * every migration, the real Edge Function handlers, and every player an independent process with the app's own line.
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 tables && node supabase/verification/local_referee.mjs tables none
 *   node tools/games/table-live.mjs [database=tables] [cards|board|words|sport|quiz]        Needs: npm ci --prefix server/games
 * The five groups may run at the same time (own ports).
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';
import { Session, errCode, lit } from '../../supabase/verification/psql.mjs';

import { startWorker } from './worker.mjs';

const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'tables'];
const GROUP = process.argv[3] ?? 'cards';
const PORTS = { cards: 18190, board: 18290, words: 18390, sport: 18490, quiz: 18590 };
const [API, PORT] = [PORTS[GROUP], PORTS[GROUP] + 1];
const SECRET = 'x'.repeat(48);
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 700)); };

const pool = Array.from({ length: 8 }, () => new Session(ARGS));
let turn = 0;
const db = () => pool[(turn += 1) % pool.length];
const admin = async (sql) => { const { out, err } = await db().sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const list = (args) => Object.entries(args).map(([k, v]) => `${k} => ${Array.isArray(v) ? `array[${v.map((x) => lit(x)).join(',')}]::uuid[]` : lit(v)}`).join(', ');
const rows = (out) => { try { return JSON.parse(out || 'null'); } catch { return out === 't' ? true : out === 'f' ? false : out; } };
async function client(uid, fn, args = {}) {
  const { out, err } = await db().sql(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid}', true); end $c$; select public.${fn}(${list(args)}); commit;`);
  const code = errCode(err);
  return code ? { error: code } : { value: rows(out) };
}

/** How often the database was asked, by function and room or session. */
const asked = {};
const times = (r, fn) => asked[`${fn} ${r.id}`] ?? asked[`${fn} ${r.session}`] ?? 0;
const userOf = (auth) => (auth ?? '').split('.')[1];
/** A pretend Supabase: the login says who it is, everything else is the real database and the real functions. */
const local = async (input, init) => {
  const url = String(input);
  if (url.startsWith(`http://127.0.0.1:${PORT}`)) return fetch(url, init);
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: userOf(init.headers.Authorization) });
  const fn = url.split('/rpc/')[1];
  const args = JSON.parse(init.body);
  for (const k of [fn, `${fn} ${args.p_session ?? args.p_room}`]) asked[k] = (asked[k] ?? 0) + 1;
  const { out, err } = await db().sql(`begin; set local role service_role; select public.${fn}(${list(args)}); commit;`);
  const code = errCode(err);
  return code ? Response.json({ message: code }, { status: 400 }) : Response.json(rows(out));
};
let bankOpen = true;
const api = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => void (async () => {
    const auth = req.headers.authorization ?? '';
    let r;
    const request = () => new Request(`http://x${req.url}`, { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body } : {}) });
    if (req.url === '/auth/v1/user') r = userOf(auth) ? Response.json({ id: userOf(auth) }) : new Response('{}', { status: 401 });
    else if (req.url === '/functions/v1/okey-bank') r = bankOpen ? await bank(request(), { url: 'http://db', serviceKey: 'k', secret: SECRET }, local) : new Response('{}', { status: 503 });
    else if (req.url === '/functions/v1/game-referee') r = await referee(request(), { url: 'http://db', serviceKey: 'k', table: `http://127.0.0.1:${PORT}/table`, tableSecret: SECRET }, local);
    else {
      const fn = req.url.split('/rpc/')[1];
      const c = await client(userOf(auth), fn, JSON.parse(body));
      r = c.error ? Response.json({ message: c.error }, { status: 400 }) : Response.json(c.value);
    }
    res.statusCode = r.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(await r.text());
  })().catch((e) => { res.statusCode = 500; res.end(JSON.stringify({ message: String(e) })); }));
}).listen(API);

const keep = mkdtempSync(path.join(tmpdir(), 'tables-state-'));
const start = () => startWorker(PORT, { SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET, TABLE_FAST: '1' }, keep);
let worker = await start();

await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
const people = async (n) => {
  const ids = Array.from({ length: n }, () => randomUUID());
  for (const u of ids) await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','t-${u.slice(0, 13)}@x.co','{"username":"t_${u.slice(0, 8)}${u.slice(9, 13)}","display_name":"T"}');`);
  return ids;
};
const token = (u) => `aaaa.${u}.${'x'.repeat(20)}`;
async function room(game, players, settings = {}, stake = 0) {
  const c = stake ? await client(players[0], 'game_create_table', { game, room_name: 'T', room_visibility: 'public', max_people: players.length, room_settings: settings, spectators: false, stake })
    : await client(players[0], 'game_create_room', { game, room_name: 'T', room_visibility: 'public', room_settings: settings });
  if (c.error) throw new Error(`${game}: ${c.error}`);
  for (const p of players.slice(1)) { await client(p, 'game_join_room', { room: c.value }); await client(p, 'game_set_ready', { room: c.value, ready: true }); }
  const s = await client(players[0], 'game_start', { room: c.value });
  if (s.error) throw new Error(`${game}: ${s.error}`);
  // Nobody gets a reward for a match of a few seconds.
  await admin(`update public.game_sessions set started_at = now() - interval '15 minutes' where id = '${s.value}';`);
  // The word games wait for clocks of 45 seconds and more: in this throwaway database a round takes a few.
  if (GROUP === 'words') await admin(`update public.game_sessions set state = jsonb_set(state, '{settings,seconds}', '${game === 'forbidden' ? 3 : 10}') where id = '${s.value}';`);
  return { id: c.value, session: s.value, game, players };
}
const DIR = fileURLToPath(new URL('.', import.meta.url));
const running = new Set();
const seat = (r, i, extra = {}) => new Promise((done) => {
  const p = spawn('node', ['--no-warnings', path.join(DIR, 'table-client.ts'), JSON.stringify({ me: r.players[i], token: token(r.players[i]), room: r.id, game: r.game, table: `ws://127.0.0.1:${PORT}/table`, api: `http://127.0.0.1:${API}`, ...extra })]);
  running.add(p);
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', () => { running.delete(p); const l = out.split('\n').find((x) => x.startsWith('REPORT ')); done(l ? JSON.parse(l.slice(7)) : { crashed: out.slice(0, 500) }); });
});
const table = (r, extras = {}) => Promise.all(r.players.map((_, i) => seat(r, i, extras[i])));
const info = async (r) => JSON.parse(await admin(`select jsonb_build_object('status', s.status, 'judge', s.judge, 'events', (select count(*) from public.game_events e where e.session_id = s.id), 'results', (select count(*) from public.game_results x where x.session_id = s.id), 'rewards', (select count(*) from public.reward_events x where x.session_id = s.id), 'outcomes', (select jsonb_object_agg(x.user_id, x.outcome) from public.game_results x where x.session_id = s.id)) from public.game_sessions s where s.id = '${r.session}';`));
const fine = (reports) => reports.every((x) => !x.crashed && x.status === 'completed' && x.leaks === 0 && x.backwards === 0);

// Settings and number of players of each game.
const GROUPS = {
  cards: { pisti: [{ target: 51 }, 2], batak: [{}, 4], king: [{}, 4], rummy51: [{}, 3], bluff: [{}, 2], colorstorm: [{}, 4], okey: [{ mode: 'e101' }, 4] },
  board: { chess: [{}, 2], backgammon: [{}, 2], checkers: [{}, 2], fourup: [{}, 2], mangala: [{}, 2], domino: [{}, 3], ludo: [{}, 3], battleship: [{}, 2], estate: [{}, 3] },
  words: { categories: [{}, 3], forbidden: [{}, 4], sketch: [{}, 3], vampire: [{}, 5] },
  sport: { pool: [{}, 2], golf: [{}, 3], hoops: [{}, 3], bowling: [{}, 3] },
  quiz: { trivia: [{}, 4], word_chain: [{}, 3], memory: [{}, 2] },
};
const QUICK = GROUPS[GROUP];
const CARDS = GROUP === 'cards';
console.log(`== at the same time: ${Object.keys(QUICK).length} whole matches${CARDS ? ' (one with chips)' : ''}, a lost line, somebody who leaves, an old app${CARDS ? ', everybody gone' : ''}`);
const shortest = async (game) => { // every number at its smallest: a shorter match with the same rules
  const m = JSON.parse(await admin(`select manifest from public.games where id = '${game}';`));
  return Object.fromEntries(m.settings.filter((f) => (f.key !== 'seconds' || GROUP !== 'cards' && GROUP !== 'board') && typeof f.default === 'number').map((f) => [f.key, f.kind === 'number' ? f.min : f.options[0]]));
};
const first = [];
for (const [game, [s, n]] of Object.entries(QUICK)) first.push(await room(game, await people(n), { ...(await shortest(game)), ...s }, game === 'pisti' ? 50 : 0));
const t0 = Date.now();
const cpu0 = worker.cpu();
const sixRun = Promise.all(first.map((r) => table(r).then((x) => { console.log(`     ${r.game} over after ${((Date.now() - t0) / 1000).toFixed(0)} s`); return x; })));
// Which game loses a line, loses a player for good, and gets an app without the table line.
const [LOST, LEFT, OLD] = { cards: [['pisti', 2, 4], ['batak', 4, 30], ['rummy51', 3]], board: [['ludo', 2, 10], ['estate', 4, 8], ['battleship', 2]], words: [['sketch', 3, 2], ['vampire', 6, 2], ['categories', 3]], sport: [['golf', 3, 2], ['bowling', 4, 3], ['pool', 2]], quiz: [['trivia', 2, 2], ['trivia', 3, 2], ['word_chain', 3]] }[GROUP];
const quick = async (game, n) => room(game, await people(n), { ...(await shortest(game)), ...(game === 'pisti' ? { target: 51 } : {}) });
const [lost, left, old] = [await quick(...LOST), await quick(...LEFT), await quick(...OLD)];
const [sleepy, plain] = CARDS ? [await quick('king', 4), await quick('colorstorm', 2)] : [];
const lostRun = table(lost, [0, 1].reduce((a, i) => ({ ...a, [i]: { pause: GROUP === 'quiz' ? 500 : 120, ...(i === 1 ? { dropAfter: LOST[2], offlineMs: 4500 } : {}) } }), {}));
const leftRun = table(left, { [LEFT[1] - 1]: { outAfter: LEFT[2] } });
const oldRun = (async () => {
  const last = old.players.length - 1;
  const others = old.players.slice(0, last).map((_, i) => seat(old, i, { pause: 60 }));
  await new Promise((r) => setTimeout(r, 700));
  return Promise.all([...others, seat(old, last, { old: true })]);
})();
const sleepyRun = !CARDS ? null : (async () => {
  const early = await Promise.all(sleepy.players.map((_, i) => seat(sleepy, i, { stopAfter: 3 + i })));
  for (let i = 0; i < 60 && (await info(sleepy)).judge === 'table'; i += 1) await new Promise((r) => setTimeout(r, 500));
  const judge = (await info(sleepy)).judge;
  return { early, judge, late: await table(sleepy) };
})();
const say = (name, p) => p.then((x) => { console.log(`     ${name} done after ${((Date.now() - t0) / 1000).toFixed(0)} s`); return x; });
const [six, a, b, c, d] = await Promise.all([say('whole matches', sixRun), say('lost line', lostRun), say('leaving', leftRun), say('old app', oldRun), ...(CARDS ? [say('everybody gone', sleepyRun)] : [])]);
const seconds = (Date.now() - t0) / 1000;
const moves = six.flat().reduce((a, x) => a + (x.moves ?? 0), 0);
for (const [i, r] of first.entries()) {
  check(`${r.game}: everybody saw the end, nobody a hidden card or an older picture`, fine(six[i]), six[i]);
  const s = await info(r);
  check(`${r.game}: ${six[i].reduce((a, x) => a + x.moves, 0)} moves, ${s.events} lines in the database, results and rewards written`, s.status === 'completed' && s.results === r.players.length && s.rewards === r.players.length && s.events <= 4, s);
  check(`${r.game}: every move went over the table line`, six[i].every((x) => x.byReferee === 0));
}
console.log(`     ${moves} moves in ${seconds.toFixed(0)} s; processor ${(worker.cpu() - cpu0).toFixed(1)} s; asked: ${JSON.stringify(Object.fromEntries(Object.entries(asked).filter(([k]) => !k.includes(' '))))}`);
check('the database was asked once at the start and once at the end of each match', first.every((r) => times(r, 'table_open') === 1 && times(r, 'table_put') === 1 && times(r, 'referee_open') === 0), asked);
if (CARDS) {
  const chips = JSON.parse(await admin(`select jsonb_agg(jsonb_build_object('kind', kind, 'delta', delta)) from public.chip_transactions where match_id = '${first[0].session}';`));
  check('the chips of the table went to the winner', chips.filter((c) => c.kind === 'stake').length === 2 && chips.filter((c) => c.kind === 'payout' || c.kind === 'refund').reduce((a, c) => a + c.delta, 0) === 100, chips);
}

check('lost line: the match went on and ended for both', fine(a), a);
check('lost line: the other one saw the computer sit down and get up again', a[0].cpuSeen.includes(lost.players[1]) && a[0].cpuGone.includes(lost.players[1]), a[0]);
check('lost line: whoever came back played on', a[1].lines === 2 && a[1].picturesAfterDrop > 3 && a[1].moves > LOST[2], a[1]);
{
  const s = await info(left);
  check('leaving: the others finished, the one who left has lost', b.slice(0, -1).every((x) => x.status === 'completed') && b.at(-1).status === 'left' && s.outcomes[left.players.at(-1)] === 'loss' && s.results === left.players.length, { b, s });
}
{
  const s = await info(old);
  check('an app without the line: the match went to the referee function, everybody finished', c.every((x) => x.status === 'completed') && c.every((x) => x.byReferee > 0) && s.judge === 'referee' && s.results === old.players.length, { c, s });
}
if (CARDS) {
check('everybody gone: the match waited in the database', d.judge === 'free', d.judge);
check('everybody gone: they came back and finished it', fine(d.late), d.late);
}

if (CARDS) {
  console.log('== the server stops in the middle and starts again; the result waits for the database');
  const run = table(plain, { 0: { pause: 150 }, 1: { pause: 150 } });
  await new Promise((r) => setTimeout(r, 4000));
  worker.stop();
  await new Promise((r) => setTimeout(r, 1500));
  worker = await start();
  bankOpen = false;
  setTimeout(() => { bankOpen = true; }, 9000);
  const e = await run;
  check('restart: both went on with the same match to its end', e.every((x) => !x.crashed && x.status === 'completed' && x.backwards === 0 && x.byReferee === 0), e);
  check('restart: the match came from the server\'s own store', times(plain, 'table_open') === 1, times(plain, 'table_open'));
  check('restart: one result each', (await info(plain)).results === 2);
}

console.log('== the door');
{
  const get = (u, init) => fetch(`http://127.0.0.1:${PORT}${u}`, init).then((r) => r.status);
  const s = left.session;
  check('taking a match back needs the secret', (await get(`/table/back?session=${s}&at=t0`, { method: 'POST' })) === 401 && (await get(`/table/back?session=${s}&at=t0`, { method: 'POST', headers: { 'x-okey-secret': 'x'.repeat(47) } })) === 401);
  check('only well-formed names', (await get(`/table/back?session=${s}&at=../x`, { method: 'POST', headers: { 'x-okey-secret': SECRET } })) === 404 && (await get(`/table?room=x`)) === 426);
  const st = await fetch(`http://127.0.0.1:${PORT}/table/status`).then((r) => r.json());
  check('nothing is left behind', st.matches === 0 && st.lines === 0, st);
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) console.log(worker.output().split('\n').filter((l) => /table|rror/.test(l)).slice(-30).join('\n'));
worker.stop();
for (const p of running) p.kill();
for (const s of pool) s.close();
api.close();
setTimeout(() => { rmSync(keep, { recursive: true, force: true }); process.exit(failed ? 1 : 0); }, 500);
