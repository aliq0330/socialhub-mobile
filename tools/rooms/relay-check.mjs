/**
 * The room relay (server/rooms) end to end on this machine: `wrangler dev` runs the real Worker and Durable Object, a small pretend
 * Supabase answers the membership question, and the app's own CloudflareRelayTransport connects with real WebSockets.
 *   npm ci --prefix server/rooms && node tools/rooms/relay-check.mjs
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

import { CloudflareRelayTransport } from '../../src/features/world/services/cloudflare/relayTransport.ts';
import { frame } from '../../src/features/world/engine/relayProtocol.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ROOM = 'cccccccc-0000-4000-8000-000000000003';
const uid = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const token = (n) => `eyJh.${Buffer.from(JSON.stringify({ sub: uid(n) })).toString('base64url')}.sig`;
const members = new Set([uid(1), uid(2), uid(3)]);
const PORT = 8799;
const URL_WS = `ws://127.0.0.1:${PORT}`;

const supabase = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/rest/v1/rpc/can_use_room_channel' && JSON.parse(body).topic === `room:${ROOM}` && members.has(sub)));
  });
});
await new Promise((done) => supabase.listen(0, '127.0.0.1', done));

const wrangler = spawn(
  'npx',
  ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', `SUPABASE_URL:http://127.0.0.1:${supabase.address().port}`],
  { cwd: path.join(ROOT, 'server/rooms'), stdio: ['ignore', 'pipe', 'pipe'], detached: true },
);
let output = '';
for (const stream of [wrangler.stdout, wrangler.stderr]) stream.on('data', (d) => (output += d));

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
let passed = 0;
const check = (name, ok) => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
};
const until = async (cond, ms = 3000) => {
  for (let t = 0; t < ms; t += 25) {
    if (cond()) return true;
    await sleep(25);
  }
  return false;
};

function phone(n, epoch = 1) {
  const p = { status: [], members: [], moves: [], emotes: [], controls: [] };
  p.t = new CloudflareRelayTransport({ url: URL_WS, getAccessToken: async () => token(n) });
  p.open = () =>
    p.t.open(ROOM, { userId: uid(n), epoch }, {
      onStatus: (s) => p.status.push(s),
      onPresence: (m) => (p.members = m.map((x) => x.userId).sort()),
      onMove: (m) => p.moves.push(m),
      onEmote: (m) => p.emotes.push(m),
      onControl: (c) => p.controls.push(c),
    });
  return p;
}
const move = (n, s) => ({ v: 1, u: uid(n), e: 1, s, x: 1, z: 2, r: 0, m: 'w' });
/** A socket without the app's transport, to send what the app never would. */
const raw = (n) =>
  new Promise((done) => {
    const ws = new WebSocket(`${URL_WS}/room/${ROOM}?e=1`, ['sh1', token(n)]);
    ws.code = null;
    ws.onmessage = () => done(ws);
    ws.onclose = (e) => {
      ws.code = e.code;
      done(ws);
    };
  });

try {
  check('the server starts', await (async () => {
    for (let i = 0; i < 120; i += 1) {
      if ((await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false))) return true;
      await sleep(500);
    }
    return false;
  })());

  const a = phone(1);
  const b = phone(2);
  await a.open();
  await until(() => a.status.includes('subscribed'));
  await b.open();
  check('two members join and see each other', await until(() => a.members.length === 2 && b.members.length === 2));

  a.t.sendMove(move(1, 1));
  a.t.sendEmote({ v: 1, u: uid(1), e: 1, s: 1, a: 'wave' });
  check('a move and an emote reach the other phone', await until(() => b.moves.length === 1 && b.emotes.length === 1));
  await sleep(200);
  check('nothing is echoed to the sender', a.moves.length === 0 && a.emotes.length === 0);

  const outsider = phone(9);
  await outsider.open();
  check('a non-member is refused', (await until(() => outsider.status.length > 0)) && !outsider.status.includes('subscribed'));
  // fetch() may not send an Upgrade header, so this one goes through node:http.
  const noToken = await new Promise((done) => {
    http.get(`http://127.0.0.1:${PORT}/room/${ROOM}`, { headers: { Connection: 'Upgrade', Upgrade: 'websocket' } }, (r) => done(r.statusCode)).on('error', () => done(0));
  });
  check('a connection without a token is refused', noToken === 401);

  const c = await raw(3);
  await until(() => b.members.length === 3);
  c.send(frame('m', move(1, 99)));
  c.send(frame('m', { ...move(3, 1), pad: 'x'.repeat(2000) }));
  c.send('garbage');
  await sleep(300);
  check('a move in somebody else’s name, an oversized one and garbage are dropped', b.moves.length === 1);

  c.send(frame('c', { type: 'kicked', userId: uid(2) }));
  c.send(frame('c', { type: 'room_closed' }));
  await sleep(500);
  check('a false kick or closing is not relayed', a.controls.length === 0 && b.controls.length === 0 && b.members.length === 3);

  members.delete(uid(2));
  a.t.sendControl({ type: 'kicked', userId: uid(2) });
  check('a real kick reaches the target', await until(() => b.controls.some((x) => x.type === 'kicked')));
  // The room drops the socket at once (the list shows it). The phone's own `closed` can take longer: the local runtime closes the
  // line late, and the transport notices a closing socket at its next ping.
  check('the kicked phone leaves the list', await until(() => a.members.length === 2));
  check('and its line ends', await until(() => b.status.includes('closed'), 30_000));

  for (let i = 0; i < 200; i += 1) c.send(frame('m', move(3, i + 2)));
  check('a flood closes the socket', (await until(() => c.code !== null)) && c.code === 4429);
  check('and the others are told it left', await until(() => a.members.length === 1));
  await a.t.close();
} finally {
  process.kill(-wrangler.pid, 'SIGTERM');
  supabase.close();
}
if (failed) console.log(output.slice(-4000));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
