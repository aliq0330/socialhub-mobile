// Proves, against the REAL project, that private room channels only work for room members and that
// Broadcast + Presence reach other members. Throwaway users come from live_realtime.py.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 300)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (u) => { const c = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } }, realtime: { params: { eventsPerSecond: 40 } } }); c.realtime.setAuth(u.token); return c; };
const { a, b, c } = T; const A = mk(a), B = mk(b), C = mk(c);
const rpc = async (cl, fn, args) => { const { data, error } = await cl.rpc(fn, args); return { data, error }; };

const room = await rpc(A, 'create_room', { venue: 'cafe', room_name: 'RT probe', capacity: 5, access_mode: 'public' });
check('A creates room', !!room.data?.room_id, room.error); const R = room.data.room_id;
check('B joins', !!(await rpc(B, 'join_room', { rid: R })).data?.room_id);

function open(cl, user, topic, handlers = {}) {
  return new Promise((resolve) => {
    const ch = cl.channel(topic, { config: { private: true, broadcast: { self: false, ack: false }, presence: { key: user.id } } });
    const state = { ch, status: null, got: [], presence: [] };
    ch.on('broadcast', { event: 'move' }, (m) => state.got.push(m.payload));
    ch.on('presence', { event: 'sync' }, () => { state.presence = Object.keys(ch.presenceState()); });
    ch.subscribe((s, e) => { state.status = s; state.error = e; if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) resolve(state); });
    setTimeout(() => resolve(state), 12000);
  });
}
console.log('== private channel authorisation');
const sa = await open(A, a, `room:${R}`); check('member A subscribes', sa.status === 'SUBSCRIBED', [sa.status, sa.error?.message]);
const sb = await open(B, b, `room:${R}`); check('member B subscribes', sb.status === 'SUBSCRIBED', [sb.status, sb.error?.message]);
const sc = await open(C, c, `room:${R}`); check('NON-member C is refused', sc.status !== 'SUBSCRIBED', sc.status);
console.log('== presence');
await sa.ch.track({ uid: a.id, name: 'A' }); await sb.ch.track({ uid: b.id, name: 'B' }); await sleep(2500);
check('A sees both members in presence', sa.presence.includes(a.id) && sa.presence.includes(b.id), sa.presence);
check('B sees both members in presence', sb.presence.includes(a.id) && sb.presence.includes(b.id), sb.presence);
console.log('== broadcast');
const t0 = Date.now();
const sendTimes = [];
for (let i = 0; i < 20; i++) { const s0 = Date.now(); await sa.ch.send({ type: 'broadcast', event: 'move', payload: { seq: i, x: i, sentAt: s0 } }); sendTimes.push(Date.now() - s0); await sleep(70); }
await sleep(1500);
console.log(`  info: send() call took p50=${sendTimes.sort((x, y) => x - y)[10]}ms`);
check('B received the movement broadcasts', sb.got.length >= 18, sb.got.length);
check('movement arrives in order', sb.got.every((p, i, arr) => i === 0 || p.seq > arr[i - 1].seq));
check('A (self:false) did not receive its own', sa.got.length === 0, sa.got.length);
const lat = sb.got.map((p) => Date.now() - p.sentAt).sort((x, y) => x - y);
console.log(`  info: ${sb.got.length}/20 received over ${Date.now() - t0} ms; one-way delay-ish sample p50=${lat[Math.floor(lat.length / 2)]}ms (includes clock + sleep skew)`);
console.log('== a non-member cannot inject');
const bad = C.channel(`room:${R}`, { config: { private: true } });
let badStatus = null; await new Promise((res) => { bad.subscribe((s) => { badStatus = s; if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) res(); }); setTimeout(res, 8000); });
check('C cannot join the private channel to inject', badStatus !== 'SUBSCRIBED', badStatus);
console.log('== leaving the room');
await rpc(B, 'leave_room', { rid: R }); await sleep(300);
B.removeChannel(sb.ch); await sleep(500);
const sb2 = await open(B, b, `room:${R}`); check('after leaving, B can no longer subscribe', sb2.status !== 'SUBSCRIBED', sb2.status);
console.log('== presence cleanup on disconnect');
await sa.ch.unsubscribe(); await sleep(500);
await A.removeAllChannels(); await B.removeAllChannels(); await C.removeAllChannels();
console.log(`\nRESULT: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
