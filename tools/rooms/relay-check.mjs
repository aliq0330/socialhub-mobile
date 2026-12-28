/**
 * The room relay (server/rooms) end to end on this machine: `wrangler dev` runs the real Worker and Durable Object, a small pretend
 * Supabase answers the membership question, and the app's own CloudflareRelayTransport connects with real WebSockets.
 *   npm ci --prefix server/rooms && node tools/rooms/relay-check.mjs
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

import { TopicLine } from '../../src/core/relay/topicLine.ts';
import { PLAN as starshipHall } from '../../src/features/games/games/starship/lobby/plan.ts';
import { encodeLobby, readLobby } from '../../src/features/games/kit/lobby/walk.ts';
import { decodeGhost, encodeGhost } from '../../src/features/games/games/racing/engine/ghost.ts';
import { readPacket } from '../../src/features/games/games/sketch/view/ink.ts';
import { CloudflareRelayTransport } from '../../src/features/world/services/cloudflare/relayTransport.ts';
import { frame } from '../../src/features/world/engine/relayProtocol.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const ROOM = 'cccccccc-0000-4000-8000-000000000003';
/** A second room, where somebody goes away at the start and nobody helps: the whole minute is waited for there. */
const ROOM2 = 'cccccccc-0000-4000-8000-000000000004';
const uid = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const token = (n) => `eyJh.${Buffer.from(JSON.stringify({ sub: uid(n) })).toString('base64url')}.sig`;
const members = new Set([uid(1), uid(2), uid(3)]);
/** Who is in the venue without a body. */
const watching = new Set();
const GROUP = 'dddddddd-0000-4000-8000-000000000005';
const PORT = 8799;
const URL_WS = `ws://127.0.0.1:${PORT}`;

const supabase = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const { topic, sending } = JSON.parse(body);
    if (req.url === '/rest/v1/rpc/room_channel_role') return res.end(JSON.stringify((topic === `room:${ROOM}` || topic === `room:${ROOM2}`) && members.has(sub) ? (watching.has(sub) ? 'watch' : 'in') : null));
    const allowed = {
      '/rest/v1/rpc/can_use_room_channel': () => topic === `room:${ROOM}` || topic === `room:${ROOM2}`,
      '/rest/v1/rpc/can_use_subway_ghost': () => topic === `game:${ROOM}:ghost`,
      '/rest/v1/rpc/can_use_crew_topic': () => topic === `crew:${GROUP}`,
      '/rest/v1/rpc/can_use_game_topic': () => topic === `game:${ROOM}`,
      '/rest/v1/rpc/can_use_draw_topic': () => topic.startsWith(`game:${ROOM}:draw:`) && (!sending || topic.endsWith(sub)),
    }[req.url];
    res.end(JSON.stringify(!!allowed?.() && members.has(sub)));
  });
});
await new Promise((done) => supabase.listen(0, '127.0.0.1', done));

let output = '';
const startServer = () => {
  const w = spawn(
    'npx',
    ['wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--var', `SUPABASE_URL:http://127.0.0.1:${supabase.address().port}`],
    { cwd: path.join(ROOT, 'server/rooms'), stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  for (const stream of [w.stdout, w.stderr]) stream.on('data', (d) => (output += d));
  return w;
};
let wrangler = startServer();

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

function phone(n, epoch = 1, room = ROOM) {
  const p = { status: [], members: [], away: [], moves: [], emotes: [], controls: [], watchers: 0, cheers: [], asked: 0 };
  p.t = new CloudflareRelayTransport({ url: URL_WS, getAccessToken: async () => token(n) });
  p.open = () =>
    p.t.open(room, { userId: uid(n), epoch }, {
      onStatus: (s) => p.status.push(s),
      onPresence: (m) => {
        p.members = m.map((x) => x.userId).sort();
        p.away = m.filter((x) => x.away).map((x) => x.userId);
      },
      onMove: (m) => p.moves.push(m),
      onEmote: (m) => p.emotes.push(m),
      onControl: (c) => p.controls.push(c),
      onWatchers: (k) => { p.watchers = k; },
      onWatchEmote: (m) => p.cheers.push(m),
      onAsked: () => { p.asked += 1; },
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

  const watcher = phone(1, 1, ROOM2);
  const sleeper = phone(2, 1, ROOM2);
  await watcher.open();
  await sleeper.open();
  await until(() => watcher.members.length === 2);
  sleeper.t.sendAway(move(2, 1));
  await sleeper.t.close();
  const sleptAt = Date.now();
  check('somebody whose app goes to the background stays, marked as away', await until(() => watcher.away.includes(uid(2)) && watcher.members.length === 2 && watcher.moves.length === 1));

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

  const goesAway = async () => {
    b.t.sendAway(move(2, 5));
    await b.t.close();
    return until(() => a.away.includes(uid(2)));
  };
  await goesAway();
  const late = phone(3);
  await late.open();
  check('a newcomer is told where the one who is away stands', await until(() => late.away.includes(uid(2)) && late.moves.some((m) => m.u === uid(2) && m.s === 5)));
  await late.t.close();
  await until(() => a.members.length === 2);
  await b.open();
  check('coming back ends it, without having left', await until(() => a.away.length === 0 && a.members.length === 2));
  await b.t.close();
  check('leaving the room is seen at once', await until(() => a.members.length === 1, 1500));
  await b.open();
  await until(() => a.members.length === 2);
  await goesAway();
  members.delete(uid(2));
  a.t.sendControl({ type: 'kicked', userId: uid(2) });
  check('somebody who is away can be removed', await until(() => a.members.length === 1));
  members.add(uid(2));
  await b.open();
  await until(() => a.members.length === 2 && b.members.length === 2);
  b.moves.length = 0;
  a.t.sendMove(move(1, 2));
  await until(() => b.moves.length === 1);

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

  // ---- a spectator ----
  members.add(uid(2));
  watching.add(uid(2));
  a.t.sendMove(move(1, 300));
  await sleep(200);
  const w = phone(2);
  await w.open();
  check('a spectator sees who is here and where, and is only counted', (await until(() => w.members.length === 1 && w.moves.some((m) => m.s === 300) && a.watchers === 1)) && a.members.length === 1);
  w.moves.length = 0;
  for (let i = 0; i < 20; i += 1) { a.t.sendMove(move(1, 301 + i)); await sleep(50); }
  await sleep(700);
  check('and gets the movement twice a second, the last place always', w.moves.length >= 2 && w.moves.length <= 4 && w.moves.at(-1).s === 320);
  const moves = a.moves.length;
  w.t.sendMove(move(2, 1));
  w.t.sendAway(move(2, 2));
  w.t.sendControl({ type: 'message_removed', id: '1' });
  for (let i = 0; i < 12; i += 1) w.t.sendEmote({ v: 1, u: uid(2), e: 1, s: i + 1, a: 'heart' });
  await sleep(500);
  check('a spectator moves nobody and says nothing, but sends a few emotes', a.moves.length === moves && a.controls.every((x) => x.type !== 'message_removed') && a.emotes.every((x) => x.u !== uid(2)) && a.cheers.length >= 3 && a.cheers.length <= 5);
  await w.t.close();
  check('leaving is counted', await until(() => a.watchers === 0));
  watching.clear();
  await a.t.close();

  // ---- live pictures of the games: ghosts of a race, a live drawing ----
  members.add(uid(2));
  const line = (n, topic, hold = 0) => {
    const l = { got: [] };
    l.t = new TopicLine({ url: URL_WS, topic, hold, getAccessToken: async () => token(n), onPacket: (p) => l.got.push(p) });
    return l;
  };
  const rawTopic = (n, topic) => new Promise((done) => {
    const ws = new WebSocket(`${URL_WS}/topic/${topic}`, ['sh1', token(n)]);
    ws.code = null;
    ws.onopen = () => done(ws);
    ws.onclose = (e) => { ws.code = e.code; done(ws); };
  });
  const GHOST = `game:${ROOM}:ghost`;
  const pose = (t) => ({ t, x: t * 10, y: 0, z: 0, heading: 0, vx: 10, vz: 0, d: t * 10, lap: 0 });
  const car = (n, t) => encodeGhost(uid(n), 'aurora_gt', 1, 'driving', pose(t));
  const racers = [1, 2, 3].map((n) => line(n, GHOST));
  let beat = 0;
  const driving = setInterval(() => { beat += 1; racers.forEach((r, i) => r.t.send(car(i + 1, beat / 5))); }, 200);
  check('three racers see each other’s ghosts', await until(() => racers.every((r) => new Set(r.got.map((p) => p.u)).size === 2), 6000));
  await sleep(2000);
  clearInterval(driving);
  await sleep(300);
  check('nobody gets their own ghost back, and the packets arrive in order', racers.every((r, i) => r.got.every((p) => p.u !== uid(i + 1)) && [1, 2, 3].every((n) => { const t = r.got.filter((p) => p.u === uid(n)).map((p) => p.q[0]); return t.every((x, k) => k === 0 || x > t[k - 1]); })));
  check('the game accepts what arrives', racers[0].got.length > 10 && racers[0].got.every((p) => decodeGhost(p, [uid(2), uid(3)]) !== null));

  const before = racers[1].got.length;
  const cheat = await rawTopic(3, GHOST);
  cheat.send(JSON.stringify(['x', car(1, 99)]));
  cheat.send(JSON.stringify(['x', { ...car(3, 99), pad: 'x'.repeat(5000) }]));
  cheat.send('garbage');
  await sleep(400);
  check('a ghost in somebody else’s name, an oversized one and garbage are dropped', racers[1].got.length === before);
  check('a person outside the race is refused', (await rawTopic(9, GHOST)).code !== null);
  check('a topic that does not exist is refused', (await rawTopic(1, `game:${ROOM}:chat`)).code !== null);
  for (let i = 0; i < 200; i += 1) cheat.send(JSON.stringify(['x', car(3, i)]));
  check('a flood closes the socket', (await until(() => cheat.code !== null)) && cheat.code === 4429);
  racers.forEach((r) => r.t.close());

  // ---- people waiting in a 3D lobby: the app's own packets and rules ----
  const LOBBY = `game:${ROOM}:lobby`;
  const waiting = [1, 2, 3].map((n) => line(n, LOBBY));
  const stand = (n, x) => encodeLobby(uid(n), { x, z: 5, r: 0, v: 0, e: -1 });
  let moved = 0;
  const walking = setInterval(() => { moved += 1; waiting.forEach((r, i) => r.t.send(stand(i + 1, 4 + (moved % 10) / 10))); }, 125);
  check('three people in a lobby see each other', await until(() => waiting.every((r) => new Set(r.got.map((p) => p.u)).size === 2), 6000));
  clearInterval(walking);
  await sleep(300);
  check('the game accepts what arrives in a lobby', waiting[0].got.every((p) => readLobby(p, (u) => u === uid(2) || u === uid(3), starshipHall) !== null));
  const heard = waiting[1].got.length;
  const liar = await rawTopic(3, LOBBY);
  liar.send(JSON.stringify(['x', stand(1, 2)]));
  liar.send(JSON.stringify(['x', { ...stand(3, 2), pad: 'x'.repeat(400) }]));
  await sleep(400);
  check('nobody walks in somebody else’s name, and long packets are dropped', waiting[1].got.length === heard);
  check('a person outside the room cannot enter its lobby', (await rawTopic(9, LOBBY)).code !== null);
  waiting.forEach((r) => r.t.close());
  liar.close();

  // ---- a group before a game ----
  const STAGE = `crew:${GROUP}:stage`;
  const crew = [1, 2].map((n) => line(n, STAGE));
  await sleep(600);
  crew[0].t.send({ u: uid(1), a: 'dance_robot', n: 1 });
  crew[0].t.send({ u: uid(2), a: 'dance_robot', n: 1 });
  check('a dance in the group, in one’s own name only', (await until(() => crew[1].got.length === 1)) && crew[1].got[0].u === uid(1));
  check('nobody else is in the group', (await rawTopic(9, STAGE)).code !== null);
  crew.forEach((r) => r.t.close());

  const DRAW = `game:${ROOM}:draw:${uid(1)}`;
  const viewer = line(2, DRAW);
  await sleep(500);
  const drawer = line(1, DRAW, 64);
  drawer.t.send({ turn: 1, k: 'pts', id: 1, c: 0, w: 1, at: 0, p: [10, 10, 20, 20] });
  check('the first stroke arrives although the line was not open yet', await until(() => viewer.got.length === 1, 6000));
  viewer.t.send({ turn: 1, k: 'clear' });
  const strokes = Array.from({ length: 500 }, (_, i) => ({ id: i, c: 15, w: 3, p: Array(60).fill(1000) }));
  drawer.t.send({ turn: 1, k: 'all', paper: 3, strokes });
  check('the biggest sheet arrives whole and the game accepts it', (await until(() => viewer.got.length === 2)) && readPacket(viewer.got[1])?.strokes.length === 500);
  await sleep(300);
  check('a viewer cannot draw', drawer.got.length === 0);

  check('the one who is away is still there before the minute is over', Date.now() - sleptAt > 57_000 || watcher.members.length === 2);
  check('and is gone after it', (await until(() => watcher.members.length === 1, 75_000)) && Date.now() - sleptAt > 59_000 && Date.now() - sleptAt < 75_000);
  await watcher.t.close();

  // The server goes away and comes back: the line must return without anybody's help.
  const port = PORT;
  process.kill(-wrangler.pid, 'SIGTERM');
  await sleep(1500);
  wrangler = startServer();
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok, () => false)); i += 1) await sleep(250);
  const count = viewer.got.length;
  const pen = setInterval(() => drawer.t.send({ turn: 1, k: 'undo' }), 200);
  check('after a restart of the server both sides come back by themselves', await until(() => viewer.got.length > count, 25_000));
  clearInterval(pen);
  drawer.t.close();
  viewer.t.close();
} finally {
  process.kill(-wrangler.pid, 'SIGTERM');
  supabase.close();
}
if (failed) console.log(output.slice(-4000));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
