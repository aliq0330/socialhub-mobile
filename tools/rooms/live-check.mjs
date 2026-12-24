/**
 * The database's hints end to end on this machine: a real local Postgres with every migration writes messages, moves and typing go through
 * the real Worker (`wrangler dev`), and the app's own services receive them. Between them stands a small pretend Supabase API that runs the
 * permission questions in that Postgres as the asking user, and a carrier that does pg_net's work (it posts what `net.http_post` was given).
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 lc
 *   npm ci --prefix server/rooms && node tools/rooms/live-check.mjs lc
 */
import { execFile, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { relayLive } from '../../src/core/relay/live.ts';
import { SupabaseRealtimeService } from '../../src/features/chat/services/supabase/supabaseRealtime.ts';
import { SupabaseGamesService } from '../../src/features/games/services/supabase/supabaseGamesService.ts';
import { SupabaseChatService } from '../../src/features/world/services/supabase/supabaseChat.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DB = process.argv[2] ?? 'lc';
const run = promisify(execFile);
const PORT = 8797;
const RELAY = `http://127.0.0.1:${PORT}`;
const SECRET = randomBytes(32).toString('hex');

const PSQL = ['-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-At', '-v', 'ON_ERROR_STOP=1', '-q'];
async function sql(query, user) {
  const pre = user ? ['-c', `select set_config('request.jwt.claim.sub','${user}',false)`, '-c', 'set role authenticated'] : [];
  const { stdout } = await run('psql', [...PSQL, ...pre, '-c', query], { maxBuffer: 1e8 });
  return stdout.trim().split('\n').at(-1);
}
const file = (f) => run('psql', [...PSQL.map((x) => (x === 'ON_ERROR_STOP=1' ? 'ON_ERROR_STOP=0' : x)), '-f', path.join(ROOT, 'supabase', f)], { maxBuffer: 1e8 });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (cond, ms = 6000) => {
  for (let t = 0; t < ms; t += 25) {
    if (cond()) return true;
    await sleep(25);
  }
  return false;
};
let passed = 0;
let failed = 0;
const check = (name, ok, info) => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || info === undefined ? '' : `  ${JSON.stringify(info)}`}`);
};

// ---- the database ----
for (const f of ['shim.sql', 'shim_realtime.sql', 'shim_chat.sql', 'shim_net.sql']) await file(`verification/${f}`);
await sql("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$");
for (const m of readdirSync(path.join(ROOT, 'supabase/migrations')).sort()) await file(`migrations/${m}`);
const people = { ali: randomUUID(), bora: randomUUID(), cem: randomUUID() };
for (const [n, id] of Object.entries(people)) await sql(`insert into auth.users (id, email, raw_user_meta_data) values ('${id}', '${n}@t.local', '{"username": "${n}_x", "display_name": "${n}"}')`);
const { ali, bora, cem } = people;
await sql(`insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('${bora}','${ali}','accepted',now()), ('${cem}','${bora}','accepted',now())`);
await sql("update public.chat_limits set max_count = 1000 where action in ('message_burst', 'message_minute')"); // one person writes a lot here
await sql(`insert into public.live_link (url, secret, enabled) values ('${RELAY}/push', '${SECRET}', true)`);

// ---- the pretend Supabase API ----
const token = (id) => `eyJh.${Buffer.from(JSON.stringify({ sub: id })).toString('base64url')}.sig`;
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub;
    const fn = req.url.split('/').at(-1);
    const { topic } = JSON.parse(body);
    const ok = /^can_use_(chat_topic|game_topic|room_channel)$/.test(fn) && (await sql(`select public.${fn}('${topic}')`, sub)) === 't';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(ok));
  });
});
await new Promise((done) => api.listen(0, '127.0.0.1', done));

// ---- the relay, from a copy, so that editing files does not restart it ----
const copy = mkdtempSync(path.join(tmpdir(), 'rooms-'));
for (const p of ['src/core/relay', 'src/features/world/engine', 'server/rooms/src']) cpSync(path.join(ROOT, p), path.join(copy, p), { recursive: true });
for (const f of ['package.json', 'wrangler.jsonc', 'tsconfig.json']) cpSync(path.join(ROOT, 'server/rooms', f), path.join(copy, 'server/rooms', f));
symlinkSync(path.join(ROOT, 'server/rooms/node_modules'), path.join(copy, 'server/rooms/node_modules'));
let output = '';
function startRelay(secret) {
  const vars = ['--var', `SUPABASE_URL:http://127.0.0.1:${api.address().port}`, ...(secret ? ['--var', `LIVE_PUSH_SECRET:${secret}`] : [])];
  const w = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', ...vars], { cwd: path.join(copy, 'server/rooms'), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  for (const s of [w.stdout, w.stderr]) s.on('data', (d) => (output += d));
  return w;
}
const up = async () => {
  for (let i = 0; i < 120; i += 1) {
    if (await fetch(`${RELAY}/health`).then((r) => r.ok, () => false)) return true;
    await sleep(250);
  }
  return false;
};
const stopRelay = async (w) => {
  process.kill(-w.pid, 'SIGTERM');
  await sleep(1500);
};

// ---- the carrier: pg_net's part ----
let carried = 0;
let last = 0;
let refused = 0;
let carrying = true;
const carrier = (async () => {
  while (carrying) {
    const rows = JSON.parse(await sql(`select coalesce(json_agg(s order by id), '[]') from net.sent s where id > ${last}`));
    for (const r of rows) {
      last = r.id;
      const answer = await fetch(r.url, { method: 'POST', headers: r.headers, body: JSON.stringify(r.body) }).then((x) => x.status, () => 0);
      if (answer === 200) carried += 1;
      else refused += 1;
    }
    await sleep(50);
  }
})();

// ---- the phones: the app's own services ----
const phones = [];
function phone(id) {
  const got = [];
  const stands = [];
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: token(id) } } }) } };
  const standIn = (topic, h) => {
    stands.push({ topic, h });
    return { send: () => undefined, close: () => undefined };
  };
  const open = relayLive({ url: RELAY.replace('http', 'ws'), getAccessToken: async () => token(id), standIn });
  const on = (name) => (...a) => got.push([name, ...a]);
  const p = { id, got, stands, has: (name, f = () => true) => got.some((g) => g[0] === name && f(g[1])), closers: [] };
  p.chat = (cid) => {
    const s = new SupabaseRealtimeService(client, open).subscribeConversation(cid, id, {
      onMessageCreated: on('created'), onMessageUpdated: on('updated'), onReaction: on('reaction'), onReceipt: on('receipt'), onMembership: on('membership'), onTyping: on('typing'), onStatus: on('status'),
    });
    p.closers.push(() => s.close());
    return s;
  };
  p.inbox = (who = id) => p.closers.push(new SupabaseRealtimeService(client, open).subscribeInbox(who, { onChange: (c, seq) => got.push(['inbox', c, seq]), onNotification: on('bell'), onStatus: on('inbox-status') }));
  p.game = (rid) => p.closers.push(new SupabaseGamesService(client, null, open).subscribeRoom(rid, { onChange: () => got.push(['game']), onStatus: on('game-status') }));
  p.venue = (rid) => p.closers.push(new SupabaseChatService(client, open).subscribe(rid, { onMessage: on('venue'), onRemoved: on('removed'), onStatus: on('venue-status') }));
  phones.push(p);
  return p;
}
const connected = (p, name = 'status') => until(() => p.has(name, (s) => s === 'connected' || s === 'subscribed'));
const say = async (who, cid, text) => JSON.parse(await sql(`select public.send_message('${cid}', 'text', '${text}', null, null, '[]'::jsonb, '{}'::uuid[])`, who));
const post = (body, secret = SECRET) => fetch(`${RELAY}/push`, { method: 'POST', headers: secret ? { Authorization: `Bearer ${secret}` } : {}, body }).then((r) => r.status);

let relay = startRelay(SECRET);
try {
  check('the relay starts', await up());

  console.log('-- a conversation');
  const dm = await sql(`select public.start_direct_conversation('${ali}')`, bora);
  const a = phone(ali);
  const b = phone(bora);
  const line = a.chat(dm);
  b.chat(dm);
  a.inbox();
  check('both phones connect', (await Promise.all([connected(a), connected(b), connected(a, 'inbox-status')])).every(Boolean));
  const m = await say(bora, dm, 'merhaba');
  check('a message reaches the other phone, whole', await until(() => a.has('created', (x) => x.id === m.id && x.content === 'merhaba' && x.sender?.id === bora)), a.got);
  check('and the inbox hears about it', await until(() => a.got.some((g) => g[0] === 'inbox' && g[1] === dm && g[2] === m.seq)));
  await sql(`select public.toggle_reaction('${m.id}', '❤️')`, ali);
  check('a reaction arrives', await until(() => b.has('reaction', (r) => r.messageId === m.id && r.userId === ali && r.emoji === '❤️' && r.added)));
  await sql(`select public.mark_read('${dm}', 99)`, ali);
  check('a read receipt arrives', await until(() => b.has('receipt', (r) => r.userId === ali)));
  line.sendTyping(true);
  check('typing arrives', await until(() => b.has('typing', (t) => t.userId === ali && t.typing)));
  await sleep(200);
  check('and does not come back to the one who types', !a.has('typing'));
  const times = [];
  for (let i = 0; i < 20; i += 1) {
    const row = await say(bora, dm, `hızlı ${i}`);
    const t = Date.now();
    await until(() => a.has('created', (x) => x.id === row.id));
    times.push(Date.now() - t);
  }
  const order = a.got.filter((g) => g[0] === 'created').map((g) => g[1].seq);
  check('twenty messages arrive once each and in order', order.length === 21 && order.every((s, i) => i === 0 || s > order[i - 1]), order);

  console.log('-- who may not');
  const c = phone(cem);
  c.chat(dm);
  c.inbox(ali);
  await sleep(1500);
  check('an outsider cannot listen to the conversation or to somebody’s inbox', !c.has('status', (s) => s === 'connected') && !c.has('inbox-status', (s) => s === 'connected'));
  const raw = await new Promise((done) => {
    const ws = new WebSocket(`${RELAY.replace('http', 'ws')}/topic/chat:${dm}`, ['sh1', token(ali)]);
    ws.onopen = () => done(ws);
  });
  const before = b.got.length;
  raw.send(JSON.stringify(['x', { e: 'message_created', p: { id: randomUUID(), content: 'sahte' } }]));
  raw.send(JSON.stringify(['x', { e: 'typing', p: { user_id: cem, typing: true } }]));
  await sleep(400);
  check('a phone cannot invent a message or type in somebody else’s name', b.got.length === before, b.got.slice(before));
  raw.close();
  check('a post without the secret is refused', (await post('[]', '')) === 401 && (await post('[]', 'x'.repeat(64))) === 401 && (await post('[]')) === 200);
  check('nonsense is refused', (await post('{')) === 400);
  check('the secret does not open other topics', (await post(JSON.stringify([{ t: `game:${dm}:ghost`, e: 'x', p: {} }]))) === 200);

  console.log('-- a group');
  const gid = await sql(`select public.create_group('Grup', null, array['${ali}','${cem}']::uuid[])`, bora);
  const c2 = phone(cem);
  const b2 = phone(bora);
  c2.chat(gid);
  b2.chat(gid);
  await Promise.all([connected(c2), connected(b2)]);
  await say(bora, gid, 'bir');
  check('a member hears the group', await until(() => c2.has('created', (x) => x.content === 'bir')));
  await sql(`select public.remove_group_member('${gid}', '${cem}')`, bora);
  check('the removed member is told', await until(() => c2.has('membership')));
  await until(() => c2.got.at(-1)?.[1] === 'reconnecting');
  await say(bora, gid, 'gizli');
  await until(() => b2.has('created', (x) => x.content === 'gizli'));
  await sleep(300);
  check('and hears nothing more', !c2.has('created', (x) => x.content === 'gizli'));

  console.log('-- a turn-based game');
  await sql("select public.game_create_room('trivia', 'Oda')", ali);
  const rid = await sql('select id from public.game_rooms order by created_at desc limit 1');
  const g = phone(ali);
  const g2 = phone(cem);
  g.game(rid);
  g2.game(rid);
  check('a player connects to the game room', await connected(g, 'game-status'));
  const beforeGame = g.got.filter((x) => x[0] === 'game').length;
  await sql(`select public._game_emit('${rid}', 'state')`);
  check('and hears that the game changed', await until(() => g.got.filter((x) => x[0] === 'game').length === beforeGame + 1));
  check('somebody who is not in the room does not', !g2.has('game') && !g2.has('game-status', (s) => s === 'connected'));

  console.log('-- the chat of a venue');
  await sql("select public.create_room('cafe', 'Kafe', 10, 'public')", ali);
  const vid = await sql('select id from public.virtual_rooms order by created_at desc limit 1');
  for (const u of [bora, cem]) await sql(`select public.join_room('${vid}')`, u);
  await sql(`insert into public.user_blocks (blocker_id, blocked_id) values ('${cem}', '${ali}')`);
  const [va, vb, vc] = [phone(ali), phone(bora), phone(cem)];
  for (const v of [va, vb, vc]) v.venue(vid);
  await Promise.all([va, vb, vc].map((v) => connected(v, 'venue-status')));
  const vm = JSON.parse(await sql(`select to_jsonb(public.post_message('${vid}', 'selam'))`, ali));
  check('a venue message arrives with the same id as in the history', await until(() => vb.has('venue', (x) => x.id === String(vm.id) && x.body === 'selam' && x.userId === ali && x.roomId === vid)), vb.got);
  await sleep(300);
  check('not at somebody who blocked the writer', !vc.has('venue'));
  await sql(`select public.delete_message(${vm.id})`, ali);
  check('a removed message disappears at once', await until(() => vb.has('removed', (id) => id === String(vm.id))));

  check('every request of the database was accepted', refused === 0 && carried > 25, { carried, refused });
  check('nobody needed the stand-in', [a, b, b2, g, va, vb].every((p) => p.stands.length === 0));

  console.log('-- the relay goes away');
  await stopRelay(relay);
  await say(bora, dm, 'kesinti');
  check('the phone opens the stand-in', await until(() => a.stands.some((s) => s.topic === `chat:${dm}`), 12_000));
  a.stands.find((s) => s.topic === `chat:${dm}`)?.h.onStatus('connected');
  a.stands.find((s) => s.topic === `chat:${dm}`)?.h.onEvent('message_created', { id: randomUUID(), seq: 999, type: 'text', content: 'yedekten' });
  check('and hears messages there', a.has('created', (x) => x.content === 'yedekten'));
  relay = startRelay(SECRET);
  await up();
  const said = a.got.length;
  check('it returns to the relay by itself', await until(() => a.got.slice(said).some((x) => x[0] === 'status' && x[1] === 'connected'), 40_000));
  const back = await say(bora, dm, 'döndük');
  check('and messages come through it again', await until(() => a.has('created', (x) => x.id === back.id)));

  console.log('-- a relay the database does not know yet');
  for (const p of phones) for (const close of p.closers) close();
  await stopRelay(relay);
  relay = startRelay(null);
  await up();
  const d = phone(ali);
  d.chat(dm);
  check('the phone uses the stand-in', await until(() => d.stands.length === 1, 12_000));
  check('and a post is not accepted', (await post('[]')) === 503);
  for (const close of d.closers) close();

  times.sort((x, y) => x - y);
  console.log(`database -> phone on this machine: half within ${times[10]} ms, slowest ${times.at(-1)} ms (the carrier looks every 50 ms; not a real latency)`);
} finally {
  carrying = false;
  await carrier.catch(() => undefined);
  process.kill(-relay.pid, 'SIGTERM');
  api.close();
  rmSync(copy, { recursive: true, force: true });
}
if (failed) console.log(output.slice(-3000));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
