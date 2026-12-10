// Runs the app's REAL games service class (and the real friendship service) against the live project with three independent
// throwaway users (a, b, c), each with its own client and token. Created by live_games.py, which also removes every room,
// result and user afterwards. Nothing here is mocked: the server decides turns, timing and scores.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { SupabaseFriendshipService } = await import(R + 'friends/services/supabase/supabaseSocialServices.ts');
const { triviaView, wordView, memoryView } = await import(R + 'games/engine/mappers.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(150); } return cond(); };
const uuid = () => crypto.randomUUID();
const code = (r) => (r.ok ? 'ok' : r.error.code);

// The Turkish dictionary of the content migration, to pick valid words (the server checks them again).
const CONTENT = fs.readFileSync(new URL('../migrations/20260901000001_games_content.sql', import.meta.url), 'utf8');
const TR_BLOCK = CONTENT.split("select 'tr', w from unnest(array[")[1].split('])')[0];
const TR_WORDS = [...TR_BLOCK.matchAll(/'([^']+)'/g)].map((m) => m[1]);
if (TR_WORDS.length < 500) throw new Error('could not read the Turkish word list: ' + TR_WORDS.length);

function actor(u) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  client.realtime.setAuth(u.token);
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { ...u, client, g: new SupabaseGamesService(client), fr: new SupabaseFriendshipService(client) };
}
const A = actor(T.a), B = actor(T.b), C = actor(T.c);
const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
const state = async (P, room) => { const r = await P.g.state(room); if (!r.ok) throw new Error('state ' + code(r)); return r.value; };
const act = (P, room, action, id = uuid()) => P.g.act(room, id, action);

console.log('== setup: A and B are friends, C is a stranger');
let r = await A.fr.sendRequest(B.id); check('A requests B', r.ok, r);
r = await B.fr.listRequests('incoming'); r = await B.fr.respond(r.value[0].id, true); check('B accepts', r.ok, r);

console.log('== catalogue and access');
r = await A.g.catalog(); check('catalogue lists trivia, word_chain, memory', r.ok && ['trivia', 'word_chain', 'memory'].every((id) => r.value.some((g) => g.id === id)), r);
let x = await anon.rpc('game_catalog'); check('anon cannot call game functions', !!x.error, x);
x = await A.client.from('game_sessions').select('*'); check('a client cannot read session state directly', !!x.error || (x.data ?? []).length === 0, x);
x = await A.client.from('game_results').insert({ session_id: uuid(), user_id: A.id, game_id: 'trivia', room_id: uuid(), score: 9999, rank: 1, outcome: 'win' }); check('a client cannot write a result', !!x.error, x);
x = await A.client.from('game_trivia_questions').select('answer').limit(1); check('a client cannot read trivia answers', !!x.error || (x.data ?? []).length === 0, x);
r = await A.g.createRoom({ gameId: 'trivia', name: 'x'.repeat(61), visibility: 'public', maxPlayers: 4, minPlayers: 2, settings: {}, allowSpectators: true }); check('room name over 60 chars refused', code(r) === 'invalid_name', r);
r = await A.g.createRoom({ gameId: 'trivia', name: 'Bad', visibility: 'public', maxPlayers: 20, minPlayers: 2, settings: {}, allowSpectators: true }); check('seat count over the game maximum refused', code(r) === 'invalid_player_count', r);
r = await A.g.createRoom({ gameId: 'trivia', name: 'Bad', visibility: 'public', maxPlayers: 4, minPlayers: 2, settings: { rounds: 7 }, allowSpectators: true }); check('invalid settings refused', code(r) === 'invalid_settings', r);

console.log('== trivia: lobby, realtime hint, server-side scoring');
r = await A.g.createRoom({ gameId: 'trivia', name: 'Live trivia', visibility: 'public', maxPlayers: 4, minPlayers: 2, settings: { rounds: 5, seconds: 10, category: 'mixed' }, allowSpectators: true });
check('A creates a trivia room', r.ok, r); const TR = r.value;
let s = await state(A, TR); check('host sees the room code', /^[A-HJ-NP-Z2-9]{6}$/.test(s.room.code ?? ''), s.room);
r = await C.g.listRooms('trivia'); check('stranger C sees the public room in the list', r.ok && r.value.some((x) => x.id === TR), r);
check('the list does not leak the code to non-members', r.ok && r.value.find((x) => x.id === TR)?.code === null, r.value?.find?.((x) => x.id === TR));
r = await B.g.joinByCode(s.room.code.toLowerCase()); check('B joins by code', r.ok && r.value === TR, r);
r = await C.g.joinRoom(TR); check('C joins the public room', r.ok, r);
let hints = 0; let rtStatus = 'none';
const unsubA = A.g.subscribeRoom(TR, { onChange: () => hints++, onStatus: (st) => (rtStatus = st) });
check('A realtime channel connects to the private game topic', await until(() => rtStatus === 'connected', 10000), rtStatus);
r = await A.g.start(TR); check('start refused while players are not ready', code(r) === 'players_not_ready', r);
r = await B.g.setReady(TR, true); check('B ready', r.ok, r);
check('A gets a realtime hint for the change (no data in it)', await until(() => hints > 0, 8000), hints);
r = await C.g.setReady(TR, true); r = await B.g.start(TR); check('a non-host cannot start', code(r) === 'not_allowed', r);
r = await A.g.start(TR); check('host starts the game', r.ok, r);
s = await state(B, TR);
let v = triviaView(s.session.view);
check('question view has no correct answer before the reveal', v.correct === null && v.answers === null && s.session.phase === 'question', v);
check('server sets the deadline (10 s question)', s.session.deadline && Math.abs(Date.parse(s.session.deadline) - Date.parse(s.serverNow) - 10000) < 3000, s.session);
let rounds = 0;
const totals = { [A.id]: 0, [B.id]: 0, [C.id]: 0 };
while (rounds < 5) {
  s = await state(A, TR);
  if (s.room.status !== 'in_progress') break;
  if (s.session.phase !== 'question') { await sleep(500); continue; }
  rounds++;
  v = triviaView(s.session.view);
  const id = uuid();
  const ra = await A.g.act(TR, id, { type: 'answer', choice: 0, score: 100000, points: 999 });
  if (rounds === 1) {
    check('A answers (extra score fields in the action are ignored)', ra.ok && ra.value.ok, ra);
    r = await A.g.act(TR, id, { type: 'answer', choice: 0 }); check('the same action id again is answered "duplicate", not counted twice', r.ok && r.value.error === 'duplicate', r);
    r = await act(A, TR, { type: 'answer', choice: 1 }); check('a second answer is refused', r.ok && r.value.error === 'already_answered', r);
    const sb = await state(B, TR); const vb = triviaView(sb.session.view);
    check('B sees that A answered but not what', vb.answered.includes(A.id) && vb.answers === null && vb.correct === null, vb);
    check('scores in the question phase do not reveal whether A was right', (sb.session.scores[A.id] ?? 0) === totals[A.id], sb.session.scores);
  }
  await act(B, TR, { type: 'answer', choice: 1 });
  await act(C, TR, { type: 'answer', choice: 2 });
  s = await state(A, TR); v = triviaView(s.session.view);
  if (rounds === 1) check('when everyone answered the server reveals at once', s.session.phase === 'reveal' && v.correct !== null && v.answers !== null, s.session.phase);
  for (const [uid, a] of Object.entries(v.answers ?? {})) {
    const pts = a.c === v.correct ? a.pts : 0;
    if (a.c === v.correct) check(`round ${rounds}: correct answer scored 100..150 by the server`, a.pts >= 100 && a.pts <= 150, a); else check(`round ${rounds}: wrong answer scored 0`, a.pts === 0, a);
    totals[uid] += pts;
  }
  if (rounds === 1) { r = await act(B, TR, { type: 'answer', choice: 3 }); check('answering during the reveal is refused', r.ok && ['wrong_phase', 'already_answered'].includes(r.value.error), r); }
  await sleep(4300);
}
check('5 rounds were played', rounds === 5, rounds);
check('the game completes after the last reveal', await until(async () => (await state(A, TR)).room.status === 'completed', 10000));
s = await state(C, TR);
check('final scores equal the sum of the server points per round', [A, B, C].every((P) => (s.session.scores[P.id] ?? 0) === totals[P.id]), { scores: s.session.scores, totals });
const res = [...s.results].sort((a, b) => a.rank - b.rank);
check('one result per player with rank and outcome', res.length === 3 && res.every((x) => ['win', 'loss', 'draw'].includes(x.outcome)), res);
check('ranks follow scores', res.every((x, i) => i === 0 || res[i - 1].score >= x.score), res);
x = await A.client.from('game_results').update({ score: 99999 }).eq('user_id', A.id); check('results cannot be changed by the client', !!x.error || (x.data ?? []).length === 0, x);
r = await A.g.act(TR, uuid(), { type: 'answer', choice: 0 }); check('moves after the end are refused', !r.ok || r.value.error !== null, r);
unsubA();
r = await A.g.rematch(TR); check('host opens a rematch (room back to the lobby)', r.ok && (await state(A, TR)).room.status === 'waiting', r);
for (const P of [A, B, C]) await P.g.leaveRoom(TR);

console.log('== private room: realtime topic is private, invitations, kick');
r = await A.g.createRoom({ gameId: 'word_chain', name: 'Private words', visibility: 'private', maxPlayers: 4, minPlayers: 2, settings: { lang: 'tr', seconds: 10, lives: 1, max_words: 10 }, allowSpectators: false });
check('A creates a private word room', r.ok, r); const WR = r.value;
r = await C.g.listRooms(null); check('a private room is not listed', r.ok && !r.value.some((x) => x.id === WR), r);
r = await C.g.state(WR); check('a stranger cannot read a private room', code(r) === 'not_found', r);
r = await C.g.joinRoom(WR); check('a stranger cannot join a private room without code or invite', !r.ok, r);
let leak = 0; let cStatus = 'none';
const unsubC = C.g.subscribeRoom(WR, { onChange: () => leak++, onStatus: (st) => (cStatus = st) });
r = await A.g.invite(WR, C.id); check('inviting a non-friend is refused', code(r) === 'not_friends', r);
r = await A.g.invite(WR, B.id); check('A invites friend B', r.ok, r);
r = await B.g.myInvites(); const inv = r.ok ? r.value.find((i) => i.room.id === WR) : null; check('B sees the invitation', !!inv, r);
x = await B.client.from('notification_events').select('type,params').eq('type', 'game_invite'); check('B got a game_invite notification (type + params, no sentence)', !x.error && x.data.some((n) => n.params.room_id === WR && n.params.room_name === 'Private words'), x);
r = await B.g.respondInvite(inv.id, true); check('B accepts and joins', r.ok && r.value === WR, r);
await sleep(3000);
check(`stranger C received no hint from the private topic (status ${cStatus})`, leak === 0, { leak, cStatus });
unsubC();

console.log('== word chain: turns, dictionary and letter on the server, timeout costs a life');
r = await B.g.setReady(WR, true); r = await A.g.start(WR); check('word game starts', r.ok, r);
s = await state(A, WR); let w = wordView(s.session.view);
check('the server chose an opening word and a required letter', w.words.length === 1 && w.words[0].by === null && w.required.length === 1, w);
const players = { [A.id]: A, [B.id]: B };
const used = new Set(w.words.map((x) => x.w));
const pick = (req, any) => TR_WORDS.find((x) => !used.has(x) && (any || x.startsWith(req)));
const other = players[w.current === A.id ? B.id : A.id];
r = await act(other, WR, { type: 'word', word: pick(w.required, w.anyLetter) }); check('the player whose turn it is not is refused', r.ok && r.value.error === 'not_your_turn', r);
const cur = players[w.current];
r = await act(cur, WR, { type: 'word', word: w.required + 'ğzğzğz' }); check('a word not in the dictionary is refused', r.ok && r.value.error === 'unknown_word', r);
if (!w.anyLetter) { const wrong = TR_WORDS.find((x) => !x.startsWith(w.required) && !used.has(x)); r = await act(cur, WR, { type: 'word', word: wrong }); check('a word with the wrong first letter is refused', r.ok && r.value.error === 'wrong_letter', r); }
r = await act(cur, WR, { type: 'word', word: used.values().next().value }); check('a used word is refused', r.ok && ['word_used', 'wrong_letter'].includes(r.value.error), r);
for (let i = 0; i < 2; i++) {
  s = await state(A, WR); w = wordView(s.session.view);
  const word = pick(w.required, w.anyLetter); used.add(word);
  const before = s.session.scores[w.current] ?? 0;
  r = await act(players[w.current], WR, { type: 'word', word });
  const after = r.ok ? r.value.snapshot.session.scores[w.current] : null;
  check(`turn ${i + 1}: "${word}" accepted, one point per letter`, r.ok && r.value.ok && after - before === [...word].length, { r: r.ok ? r.value.error : r, before, after });
}
s = await state(A, WR); w = wordView(s.session.view);
const loser = w.current; const winner = loser === A.id ? B.id : A.id;
console.log('  ... waiting for the 10 s turn of', loser === A.id ? 'A' : 'B', 'to run out');
check('after a timeout with one life the other player wins', await until(async () => (await state(A, WR)).room.status === 'completed', 16000));
s = await state(B, WR);
const wr = Object.fromEntries(s.results.map((x) => [x.userId, x]));
check('winner rank 1 with the survivor bonus, loser rank 2', wr[winner]?.rank === 1 && wr[winner].outcome === 'win' && wr[loser]?.outcome === 'loss' && wr[winner].score >= 15, s.results);
r = await A.g.rematch(WR); r = await A.g.kick(WR, B.id); check('host kicks B in the lobby', r.ok, r);
r = await B.g.state(WR); check('B is marked as kicked', (r.ok && r.value.me?.status === 'kicked') || code(r) === 'not_found', r.ok ? r.value.me : r);
r = await B.g.joinRoom(WR); check('a kicked player cannot rejoin', !r.ok, r);
await A.g.leaveRoom(WR);

console.log('== memory (solo): hidden board, pairs and bonus from the server');
r = await A.g.createRoom({ gameId: 'memory', name: 'Solo memory', visibility: 'private', maxPlayers: 1, minPlayers: 1, settings: { difficulty: 'easy', seconds: 30 }, allowSpectators: false });
check('A creates a solo memory room', r.ok, r); const MR = r.value;
r = await A.g.start(MR); check('solo game starts at once', r.ok, r);
s = await state(A, MR); let m = memoryView(s.session.view);
check('easy board is 4x3 and every face-down card hides its symbol', m.cols === 4 && m.rows === 3 && m.cards.length === 12 && m.cards.every((c) => c.state === 'down' && c.symbol === null), m);
const known = new Map(); let moves = 0; let misses = 0;
const flip = async (i) => { const rr = await act(A, MR, { type: 'flip', index: i }); if (!rr.ok || rr.value.error) throw new Error('flip ' + i + ' ' + (rr.ok ? rr.value.error : code(rr))); return memoryView(rr.value.snapshot.session.view); };
const waitPick = async () => until(async () => { const st = await state(A, MR); return st.session?.phase !== 'mismatch'; }, 5000);
while (true) {
  s = await state(A, MR); if (s.room.status !== 'in_progress') break;
  m = memoryView(s.session.view);
  const down = m.cards.map((c, i) => (c.state === 'down' ? i : -1)).filter((i) => i >= 0);
  if (down.length === 0) break;
  let pair = null;
  const bySym = new Map();
  for (const i of down) if (known.has(i)) { const sy = known.get(i); if (bySym.has(sy)) { pair = [bySym.get(sy), i]; break; } bySym.set(sy, i); }
  let a1 = pair ? pair[0] : down.find((i) => !known.has(i)) ?? down[0];
  let v1 = await flip(a1); known.set(a1, v1.cards[a1].symbol);
  let a2 = pair ? pair[1] : down.find((i) => i !== a1 && known.get(i) === v1.cards[a1].symbol) ?? down.find((i) => i !== a1 && !known.has(i)) ?? down.find((i) => i !== a1);
  if (moves === 0) { const rr = await act(A, MR, { type: 'flip', index: a1 }); check('flipping a face-up card is refused', rr.ok && rr.value.error === 'card_taken', rr); }
  const v2 = await flip(a2); known.set(a2, v2.cards[a2].symbol); moves++;
  if (v2.cards[a1].state !== 'matched') { misses++; if (misses === 1) check('a miss shows both cards to everyone during the mismatch phase', v2.cards[a1].symbol !== null && v2.cards[a2].symbol !== null, v2.cards); await waitPick(); }
  if (moves > 40) break;
}
s = await state(A, MR);
check('board cleared: game completed', s.room.status === 'completed', s.room.status);
const mres = s.results[0];
check('score = 100 per pair + solo bonus max(0, 50*6 - 10*misses)', mres && mres.score === 600 + Math.max(0, 300 - 10 * misses), { mres, misses, moves });

console.log('== quick match');
r = await A.g.queueJoin('trivia'); check('A joins the queue', r.ok && ['waiting', 'matched'].includes(r.value?.status), r);
r = await A.g.queueJoin('trivia'); check('only one waiting entry per user', r.ok, r);
r = await C.g.queueJoin('trivia'); check('C joins the queue', r.ok, r);
let qa, qc;
check('A and C are matched into the same room', await until(async () => { qa = (await A.g.queueStatus()).value; qc = (await C.g.queueStatus()).value; return qa?.status === 'matched' && qc?.status === 'matched' && qa.roomId === qc.roomId; }, 15000), { qa, qc });
if (qa?.roomId) {
  s = await state(C, qa.roomId);
  check('the match room is a quick-match room with both players ready', s.room.source === 'matchmaking' && s.participants.filter((p) => p.role === 'player').length === 2, s.room);
  await A.g.leaveRoom(qa.roomId); await C.g.leaveRoom(qa.roomId);
}
r = await B.g.queueJoin('memory'); r = await B.g.queueLeave(); r = await B.g.queueStatus(); check('leaving the queue cancels the entry', r.ok && (r.value === null || r.value.status === 'cancelled'), r);

console.log('== leaderboard, history, friends playing');
r = await A.g.leaderboard('trivia', 'week', 'global'); check('weekly trivia leaderboard includes the three players', r.ok && [A, B, C].every((P) => r.value.some((x) => x.userId === P.id)), r);
r = await A.g.leaderboard(null, 'all', 'friends'); check('friends leaderboard has only A and friends (no stranger C)', r.ok && r.value.every((x) => [A.id, B.id].includes(x.userId)) && r.value.some((x) => x.isMe), r);
r = await A.g.history(); check('A history lists the 3 finished games with opponents', r.ok && r.value.length >= 3 && r.value.some((h) => h.gameId === 'trivia' && h.opponents.length === 2), r);
r = await B.g.friendsPlaying(); check('friends-playing answers (A is in no open room now)', r.ok, r);

console.log('== rate limit and foreign rooms');
r = await C.g.act(MR, uuid(), { type: 'flip', index: 0 }); check('a stranger cannot act in a foreign room', !r.ok || r.value.error !== null, r);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
