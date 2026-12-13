// Subway race against the live project with three independent throwaway users (a, b, c), each with its own client and token.
// The app's real SupabaseGamesService, the deployed subway-verify Edge Function and the real database: nothing is mocked.
// Started by live_subway.py, which removes every room, run and user afterwards.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { subwayView } = await import(R + 'games/games/subway/room.ts');
const { RaceSession, encodeAttempt, pilotAttempt } = await import(R + 'games/games/subway/engine/race.ts');
const { Run, dt } = await import(R + 'games/games/subway/engine/sim.ts');
const { pilot } = await import(R + 'games/games/subway/engine/tape.ts');
const { encodePacket, decodePacket } = await import(R + 'games/games/subway/engine/ghost.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://utidpxgtiqmxdxtbkojc.supabase.co', ANON = 'sb_publishable_zysbwF7zi7S_57WH-2FuaA_G7Zxlw_F';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(200); } return cond(); };
const code = (r) => (r.ok ? 'ok' : r.error.code);

function actor(u) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  client.realtime.setAuth(u.token);
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { ...u, client, g: new SupabaseGamesService(client) };
}
const A = actor(T.a), B = actor(T.b), C = actor(T.c);
const state = async (P, room) => { const r = await P.g.state(room); if (!r.ok) throw new Error('state ' + code(r)); return r.value; };

// Tapes: A rides its own clean line (38.908 s); B crashes once, respawns at the checkpoint and finishes.
const own = (t) => pilot(t, { jumps: [30.604 - 2 / 120] });
const crash = (t) => ({ ...pilot(t), steer: t > 3 ? 1 : pilot(t).steer });
function clean() {
  const g = new Run(); const inputs = [];
  while (g.finish === undefined && !g.reason) { const u = own(g.time); inputs.push(u); g.step(u); }
  return [encodeAttempt(inputs)];
}
function withCrash() {
  const s = new RaceSession(); let guard = 0;
  while (s.phase !== 'finished' && guard++ < 40000) {
    const u = s.attempt === 1 ? crash(s.run.time) : own(s.run.time);
    s.advance(dt, { steer: u.steer, throttle: u.throttle });
    if (u.jump) s.press('jump'); if (u.flip) s.press('flip');
  }
  return { tape: s.tape(), time: s.officialTime() };
}
const tapeA = clean(), raceB = withCrash();
console.log(`tapes: A ${tapeA.length} attempt, B ${raceB.tape.length} attempts, B clock ${raceB.time.toFixed(3)} s`);

console.log('== the verifier refuses callers without a session');
let res = await fetch(`${URL_}/functions/v1/subway-verify`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON }, body: JSON.stringify({ mode: 'solo', tape: tapeA }) });
check('no session: 401', res.status === 401, res.status);
let r = await A.client.rpc('subway_submit_record', { p_user: A.id, p_mode: 'solo', p_room: null, p_time_ms: 1000, p_attempts: 1, p_won: true });
check('a client cannot call the service-only record function', !!r.error, r);
r = await A.client.from('subway_runs').select('*');
check('a client cannot read subway_runs', !!r.error || (r.data ?? []).length === 0, r);

console.log('== room: A picks 3 riders; the race starts by itself when the last one joins');
r = await A.g.createRoom({ gameId: 'subway', name: 'Live race', visibility: 'private', maxPlayers: 3, minPlayers: 2, settings: {}, allowSpectators: false });
check('A creates a 3-rider private room', r.ok, r);
const room = r.value;
const roomCode = (await state(A, room)).room.code;
r = await B.g.joinByCode(roomCode); check('B joins with the code', r.ok, r);
check('2/3: still waiting', (await state(A, room)).room.status === 'waiting');

// Ghost topic: C (not in the room yet) must not get in; A and B exchange a pose.
const gotB = [], gotC = [];
const ghostB = B.g.subwayGhosts(room, (raw) => gotB.push(raw));
// C (not a player yet) asks for the private topic directly and waits for the answer before taking the seat.
const chC = C.client.channel(`game:${room}:ghost`, { config: { private: true } });
const statusC = await new Promise((done) => {
  chC.on('broadcast', { event: 'pose' }, (m) => gotC.push(m.payload)).subscribe((st) => { if (st !== 'CLOSED') done(st); });
  setTimeout(() => done('TIMEOUT'), 8000);
});
check('C, not in the room, is refused the ghost topic', statusC === 'CHANNEL_ERROR', statusC);
await C.client.removeChannel(chC);

r = await C.g.joinByCode(roomCode); check('C takes the last seat', r.ok, r);
let s = await state(C, room);
check('the race started by itself: in progress, countdown', s.room.status === 'in_progress' && s.session.phase === 'countdown', s.session && s.session.phase);
const v0 = subwayView(s.session.view);
const startMs = Date.parse(v0.startAt), serverNow = Date.parse(s.serverNow);
check('countdown ~6 s on the server clock', (startMs - serverNow) / 1000 > 3 && (startMs - serverNow) / 1000 <= 6.5, (startMs - serverNow) / 1000);
check('3 riders racing', v0.runs.length === 3 && v0.runs.every((x) => x.status === 'racing'), v0.runs);
r = await A.g.submitSubway({ mode: 'race', roomId: room, tape: tapeA });
check('before the green light: not_racing', code(r) === 'not_racing', code(r));

const ghostA = A.g.subwayGhosts(room, () => undefined);
await sleep(2500);
ghostA.send(encodePacket(A.id, 'riding', [{ at: 0.1, p: [1, 2, 3], q: [0, 0, 0, 1], t: 0.1, lean: 0, air: 0 }]));
check('B receives A\'s ghost pose (valid packet)', await until(() => gotB.some((x) => decodePacket(x, [A.id, C.id]) !== null), 6000), gotB.length);
check('C\'s refused channel received nothing', gotC.length === 0, gotC.length);

await until(async () => (await state(A, room)).session.phase === 'race', 9000);
s = await state(A, room);
check('green light: phase race', s.session.phase === 'race', s.session.phase);

r = await A.g.submitSubway({ mode: 'race', roomId: room, tape: tapeA });
check('A sends 38.9 s right after the start: too_fast', code(r) === 'too_fast', code(r));
r = await B.g.submitSubway({ mode: 'race', roomId: room, tape: [pilotAttempt()] });
check('B sends the recorded winning line: rejected', code(r) === 'rejected', code(r));
const forged = raceB.tape.map((a) => a.slice()); forged[forged.length - 1].push(4, 20);
r = await B.g.submitSubway({ mode: 'race', roomId: room, tape: forged });
check('B sends a tampered tape: rejected', code(r) === 'rejected', code(r));
r = await C.g.act(room, crypto.randomUUID(), { type: 'giveup' });
check('C gives up', r.ok && r.value.ok, r);

const wait = Math.max(0, startMs + 37500 - Date.now());
console.log(`   waiting ${(wait / 1000).toFixed(1)} s of real race time...`);
await sleep(wait);
r = await A.g.submitSubway({ mode: 'race', roomId: room, tape: tapeA });
check('A finishes: verified 38.908 s', r.ok && r.value.timeMs === 38908 && r.value.recorded, r);
r = await A.g.submitSubway({ mode: 'race', roomId: room, tape: tapeA });
check('A cannot finish twice', code(r) === 'already_finished', code(r));
s = await state(B, room);
const cut = subwayView(s.session.view).cutMs;
check('first finisher: the others get one more minute (cut ~ 100 s)', cut > 90000 && cut < 105000, cut);
const waitB = Math.max(0, startMs + raceB.time * 1000 - 1500 - Date.now());
console.log(`   waiting ${(waitB / 1000).toFixed(1)} s for B's clock...`);
await sleep(waitB);
r = await B.g.submitSubway({ mode: 'race', roomId: room, tape: raceB.tape });
check(`B finishes with a crash: verified ${raceB.time.toFixed(3)} s, 2 attempts`, r.ok && r.value.timeMs === Math.round(raceB.time * 1000) && r.value.attempts === 2, r);

await until(async () => (await state(A, room)).room.status === 'completed', 8000);
s = await state(A, room);
const res2 = Object.fromEntries(s.results.map((x) => [x.userId, x]));
check('room completed', s.room.status === 'completed', s.room.status);
check('group ranking: A 1st (win), B 2nd, C 3rd (gave up)', res2[A.id]?.rank === 1 && res2[A.id]?.outcome === 'win' && res2[B.id]?.rank === 2 && res2[C.id]?.rank === 3, s.results);
const places = Object.fromEntries(subwayView(s.session.view).runs.map((x) => [x.userId, x]));
check('race view: places and times', places[A.id].place === 1 && places[A.id].timeMs === 38908 && places[B.id].place === 2 && places[C.id].status === 'dnf', places);

console.log('== leaderboards');
r = await C.g.subwayLeaderboard('race', 'day');
const ids = r.ok ? r.value.entries.map((e) => e.userId) : [];
check('race / day lists A before B with their verified times', r.ok && ids.indexOf(A.id) >= 0 && ids.indexOf(A.id) < ids.indexOf(B.id), r);
check('C has no race time (gave up)', r.ok && r.value.me === null, r.ok && r.value.me);
r = await A.g.submitSubway({ mode: 'solo', roomId: null, tape: tapeA });
check('A solo run: verified and recorded', r.ok && r.value.recorded && r.value.best.day === 38908, r);
r = await C.g.submitSubway({ mode: 'solo', roomId: null, tape: [pilotAttempt()] });
check('C solo with the recorded winning line: rejected', code(r) === 'rejected', code(r));
r = await B.g.subwayLeaderboard('solo', 'week');
const mineA = r.ok ? r.value.entries.find((e) => e.userId === A.id) : null;
check('solo / week lists A with 38.908 s', !!mineA && mineA.timeMs === 38908, r);
r = await A.g.subwayLeaderboard('solo', 'all');
check('my own row is returned', r.ok && r.value.me && r.value.me.timeMs <= 38908, r.ok && r.value.me);

ghostA.close(); ghostB.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
