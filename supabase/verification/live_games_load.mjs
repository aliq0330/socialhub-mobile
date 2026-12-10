// Phase 7 continuation, live: a small load run that copies what the app does, to count real traffic instead of guessing.
// 8 independent throwaway users play 4 rooms at the same time (3 two-player Memory rooms, 1 two-player Word Chain room).
// Every simulated phone uses the app's REAL service class and the app's own sync rules (engine/sync.ts): a private realtime
// channel per room whose hints trigger one state fetch at a time, safety-net polling at pollInterval(), and a fetch just
// after each server deadline, exactly like hooks/useGameRoom.ts. Nothing is mocked; the server decides everything.
// Also: one player drops off the network for longer than a turn and comes back, a burst of moves hits the rate limit,
// and an abandoned lobby is cleaned up. Created and cleaned up by live_games_load.py, which also reads the server-side
// counts (realtime messages written per room topic, game_events rows) for the report.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { wordView, memoryView } = await import(R + 'games/engine/mappers.ts');
const { pollInterval, isNewer, clockOffset, msLeft } = await import(R + 'games/engine/sync.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = process.argv[3];
const URL_ = 'https://pdpbrxwvgbejshnalryq.supabase.co', ANON = 'sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(200); } return cond(); };
const uuid = () => crypto.randomUUID();
const code = (r) => (r.ok ? 'ok' : r.error.code);
const CONTENT = fs.readFileSync(new URL('../migrations/20260901000001_games_content.sql', import.meta.url), 'utf8');
const TR_WORDS = [...CONTENT.split("select 'tr', w from unnest(array[")[1].split('])')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);

function actor(u, label) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  client.realtime.setAuth(u.token);
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { ...u, label, client, g: new SupabaseGamesService(client) };
}
const P = Object.keys(T).sort().map((k) => actor(T[k], k));

/** One phone on one room screen: the same rules as hooks/useGameRoom.ts, with counters. */
class Phone {
  constructor(p, room) {
    Object.assign(this, { p, room, snap: null, offset: 0, rt: 'connecting', online: true, inFlight: false, again: false, timers: [] });
    this.n = { hint: 0, state: 0, stateByHint: 0, stateByPoll: 0, stateByDeadline: 0, act: 0, stale: 0, errors: 0 };
    this.cause = 'start';
  }
  accept(s) { if (isNewer(s, this.snap)) { this.snap = s; this.armDeadline(); } else this.n.stale++; }
  async refresh(cause) {
    if (!this.online) return;
    if (this.inFlight) { this.again = true; return; }
    this.inFlight = true;
    try {
      do {
        this.again = false; this.n.state++;
        if (cause === 'hint') this.n.stateByHint++; else if (cause === 'poll') this.n.stateByPoll++; else if (cause === 'deadline') this.n.stateByDeadline++;
        const t0 = Date.now(); const r = await this.p.g.state(this.room);
        if (r.ok) { this.offset = clockOffset(r.value.serverNow, t0, Date.now()); this.accept(r.value); } else this.n.errors++;
        cause = 'hint';
      } while (this.again && this.online);
    } finally { this.inFlight = false; }
  }
  connect() {
    this.online = true; this.rt = 'connecting';
    this.unsub = this.p.g.subscribeRoom(this.room, { onChange: () => { this.n.hint++; void this.refresh('hint'); }, onStatus: (s) => (this.rt = s) });
    void this.refresh('start');
    const loop = () => {
      const ms = pollInterval(this.snap, this.rt === 'connected');
      if (ms === null || !this.online) return;
      this.pollTimer = setTimeout(() => { void this.refresh('poll'); loop(); }, ms);
    };
    loop();
  }
  armDeadline() {
    clearTimeout(this.deadlineTimer);
    const d = this.snap?.session?.status === 'in_progress' ? this.snap.session.deadline : null;
    const left = msLeft(d, this.offset, Date.now());
    if (left !== null && this.online) this.deadlineTimer = setTimeout(() => void this.refresh('deadline'), left + 300);
  }
  disconnect() { this.online = false; this.unsub?.(); clearTimeout(this.pollTimer); clearTimeout(this.deadlineTimer); this.rt = 'closed'; }
  async act(action) {
    this.n.act++;
    const r = await this.p.g.act(this.room, uuid(), action);
    if (r.ok) this.accept(r.value.snapshot); else this.n.errors++;
    return r;
  }
}

const out = { rooms: {}, phones: {}, notes: [] };
const save = () => fs.writeFileSync(OUT, JSON.stringify(out));
const known = new Map(); // per room: index -> symbol, learned only from what the server showed

async function setupRoom(host, guest, gameId, settings, name) {
  let r = await host.g.createRoom({ gameId, name, visibility: 'private', maxPlayers: 2, minPlayers: 2, settings, allowSpectators: false });
  if (!r.ok) throw new Error('create ' + code(r));
  const room = r.value; const s = (await host.g.state(room)).value;
  r = await guest.g.joinByCode(s.room.code); if (!r.ok) throw new Error('join ' + code(r));
  out.rooms[room] = { game: gameId, players: [host.label, guest.label] }; save();
  return room;
}

// A player bot: acts only when the snapshot on ITS phone says it is its turn (as a person would).
async function memoryBot(ph, stopAt) {
  const k = known.get(ph.room) ?? new Map(); known.set(ph.room, k);
  while (Date.now() < stopAt) {
    await sleep(350);
    const s = ph.snap; if (!ph.online || !s) continue;
    if (s.room.status !== 'in_progress') { if (['completed', 'cancelled', 'expired'].includes(s.room.status)) return; continue; }
    const m = memoryView(s.session.view);
    m.cards.forEach((c, i) => { if (c.symbol !== null) k.set(i, c.symbol); });
    if (m.current !== ph.p.id || s.session.phase !== 'pick') continue;
    const up = m.cards.findIndex((c) => c.state === 'up');
    const down = m.cards.map((c, i) => (c.state === 'down' ? i : -1)).filter((i) => i >= 0);
    let pick;
    if (up >= 0) pick = down.find((i) => k.get(i) === k.get(up)) ?? down.find((i) => !k.has(i)) ?? down[0];
    else {
      const seen = new Map(); let pair = null;
      for (const i of down) if (k.has(i)) { if (seen.has(k.get(i))) { pair = seen.get(k.get(i)); break; } seen.set(k.get(i), i); }
      pick = pair ?? down.find((i) => !k.has(i)) ?? down[0];
    }
    if (pick === undefined) continue;
    await ph.act({ type: 'flip', index: pick });
  }
}
async function wordBot(ph, stopAt) {
  while (Date.now() < stopAt) {
    await sleep(500);
    const s = ph.snap; if (!ph.online || !s) continue;
    if (s.room.status !== 'in_progress') { if (['completed', 'cancelled', 'expired'].includes(s.room.status)) return; continue; }
    const w = wordView(s.session.view);
    if (w.current !== ph.p.id) continue;
    const used = new Set(w.words.map((x) => x.w));
    const word = TR_WORDS.find((x) => !used.has(x) && (w.anyLetter || x.startsWith(w.required)));
    if (word) await ph.act({ type: 'word', word });
  }
}

const phones = [];
try {
  console.log(`== setup: ${P.length} independent users, 4 rooms`);
  const rooms = [
    await setupRoom(P[0], P[1], 'memory', { difficulty: 'easy', seconds: 15 }, 'Load memory 1'),
    await setupRoom(P[2], P[3], 'memory', { difficulty: 'easy', seconds: 15 }, 'Load memory 2'),
    await setupRoom(P[4], P[5], 'memory', { difficulty: 'easy', seconds: 15 }, 'Load memory 3'),
    await setupRoom(P[6], P[7], 'word_chain', { lang: 'tr', seconds: 10, lives: 1, max_words: 12 }, 'Load words'),
  ];
  check('4 rooms created and joined (8 users)', rooms.length === 4);
  rooms.forEach((room, i) => { phones.push(new Phone(P[2 * i], room), new Phone(P[2 * i + 1], room)); });
  phones.forEach((ph) => ph.connect());
  check('all 8 phones connect their realtime channel', await until(() => phones.every((ph) => ph.rt === 'connected'), 15000), phones.map((ph) => ph.rt));

  // Lobby phase: measure 20 s of idle lobby traffic before the start.
  const lobby0 = phones.map((ph) => ph.n.state);
  await sleep(20000);
  out.lobbyStateCallsPerPhonePerMinute = phones.map((ph, i) => (ph.n.state - lobby0[i]) * 3);

  for (const room of rooms) { const g = phones.filter((ph) => ph.room === room); await g[1].p.g.setReady(room, true); }
  const t0 = Date.now();
  let starts = await Promise.all(rooms.map((room) => phones.find((ph) => ph.room === room).p.g.start(room)));
  check('all 4 games start at the same time', starts.every((r) => r.ok), starts.map(code));
  out.startedAt = new Date(t0).toISOString();

  const stopAt = Date.now() + 240000;
  const bots = phones.map((ph) => (out.rooms[ph.room].game === 'memory' ? memoryBot(ph, stopAt) : wordBot(ph, stopAt)));

  // Network loss: player 3 (Memory room 2) disappears for 22 s, longer than the 15 s turn timer, then comes back.
  await sleep(6000);
  const lost = phones[3];
  lost.disconnect(); const vLost = lost.snap?.session?.version ?? 0; console.log('  ... player 3 offline for 22 s');
  await sleep(22000);
  const other = phones[2]; await other.refresh('check');
  const vNow = other.snap?.session?.version ?? 0;
  check('while player 3 was offline the room went on (server timers / the other player)', vNow > vLost || other.snap.room.status !== 'in_progress', { vLost, vNow });
  const before = lost.n.state; lost.connect();
  check('player 3 reconnects its channel', await until(() => lost.rt === 'connected', 10000), lost.rt);
  await until(() => lost.n.state > before && !lost.inFlight, 5000);
  const fresh = (await other.p.g.state(other.room)).value;
  check('after reconnecting, one state fetch brings player 3 to the server version (no replay needed)', (lost.snap?.session?.version ?? -1) >= (fresh.session?.version ?? 0) - 1, { lost: lost.snap?.session?.version, server: fresh.session?.version });

  await Promise.all(bots);
  const ms = Date.now() - t0;
  const byRoom = rooms.map((room) => phones.find((ph) => ph.room === room));
  const done = await Promise.all(byRoom.map(async (ph) => (await ph.p.g.state(ph.room)).value.room.status));
  check('all 4 games finished on the server', done.every((s) => s === 'completed'), done);
  const server = await Promise.all(phones.map(async (ph) => (await ph.p.g.state(ph.room)).value));
  check('every player has exactly one server result per player', server.every((s) => s.results.length === 2), server.map((s) => s.results.length));
  check('every phone ends on the server\'s final version (hint or poll, no manual refresh)',
    await until(() => phones.every((ph, i) => ph.snap?.session?.version === server[i].session.version), 15000),
    phones.map((ph, i) => [ph.snap?.session?.version, server[i].session.version]));
  out.playMs = ms;
  phones.forEach((ph) => { out.phones[ph.p.label] = { room: ph.room, game: out.rooms[ph.room].game, ...ph.n }; });
  save();

  console.log('== rate limit: 45 moves from one user inside 10 s, in a running game');
  // A refused move inside a running game is answered (not raised), so it is counted. Note: a call that ends in an exception
  // (e.g. a move in a finished room) rolls its rate counter back with the transaction; see docs/PHASE-7-GAMES.md, known issues.
  const BR = await setupRoom(P[0], P[1], 'memory', { difficulty: 'easy', seconds: 30 }, 'Load burst');
  await P[1].g.setReady(BR, true); await P[0].g.start(BR);
  const bs = (await P[0].g.state(BR)).value; const cur = memoryView(bs.session.view).current;
  const idle = cur === P[0].id ? P[1] : P[0];
  const burst = await Promise.all(Array.from({ length: 45 }, () => idle.g.act(BR, uuid(), { type: 'flip', index: 0 })));
  const limited = burst.filter((r) => code(r) === 'rate_limited').length;
  const answered = burst.filter((r) => r.ok).map((r) => r.value.error);
  // 45 requests sent at the same instant: the limiter counts then inserts without a lock, so a few simultaneous requests can
  // all pass the count. The overshoot is measured and reported (known issue), not hidden.
  check('a burst of 45 simultaneous moves is cut by rate_limited', limited >= 1 && answered.length + limited === 45, { limited, answered: answered.length });
  out.burstOvershoot = answered.length - 40;
  const after = [];
  for (let i = 0; i < 5; i++) after.push(code(await idle.g.act(BR, uuid(), { type: 'flip', index: 0 })));
  check('one after another inside the same 10 s, every further move is refused', after.every((c) => c === 'rate_limited'), after);
  check('the 40 counted moves were all refused as out of turn (nothing changed the board)', answered.every((e) => e === 'not_your_turn'), [...new Set(answered)]);
  out.burst = { sent: 45, rateLimited: limited, answered: answered.length, overshootAbove40: answered.length - 40 };
  await P[0].g.leaveRoom(BR); await P[1].g.leaveRoom(BR);

  console.log('== empty lobby clean-up');
  let r = await P[0].g.createRoom({ gameId: 'trivia', name: 'Load empty', visibility: 'private', maxPlayers: 4, minPlayers: 2, settings: {}, allowSpectators: false });
  const E = r.value; const ec = (await P[0].g.state(E)).value.room.code;
  r = await P[1].g.joinByCode(ec); await P[1].g.leaveRoom(E); await P[0].g.leaveRoom(E);
  out.emptyRoom = E; save();
  r = await P[2].g.joinRoom(E);
  check('a lobby that every player left is closed (nobody can join it any more)', !r.ok, code(r));
} catch (e) {
  fail++; console.log('  FAIL exception', String(e?.stack ?? e).slice(0, 400));
} finally {
  phones.forEach((ph) => ph.disconnect());
  save();
  console.log(`LOAD RESULT: ${pass} passed, ${fail} failed`);
  setTimeout(() => process.exit(fail ? 1 : 0), 500);
}
