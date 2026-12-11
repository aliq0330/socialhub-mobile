// Phase 7 continuation, live. The app's REAL games service class and chat mappers against the live project with three
// independent throwaway users (a, b, c), each with its own client and token. Created and cleaned up by
// live_games_integration.py. Nothing is mocked: the server decides who may see or join, turns, timing and scores.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { SupabaseFriendshipService } = await import(R + 'friends/services/supabase/supabaseSocialServices.ts');
const { wordView, memoryView } = await import(R + 'games/engine/mappers.ts');
const { mapMessagePage } = await import(R + 'chat/domain/mappers.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(200); } return cond(); };
const uuid = () => crypto.randomUUID();
const code = (r) => (r.ok ? 'ok' : r.error.code);
const rpcErr = (x) => String(x.error?.message ?? '');

const CONTENT = fs.readFileSync(new URL('../migrations/20260901000001_games_content.sql', import.meta.url), 'utf8');
const TR_WORDS = [...CONTENT.split("select 'tr', w from unnest(array[")[1].split('])')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);

function actor(u) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  client.realtime.setAuth(u.token);
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { ...u, client, g: new SupabaseGamesService(client), fr: new SupabaseFriendshipService(client) };
}
const A = actor(T.a), B = actor(T.b), C = actor(T.c);
const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
const state = async (P, room) => { const r = await P.g.state(room); if (!r.ok) throw new Error('state ' + code(r)); return r.value; };

console.log('== setup: A and B are friends, C is a stranger');
let r = await A.fr.sendRequest(B.id); check('A requests B', r.ok, r);
r = await B.fr.listRequests('incoming'); r = await B.fr.respond(r.value[0].id, true); check('B accepts', r.ok, r);
let x = await anon.rpc('game_venue_rooms', { venue_room: uuid() }); check('anon cannot call the venue functions', !!x.error, x);
x = await anon.rpc('game_chat_invite', { message: uuid() }); check('anon cannot call the chat invite function', !!x.error, x);

console.log('== venue tables (Virtual Venue + game engine, separate state)');
x = await A.client.rpc('create_room', { venue: 'cafe', room_name: 'Live cafe', capacity: 10, access_mode: 'public' });
check('A opens a cafe venue room and is inside', !x.error && x.data?.room_id, x); const V = x.data?.room_id;
x = await B.client.rpc('join_room', { rid: V }); check('B enters the venue room', !x.error, x);
r = await C.g.venueRooms(V); check('C (not in the venue) cannot list its tables', code(r) === 'not_in_venue', r);
r = await C.g.createVenueRoom(V, { gameId: 'memory', name: 'Sneaky', visibility: 'private', maxPlayers: 2, settings: {} }); check('C cannot open a table there', code(r) === 'not_in_venue', r);
r = await A.g.createVenueRoom(V, { gameId: 'memory', name: 'Cafe memory', visibility: 'private', maxPlayers: 2, settings: { difficulty: 'easy', seconds: 15 } });
check('A opens a memory table in the venue', r.ok, r); const VT = r.value;
r = await B.g.venueRooms(V); check('B sees the table, without the code', r.ok && r.value.length === 1 && r.value[0].id === VT && r.value[0].code === null, r);
r = await C.g.joinRoom(VT); check('the table is private: C cannot join it by id', code(r) === 'not_allowed', r);
r = await C.g.joinVenueRoom(VT); check('nor through the venue while not in it', code(r) === 'not_in_venue', r);
r = await B.g.joinVenueRoom(VT); check('B joins the table from the venue', r.ok && r.value === VT, r);
let s = await state(B, VT); check('B gets the link back to the venue', s.room.venueRoomId === V, s.room);
r = await B.g.joinVenueRoom(VT); check('joining again is a reconnect, same room', r.ok && r.value === VT, r);
let hints = 0, rt = 'none';
const unsubB = B.g.subscribeRoom(VT, { onChange: () => hints++, onStatus: (st) => (rt = st) });
check('B realtime channel connects to the table topic', await until(() => rt === 'connected', 10000), rt);
r = await B.g.setReady(VT, true); r = await A.g.start(VT); check('the table starts on the normal engine', r.ok, r);
check('B gets a realtime hint (no data in it)', await until(() => hints > 0, 8000), hints);
s = await state(A, VT); let m = memoryView(s.session.view);
check('memory cards face down on the venue table (no symbols sent)', m.cards.length === 12 && m.cards.every((c) => c.state === 'down' && c.symbol === null), m.cards.slice(0, 4));
const P = { [A.id]: A, [B.id]: B };
const cur = P[m.current], other = P[m.current === A.id ? B.id : A.id];
const [r1, r2] = await Promise.all([cur.g.act(VT, uuid(), { type: 'flip', index: 0 }), other.g.act(VT, uuid(), { type: 'flip', index: 1 })]);
check('two players move at the same moment: only the player whose turn it is counts', r1.ok && r1.value.ok && r2.ok && r2.value.error === 'not_your_turn', { r1: r1.ok && r1.value.error, r2: r2.ok && r2.value.error });
const aid = uuid();
const [d1, d2] = await Promise.all([cur.g.act(VT, aid, { type: 'flip', index: 2 }), cur.g.act(VT, aid, { type: 'flip', index: 2 })]);
const outs = [d1, d2].map((q) => (q.ok ? (q.value.ok ? 'ok' : q.value.error) : q.error.code)).sort();
check('the same move sent twice at once is applied once', outs[0] === 'duplicate' && outs[1] === 'ok', outs);
s = await state(A, VT);
check('one session version step per applied move (no double apply)', s.session.version >= 2 && s.session.version <= 3, s.session.version);
const fake = await cur.g.act(VT, uuid(), { type: 'flip', index: 3, score: 9999, pairs: 99 });
s = await state(A, VT);
check('a fake score in a move is ignored', Object.values(s.session.scores).every((v) => v < 100), s.session.scores);
r = await B.g.leaveRoom(VT);
s = await state(A, VT);
check('a player leaving mid-game: the other plays on alone (memory) or the game ends', s.session?.active?.length === 1 || s.room.status === 'completed', { st: s.room.status, active: s.session?.active });
r = await A.g.leaveRoom(VT);
r = await A.g.state(VT);
check('everyone left: the table is closed', code(r) === 'not_found' || ['cancelled', 'completed'].includes(r.value?.room.status), r.ok ? r.value.room.status : r);
r = await B.g.venueRooms(V); check('a closed table disappears from the venue list', r.ok && !r.value.some((t) => t.id === VT), r);
const late = await A.g.act(VT, uuid(), { type: 'flip', index: 5 });
check('a move after the table closed is refused', !late.ok || late.value.ok === false, late.ok ? late.value.error : late.error.code);
x = await B.client.rpc('leave_room', { rid: V }); x = await A.client.rpc('leave_room', { rid: V });
unsubB();

console.log('== word chain: concurrency, timeout (expired move), reconnect with stale state');
r = await A.g.createRoom({ gameId: 'word_chain', name: 'Live words', visibility: 'friends', maxPlayers: 2, minPlayers: 2, settings: { lang: 'tr', seconds: 10, lives: 1, max_words: 10 }, allowSpectators: false });
check('A opens a friends-only word chain room', r.ok, r); const WR = r.value;
r = await C.g.joinRoom(WR); check('stranger C cannot join a friends room', code(r) === 'not_allowed', r);
r = await B.g.joinRoom(WR); check('friend B joins', r.ok, r);
await B.g.setReady(WR, true); r = await A.g.start(WR); check('word game starts', r.ok, r);
s = await state(A, WR); let w = wordView(s.session.view);
const used = new Set(w.words.map((q) => q.w));
const pick = (req, any) => TR_WORDS.find((q) => !used.has(q) && (any || q.startsWith(req)));
const WP = { [A.id]: A, [B.id]: B };
const word = pick(w.required, w.anyLetter); used.add(word);
const [w1, w2] = await Promise.all([WP[w.current].g.act(WR, uuid(), { type: 'word', word }), WP[w.current === A.id ? B.id : A.id].g.act(WR, uuid(), { type: 'word', word })]);
// The server serialises the two requests under the session lock: the second is judged against the new state, so it is refused as
// not_your_turn (it came first but was not on turn) or wrong_letter / word_used (it came after the turn passed to that player).
check('both players send the same word at once: the player on turn is accepted, the other refused',
  w1.ok && w1.value.ok && w2.ok && ['not_your_turn', 'wrong_letter', 'word_used'].includes(w2.value.error), { w1: w1.ok && w1.value.error, w2: w2.ok && w2.value.error });
const stale = s.session.version;
s = await state(A, WR); w = wordView(s.session.view);
check('the word was added exactly once', w.words.filter((q) => q.w === word).length === 1 && s.session.version === stale + 1, { words: w.words, v: s.session.version, stale });
check('a reconnecting client gets a newer version than its stale copy', s.session.version > stale, { stale, now: s.session.version });
r = await WP[w.current].g.joinRoom(WR); check('rejoining after a drop keeps the seat (reconnect)', r.ok && r.value === WR, r);
const slow = WP[w.current];
console.log('  ... waiting 11 s for the turn to expire (server clock)');
await sleep(11500);
const expired = await slow.g.act(WR, uuid(), { type: 'word', word: pick(w.required, w.anyLetter) });
check('a move after its deadline is refused (the server applied the timeout first)', expired.ok && expired.value.ok === false, expired.ok ? expired.value.error : expired);
s = await state(A, WR);
check('the timeout ended the 1-life game: completed with results', s.room.status === 'completed' && s.results.length === 2, { st: s.room.status, res: s.results.length });
const lateWord = await A.g.act(WR, uuid(), { type: 'word', word: 'elma' });
check('a move after the end is refused (game not in progress)', code(lateWord) === 'not_in_progress' || (lateWord.ok && lateWord.value.error === 'not_in_progress'), lateWord.ok ? lateWord.value.error : lateWord);

console.log('== chat sharing (existing chat, server-checked card and join)');
x = await A.client.rpc('start_direct_conversation', { target: B.id }); check('A and B have a direct chat', !x.error, x); const DM = x.data;
r = await A.g.createRoom({ gameId: 'trivia', name: 'Quiz in chat', visibility: 'private', maxPlayers: 3, minPlayers: 2, settings: { rounds: 5 }, allowSpectators: false });
check('A opens a private trivia room', r.ok, r); const QR = r.value;
r = await B.g.shareToChat(QR, DM, uuid()); check('B (not in the room) cannot share it', code(r) === 'not_allowed', r);
r = await C.g.shareToChat(QR, DM, uuid()); check('C (not in the chat) cannot post into it', code(r) !== 'ok', r);
const cid = uuid();
r = await A.g.shareToChat(QR, DM, cid); check('A shares the room into the chat', r.ok && r.value === cid, r);
r = await A.g.shareToChat(QR, DM, cid); check('a retried share returns the same message', r.ok && r.value === cid, r);
x = await B.client.rpc('list_messages', { cid: DM }); const page = mapMessagePage(x.data);
const inv = page.items.find((q) => q.id === cid);
check('B reads it with the chat mapper as a game invite (room id + game id only)', inv?.type === 'game_invite' && inv.gameInvite?.roomId === QR && inv.gameInvite?.gameId === 'trivia', inv);
check('exactly one invite message after the retry', page.items.filter((q) => q.type === 'game_invite').length === 1, page.items.length);
x = await B.client.rpc('send_message', { cid: DM, mtype: 'game_invite', content: 'fake', meta: { room_id: QR, game_id: 'trivia' } });
check('a forged game invite through send_message is refused', !!x.error, x);
r = await B.g.chatInvite(cid); check('B card: open, 1/3, from A, no code', r.ok && r.value.state === 'open' && r.value.players === 1 && r.value.maxPlayers === 3 && r.value.sender?.id === A.id && !('code' in r.value), r);
r = await C.g.chatInvite(cid); check('C (not in the chat) cannot read the card', code(r) === 'not_found', r);
r = await C.g.joinFromChat(cid); check('C cannot join through the message id', code(r) === 'not_found', r);
r = await C.g.joinRoom(QR); check('the room id alone does not open the private room', code(r) === 'not_allowed', r);
r = await B.g.joinFromChat(cid); check('B joins from the card', r.ok && r.value === QR, r);
r = await B.g.chatInvite(cid); check('B card now: joined', r.ok && r.value.state === 'joined', r);
x = await B.client.from('notification_events').select('type, message_id').eq('message_id', cid);
check('B got the in-app notification of the message (no push)', !x.error && x.data.length === 1, x);
await B.g.setReady(QR, true); r = await A.g.start(QR); check('the shared room plays normally', r.ok, r);
r = await B.g.chatInvite(cid); check('card after start for a member: joined', r.ok && r.value.state === 'joined', r);
r = await A.g.shareToChat(QR, DM, uuid()); check('a room that is playing cannot be shared', code(r) === 'game_in_progress', r);
await A.g.leaveRoom(QR); await B.g.leaveRoom(QR);
r = await A.g.createRoom({ gameId: 'memory', name: 'Full table', visibility: 'private', maxPlayers: 1, minPlayers: 1, settings: {}, allowSpectators: false });
const FR = r.value; const fid = uuid(); r = await A.g.shareToChat(FR, DM, fid);
r = await B.g.chatInvite(fid); check('full room: card says full', r.ok && r.value.state === 'full', r);
r = await B.g.joinFromChat(fid); check('full room: join refused', code(r) === 'room_full', r);
await A.g.leaveRoom(FR);
r = await B.g.chatInvite(fid); check('ended room: card says closed', r.ok && r.value.state === 'closed', r);
r = await B.g.joinFromChat(fid); check('ended room: join refused', code(r) === 'room_closed', r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
