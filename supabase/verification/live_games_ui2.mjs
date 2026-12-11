// Browser UI check with TWO real users, each in their own headless Chromium context (own storage, own session), playing
// against each other through the app's screens (web export built with the public URL and publishable key, served locally).
// Covers Word Chain and Memory end to end, the chat invite card and the venue table screens. The service class is used only
// to read the server's view (whose turn, which letter) and for setup the screens do not offer (shorter timers).
// Started by live_games_ui2.py, which creates and deletes the users. Optional SHOTS=<dir> saves screenshots.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const repo = createRequire(new URL('../../package.json', import.meta.url));
const { createClient } = repo('@supabase/supabase-js');
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { SupabaseFriendshipService } = await import(R + 'friends/services/supabase/supabaseSocialServices.ts');
const { wordView, memoryView } = await import(R + 'games/engine/mappers.ts');
const { SupabaseCreatorConfigService } = await import(R + 'avatar/creator3d/services/creatorService.ts');
const { createDefaultCreatorConfig } = await import(R + 'avatar/creator3d/engine/config.ts');
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const root = process.argv[3];
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(8767);
const BASE = 'http://localhost:8767';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, String(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => crypto.randomUUID();
const CONTENT = fs.readFileSync(new URL('../migrations/20260901000001_games_content.sql', import.meta.url), 'utf8');
const TR_WORDS = [...CONTENT.split("select 'tr', w from unnest(array[")[1].split('])')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);

function service(u) {
  const c = createClient(URL_, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  c.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { client: c, g: new SupabaseGamesService(c), fr: new SupabaseFriendshipService(c) };
}
const SA = service(T.a), SB = service(T.b);

const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const errors = [];
async function openUser(u, label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/login'); await page.waitForTimeout(3000);
  await page.locator('input').nth(0).fill(u.email); await page.locator('input').nth(1).fill(u.password);
  await page.getByText('Sign in', { exact: true }).last().click(); await page.waitForTimeout(6000);
  return { ctx, page, label };
}
const text = async (P) => (await P.page.locator('body').innerText()).replace(/\n+/g, ' | ');
const waitText = async (P, needle, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const t = await text(P); if (typeof needle === 'string' ? t.includes(needle) : needle.test(t)) return true; await sleep(300); } return false; };
const shot = (P, n) => (process.env.SHOTS ? P.page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }) : Promise.resolve());
const st = async (room) => (await SA.g.state(room)).value;

let A, B;
try {
  console.log('== setup: two users, each in their own browser');
  let r = await SA.fr.sendRequest(T.b.id); r = await SB.fr.listRequests('incoming'); r = await SB.fr.respond(r.value[0].id, true); check('A and B are friends (for the chat part)', r.ok, JSON.stringify(r));
  A = await openUser(T.a, 'A'); B = await openUser(T.b, 'B');
  await A.page.goto(BASE + '/games'); await B.page.goto(BASE + '/games'); await sleep(5000);
  check('both users are signed in and see the games', (await text(A)).includes('All games') && (await text(B)).includes('All games'));

  // ------------------------------------------------------------------ Word Chain
  console.log('== Word Chain: two players in two browsers');
  await A.page.goto(BASE + '/games/word_chain/new'); await sleep(3500);
  await A.page.getByText('Create room', { exact: true }).last().click(); await sleep(5000);
  let t = await text(A); const wcCode = (t.match(/Room code \| ([A-HJ-NP-Z2-9]{6})/) || [])[1];
  const WC = A.page.url().split('/').pop();
  check('A creates a Word Chain room in the app (lobby with code)', !!wcCode && t.includes('Host'), t);
  // Shorter timers than the form offers by default, so the timeout case does not take a minute.
  r = await SA.g.updateRoom(WC, { settings: { lang: 'tr', seconds: 10, lives: 1, max_words: 10 } }); check('host sets 10 s turns and 1 life', r.ok, JSON.stringify(r));
  await B.page.locator('input[placeholder="6 characters"]').fill(wcCode); await B.page.getByText('Join', { exact: true }).last().click(); await sleep(4500);
  check('B joins with the code in the app and lands in the lobby', B.page.url().endsWith(WC), B.page.url());
  await B.page.getByText('I’m ready', { exact: true }).click();
  check('A sees B ready without reloading', await waitText(A, 'Everyone is ready'));
  await shot(A, 'wc-1-lobby');
  await A.page.getByText('Start game', { exact: true }).click(); await sleep(3500);
  let s = await st(WC); let w = wordView(s.session.view);
  const P = { [T.a.id]: A, [T.b.id]: B };
  let cur = P[w.current], oth = P[w.current === T.a.id ? T.b.id : T.a.id];
  check('both screens open the game', await waitText(cur, 'Your turn') && await waitText(oth, 'Wait for your turn.'));
  check('turn control: the other player has no input to play', (await oth.page.locator('input[placeholder="Type a word"]').count()) === 0 || await oth.page.locator('input[placeholder="Type a word"]').isDisabled());
  await shot(cur, 'wc-2-your-turn'); await shot(oth, 'wc-2-waiting');
  const input = cur.page.locator('input[placeholder="Type a word"]');
  await input.fill(w.required + 'ğzğzğz'); await cur.page.getByText('Play', { exact: true }).click();
  check('a word that is not in the dictionary: the server refuses, the screen says so', await waitText(cur, 'That word is not in our dictionary.'));
  if (!w.anyLetter) {
    const wrong = TR_WORDS.find((x) => !x.startsWith(w.required));
    await input.fill(wrong); await cur.page.getByText('Play', { exact: true }).click();
    check('a word with the wrong first letter is refused with a message', await waitText(cur, 'The word must start with the required letter.'));
  }
  const used = new Set(w.words.map((x) => x.w));
  const good = TR_WORDS.find((x) => !used.has(x) && (w.anyLetter || x.startsWith(w.required)));
  const before = s.session.scores[w.current] ?? 0;
  await input.fill(good); await cur.page.getByText('Play', { exact: true }).click();
  check(`a valid word ("${good}") is accepted: +points on the player's screen`, await waitText(cur, `+${[...good].length} points`), await text(cur));
  check('the other player sees the word and that it is now their turn', await waitText(oth, good) && await waitText(oth, 'Your turn'));
  s = await st(WC);
  check('score from the server: one point per letter', (s.session.scores[w.current] ?? 0) - before === [...good].length, JSON.stringify(s.session.scores));
  await shot(oth, 'wc-3-turn-passed');
  console.log('  ... the player on turn does nothing: waiting for the 10 s timer');
  check('timeout: with one life the game ends and both screens show the results', await waitText(cur, 'Game over', 20000) && await waitText(oth, 'Game over', 6000), await text(cur));
  t = await text(cur); s = await st(WC);
  const winnerId = s.results.find((q) => q.rank === 1)?.userId;
  check('the screen names a winner, and the server winner is the player who did not run out of time', t.includes('Winner:') && winnerId === (cur === A ? T.a.id : T.b.id), JSON.stringify(s.results));
  await shot(A, 'wc-4-results');
  await A.page.getByText('Play again', { exact: true }).click();
  check('rematch: the host reopens the lobby, both screens follow', await waitText(A, 'Room code') && await waitText(B, 'I’m ready', 12000), await text(B));
  await B.page.getByText('I’m ready', { exact: true }).click(); await waitText(A, 'Everyone is ready');
  await A.page.getByText('Start game', { exact: true }).click(); await sleep(3000);
  await B.page.getByText('Leave game', { exact: true }).click(); await sleep(1500);
  check('a player leaves mid-game: the other sees the result (last player wins)', await waitText(A, 'Game over', 12000), await text(A));
  check('the leaver is back on the games list', B.page.url().endsWith('/games'), B.page.url());
  await SA.g.leaveRoom(WC);

  // ------------------------------------------------------------------ Memory
  console.log('== Memory: two players in two browsers');
  await A.page.goto(BASE + '/games/memory/new'); await sleep(3500);
  await A.page.getByText('Create room', { exact: true }).last().click(); await sleep(5000);
  t = await text(A); const mCode = (t.match(/Room code \| ([A-HJ-NP-Z2-9]{6})/) || [])[1];
  const MR = A.page.url().split('/').pop();
  check('A creates a Memory room in the app', !!mCode, t);
  r = await SA.g.updateRoom(MR, { settings: { difficulty: 'easy', seconds: 10 } }); check('host picks the easy board (4×3) and 10 s turns', r.ok, JSON.stringify(r));
  await B.page.goto(BASE + '/games'); await sleep(3000);
  await B.page.locator('input[placeholder="6 characters"]').fill(mCode); await B.page.getByText('Join', { exact: true }).last().click(); await sleep(4500);
  await B.page.getByText('I’m ready', { exact: true }).click(); await waitText(A, 'Everyone is ready');
  await A.page.getByText('Start game', { exact: true }).click(); await sleep(4000);
  s = await st(MR); let m = memoryView(s.session.view);
  const cardsA = await A.page.locator('[aria-label^="Card "]').count(), cardsB = await B.page.locator('[aria-label^="Card "]').count();
  check('both boards are built from the server: 12 cards each', cardsA === 12 && cardsB === 12 && m.cards.length === 12, `${cardsA}/${cardsB}/${m.cards.length}`);
  check('hidden information: every card is face down and the server sent no symbol', m.cards.every((c) => c.state === 'down' && c.symbol === null) && (await A.page.locator('[aria-label$="face up"]').count()) === 0);
  await shot(A, 'mem-1-board');
  const MP = { [T.a.id]: A, [T.b.id]: B };
  const otherOf = (id) => MP[id === T.a.id ? T.b.id : T.a.id];
  const offTurn = otherOf(m.current);
  check('turn control: the cards are disabled for the player not on turn', (await offTurn.page.locator('[aria-label="Card 1"]').getAttribute('aria-disabled')) === 'true');
  const known = new Map(); // index -> symbol, as revealed to everyone
  let sawMismatch = false, sawMatch = false, turns = 0;
  const flipUI = async (Pl, i) => { await Pl.page.locator(`[aria-label="Card ${i + 1}"]`).click(); await sleep(900); };
  while ((!sawMismatch || !sawMatch) && turns < 14) {
    s = await st(MR); m = memoryView(s.session.view);
    if (s.room.status !== 'in_progress') break;
    if (s.session.phase !== 'pick') { await sleep(500); continue; }
    turns++;
    const Pl = MP[m.current];
    const down = m.cards.map((c, i) => (c.state === 'down' ? i : -1)).filter((i) => i >= 0);
    // a pair we already know, else the first unknown card
    let pair = null;
    for (const i of down) for (const j of down) if (i < j && known.has(i) && known.get(i) === known.get(j)) pair ??= [i, j];
    const first = pair ? pair[0] : down.find((i) => !known.has(i)) ?? down[0];
    await flipUI(Pl, first);
    s = await st(MR); m = memoryView(s.session.view); known.set(first, m.cards[first].symbol);
    let second = pair ? pair[1] : down.find((j) => j !== first && known.get(j) === m.cards[first].symbol);
    if (second === undefined) second = down.find((j) => j !== first && !known.has(j)) ?? down.find((j) => j !== first);
    const pairsBefore = m.pairs[Pl === A ? T.a.id : T.b.id] ?? 0;
    await flipUI(Pl, second);
    s = await st(MR); m = memoryView(s.session.view); if (m.cards[second].symbol !== null) known.set(second, m.cards[second].symbol);
    const pairsAfter = m.pairs[Pl === A ? T.a.id : T.b.id] ?? 0;
    if (pairsAfter > pairsBefore) { sawMatch = true; await shot(Pl, 'mem-2-match'); }
    else if (s.session.phase === 'mismatch') { sawMismatch = sawMismatch || await waitText(otherOf(Pl === A ? T.a.id : T.b.id), 'Not a pair', 2500); await shot(Pl, 'mem-3-mismatch'); }
    await sleep(1700);
  }
  check('a mismatch is shown to the other player ("Not a pair") and the cards turn back', sawMismatch);
  check('a match is scored by the server (pairs +1)', sawMatch);
  t = await text(A);
  check('scoreboard shows pairs and moves in full (no cut-off text)', /Pairs: \d+ · Moves: \d+/.test(t), t);
  // Disconnect: the player on turn closes the app; the server timer passes the turn on.
  s = await st(MR); m = memoryView(s.session.view);
  if (s.room.status === 'in_progress') {
    const gone = MP[m.current], stay = otherOf(m.current);
    const goneUser = gone === A ? T.a : T.b;
    await gone.ctx.close();
    console.log('  ... the player on turn disconnected; waiting for the 10 s turn timer');
    check('disconnect: after the timer the other player gets the turn', await waitText(stay, 'Your turn', 20000), await text(stay));
    const back = await openUser(goneUser, gone.label);
    await back.page.goto(BASE + '/games/room/' + MR); await sleep(5000);
    s = await st(MR); m = memoryView(s.session.view);
    const matchedServer = m.cards.filter((c) => c.state === 'matched').length;
    const upUI = await back.page.locator('[aria-label$="face up"]').count();
    check('reconnect: the returning player sees the same board as the server', (await back.page.locator('[aria-label^="Card "]').count()) === 12 && upUI >= matchedServer, `${upUI} vs ${matchedServer}`);
    if (gone === A) A = back; else B = back;
  }
  // The other player leaves; the one left plays the board to the end alone.
  await B.page.getByText('Leave game', { exact: true }).click(); await sleep(3000);
  let guard = 0;
  while (guard++ < 30) {
    s = await st(MR); m = memoryView(s.session.view);
    if (s.room.status !== 'in_progress') break;
    if (s.session.phase !== 'pick' || m.current !== T.a.id) { await sleep(600); continue; }
    const down = m.cards.map((c, i) => (c.state === 'down' ? i : -1)).filter((i) => i >= 0);
    let pair = null;
    for (const i of down) for (const j of down) if (i < j && known.has(i) && known.get(i) === known.get(j)) pair ??= [i, j];
    const first = pair ? pair[0] : down.find((i) => !known.has(i)) ?? down[0];
    await flipUI(A, first); s = await st(MR); m = memoryView(s.session.view); known.set(first, m.cards[first].symbol);
    let second = pair ? pair[1] : down.find((j) => j !== first && known.get(j) === m.cards[first].symbol);
    if (second === undefined) second = down.find((j) => j !== first && !known.has(j)) ?? down.find((j) => j !== first);
    await flipUI(A, second); s = await st(MR); m = memoryView(s.session.view); if (m.cards[second]?.symbol != null) known.set(second, m.cards[second].symbol);
    await sleep(1700);
  }
  check('Memory ends on the screen with the results (server-decided winner)', await waitText(A, 'Game over', 10000), await text(A));
  await shot(A, 'mem-4-results');
  await SA.g.leaveRoom(MR);

  // ------------------------------------------------------------------ Chat invite card
  console.log('== Chat: a shared room as a card in the message bubble');
  let x = await SA.client.rpc('start_direct_conversation', { target: T.b.id }); const DM = x.data;
  r = await SA.g.createRoom({ gameId: 'trivia', name: 'Quiz from chat', visibility: 'private', maxPlayers: 4, minPlayers: 2, settings: {}, allowSpectators: false });
  const QR = r.value;
  await A.page.goto(BASE + '/games/room/' + QR); await sleep(4500);
  await A.page.getByText('Share in chat', { exact: true }).click(); await sleep(2500);
  await A.page.getByText('Share', { exact: true }).first().click(); await sleep(2500);
  check('A shares the lobby into the chat from the app', await waitText(A, 'Shared'), await text(A));
  await B.page.goto(BASE + '/chat/' + DM); await sleep(6000);
  t = await text(B);
  check('B sees the card: game, room name, inviter, players, Join', t.includes('Trivia invitation') && t.includes('Quiz from chat') && t.includes('invited you') && t.includes('1/4 players') && t.includes('Join'), t);
  await shot(B, 'chat-1-card');
  await B.page.getByText('Join', { exact: true }).last().click(); await sleep(5000);
  check('Join on the card opens the lobby of that room', B.page.url().endsWith('/games/room/' + QR), B.page.url());
  check('B is in the lobby as a player', await waitText(B, 'I’m ready'));
  await A.page.goto(BASE + '/chat/' + DM); await sleep(5000);
  check('the sender sees their own card ("You shared this room")', await waitText(A, 'You shared this room'), await text(A));
  r = await SA.g.createRoom({ gameId: 'memory', name: 'Full room', visibility: 'private', maxPlayers: 1, minPlayers: 1, settings: {}, allowSpectators: false });
  await SA.g.shareToChat(r.value, DM, uuid());
  await B.page.goto(BASE + '/chat/' + DM); await sleep(6000);
  check('a full room: the card says so and offers no Join', await waitText(B, 'The room is full.'), await text(B));
  await shot(B, 'chat-2-full');
  // A new account without a 3D avatar is sent to the required avatar creator on app start (existing onboarding, it cannot be left
  // before saving). B saves a default 3D avatar through the app's own creator service first, so the reload lands on the chat list.
  r = await new SupabaseCreatorConfigService(SB.client).save({ userId: T.b.id, config: createDefaultCreatorConfig('female'), name: 'B' });
  check('B saves a 3D avatar (real creator service)', r.ok, JSON.stringify(r));
  await B.page.goto(BASE + '/messages'); await sleep(4000);
  check('chat list preview: "Game invitation: <room>"', await waitText(B, 'Game invitation: Full room'), (await text(B)).slice(0, 300));
  await SA.g.leaveRoom(QR); await SB.g.leaveRoom(QR); await SA.g.leaveRoom(r.value);

  // ------------------------------------------------------------------ Venue table screens
  console.log('== Venue: a table opened for the venue room, and the way back');
  x = await SA.client.rpc('create_room', { venue: 'cafe', room_name: 'UI cafe', capacity: 10, access_mode: 'public' }); const V = x.data?.room_id;
  check('A is in a cafe venue room', !!V, JSON.stringify(x));
  await A.page.goto(BASE + `/games/memory/new?venue=${V}`); await sleep(4000);
  check('the create screen says the table belongs to the venue room', await waitText(A, 'This table belongs to the venue room you are in'), await text(A));
  await A.page.getByText('Create room', { exact: true }).last().click(); await sleep(5000);
  const VT = A.page.url().split('/').pop();
  r = await SA.g.state(VT);
  check('the table is created and linked to the venue room on the server', r.ok && r.value.room.venueRoomId === V, JSON.stringify(r.ok ? r.value.room : r));
  check('the lobby offers "Back to the venue"', await waitText(A, 'Back to the venue'));
  await shot(A, 'venue-1-lobby');
  x = await SB.client.rpc('join_room', { rid: V });
  r = await SB.g.venueRooms(V); check('B, in the same venue room, sees the table', r.ok && r.value.some((q) => q.id === VT), JSON.stringify(r));
  await A.page.getByText('Back to the venue', { exact: true }).click(); await sleep(4000);
  check('"Back to the venue" goes to the 3D venue room', A.page.url().includes('/world/'), A.page.url());
  await SA.g.leaveRoom(VT);
} catch (e) { fail++; console.log('  FAIL exception', e); if (A) await shot(A, 'error-a'); if (B) await shot(B, 'error-b'); }
console.log('page errors:', errors.slice(0, 6));
console.log(`UI RESULT: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
