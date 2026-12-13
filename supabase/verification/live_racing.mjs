// SocialHub Racing (ghost race, phases 2 and 3) against the live project with three independent throwaway users (a, b, c), each
// with its own client and token. The app's real SupabaseGamesService, the deployed racing-verify Edge Function and the real
// database: nothing is mocked. Tapes are driven by the engine's test autopilot (a tool, not a player: like live_subway.mjs).
// Started by live_racing.py, which removes every room, run and user afterwards.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const R = new URL('../../src/features/', import.meta.url).href;
const { SupabaseGamesService } = await import(R + 'games/services/supabase/supabaseGamesService.ts');
const { racingView } = await import(R + 'games/games/racing/room.ts');
const { autopilot } = await import(R + 'games/games/racing/engine/autopilot.ts');
const { COUNTDOWN_SECONDS, PHYSICS_HZ } = await import(R + 'games/games/racing/engine/config.ts');
const { createRace, stepRace } = await import(R + 'games/games/racing/engine/race.ts');
const { createTapeRecorder, decodeInputs, encodeInputs } = await import(R + 'games/games/racing/engine/tape.ts');
const { ghostSettings, maxTapeTicks } = await import(R + 'games/games/racing/engine/verify.ts');
const { decodeGhost, encodeGhost } = await import(R + 'games/games/racing/engine/ghost.ts');
const { encodeInput } = await import(R + 'games/games/racing/engine/input.ts');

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
const SETTINGS = { trackId: 'city_night', laps: 1, mode: 'classic', nitro: true, collisions: false, finishWindowSeconds: 0 };
const quiet = { steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false };

/** What a phone records: its own car on its own slot; `awaySeconds` with the brake held after the green light (back from the background). */
function drive(slot, vehicleId, awaySeconds = 0) {
  const race = createRace(ghostSettings(SETTINGS), [{ id: 'me', vehicleId, paint: 1, slot }], COUNTDOWN_SECONDS);
  const car = race.cars[0];
  const rec = createTapeRecorder();
  for (let t = 1; t < 60 * 300 && car.progress.finishTick === null; t++) {
    const away = race.phase !== 'countdown' && (race.tick - race.goTick) < awaySeconds * PHYSICS_HZ;
    const i = race.phase === 'countdown' ? quiet : away ? { ...quiet, brake: 1 } : autopilot(car.state, race.track, { speedFactor: 0.95 });
    stepRace(race, { me: rec.input(i) });
    rec.after(car.state);
  }
  const timeMs = Math.round(((car.progress.finishTick - race.goTick) * 1000) / PHYSICS_HZ);
  return { tape: rec.tape(), timeMs };
}

console.log('== the verifier and the tables refuse what they must');
let res = await fetch(`${URL_}/functions/v1/racing-verify`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON }, body: '{}' });
check('no session: 401', res.status === 401, res.status);
let r = await A.client.rpc('racing_submit_record', { p_user: A.id, p_room: A.id, p_time_ms: 9000, p_best_lap_ms: 9000, p_drift_score: 0, p_vehicle: 'aurora_gt' });
check('a client cannot call the service-only record function', !!r.error, r);
r = await A.client.from('racing_runs').select('*');
check('a client cannot read racing_runs', !!r.error || (r.data ?? []).length === 0, r);

console.log('== room: 2 drivers, City Night, 1 lap; the race starts by itself');
r = await A.g.createRoom({ gameId: 'racing', name: 'Live racing', visibility: 'private', maxPlayers: 2, minPlayers: 2, settings: { track: 'city_night', laps: 1, mode: 'classic' }, allowSpectators: false });
check('A creates a 2-driver private room', r.ok, r);
const room = r.value;
const roomCode = (await state(A, room)).room.code;

const gotB = [];
const ghostB = B.g.racingGhosts(room, (raw) => gotB.push(raw));
r = await B.g.joinByCode(roomCode); check('B takes the last seat', r.ok, r);
let s = await state(B, room);
check('the race started by itself: countdown', s.room.status === 'in_progress' && s.session.phase === 'countdown', s.session && s.session.phase);
let v = racingView(s.session.view);
const startMs = Date.parse(v.startAt), serverNow = Date.parse(s.serverNow);
const skew = Date.now() - serverNow; // this machine's clock against the server (rough)
check('countdown ~8 s on the server clock', (startMs - serverNow) / 1000 > 5 && (startMs - serverNow) / 1000 <= 8.5, (startMs - serverNow) / 1000);
const slotA = v.runs.find((x) => x.userId === A.id).slot, slotB = v.runs.find((x) => x.userId === B.id).slot;
check('slots 0 and 1, crossed_ms not set', [slotA, slotB].sort().join() === '0,1' && v.runs.every((x) => x.crossedMs === null), v.runs);
r = await A.g.act(room, crypto.randomUUID(), { type: 'crossed' });
check('no crossing mark in the countdown (not_racing)', r.ok && r.value.error === 'not_racing', r);

const ghostA = A.g.racingGhosts(room, () => undefined);
await sleep(2500);
ghostA.send(encodeGhost(A.id, 'vortex_r', 3, 'driving', { t: -1, x: 1, y: 0, z: 2, heading: 0.5, vx: 0, vz: 0, d: 0, lap: 0 }));
check('B receives A\'s ghost on the private topic (valid packet)', await until(() => gotB.some((x) => decodeGhost(x, [A.id]) !== null), 6000), gotB.length);

const runA = drive(slotA, 'vortex_r');
const runB = drive(slotB, 'aurora_gt');
console.log(`   tapes: A ${(runA.timeMs / 1000).toFixed(3)} s, B ${(runB.timeMs / 1000).toFixed(3)} s`);
await until(async () => (await state(A, room)).session.phase === 'race', 12000);
r = await A.g.submitRacing({ roomId: room, car: { vehicleId: 'vortex_r', paint: 1 }, tape: runA.tape });
check('right after the green light A\'s full lap is too_fast', code(r) === 'too_fast', code(r));
const codes = decodeInputs(runA.tape.inputs, runA.tape.ticks, maxTapeTicks());
// Two seconds of inputs replaced by full braking (a run the car did not drive): the replay must leave the recorded snapshots.
const BRAKE = encodeInput({ steer: 0, throttle: 0, brake: 1, nitro: false, drift: false, respawn: false });
for (let k = codes.length - 1200; k < codes.length - 1080; k++) codes[k] = BRAKE;
r = await A.g.submitRacing({ roomId: room, car: { vehicleId: 'vortex_r', paint: 1 }, tape: { ...runA.tape, inputs: encodeInputs(codes) } });
check('a tape with 2 s of inputs changed is rejected by the replay', code(r) === 'rejected', code(r));
r = await A.g.submitRacing({ roomId: room, car: { vehicleId: 'aurora_gt', paint: 1 }, tape: runA.tape });
check('the same tape with another car is rejected', code(r) === 'rejected', code(r));

const waitA = Math.max(0, startMs + skew + runA.timeMs + 300 - Date.now());
console.log(`   waiting ${(waitA / 1000).toFixed(1)} s of real race time for A...`);
await sleep(waitA);
r = await A.g.act(room, crypto.randomUUID(), { type: 'crossed' });
check('A marks the crossing', r.ok && r.value.ok, r);
s = await state(B, room);
const mark = racingView(s.session.view).runs.find((x) => x.userId === A.id).crossedMs;
check('B sees A\'s crossing on the server clock (close to A\'s time)', mark !== null && Math.abs(mark - runA.timeMs) < 5000, { mark, time: runA.timeMs });
r = await A.g.submitRacing({ roomId: room, car: { vehicleId: 'vortex_r', paint: 1 }, tape: runA.tape });
check(`A verified: ${runA.timeMs} ms (the replay's time)`, r.ok && r.value.timeMs === runA.timeMs, r);
r = await A.g.submitRacing({ roomId: room, car: { vehicleId: 'vortex_r', paint: 1 }, tape: runA.tape });
check('A cannot finish twice', code(r) === 'already_finished', code(r));

// B "drove in slow motion": its lap is about as long as A's, but it is sent 25 s later without a crossing mark.
const waitB = Math.max(0, startMs + skew + runB.timeMs + 25000 - Date.now());
console.log(`   waiting ${(waitB / 1000).toFixed(1)} s so B's lap is 25 s behind the clock...`);
await sleep(waitB);
r = await B.g.submitRacing({ roomId: room, car: { vehicleId: 'aurora_gt', paint: 1 }, tape: runB.tape });
check('B 25 s behind the real clock: behind_clock (slow motion refused)', code(r) === 'behind_clock', code(r));
// B "came back from the background": the time away was driven with the brake, so the tape keeps up with the clock.
const elapsed = Date.now() - skew - startMs;
const runB2 = drive(slotB, 'aurora_gt', Math.max(0, (elapsed - runB.timeMs) / 1000 - 1));
console.log(`   B's tape with away time: ${(runB2.timeMs / 1000).toFixed(3)} s (clock ${(elapsed / 1000).toFixed(1)} s)`);
await sleep(Math.max(0, startMs + skew + runB2.timeMs + 300 - Date.now()));
r = await B.g.act(room, crypto.randomUUID(), { type: 'crossed' });
check('B marks the crossing', r.ok && r.value.ok, r);
r = await B.g.submitRacing({ roomId: room, car: { vehicleId: 'aurora_gt', paint: 1 }, tape: runB2.tape });
check(`B with away time verified: ${runB2.timeMs} ms`, r.ok && r.value.timeMs === runB2.timeMs, r);

await until(async () => (await state(A, room)).room.status === 'completed', 8000);
s = await state(A, room);
const res2 = Object.fromEntries(s.results.map((x) => [x.userId, x]));
check('room completed: A 1st, B 2nd', s.room.status === 'completed' && res2[A.id]?.rank === 1 && res2[B.id]?.rank === 2, s.results);

console.log('== history and leaderboards');
r = await A.g.racingHistory();
const hA = r.ok ? r.value[0] : null;
check('A\'s history: City Night, 1 lap, 1st of 2, own time, winner A', !!hA && hA.track === 'city_night' && hA.laps === 1 && hA.place === 1 && hA.drivers === 2
  && hA.timeMs === runA.timeMs && hA.winner?.userId === A.id, r.ok ? r.value : r);
r = await B.g.racingHistory();
check('B\'s history: 2nd, winner A', r.ok && r.value[0]?.place === 2 && r.value[0]?.winner?.userId === A.id, r.ok ? r.value : r);
r = await C.g.racingHistory();
check('C never raced: empty history', r.ok && r.value.length === 0, r);
r = await C.g.racingLeaderboard({ track: 'city_night', laps: 1, mode: 'classic' }, 'day');
const ids = r.ok ? r.value.entries.map((e) => e.userId) : [];
check('City Night / 1 lap / classic / today lists A before B with verified times', r.ok && ids.indexOf(A.id) >= 0 && ids.indexOf(A.id) < ids.indexOf(B.id)
  && r.value.entries.find((e) => e.userId === A.id).timeMs === runA.timeMs, r);
check('C has no row on it', r.ok && r.value.me === null, r.ok && r.value.me);
r = await B.g.racingLeaderboard({ track: 'city_night', laps: 1, mode: 'classic' }, 'all');
check('B\'s own row (all time)', r.ok && r.value.me && r.value.me.timeMs === runB2.timeMs, r.ok && r.value.me);
r = await A.g.racingLeaderboard({ track: 'city_night', laps: 3, mode: 'classic' }, 'day');
check('another board (3 laps) does not mix in the 1-lap times', r.ok && !r.value.entries.some((e) => e.userId === A.id), r);
r = await A.client.rpc('racing_leaderboard', { track: 'moon', laps: 1, mode: 'classic', period: 'day', lim: 5 });
check('unknown circuit refused by the database', !!r.error && /invalid_settings/.test(r.error.message), r.error);

ghostA.close(); ghostB.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
