/**
 * A full venue on this machine: 16 people with a body and 34 spectators, each the app's own world engine over its own line to the real relay Worker.
 * Half of them walk with the joystick, half tap where they want to go. Measures what arrives, how far people are drawn from where they are, and what the
 * relay works. It says nothing about phones or the internet.
 *   npm ci --prefix server/rooms && node tools/rooms/crowd.mjs [seconds]
 */
import http from 'node:http';

import { startWorker } from '../games/worker.mjs';
import { CloudflareRelayTransport } from '../../src/features/world/services/cloudflare/relayTransport.ts';
import { createBuiltInLayoutRegistry } from '../../src/features/world/engine/registry.ts';
import { WorldEngine } from '../../src/features/world/engine/worldEngine.ts';

const SECONDS = Number(process.argv[2] ?? 25);
const [BODIES, WATCHERS, PORT] = [16, 34, 18790];
const ROOM = 'cccccccc-0000-4000-8000-000000000003';
const uid = (n) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;
const token = (n) => `eyJh.${Buffer.from(JSON.stringify({ sub: uid(n) })).toString('base64url')}.sig`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(info)); };

let asked = 0;
const supabase = http.createServer((req, res) => {
  asked += 1;
  req.resume();
  req.on('end', () => { const n = Number(JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub.slice(-12)); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(n > BODIES ? 'watch' : 'in')); });
}).listen(18791, '127.0.0.1');
const worker = await startWorker(PORT, { SUPABASE_URL: 'http://127.0.0.1:18791', SUPABASE_ANON_KEY: 'anon' }, null, 'rooms');

const layout = createBuiltInLayoutRegistry().get('nightclub');
let [sent, got, bytes] = [0, 0, 0];
const person = (n) => {
  const info = { userId: uid(n), displayName: `P${n}`, username: `p${n}`, avatarUrl: null, isHost: n === 1, isModerator: false, muted: false };
  const watching = n > BODIES;
  const transport = new CloudflareRelayTransport({
    url: `ws://127.0.0.1:${PORT}`, getAccessToken: async () => token(n),
    createSocket: (url, protocols) => { const ws = new WebSocket(url, protocols); const send = ws.send.bind(ws); ws.send = (d) => { if (d !== 'ping') sent += 1; send(d); }; ws.addEventListener('message', (e) => { if (e.data !== 'pong') { got += 1; bytes += e.data.length; } }); return ws; },
  });
  const rooms = { heartbeat: async () => ({ ok: true, value: { status: 'open', hostId: uid(1) } }), listMembers: async () => ({ ok: true, value: people }), leaveRoom: async () => ({ ok: true, value: true }), joinRoom: async () => ({ ok: false, code: 'unknown', message: '' }) };
  const joined = { room: { id: ROOM, venueId: 'nightclub', name: 'x', hostId: uid(1), access: 'public', status: 'open', capacity: 16, members: 16, eventId: null, createdAt: '' }, sessionId: 's', epoch: Date.now(), watching, members: people };
  const e = new WorldEngine({ layout, self: info, joined, transport, rooms });
  e.start();
  return e;
};
const people = Array.from({ length: BODIES }, (_, i) => ({ userId: uid(i + 1), displayName: `P${i + 1}`, username: `p${i + 1}`, avatarUrl: null, isHost: i === 0, isModerator: false, muted: false }));
const all = Array.from({ length: BODIES + WATCHERS }, (_, i) => person(i + 1));
for (let i = 0; i < 200 && !all.every((e) => e.getRenderState().connection === 'connected'); i += 1) await sleep(50);
check('fifty lines stand', all.every((e) => e.getRenderState().connection === 'connected'), all.map((e) => e.getRenderState().connection));

const b = layout.bounds;
const spot = () => ({ x: b.minX + Math.random() * (b.maxX - b.minX), z: b.minZ + Math.random() * (b.maxZ - b.minZ) });
const turn = all.map(() => 0);
const errors = { bodies: [], watchers: [] };
const jumps = [];
const seen = new Map();
let frames = 0;
await sleep(1500);
[sent, got, bytes] = [0, 0, 0];
const cpu = worker.cpu();
const t0 = Date.now();
while (Date.now() - t0 < SECONDS * 1000) {
  const now = Date.now();
  all.forEach((e, i) => {
    if (i < BODIES && now > turn[i]) {
      turn[i] = now + 1500 + Math.random() * 3500;
      if (i % 2) { const a = Math.random() * Math.PI * 2; e.setInput(Math.random() < 0.25 ? { dx: 0, dz: 0, run: false } : { dx: Math.sin(a), dz: Math.cos(a), run: false }); }
      else { const s = spot(); e.goNear(s.x, s.z, 0.6); }
    }
    e.tick();
  });
  frames += 1;
  if (frames % 5 === 0) {
    const real = all.slice(0, BODIES).map((e) => e.getRenderState().self);
    for (const [kind, list] of [['bodies', all.slice(0, 3)], ['watchers', all.slice(BODIES, BODIES + 3)]]) {
      for (const [k, e] of list.entries()) for (const p of e.getRenderState().others) {
        const r = real.find((q) => q.userId === p.userId);
        errors[kind].push(Math.hypot(r.x - p.x, r.z - p.z));
        const key = `${kind}${k}${p.userId}`;
        const before = seen.get(key);
        if (before) jumps.push(Math.hypot(p.x - before.x, p.z - before.z) / ((now - before.at) / 1000));
        seen.set(key, { x: p.x, z: p.z, at: now });
      }
    }
  }
  await sleep(25);
}
const s = (Date.now() - t0) / 1000;
const busy = (worker.cpu() - cpu) / s;
const at = (l, q) => l.toSorted((x, y) => x - y)[Math.floor((l.length - 1) * q)];
console.log(`     ${(sent / s).toFixed(0)} frames/s into the relay (${(sent / s / BODIES).toFixed(2)} a person), ${(got / s).toFixed(0)}/s out, ${(bytes / s / 1024 / 50).toFixed(2)} KB/s a phone; relay ${(busy * 100).toFixed(1)} % of one core; ${asked} questions to the database`);
console.log(`     drawn away from the real place: players ${at(errors.bodies, 0.5).toFixed(2)} m (95 %: ${at(errors.bodies, 0.95).toFixed(2)}), spectators ${at(errors.watchers, 0.5).toFixed(2)} m (95 %: ${at(errors.watchers, 0.95).toFixed(2)}); quickest movement on screen (99 %) ${at(jumps, 0.99).toFixed(1)} m/s`);
check('everybody sees all sixteen, nobody sees a spectator', all.every((e, i) => e.getRenderState().others.length === (i < BODIES ? BODIES - 1 : BODIES)), all.map((e) => e.getRenderState().others.length));
check('the spectators are counted', all.every((e) => e.watchers === WATCHERS), all.map((e) => e.watchers));
check('less than five frames a second from anybody', sent / s / BODIES < 5);
check('nobody is drawn far from where they are', at(errors.bodies, 0.95) < 1.6 && at(errors.watchers, 0.95) < 2.4);
check('people glide, they do not jump', at(jumps, 0.99) < 6);
check('nothing was refused as impossible', all.every((e) => Object.entries(e.receiver.dropped).every(([k, n]) => k === 'stale_seq' || k === 'unknown_player' || n === 0)), all.map((e) => e.receiver.dropped).filter((d) => Object.keys(d).length));
for (const e of all) e.dispose();
worker.stop();
supabase.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
