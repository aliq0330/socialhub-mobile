/**
 * NIGHTFALL in game rooms, end to end on this machine: the real Worker in Cloudflare's own runtime, a real Postgres with every migration, the real
 * referee function, and every player an independent process (live-client.ts) with a login. Two matches at the same time: three people against each other
 * with computers in the empty places (one loses the line, one comes late), and two people of whom one leaves for good.
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 nf && node supabase/verification/local_referee.mjs nf none
 *   node tools/nightfall/room-live.mjs [database=nf]        Needs: npm ci --prefix server/games
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { handle } from '../../supabase/functions/game-referee/handler.ts';
import { Session, errCode, lit } from '../../supabase/verification/psql.mjs';
import { startWorker } from '../games/worker.mjs';

const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', process.argv[2] ?? 'nf'];
const [API, PORT] = [18690, 18691];
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const pool = Array.from({ length: 4 }, () => new Session(ARGS));
let turn = 0;
const db = () => pool[(turn += 1) % pool.length];
const admin = async (sql) => { const { out, err } = await db().sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };
const call = async (role, uid, fn, args) => {
  const { out, err } = await db().sql(`begin; set local role ${role}; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid ?? ''}', true); end $c$; select public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}); commit;`);
  const code = errCode(err);
  if (code) return { error: code };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
};
const userOf = (auth) => (auth ?? '').split('.')[1];
const token = (u) => `aaaa.${u}.${'x'.repeat(20)}`;
const http = async (input, init) => {
  const url = String(input);
  if (url.startsWith(`http://127.0.0.1:${PORT}`)) return fetch(url, init);
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: userOf(init.headers.Authorization) });
  const r = await call('service_role', null, url.split('/rpc/')[1], JSON.parse(init.body));
  return r.error ? Response.json({ message: r.error }, { status: 400 }) : Response.json(r.value ?? null);
};
const referee = async (uid, body) => (await handle(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${token(uid)}` }, body: JSON.stringify(body) }), { url: 'http://db', serviceKey: 'k', arena: `http://127.0.0.1:${PORT}/arena` }, http)).json();
const api = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => void (async () => {
    const uid = userOf(req.headers.authorization);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/auth/v1/user') { res.statusCode = uid ? 200 : 401; return res.end(JSON.stringify({ id: uid })); }
    const r = await call('authenticated', uid, req.url.split('/rpc/')[1], JSON.parse(body));
    res.statusCode = r.error ? 400 : 200;
    return res.end(JSON.stringify(r.error ? { message: r.error } : r.value));
  })().catch((e) => { res.statusCode = 500; res.end(String(e)); }));
}).listen(API);
const worker = await startWorker(PORT, { SUPABASE_URL: `http://127.0.0.1:${API}`, SUPABASE_ANON_KEY: 'anon', NIGHTFALL_FAST: '1' });

await admin('grant usage on schema public, auth to service_role;');
await admin("update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');");
const person = async (name) => { const u = randomUUID(); await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','nf-${u.slice(0, 13)}@x.co','{"username":"nf_${u.slice(0, 8)}","display_name":"${name}"}');`); return u; };
const room = async (names, settings) => {
  const players = [];
  for (const n of names) players.push(await person(n));
  const c = await call('authenticated', players[0], 'game_create_room', { game: 'nightfall', room_name: 'NF', room_visibility: 'public', room_settings: settings });
  if (c.error) throw new Error(c.error);
  for (const p of players.slice(1)) { await call('authenticated', p, 'game_join_room', { room: c.value }); await call('authenticated', p, 'game_set_ready', { room: c.value, ready: true }); }
  const s = await call('authenticated', players[0], 'game_start', { room: c.value });
  if (s.error) throw new Error(s.error);
  await referee(players[0], { room: c.value });
  await admin(`update public.game_sessions set started_at = now() - interval '10 minutes' where id = '${s.value}';`);
  return { id: c.value, session: s.value, players };
};
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const play = (r, i, { map = 'industrial', back = 0, leave = '', wait = 0 } = {}) => new Promise((done) => {
  setTimeout(() => {
    const p = spawn('node', ['tools/nightfall/live-client.ts', `ws://127.0.0.1:${PORT}/arena`, 'Test', '2', String(back)], { cwd: ROOT, env: { ...process.env, NF_ROOM: r.id, NF_TOKEN: token(r.players[i]), NF_MAP: map, NF_LEAVE: leave } });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    const stop = setTimeout(() => p.kill('SIGTERM'), 400_000);
    p.on('close', () => { clearTimeout(stop); const l = out.split('\n').find((x) => x.startsWith('RESULT ')); done(l ? JSON.parse(l.slice(7)) : { crashed: out.slice(0, 600) }); });
  }, wait);
});
const state = async (r, u) => (await call('authenticated', u, 'game_state', { room: r.id })).value;

try {
  console.log('== the door');
  const a = await room(['Ayşe', 'Can', 'Elif'], { map: 'industrial', size: 2, wins: 4, bots: 'easy' });
  const b = await room(['Mert', 'Naz'], { map: 'bazaar', size: 1, sides: 'versus', bots: 'easy' });
  const knock = (id, tok) => new Promise((ok) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/arena?room=${id}`, ['sh1', tok]); w.onopen = () => { w.close(); ok('open'); }; w.onerror = () => ok('refused'); });
  check('a stranger is refused', (await knock(a.id, token(await person('Yabancı')))) === 'refused');
  check('so is somebody without a login', (await knock(a.id, 'x'.repeat(30))) === 'refused');
  check('nobody can report a result before the end', (await referee(a.players[0], { room: a.id, action: { type: 'report' }, action_id: randomUUID() })).error === 'wrong_phase');
  const ask = async (r) => (await fetch(`http://127.0.0.1:${PORT}/arena/result?room=${r.id}&session=${r.session}&game=nightfall`)).json();
  check('the server says: not over', (await ask(a)).over === false);

  console.log('== two matches at the same time');
  const t0 = Date.now();
  const cpu = worker.cpu();
  const [x, y] = await Promise.all([
    Promise.all([play(a, 0), play(a, 1, { back: 20 }), play(a, 2, { wait: 28_000 })]),
    (async () => { // Naz leaves for good; the room tells the referee, and the other one's match ends there
      const mert = play(b, 0, { map: 'bazaar', leave: '30' });
      const naz = await play(b, 1, { map: 'bazaar', leave: '15' });
      await call('authenticated', b.players[1], 'game_leave_room', { room: b.id });
      await referee(b.players[0], { room: b.id });
      return [await mert, naz];
    })(),
  ]);
  console.log(`     over after ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(((worker.cpu() - cpu) / ((Date.now() - t0) / 1000)) * 100).toFixed(1)} % of one processor for both`);
  check('everybody saw the end, with the same score', x.every((r) => r.why === 'over' && JSON.stringify(r.over) === JSON.stringify(x[0].over)), x);
  check('no protocol errors', [...x, ...y].every((r) => (r.errors ?? ['?']).filter((e) => e !== 'socket error').length === 0), [...x, ...y].map((r) => r.errors));
  check('the one with the broken line got the same place back', x[1].reconnectOk === true, x[1]);
  const roster = Object.fromEntries((x[0].roster ?? []).map(([n, t, bot]) => [n, [t, bot]]));
  check('the names are those of the accounts, computers fill up', ['Ayşe', 'Can', 'Elif'].every((n) => roster[n]?.[1] === false) && Object.values(roster).filter(([, bot]) => bot).length === 1, roster);
  check('one here, one there: Ayşe and Elif against Can', roster['Ayşe'][0] === roster.Elif[0] && roster['Ayşe'][0] !== roster.Can[0], roster);
  const end = await ask(a);
  check('the server gives the result to the referee', end.over && end.score.length === 4 && end.stats.rounds.length === 4, end);
  const both = await Promise.all(a.players.map((p) => referee(p, { room: a.id, action: { type: 'report' }, action_id: randomUUID() })));
  check('everybody reports, one counts', both.filter((r) => r.ok).length === 1, both);
  const s = await state(a, a.players[0]);
  const won = s.results.filter((r) => r.outcome === 'win').map((r) => r.user_id).sort();
  const side = end.side.filter((i) => i < 3).map((i) => a.players[i]).sort();
  check('the winning side has won in the room, the others lost', s.room.status === 'completed' && JSON.stringify(won) === JSON.stringify(side), [s.results, end]);
  check('coins and XP for all three', (await admin(`select count(*) from public.reward_events where session_id = '${a.session}';`)) === '3');
  const left = await state(b, b.players[0]);
  check('who stayed wins when the other one leaves', left.room.status === 'completed' && left.results.find((r) => r.user_id === b.players[0]).outcome === 'win', left.results);
  check('nobody can come back into a finished match', (await knock(a.id, token(a.players[0]))) === 'refused');
} finally {
  worker.stop();
  api.close();
  for (const p of pool) p.close?.();
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
