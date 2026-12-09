// REAL multi-user test of the world engine + Supabase adapters against the LIVE project.
// Three throwaway users (created by live_realtime.py) each run an actual WorldEngine with the actual
// SupabaseRoomService / SupabaseRealtimeTransport / SupabaseChatService in this Node process.
// This is real backend + real Supabase Realtime, but ONE machine and ONE sandbox network path: it is not a
// multi-device test and its latencies include the sandbox proxy (do not quote them as real-world latency).
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import { WorldEngine } from '../../src/features/world/engine/worldEngine.ts';
import { createBuiltInLayoutRegistry } from '../../src/features/world/engine/registry.ts';
import { SupabaseRoomService } from '../../src/features/world/services/supabase/supabaseRoomService.ts';
import { SupabaseRealtimeTransport } from '../../src/features/world/services/supabase/supabaseTransport.ts';
import { SupabaseChatService } from '../../src/features/world/services/supabase/supabaseChat.ts';
import { RoomAvatarCache } from '../../src/features/world/services/supabase/supabaseAvatars.ts';

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i)?.slice(0, 300)); } };
const info = (s) => console.log('  info:', s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (fn()) return Date.now() - t0; } catch {} await sleep(step); } return -1; }

const layouts = createBuiltInLayoutRegistry();
const layout = layouts.get('park');
const mkClient = (u) => { // `accessToken` makes every request AND every (re)join of a Realtime channel use the user's JWT, like a signed-in app session does.
  const c = createClient(URL_, ANON, { accessToken: async () => u.token, realtime: { params: { eventsPerSecond: 40 } } }); return c; };

const users = { a: T.a, b: T.b, c: T.c };
const ctx = {};
for (const [k, u] of Object.entries(users)) {
  const client = mkClient(u);
  ctx[k] = { u, client, rooms: new SupabaseRoomService(client), chat: new SupabaseChatService(client), avatars: new RoomAvatarCache(client), events: [], engine: null };
}
const ticker = setInterval(() => { for (const c of Object.values(ctx)) c.engine?.tick(); }, 33);

function startEngine(k, joined) {
  const c = ctx[k];
  const me = { userId: c.u.id, username: c.u.username, displayName: c.u.username, avatarUrl: null, isHost: false, isModerator: false, muted: false };
  c.engine = new WorldEngine({ layout, self: me, joined, transport: new SupabaseRealtimeTransport(c.client), rooms: c.rooms, heartbeatMs: 3000 });
  c.events = [];
  c.engine.on((e) => c.events.push({ ...e, at: Date.now() }));
  c.engine.start();
  return c.engine;
}
const see = (k, id) => ctx[k].engine.getRenderState().others.find((p) => p.userId === id);
const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

console.log('== create / join (backend)');
const created = await ctx.a.rooms.createRoom({ venueId: 'park', name: 'Engine live test', capacity: 10, access: 'public' });
check('A creates a room', created.ok, created);
const R = created.value.room.id;
const jb = await ctx.b.rooms.joinRoom(R); const jc = await ctx.c.rooms.joinRoom(R);
check('B and C join', jb.ok && jc.ok, [jb.ok, jc.ok]);
check('members are listed with names (B sees A and B; C sees all three)', jb.value.members.length === 2 && jc.value.members.length === 3 && jc.value.members.every((m) => m.username && m.displayName), [jb.value?.members, jc.value?.members]);
check('join epochs are increasing (A<B<C)', created.value.epoch < jb.value.epoch && jb.value.epoch < jc.value.epoch, [created.value.epoch, jb.value.epoch, jc.value.epoch]);

console.log('== engines connect over real Supabase Realtime');
const t0 = Date.now();
startEngine('a', created.value); startEngine('b', jb.value); startEngine('c', jc.value);
const connectedIn = await until(() => ['a', 'b', 'c'].every((k) => ctx[k].engine.getRenderState().connection === 'connected'), 20000);
check('all three engines reach "connected"', connectedIn >= 0, ['a', 'b', 'c'].map((k) => ctx[k].engine.getRenderState().connection));
info(`connected after ${Date.now() - t0} ms (sandbox network)`);
const seenAll = await until(() => ['a', 'b', 'c'].every((k) => ctx[k].engine.getRenderState().others.length === 2), 20000);
check('presence: everyone sees the other two', seenAll >= 0, ['a', 'b', 'c'].map((k) => ctx[k].engine.getRenderState().others.length));
info(`everyone visible after ${Date.now() - t0} ms`);

console.log('== movement sync');
const startA = ctx.a.engine.getRenderState().self;
await sleep(1500); // let initial states arrive
const tMove = Date.now();
ctx.a.engine.setInput({ dx: 1, dz: 0, run: false });
const firstMove = await until(() => { const p = see('b', ctx.a.u.id); return p && p.x - startA.x > 0.3; }, 15000, 50);
check('B sees A start moving', firstMove >= 0, see('b', ctx.a.u.id));
info(`time from A pressing the stick to B seeing 0.3 m of movement: ${Date.now() - tMove} ms (includes sandbox proxy)`);
await sleep(3000);
ctx.a.engine.setInput({ dx: 0, dz: 0, run: false });
await sleep(4000);
const truth = ctx.a.engine.getRenderState().self;
const bSees = see('b', ctx.a.u.id), cSees = see('c', ctx.a.u.id);
check('A actually walked several metres', truth.x - startA.x > 3, truth.x - startA.x);
check('B converges to A\'s true position (< 0.5 m)', bSees && dist(bSees, truth) < 0.5, bSees && dist(bSees, truth));
check('C converges to A\'s true position (< 0.5 m)', cSees && dist(cSees, truth) < 0.5, cSees && dist(cSees, truth));
check('B shows A as idle after stopping', bSees?.animation === 'idle', bSees?.animation);

console.log('== animation / emote sync');
const tEmote = Date.now();
check('A waves', ctx.a.engine.emote('wave') === true);
const gotWave = await until(() => ctx.b.events.some((e) => e.type === 'emote' && e.emoteId === 'wave' && !e.self) && ctx.c.events.some((e) => e.type === 'emote' && e.emoteId === 'wave' && !e.self), 15000, 50);
check('B and C receive the wave', gotWave >= 0);
check('B renders A with the wave animation', see('b', ctx.a.u.id)?.animation === 'wave', see('b', ctx.a.u.id)?.animation);
info(`emote delivery incl. sandbox proxy: ${Date.now() - tEmote} ms`);

console.log('== invalid data from a room member is dropped by the receiver');
const evil = ctx.c.client.channel(`room:${R}`, { config: { private: true, broadcast: { self: false }, presence: { key: 'raw-' + ctx.c.u.id } } });
await new Promise((res) => { evil.subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) res(); }); setTimeout(res, 8000); });
const before = Object.values(ctx.b.engine.receiver.dropped).reduce((n, v) => n + v, 0);
const posBefore = see('b', ctx.a.u.id);
for (const payload of [{ v: 1, u: ctx.a.u.id, e: 9e15, s: 1, x: 1e9, z: 0, r: 0, m: 'w' }, { v: 1, u: ctx.a.u.id, e: 9e15, s: 2, x: 'x', z: 0, r: 0, m: 'w' }, { junk: true }, { v: 1, u: ctx.a.u.id, e: 9e15, s: 3, x: null, z: 0, r: 0, m: 'w' }]) await evil.send({ type: 'broadcast', event: 'move', payload });
await sleep(3000);
const after = Object.values(ctx.b.engine.receiver.dropped).reduce((n, v) => n + v, 0);
check('B dropped the forged/invalid packets', after - before >= 3, { before, after, dropped: ctx.b.engine.receiver.dropped });
const posAfter = see('b', ctx.a.u.id);
check('A\'s avatar on B did not move', posBefore && posAfter && dist(posBefore, posAfter) < 0.3);
await ctx.c.client.removeChannel(evil);

console.log('== in-room chat (real backend)');
const got = []; const removed = [];
const unsub = ctx.b.chat.subscribe(R, { onMessage: (m) => got.push(m), onRemoved: (id) => removed.push(id) });
await sleep(2500);
const m1 = await ctx.a.chat.send(R, 'hello from A 👋');
check('A posts a message', m1.ok, m1);
const rx = await until(() => got.some((m) => m.body.startsWith('hello from A')), 15000, 100);
check('B receives it through Postgres Changes', rx >= 0, got);
const hist = await ctx.c.chat.history(R);
check('C loads history with the message', hist.ok && hist.value.some((m) => m.body.startsWith('hello from A')), hist);
let limited = 0; for (let i = 0; i < 8; i++) { const r = await ctx.a.chat.send(R, 'spam ' + i); if (!r.ok && r.code === 'rate_limited') limited++; }
check('server rate-limits spam (5 per 10 s)', limited >= 1, limited);
check('too-long messages are refused', (await ctx.a.chat.send(R, 'x'.repeat(501))).ok === false);
const del = await ctx.a.chat.remove(m1.value.id);
check('host (moderator) deletes a message', del.ok, del);
const hist2 = await ctx.c.chat.history(R);
check('deleted message disappears from history', hist2.ok && !hist2.value.some((m) => m.id === m1.value.id), hist2);
const nonModDel = await ctx.b.chat.remove((await ctx.b.chat.history(R)).value.find((m) => m.userId === ctx.a.u.id)?.id ?? '0');
check('a regular member cannot delete someone else\'s message', nonModDel.ok === false, nonModDel);
unsub();

console.log('== avatars');
const av = await ctx.b.avatars.refresh(R);
check('room avatar lookup works for members', av.ok, av);
info(`avatars returned: ${av.ok ? av.value.length : '-'} (throwaway users have no avatar -> fallback avatar is used)`);
const av2 = await ctx.b.avatars.refresh(R);
check('second refresh does not re-decode unchanged avatars', av2.ok && av2.value.length === 0);

console.log('== disconnect / reconnect');
ctx.b.client.realtime.disconnect();
const bDown = await until(() => ctx.b.engine.getRenderState().connection !== 'connected', 15000, 50);
check('B notices the dropped socket', bDown >= 0, ctx.b.engine.getRenderState().connection);
const bBack = await until(() => ctx.b.engine.getRenderState().connection === 'connected' && ctx.b.engine.getRenderState().others.length === 2, 60000, 200);
check('B reconnects by itself and sees both players again', bBack >= 0, [ctx.b.engine.getRenderState().connection, ctx.b.engine.getRenderState().others.length]);
info(`reconnected after ${bBack} ms (backoff + sandbox)`);
const aSeesB = await until(() => !!see('a', ctx.b.u.id), 20000);
check('A sees B again after the reconnect', aSeesB >= 0);

console.log('== background / foreground');
ctx.c.engine.appBackgrounded();
const cGone = await until(() => !see('a', ctx.c.u.id), 20000, 100);
check('while C is backgrounded the others stop seeing C', cGone >= 0);
ctx.c.engine.appForegrounded();
const cBack = await until(() => ctx.c.engine.getRenderState().connection === 'connected' && !!see('a', ctx.c.u.id), 30000, 100);
check('C returns after foregrounding (same session, no rejoin)', cBack >= 0, ctx.c.engine.getRenderState().connection);

console.log('== moderation: kick');
const tKick = Date.now();
const kick = await ctx.a.rooms.kick(R, ctx.c.u.id);
check('host kicks C (backend)', kick.ok, kick);
ctx.a.engine.announceKick(ctx.c.u.id);
const cKicked = await until(() => ctx.c.engine.getRenderState().ended === 'kicked' || ctx.c.engine.getRenderState().ended === 'removed', 30000, 100);
check('C is told it was removed (broadcast or heartbeat)', cKicked >= 0, ctx.c.engine.getRenderState().ended);
info(`C learned of the kick after ${Date.now() - tKick} ms; reason=${ctx.c.engine.getRenderState().ended}`);
const reJoin = await ctx.c.rooms.joinRoom(R);
check('a kicked user cannot immediately rejoin (5-minute ban)', !reJoin.ok && reJoin.code === 'banned', reJoin);
const nonHostKick = await ctx.b.rooms.kick(R, ctx.a.u.id);
check('a regular member cannot kick the host', !nonHostKick.ok && nonHostKick.code === 'forbidden', nonHostKick);

console.log('== second device replaces the first session');
const second = await ctx.b.rooms.joinRoom(R);
check('B joins the same room again (second device)', second.ok, second);
const bReplaced = await until(() => ctx.b.engine.getRenderState().ended === 'replaced', 20000, 100);
check('the first session of B ends with "replaced"', bReplaced >= 0, ctx.b.engine.getRenderState().ended);
ctx.b.engine.dispose();
startEngine('b', second.value);
check('B continues on the new session', (await until(() => ctx.b.engine.getRenderState().connection === 'connected', 20000)) >= 0);

console.log('== host leaves');
await ctx.a.engine.leave();
const hostMoved = await until(() => ctx.b.events.some((e) => e.type === 'host_changed'), 20000, 100);
check('host role moves to the remaining member', hostMoved >= 0, ctx.b.events.filter((e) => e.type === 'host_changed'));
const rs = await ctx.b.rooms.listRooms('park');
check('the room stays open with B in it', rs.ok && rs.value.some((r) => r.id === R && r.members === 1), rs);

console.log('== room closes when the last person leaves');
await ctx.b.engine.leave();
await sleep(500);
const rs2 = await ctx.b.rooms.listRooms('park');
check('room no longer listed', rs2.ok && !rs2.value.some((r) => r.id === R), rs2);

clearInterval(ticker);
for (const c of Object.values(ctx)) { c.engine?.dispose(); await c.client.removeAllChannels(); }
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
