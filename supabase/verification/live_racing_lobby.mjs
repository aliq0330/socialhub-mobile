// SocialHub Racing, phase 4, against the live project with ten independent throwaway users (a..j), each with its own client, token
// and Realtime socket. The app's real SupabaseGamesService, the deployed racing-verify Edge Function, the real database and Realtime:
// nothing is mocked. Tapes are driven by the engine's test autopilot (a tool, not a player: like live_racing.mjs).
//  1. Lobby: seven drivers pick cars, the host hands over and back, refusals.
//  2. Load: eight drivers in one room; every phone sends its ghost at 5 Hz (GHOST_HZ) for the whole race and counts what it receives
//     from each of the seven others; the eight tapes are verified at about the same moment; the server's cars are the lobby's.
//  3. Host gone for 90 s on the results screen: another driver becomes host and can play again.
//  4. Quick match (skipped when someone else is matching, SKIP_QUICK): two drivers, the room starts by itself after ~20 s.
// Started by live_racing_lobby.py, which removes every room, run and user afterwards.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { racingView, racingCars } = await import(R + 'games/games/racing/room.ts');
const { autopilot } = await import(R + 'games/games/racing/engine/autopilot.ts');
const { COUNTDOWN_SECONDS, GHOST_HZ, PHYSICS_HZ } = await import(R + 'games/games/racing/engine/config.ts');
const { createRace, stepRace } = await import(R + 'games/games/racing/engine/race.ts');
const { createTapeRecorder } = await import(R + 'games/games/racing/engine/tape.ts');
const { ghostSettings } = await import(R + 'games/games/racing/engine/verify.ts');
const { decodeGhost, encodeGhost } = await import(R + 'games/games/racing/engine/ghost.ts');
const { VEHICLES } = await import(R + 'games/games/racing/engine/vehicles.ts');

const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const URL_ = 'https://utidpxgtiqmxdxtbkojc.supabase.co', ANON = 'sb_publishable_zysbwF7zi7S_57WH-2FuaA_G7Zxlw_F';
let pass = 0, fail = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 400)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(250); } return cond(); };
const code = (r) => (r.ok ? 'ok' : r.error.code);

function actor(u, key) {
  const client = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer ' + u.token } } });
  client.realtime.setAuth(u.token);
  client.auth.getSession = async () => ({ data: { session: { access_token: u.token, user: { id: u.id } } }, error: null });
  return { ...u, key, client, g: new SupabaseGamesService(client) };
}
const P = Object.fromEntries(Object.entries(T).map(([k, u]) => [k, actor(u, k)]));
const DRIVERS = 'abcdefgh'.split('').map((k) => P[k]);
const [A, B, C, , , , , H] = DRIVERS;
const state = async (X, room) => { const r = await X.g.state(room); if (!r.ok) throw new Error('state ' + code(r)); return r.value; };
const SETTINGS = { trackId: 'city_night', laps: 1, mode: 'classic', nitro: true, collisions: false, finishWindowSeconds: 0 };
const quiet = { steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false };
// Seven lobby choices (a..g); h joins last, the race starts at once, so h has no lobby car and drives its phone's car (phase 2 rule).
const CAR = Object.fromEntries('abcdefg'.split('').map((k, i) => [k, { vehicleId: VEHICLES[i % VEHICLES.length].id, paint: (i + 1) % 8 }]));
CAR.h = { vehicleId: 'pulse_e', paint: 6 };

/** A phone's race on its slot with its car: the tape, the time, and its ghost poses at GHOST_HZ (as RacingStage sends them). */
function drive(slot, car, speedFactor) {
  const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId: car.vehicleId, paint: car.paint, slot }], COUNTDOWN_SECONDS);
  const me = race.cars[0];
  const rec = createTapeRecorder();
  const poses = [];
  const every = Math.round(PHYSICS_HZ / GHOST_HZ);
  for (let t = 1; t < 60 * 300 && me.progress.finishTick === null; t++) {
    const i = race.phase === 'countdown' ? quiet : autopilot(me.state, race.track, { speedFactor });
    stepRace(race, { me: rec.input(i) });
    rec.after(me.state);
    if (race.tick % every === 0) {
      const c = me.state;
      poses.push({ t: (race.tick - race.goTick) / PHYSICS_HZ, x: c.x, y: c.y, z: c.z, heading: c.heading, vx: c.vx, vz: c.vz, d: me.progress.distance, lap: me.progress.lap });
    }
  }
  return { tape: rec.tape(), timeMs: Math.round(((me.progress.finishTick - race.goTick) * 1000) / PHYSICS_HZ), poses };
}

console.log('== 1. lobby: cars, refusals, host hand-over');
let r = await A.g.createRoom({ gameId: 'racing', name: 'Live lobby', visibility: 'private', maxPlayers: 8, minPlayers: 2, settings: { track: 'city_night', laps: 1, mode: 'classic' }, allowSpectators: false });
check('A creates an 8-seat private room', r.ok, r);
const room = r.value;
const roomCode = (await state(A, room)).room.code;
for (const X of DRIVERS.slice(1, 7)) {
  r = await X.g.joinByCode(roomCode);
  if (!r.ok) check(`${X.key} joins`, false, r);
}
let s = await state(A, room);
check('seven drivers wait (b..g joined by code)', s.room.status === 'waiting' && s.participants.length === 7, s.participants.length);
r = await H.g.racingSetCar(room, CAR.h);
check('h is not in the room yet: cannot pick a car there', code(r) === 'not_allowed', code(r));
r = await A.g.racingSetCar(room, { vehicleId: 'moon_buggy', paint: 1 });
check('an unknown car is refused by the database', code(r) === 'invalid_settings', code(r));
r = await A.g.racingSetCar(room, { vehicleId: 'vortex_r', paint: 8 });
check('a paint out of range is refused', code(r) === 'invalid_settings', code(r));
const picks = await Promise.all(DRIVERS.slice(0, 7).map((X) => X.g.racingSetCar(room, CAR[X.key])));
check('a..g pick their cars (all at once)', picks.every((x) => x.ok), picks.map(code));
s = await state(B, room);
const lobbyCars = racingCars(s.lobby.raw.cars);
check('everyone sees the seven cars in the lobby', DRIVERS.slice(0, 7).every((X) => JSON.stringify(lobbyCars[X.id]) === JSON.stringify(CAR[X.key])), lobbyCars);
check('a manual room has no quick-match timer', s.lobby.autoStartAt === null, s.lobby);
r = await B.g.transferHost(room, A.id);
check('only the host may hand the room over', code(r) === 'not_allowed', code(r));
r = await A.g.transferHost(room, B.id);
check('A hands the room to B', r.ok && (await state(C, room)).room.hostId === B.id, r);
r = await B.g.transferHost(room, A.id);
check('... and B hands it back', r.ok && (await state(A, room)).room.hostId === A.id, r);

console.log('== 2. load: eight drivers, ghosts at 5 Hz, eight verifications');
const got = new Map(DRIVERS.map((X) => [X.id, new Map()]));
const others = (X) => DRIVERS.filter((Y) => Y !== X).map((Y) => Y.id);
const ghosts = new Map();
for (const X of DRIVERS.slice(0, 7)) {
  ghosts.set(X.id, X.g.racingGhosts(room, (raw) => {
    const p = decodeGhost(raw, others(X));
    if (p) got.get(X.id).set(p.user, (got.get(X.id).get(p.user) ?? 0) + 1);
  }));
}
await sleep(3000); // sockets joined
r = await H.g.joinByCode(roomCode);
check('h takes the last seat: the race starts by itself', r.ok && (await state(H, room)).room.status === 'in_progress', r);
ghosts.set(H.id, H.g.racingGhosts(room, (raw) => {
  const p = decodeGhost(raw, others(H));
  if (p) got.get(H.id).set(p.user, (got.get(H.id).get(p.user) ?? 0) + 1);
}));
r = await H.g.racingSetCar(room, CAR.h);
check('once the race started, cars are locked', code(r) === 'already_started', code(r));
s = await state(A, room);
let v = racingView(s.session.view);
const startMs = Date.parse(v.startAt), skew = Date.now() - Date.parse(s.serverNow);
check('the race view gives the lobby cars of a..g and none for h', DRIVERS.slice(0, 7).every((X) => JSON.stringify(v.cars[X.id]) === JSON.stringify(CAR[X.key])) && !v.cars[H.id], v.cars);
check('eight drivers on slots 0..7', v.runs.length === 8 && v.runs.map((x) => x.slot).sort().join() === '0,1,2,3,4,5,6,7', v.runs.map((x) => x.slot));

const runs = new Map();
for (const [i, X] of DRIVERS.entries()) {
  const slot = v.runs.find((x) => x.userId === X.id).slot;
  runs.set(X.id, drive(slot, CAR[X.key], 0.99 - i * 0.02));
}
console.log('   tapes:', DRIVERS.map((X) => `${X.key} ${(runs.get(X.id).timeMs / 1000).toFixed(2)} s`).join(', '));

// Every phone sends its ghost at GHOST_HZ from the countdown until its own finish + 1 s, on the server's clock.
const sent = new Map(DRIVERS.map((X) => [X.id, 0]));
const senders = DRIVERS.map((X) => (async () => {
  const run = runs.get(X.id);
  const ghost = ghosts.get(X.id);
  const end = startMs + skew + run.timeMs + 1000;
  let k = 0;
  while (Date.now() < end) {
    const raceT = (Date.now() - skew - startMs) / 1000;
    while (k < run.poses.length - 1 && run.poses[k + 1].t <= raceT) k++;
    const pose = run.poses[Math.max(0, k)];
    ghost.send(encodeGhost(X.id, CAR[X.key].vehicleId, CAR[X.key].paint, raceT * 1000 >= run.timeMs ? 'finished' : 'driving', { ...pose, t: raceT }));
    sent.set(X.id, sent.get(X.id) + 1);
    await sleep(1000 / GHOST_HZ);
  }
})());

// A's phone claims another car than the lobby's: refused before any replay (checked once the race is on).
await until(async () => (await state(A, room)).session.phase === 'race', 15000);
const res0 = await fetch(`${URL_}/functions/v1/racing-verify`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: 'Bearer ' + A.token },
  body: JSON.stringify({ room, car: { vehicleId: 'falcon_s', paint: 0 }, tape: runs.get(A.id).tape }),
});
const body0 = await res0.json();
check('another car than the lobby\'s: car_mismatch', res0.status === 422 && body0.reason === 'car_mismatch', body0);

// Each driver crosses and sends its tape when its own lap is over on the clock (the fastest a little before the others).
const submitted = await Promise.all(DRIVERS.map(async (X) => {
  const run = runs.get(X.id);
  await sleep(Math.max(0, startMs + skew + run.timeMs + 300 - Date.now()));
  await X.g.act(room, crypto.randomUUID(), { type: 'crossed' });
  const t0 = Date.now();
  const out = await X.g.submitRacing({ roomId: room, car: CAR[X.key], tape: run.tape });
  return { X, out, ms: Date.now() - t0 };
}));
await Promise.all(senders);
for (const { X, out } of submitted) check(`${X.key} verified with the replay's time (${runs.get(X.id).timeMs} ms)`, out.ok && out.value.timeMs === runs.get(X.id).timeMs, out.ok ? out.value : code(out));
const waits = submitted.map((x) => x.ms).sort((a, b) => a - b);
console.log(`   verification round trips (sandbox + proxy, NOT real latency): min ${waits[0]} ms, median ${waits[4]} ms, max ${waits[7]} ms`);

await until(async () => (await state(B, room)).room.status === 'completed', 10000);
s = await state(B, room);
const byTime = [...DRIVERS].sort((x, y) => runs.get(x.id).timeMs - runs.get(y.id).timeMs);
const rank = Object.fromEntries(s.results.map((x) => [x.userId, x.rank]));
check('room completed, places follow the verified times', s.room.status === 'completed' && byTime.every((X, i) => rank[X.id] === i + 1), s.results.map((x) => [x.userId.slice(0, 4), x.rank]));
v = racingView(s.session.view);
check('every run records the car it was verified with (lobby car, h its own)', DRIVERS.every((X) => v.runs.find((x) => x.userId === X.id).vehicleId === CAR[X.key].vehicleId), v.runs.map((x) => x.vehicleId));

// Ghost delivery: every receiver counts the valid packets of each of the seven others.
const ratios = [];
let worst = { ratio: 2 };
for (const X of DRIVERS) for (const Y of DRIVERS) {
  if (X === Y) continue;
  const n = got.get(X.id).get(Y.id) ?? 0;
  const ratio = n / Math.max(1, sent.get(Y.id));
  ratios.push(ratio);
  if (ratio < worst.ratio) worst = { ratio, to: X.key, from: Y.key, n, of: sent.get(Y.id) };
}
const totalSent = [...sent.values()].reduce((a, b) => a + b, 0);
const totalGot = [...got.values()].reduce((a, m) => a + [...m.values()].reduce((x, y) => x + y, 0), 0);
const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
console.log(`   ghosts: ${totalSent} packets sent (${(totalSent / ((Math.max(...DRIVERS.map((X) => runs.get(X.id).timeMs)) + 9000) / 1000)).toFixed(1)}/s), ${totalGot} delivered of ${totalSent * 7} expected;`
  + ` per pair mean ${(mean * 100).toFixed(1)} %, worst ${(worst.ratio * 100).toFixed(1)} % (${worst.from} -> ${worst.to}: ${worst.n}/${worst.of})`);
check('every driver received ghosts from all seven others', DRIVERS.every((X) => others(X).every((id) => (got.get(X.id).get(id) ?? 0) > 0)), Object.fromEntries([...got].map(([k, m]) => [k.slice(0, 4), m.size])));
check('ghost delivery: at least 90 % of the packets per pair on average', mean >= 0.9, mean);
for (const g of ghosts.values()) g.close();

console.log('== 3. the host is gone for 90 s on the results screen');
// A (host) asks nothing more; B keeps the room open. After 90 s without A, B's state request hands the room on.
const hostBefore = s.room.hostId;
check('A is still host after the race', hostBefore === A.id, hostBefore);
const seenAt = Date.now();
await sleep(5000);
s = await state(B, room);
check('right after the race nothing changes', s.room.hostId === A.id);
console.log('   waiting 90 s without A...');
await sleep(Math.max(0, seenAt + 93000 - Date.now()));
s = await state(B, room);
check('A gone for 90 s: another driver is host', s.room.hostId !== A.id && DRIVERS.some((X) => X.id === s.room.hostId), s.room.hostId);
const NH = DRIVERS.find((X) => X.id === s.room.hostId);
r = NH ? await NH.g.rematch(room) : { ok: false, error: { code: 'no_host' } };
check('the new host can play again', r.ok && (await state(B, room)).room.status === 'waiting', r);
r = await B.g.racingSetCar(room, { vehicleId: 'falcon_s', paint: 4 });
check('in the new lobby the cars can be changed again', r.ok && racingCars((await state(C, room)).lobby.raw.cars)[B.id]?.vehicleId === 'falcon_s', r);
for (const X of DRIVERS) await X.g.leaveRoom(room);

console.log('== 4. quick match: the race room starts by itself');
if (process.env.SKIP_QUICK) {
  console.log('   SKIPPED: another racing quick match is open on the live project (the test users would join a real room)');
} else {
  const I = P.i, J = P.j;
  r = await I.g.queueJoin('racing');
  check('i waits for a quick match', r.ok && r.value.status === 'waiting', r);
  r = await J.g.queueJoin('racing');
  check('j is matched with i', r.ok && r.value.status === 'matched' && !!r.value.roomId, r);
  const q = r.value.roomId;
  s = await state(I, q);
  const left = (Date.parse(s.lobby.autoStartAt) - Date.parse(s.serverNow)) / 1000;
  check('the quick-match room starts in ~20 s', s.room.source === 'matchmaking' && s.room.status === 'waiting' && left > 15 && left <= 20.5, { left, lobby: s.lobby });
  await I.g.racingSetCar(q, { vehicleId: 'nomad_x', paint: 2 });
  await J.g.racingSetCar(q, { vehicleId: 'vortex_r', paint: 5 });
  await sleep(Math.max(0, Date.parse(s.lobby.autoStartAt) + skew + 800 - Date.now()));
  s = await state(J, q);
  check('after the time the race started with both drivers', s.room.status === 'in_progress' && s.session.phase === 'countdown' && s.session.players.length === 2, s.room.status);
  check('with their lobby cars', racingView(s.session.view).cars[I.id]?.vehicleId === 'nomad_x' && racingView(s.session.view).cars[J.id]?.vehicleId === 'vortex_r', racingView(s.session.view).cars);
  check('the timer is gone once started', s.lobby.autoStartAt === null, s.lobby);
  await I.g.leaveRoom(q); await J.g.leaveRoom(q);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
