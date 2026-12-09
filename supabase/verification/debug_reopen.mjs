import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (u) => { const c = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } }, realtime: { params: { eventsPerSecond: 40 } } }); c.realtime.setAuth(u.token); return c; };
const A = mk(T.a);
const room = await A.rpc('create_room', { venue: 'cafe', room_name: 'dbg', capacity: 5, access_mode: 'public' });
const R = room.data.room_id; console.log('room', R, room.error?.message);
function open(label, priv = true) {
  return new Promise((resolve) => {
    const ch = A.channel(`room:${R}`, { config: { private: priv, broadcast: { self: false }, presence: { key: T.a.id } } });
    const t0 = Date.now();
    ch.subscribe((s, e) => { console.log(`  [${label}] +${Date.now() - t0}ms status=${s}`, e?.message ?? ''); if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) resolve(ch); });
    setTimeout(() => resolve(ch), 15000);
  });
}
console.log('1. first open'); let ch = await open('first');
console.log('2. removeChannel then reopen'); await A.removeChannel(ch); await sleep(500); console.log('   socket connected?', A.realtime.isConnected()); ch = await open('after-remove');
console.log('3. realtime.disconnect() then reopen'); await A.removeChannel(ch); A.realtime.disconnect(); await sleep(500); console.log('   socket connected?', A.realtime.isConnected()); ch = await open('after-disconnect');
console.log('4. disconnect while channel is open, then reopen new channel without removing');
A.realtime.disconnect(); await sleep(1500); console.log('   old channel state', ch.state, 'socket connected?', A.realtime.isConnected());
await A.removeChannel(ch); ch = await open('after-disconnect-open');
console.log('5. postgres_changes on room_messages');
const got = [];
const pc = A.channel('chat-dbg').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `room_id=eq.${R}` }, (p) => got.push(p.new?.body));
await new Promise((res) => { pc.subscribe((s, e) => { console.log('  [pg] status', s, e?.message ?? ''); if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) res(); }); setTimeout(res, 15000); });
await sleep(1500);
const sent = await A.rpc('post_message', { rid: R, message: 'pg test' }); console.log('  post_message', sent.error?.message ?? 'ok');
await sleep(5000); console.log('  received via postgres_changes:', got);
await A.rpc('leave_room', { rid: R });
await A.removeAllChannels(); process.exit(0);
