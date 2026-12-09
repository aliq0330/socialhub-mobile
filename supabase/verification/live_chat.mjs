// Runs the app's REAL chat, attachment, realtime and community service classes against the live project with four
// independent throwaway users (a, b, c, d), each with its own client and token. Created by live_chat.py, which also
// removes every conversation, community, file and user afterwards. Nothing here is mocked.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseChatService } = await import(R + 'chat/services/supabase/supabaseChatService.ts');
const { SupabaseAttachmentService } = await import(R + 'chat/services/supabase/supabaseAttachments.ts');
const { SupabaseRealtimeService } = await import(R + 'chat/services/supabase/supabaseRealtime.ts');
const { SupabaseCommunityService } = await import(R + 'communities/services/supabase/supabaseCommunityService.ts');
const { SupabaseFriendshipService } = await import(R + 'friends/services/supabase/supabaseSocialServices.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 300)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(100); } return cond(); };
const uuid = () => crypto.randomUUID();
const created = { conversations: [], communities: [], files: [] };   // for cleanup, written to the file named in argv[3]

const files = new Map();
const transport = async ({ url, headers, file }) => {
  const body = files.get(file.uri);
  const res = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': file.mimeType }, body });
  return { status: res.status, body: await res.text() };
};
function actor(u) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } }, realtime: { params: { eventsPerSecond: 40 } } });
  client.realtime.setAuth(u.token);
  // The auth object has no session (the token is only a header), so give the services one.
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  const attachments = new SupabaseAttachmentService({ client, supabaseUrl: URL_, anonKey: ANON, transport, randomId: uuid });
  return { ...u, client, chat: new SupabaseChatService(client, attachments, async () => u.id), att: attachments, rt: new SupabaseRealtimeService(client), com: new SupabaseCommunityService(client), fr: new SupabaseFriendshipService(client) };
}
const A = actor(T.a), B = actor(T.b), C = actor(T.c), D = actor(T.d);
const code = (r) => (r.ok ? 'ok' : r.error.code);
const track = (id) => { created.conversations.push(id); return id; };

console.log('== friendships (real service): A-B and A-C are friends, D is a stranger');
let r = await A.fr.sendRequest(B.id); check('A requests B', r.ok, r);
r = await B.fr.listRequests('incoming'); await B.fr.respond(r.value[0].id, true);
r = await A.fr.sendRequest(C.id); r = await C.fr.listRequests('incoming'); await C.fr.respond(r.value[0].id, true);
r = await B.fr.sendRequest(C.id); r = await C.fr.listRequests('incoming'); await C.fr.respond(r.value[0].id, true);

console.log('== direct messages');
r = await A.chat.startDirect(B.id); check('A opens a DM with B', r.ok, r); const DM = r.value; track(DM);
r = await B.chat.startDirect(A.id); check('B opening a DM with A returns the SAME conversation (one per pair)', r.ok && r.value === DM, r);
r = await A.chat.startDirect(A.id); check('DM with myself is refused', !r.ok, r);
r = await A.chat.startDirect(D.id); console.log('  info: DM A -> stranger D:', code(r)); const strangerDm = r.ok ? track(r.value) : null;
const m1 = uuid();
r = await A.chat.send({ conversationId: DM, type: 'text', content: 'hello from A', clientId: m1 }); check('A sends a text message', r.ok && r.value.content === 'hello from A' && r.value.id === m1, r);
const m1seq = r.ok ? r.value.seq : null;
r = await A.chat.send({ conversationId: DM, type: 'text', content: 'hello from A', clientId: m1 }); check('repeating the same clientId returns the same message, no duplicate', r.ok && r.value.id === m1 && r.value.seq === m1seq, r);
r = await B.chat.listMessages(DM); check('B sees exactly one message', r.ok && r.value.items.length === 1, r);
r = await B.chat.send({ conversationId: DM, type: 'text', content: 'hi A', clientId: uuid(), replyToId: m1 }); check('B replies (reply preview)', r.ok && r.value.replyTo?.id === m1, r);
const m2 = r.ok ? r.value.id : null;
r = await B.chat.edit(m1, 'hacked'); check("B cannot edit A's message", !r.ok, r);
r = await A.chat.edit(m1, 'hello (edited)'); check('A edits own message', r.ok && r.value.editedAt !== null, r);
r = await A.chat.toggleReaction(m2, '❤️'); check('A reacts ❤️ to B', r.ok && r.value === true, r);
r = await A.chat.toggleReaction(m2, '🤡'); check('an emoji outside the allowed set is refused', !r.ok, r);
r = await A.chat.toggleReaction(m2, '❤️'); check('second toggle removes the reaction', r.ok && r.value === false, r);
r = await A.chat.pin(m2, true); check('A pins a message', r.ok, r);
r = await B.chat.listPinned(DM); check('B sees the pinned message', r.ok && r.value.length === 1, r);
r = await B.chat.search(DM, { term: 'edited' }); check('search finds the edited text', r.ok && r.value.length === 1, r);
r = await B.chat.search(DM, { term: 'zzzz-none' }); check('search with no match is empty', r.ok && r.value.length === 0, r);
r = await A.chat.remove(m2); check("A cannot delete B's message in a DM", !r.ok, r);
const m3 = uuid();
r = await A.chat.send({ conversationId: DM, type: 'text', content: 'to delete', clientId: m3 }); r = await A.chat.remove(m3); check('A soft-deletes own message', r.ok, r);
r = await B.chat.listMessages(DM); const deleted = r.ok ? r.value.items.find((m) => m.id === m3) : null; check('deleted message shows no content to B', !!deleted && deleted.deletedAt !== null && !deleted.content, deleted);
r = await A.chat.send({ conversationId: DM, type: 'text', content: '', clientId: uuid() }); check('empty text message is refused', !r.ok, r);
r = await A.chat.send({ conversationId: DM, type: 'text', content: 'x'.repeat(5000), clientId: uuid() }); check('over-long message is refused', !r.ok, r);

console.log('== receipts');
r = await B.chat.listMessages(DM); const top = Math.max(...r.value.items.map((m) => m.seq));
r = await B.chat.markDelivered(DM, top); check('B marks delivered', r.ok, r);
r = await B.chat.markRead(DM, top); check('B marks read', r.ok, r);
r = await A.chat.receipts(DM); check('A sees B read up to the top', r.ok && r.value.readUpTo[B.id] === top && r.value.deliveredUpTo[B.id] === top, r);
r = await B.client.from('user_privacy_settings').update({ show_read_receipts: false }).eq('user_id', B.id).select();
check('B switches read receipts off (own column grant)', !r.error && r.data.length === 1, r);
r = await A.chat.receipts(DM); check('with B hidden, A no longer sees when B read (null) but still sees delivered', r.ok && r.value.readUpTo[B.id] === null && r.value.deliveredUpTo[B.id] === top, r);
r = await B.chat.receipts(DM); check('B hides its own view of others read state as well', r.ok && r.value.readUpTo[A.id] === null, r);
r = await B.client.from('user_privacy_settings').update({ show_read_receipts: true }).eq('user_id', B.id).select();
r = await A.client.from('user_privacy_settings').update({ show_read_receipts: false }).eq('user_id', B.id).select(); check("A cannot change B's privacy settings", !r.error ? r.data.length === 0 : true, r);

console.log('== attacks on the DM by an outsider (D) and by direct table access');
r = await D.chat.listMessages(DM); check('D cannot list the DM messages', !r.ok || r.value.items.length === 0, r);
r = await D.chat.send({ conversationId: DM, type: 'text', content: 'intruder', clientId: uuid() }); check('D cannot post in the DM', !r.ok, r);
r = await D.chat.getConversation(DM); check('D cannot open the DM details', !r.ok, r);
r = await D.client.from('messages').select('id').eq('conversation_id', DM); check('D direct SELECT on messages returns nothing', !r.error && r.data.length === 0, r);
r = await D.client.from('messages').insert({ id: uuid(), conversation_id: DM, sender_id: D.id, type: 'text', content: 'direct insert' }); check('D direct INSERT into messages is denied', !!r.error, r);
r = await A.client.from('messages').insert({ id: uuid(), conversation_id: DM, sender_id: A.id, type: 'text', content: 'member direct insert' }); check('even a member cannot INSERT directly (must use send_message)', !!r.error, r);
r = await A.client.from('messages').update({ content: 'rewritten' }).eq('id', m1).select(); check('even the author cannot UPDATE messages directly', !!r.error || r.data.length === 0, r);
r = await A.client.from('conversation_members').insert({ conversation_id: DM, user_id: D.id, role: 'member' }); check('a member cannot add someone through the table', !!r.error, r);
r = await D.client.from('conversation_user_state').select('*').eq('conversation_id', DM); check("D cannot read others' read pointers", !r.error && r.data.length === 0, r);
r = await D.chat.markRead(DM, 9999); check('D cannot move a read pointer in a conversation it is not in', !r.ok, r);
r = await D.chat.report(m1, 'spam'); check('D cannot report a message it cannot see', !r.ok, r);
r = await D.chat.listConversations('all'); check('D conversation list does not contain the DM', r.ok && !r.value.some((c) => c.id === DM), r);

console.log('== blocking');
r = await C.chat.startDirect(A.id); const DMC = r.ok ? track(r.value) : null; check('C opens a DM with A', r.ok, r);
r = await A.client.rpc('block_user', { target: C.id }); console.log('  info: block rpc:', r.error ? r.error.message : 'ok');
r = await C.chat.send({ conversationId: DMC, type: 'text', content: 'after block', clientId: uuid() }); check('a blocked user cannot send into the DM', !r.ok, r);
r = await A.chat.send({ conversationId: DMC, type: 'text', content: 'blocker can not either', clientId: uuid() }); check('the blocker cannot send while the block is active', !r.ok, r);
r = await A.client.rpc('unblock_user', { target: C.id }); check('A unblocks C', !r.error, r);
r = await A.chat.send({ conversationId: DMC, type: 'text', content: 'blocking ended the friendship, so this stays refused', clientId: uuid() }); console.log('  info: send after unblock without friendship:', code(r));
r = await A.fr.sendRequest(C.id); r = await C.fr.listRequests('incoming'); r = await C.fr.respond(r.value[0].id, true); check('A and C become friends again', r.ok, r);

globalThis.__ctx = { A, B, C, D, check, sleep, until, uuid, track, code, created, files, DM, m1, m2, top };
try { await (await import('./live_chat_part2.mjs')).run(globalThis.__ctx); }
catch (e) { fail++; console.log('  FAIL script crashed:', e?.stack ?? e); }
finally { fs.writeFileSync(process.argv[3] ?? '/dev/null', JSON.stringify(created)); }
console.log(`\nRESULT: ${pass + (globalThis.__p2?.pass ?? 0)} passed, ${fail + (globalThis.__p2?.fail ?? 0)} failed`);
process.exit(fail + (globalThis.__p2?.fail ?? 0) ? 1 : 0);
