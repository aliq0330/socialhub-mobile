/**
 * The voice chat end to end on this machine (docs/VOICE.md §8): the real voice Worker (and the real games Worker that tells it the rules) in Cloudflare's
 * own runtime, a real Postgres, real Chromium pages running the app's own code, and real WebRTC through a stand-in for the SFU (`sfu.mjs`). The pages
 * speak with made-up voices of different tones, so a test can hear exactly who is heard by whom.
 *   node tools/voice/live.mjs <database> sound|trouble|rules|venue     (they may run at the same time)
 * Needs: npm ci --prefix server/voice && npm ci --prefix server/games
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';
import { liveDb, token } from '../games/live-db.mjs';
import { startWorker } from '../games/worker.mjs';

import { startSfu } from './sfu.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [DB = 'voice', PART = 'sound'] = process.argv.slice(2);
const P = { sound: 18710, trouble: 18720, rules: 18730, venue: 18740 }[PART];
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000, every = 50) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v ? Date.now() - t0 || 1 : 0; await sleep(every); } };

const SECRET = 'x'.repeat(48);
// The two Workers find each other here, and not those of another run at the same time.
process.env.WRANGLER_REGISTRY_PATH = mkdtempSync(path.join(tmpdir(), 'voice-registry-'));
const db = await liveDb(DB, P, { 'okey-bank': (q) => bank(q, { url: 'http://db', serviceKey: 'k', secret: SECRET }, db.service) });
const sfu = startSfu(P + 1);
const voice = await startWorker(P + 2, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', SFU_APP: 'app', SFU_SECRET: 'secret', SFU_URL: sfu.url }, null, 'voice');
const games = PART === 'rules' ? await startWorker(P + 3, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET }) : null;

const dir = mkdtempSync(path.join(tmpdir(), 'voice-page-'));
execFileSync(path.join(ROOT, 'server/voice/node_modules/.bin/esbuild'), ['tools/voice/page.ts', '--bundle', `--outfile=${dir}/page.js`, '--log-level=error'], { cwd: ROOT, stdio: 'inherit' });
const web = createServer((req, res) => { const js = req.url === '/page.js'; res.setHeader('Content-Type', js ? 'text/javascript' : 'text/html'); res.end(js ? readFileSync(`${dir}/page.js`) : '<!doctype html><script src="/page.js"></script>'); }).listen(P + 4);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

const TONES = [440, 700, 1000, 1300, 1600, 1900];
const URL_ = `ws://127.0.0.1:${P + 2}`;
async function phone(user, room, seat, start = true) {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => { console.log('  page error', String(e)); failed += 1; });
  await page.goto(`http://localhost:${P + 4}/`);
  const p = {
    page, user, tone: TONES[seat],
    start: (instance = randomUUID().replaceAll('-', '').slice(0, 16)) => page.evaluate(([u, r, i, t, n]) => window.start(u, r, i, t, n), [URL_, room, instance, token(user), TONES[seat]]),
    state: () => page.evaluate(() => window.state),
    mic: (on) => page.evaluate((v) => window.call.setMic(v), on),
    talk: (on) => page.evaluate((v) => window.talk(v), on),
    run: (fn, arg) => page.evaluate(fn, arg),
    /** The seats whose voices sound here now. */
    hears: async () => (await page.evaluate((l) => window.tones(l), TONES)).map((t) => TONES.indexOf(t)).sort(),
    asked: () => page.evaluate(() => window.asked()),
    open: () => until(async () => (await p.state())?.line === 'open'),
    on: () => until(async () => (await p.state()).mic === 'on'),
  };
  if (start) await p.start();
  return p;
}
const all = (list, fn) => Promise.all(list.map(fn));
const heard = async (phones, want, ms = 6000) => until(async () => JSON.stringify(await now(phones)) === JSON.stringify(want), ms);
const now = (phones) => all(phones, (p) => p.hears());
const rate = async (ms) => { const [i, o] = [sfu.in(), sfu.out()]; const t0 = Date.now(); await sleep(ms); const s = (Date.now() - t0) / 1000; const [i2, o2] = [sfu.in(), sfu.out()]; return { up: ((i2.bytes - i.bytes) * 8) / 1000 / s, down: ((o2.bytes - o.bytes) * 8) / 1000 / s, packets: (i2.packets - i.packets) / s }; };

async function sound() {
  const people = await all([0, 1, 2], () => db.person());
  const room = await db.room('ludo', people);
  const phones = await all(people, (u, i) => phone(u, room, i));
  const [a, b, c] = phones;
  console.log('== everybody starts silent');
  check('three phones are in the voice chat', (await all(phones, (p) => p.open())).every(Boolean));
  await sleep(1500);
  check('everybody\'s microphone is closed and was not asked for', (await all(phones, (p) => p.state())).every((s) => s.mic === 'off') && (await all(phones, (p) => p.asked())).every((n) => n === 0));
  check('nothing at all was asked of the sound server', sfu.seen.calls.filter((x) => !x.startsWith('POST credentials') && !x.includes('generate')).length === 0, sfu.seen.calls);

  console.log('== one opens the microphone');
  let t0 = Date.now();
  await a.mic(true);
  await a.on();
  console.log(`     open after ${Date.now() - t0} ms`);
  check('the others see it', await until(async () => (await all([b, c], (p) => p.state())).every((s) => s.people.find((x) => x.id === a.user)?.mic)));
  await sleep(2000);
  check('who says nothing is not heard', JSON.stringify(await now(phones)) === '[[],[],[]]');
  const quiet = await rate(8000);
  console.log(`     open and silent: ${quiet.packets.toFixed(1)} packets/s, up ${quiet.up.toFixed(2)} kbit/s, down to two listeners ${quiet.down.toFixed(2)} kbit/s`);
  check('silence sends almost nothing (under 3.5 kbit/s with its envelope)', quiet.up < 3.5 && quiet.packets < 7, quiet);
  const follow = b.run(([t, ms]) => window.follow(t, ms), [a.tone, 2600]);
  await sleep(300);
  const t1 = await a.talk(true);
  await sleep(1000);
  const t2 = await a.talk(false);
  const f = await follow;
  console.log(`     a word of ${t2 - t1} ms: heard after ${f.first - t1} ms, for ${f.ms.toFixed(0)} ms`);
  check('the beginning of a word is not cut off, and it arrives quickly', f.first - t1 < 500 && f.ms > (t2 - t1) * 0.85, f);
  await a.talk(true);
  check('both hear the speaker, the speaker does not hear themselves', await heard(phones, [[], [0], [0]]), await now(phones));
  check('their phones show who is talking', await until(async () => (await all([b, c], (p) => p.state())).every((s) => s.speaking.join() === a.user) && (await a.state()).speaking.join() === 'me'), await all(phones, (p) => p.state()));
  const loud = await rate(6000);
  console.log(`     talking: ${loud.packets.toFixed(1)} packets/s, up ${loud.up.toFixed(1)} kbit/s, down to two listeners ${loud.down.toFixed(1)} kbit/s; silence is ${(loud.up / quiet.up).toFixed(0)} times less`);
  check('a voice costs what was planned (under 50 kbit/s with its envelope)', loud.up < 50 && loud.up > 5, loud);
  const st = await a.run(() => window.stats());
  check('Opus with error correction and silence detection, one channel of 40 ms', /usedtx=1/.test(st.codec.sdpFmtpLine) && /useinbandfec=1/.test(st.codec.sdpFmtpLine) && loud.packets < 27, [st.codec, loud]);

  console.log('== all three at once');
  await all([b, c], (p) => p.mic(true));
  await all([b, c], (p) => p.on());
  await all([b, c], (p) => p.talk(true));
  check('everybody hears the two others', await heard(phones, [[1, 2], [0, 2], [0, 1]]), await now(phones));

  console.log('== closing and opening again');
  const calls = sfu.seen.calls.length;
  await a.mic(false);
  check('whoever closes the microphone is gone at once', await heard(phones, [[1, 2], [2], [1]], 1500), await now(phones));
  await a.mic(true);
  await a.talk(true);
  check('and back at once, without the sound server being asked again', (await heard(phones, [[1, 2], [0, 2], [0, 1]], 2500)) && sfu.seen.calls.length === calls, sfu.seen.calls.slice(calls));

  console.log('== not wanting to hear');
  await b.run((u) => window.call.mute(u, true), c.user);
  check('one person silenced on my phone only', await heard(phones, [[1, 2], [0], [0, 1]]), await now(phones));
  await b.run(() => window.call.setDeaf(true));
  check('everything off on my phone only, and the others see it', (await heard(phones, [[1, 2], [], [0, 1]])) && (await until(async () => (await a.state()).people.find((x) => x.id === b.user).deaf)), await now(phones));
  await until(async () => sfu.subs() === 4);
  check('what a phone does not play is not sent to it', sfu.subs() === 4, sfu.subs());
  await b.run((u) => { window.call.setDeaf(false); window.call.mute(u, false); }, c.user);
  check('and back on', await heard(phones, [[1, 2], [0, 2], [0, 1]]), await now(phones));

  console.log('== leaving');
  await all(phones, (p) => p.mic(false));
  t0 = Date.now();
  const rest = await rate(4000);
  check('with every microphone closed nothing is sent', rest.packets === 0, rest);
  check('the sound server never refused anything', sfu.seen.refused.length === 0, sfu.seen.refused);
}

async function trouble() {
  const people = await all([0, 1, 2], () => db.person());
  const room = await db.room('ludo', people);
  const phones = await all(people, (u, i) => phone(u, room, i));
  const [a, b, c] = phones;
  await all(phones, (p) => p.open());
  console.log('== the microphone is refused');
  await c.run(() => { window.refuse = true; });
  await c.mic(true);
  check('the app says so and stays silent', (await c.state()).mic === 'off' && (await c.state()).problem === 'denied', await c.state());
  await c.run(() => { window.refuse = false; });
  await all(phones, (p) => p.mic(true));
  check('the second try works', (await all(phones, (p) => p.on())).every(Boolean));
  await all(phones, (p) => p.talk(true));
  const full = [[1, 2], [0, 2], [0, 1]];
  check('three voices', await heard(phones, full), await now(phones));

  console.log('== the line to the voice server breaks');
  await a.run(() => window.call.line.ws.close(4000));
  await sleep(300);
  check('the voices go on meanwhile', JSON.stringify(await now(phones)) === JSON.stringify(full), await now(phones));
  check('the line comes back', await until(async () => (await a.state()).line === 'open', 10_000));
  await sleep(1500);
  check('and nothing had to be made anew', JSON.stringify(await now(phones)) === JSON.stringify(full) && (await a.state()).mic === 'on', [await now(phones), await a.state()]);

  console.log('== the network changes: every sound connection dies');
  await sfu.cut();
  check('it falls silent', await heard(phones, [[], [], []], 5000));
  const ms = await heard(phones, full, 45_000);
  console.log(`     everybody back after ${ms} ms`);
  check('all of them repair themselves', ms > 0, [await now(phones), await all(phones, (p) => p.state()), sfu.seen.refused.slice(-6)]);

  console.log('== a second phone of the same person');
  const second = await phone(a.user, room, 3);
  await second.open();
  check('the first one stops and does not fight', await until(async () => (await a.state()).line === 'elsewhere') && (await a.state()).mic === 'off', await a.state());
  await second.mic(true); await second.on(); await second.talk(true);
  check('the second one is heard', await heard([second, b, c], [[1, 2], [2, 3], [1, 3]], 10_000), await now([second, b, c]));

  console.log('== blocked, silenced by a moderator, thrown out');
  await db.admin(`insert into public.user_blocks(blocker_id, blocked_id) values('${b.user}', '${c.user}');`);
  await b.run(() => window.call.look());
  check('two who blocked each other no longer hear each other', await heard([second, b, c], [[1, 2], [3], [3]]), await now([second, b, c]));
  const stranger = await phone(await db.person(), room, 4);
  await sleep(1500);
  check('a stranger does not get in', (await stranger.state()).line !== 'open' && (await stranger.state()).people.length === 0);
  await db.client(b.user, 'game_leave_room', { room });
  await b.run(() => window.call.look());
  check('who left the room neither hears nor is heard', await heard([second, b, c], [[2], [], [3]]) && (await b.state()).line === 'elsewhere', [await now([second, b, c]), await b.state()]);
  // A page that keeps its old connection alive gets nothing through it any more.
  check('and the sound server no longer sends them anything', sfu.subs() === 2, sfu.subs());
}

async function venue() {
  const people = await all([0, 1, 2, 3], () => db.person());
  const [a, b, c, d] = people;
  const ask = async (u, fn, args) => { const r = await db.client(u, fn, args); if (r.error) throw new Error(`${fn}: ${r.error}`); return r.value; };
  const { room_id: rid } = await ask(a, 'room_open', { venue: 'cafe', room_name: 'Ses', access_mode: 'public', request: randomUUID() });
  await ask(b, 'enter_room', { rid }); await ask(c, 'enter_room', { rid }); await ask(d, 'enter_room', { rid, watch: true });
  await ask(b, 'room_seat', { rid, act: 'take' });
  const phones = await all(people, (u, i) => phone(u, `room/${rid}`, i));
  await all(phones, (p) => p.open());
  const [pa, pb, pc, pd] = phones;
  console.log('== a venue: talking from the seats');
  await all([pa, pb, pc, pd], (p) => p.mic(true)); await all([pa, pb, pc, pd], (p) => p.on()); await all([pa, pb, pc, pd], (p) => p.talk(true));
  check('everybody hears the two on the seats, also the spectator', await heard(phones, [[1], [0], [0, 1], [0, 1]]), await now(phones));
  check('the others are told that they listen', (await pc.state()).say === false && (await pc.state()).note === 'listening' && (await pd.state()).people.length === 2, await pc.state());
  await ask(c, 'room_seat', { rid, act: 'take' });
  await pc.run(() => window.call.look());
  check('a seat taken: heard by all', await heard(phones, [[1, 2], [0, 2], [0, 1], [0, 1, 2]]), await now(phones));
  await ask(a, 'room_seat', { rid, act: 'mute', target: b });
  await pa.run(() => window.call.look());
  check('muted by the owner, whatever the phone of the other does', await heard(phones, [[2], [0, 2], [0], [0, 2]]), await now(phones));
  await ask(a, 'room_set', { rid, hush: true });
  await pa.run(() => window.call.look());
  check('the film begins: nobody', await heard(phones, [[], [], [], []]), await now(phones));
  await ask(a, 'room_set', { rid, hush: false }); await pa.run(() => window.call.look());
  await heard(phones, [[2], [0, 2], [0], [0, 2]]);
  await ask(a, 'kick_user', { rid, target: d });
  await pa.run(() => window.call.look());
  check('put out of the room: the sound stops as well', await heard(phones, [[2], [0, 2], [0], []]) && (await pd.state()).line === 'elsewhere', await now(phones));
  await pb.run(() => window.call.setAway(true));
  const n = sfu.subs();
  check('the app in the background: nothing is sent there', await until(async () => sfu.subs() < n || sfu.subs() === 2) && JSON.stringify(await pb.hears()) === '[]', sfu.subs());

  console.log('== a group');
  const made = await ask(a, 'game_crew_create', {});
  await ask(b, 'game_crew_join', { crew_code: made.crew.code });
  const crew = await all([a, b], (u, i) => phone(u, `crew/${made.crew.id}`, i + 4));
  await all(crew, (p) => p.open()); await all(crew, (p) => p.mic(true)); await all(crew, (p) => p.on()); await all(crew, (p) => p.talk(true));
  check('the two hear each other, apart from the venue', await heard(crew, [[5], [4]]), await now(crew));
  const stranger = await phone(c, `crew/${made.crew.id}`, 3);
  await sleep(1200);
  check('nobody else gets in', (await stranger.state()).line !== 'open');
}

async function rules() {
  const table = async (game, n, settings) => {
    const people = await all(Array.from({ length: n }), () => db.person());
    const room = await db.room(game, people, settings);
    return { game, people, room };
  };
  const open = (r, u, body = {}) => referee(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${token(u)}` }, body: JSON.stringify({ room: r.room, ...body }) }), { url: 'http://db', serviceKey: 'k', arena: `http://127.0.0.1:${P + 3}/arena`, table: `http://127.0.0.1:${P + 3}/table`, tableSecret: SECRET }, (u2, i) => (String(u2).startsWith('http://127.0.0.1') ? fetch(u2, i) : db.service(u2, i)));
  const join = (r, u, kind) => { const w = new WebSocket(`ws://127.0.0.1:${P + 3}/${kind}?room=${r.room}`, ['sh1', token(u)]); w.last = null; w.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m.t === 'pic') w.last = m; } catch { /* a ping */ } }; w.onopen = () => { if (kind === 'arena') w.send(JSON.stringify({ t: 'join', token: token(u), room: r.room })); }; w.onerror = () => { w.broken = true; }; return w; };
  const speak = async (phones) => { await all(phones, (p) => p.open()); await all(phones, (p) => p.mic(true)); await all(phones, (p) => p.on()); await all(phones, (p) => p.talk(true)); };

  console.log('== Yasak Kelime (a table game)');
  const f = await table('forbidden', 4, {});
  const phones = await all(f.people, (u, i) => phone(u, f.room, i));
  await speak(phones);
  const everybody = [[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]];
  check('in the lobby everybody hears everybody', await heard(phones, everybody, 10_000), await now(phones));
  f.session = await db.start(f.room, f.people);
  await all(phones, (p) => p.run(() => window.call.look()));
  check('before the games server has spoken nobody hears anybody', await heard(phones, [[], [], [], []], 3000) && (await phones[0].state()).note === 'waiting', [await now(phones), await phones[0].state()]);
  const lines = f.people.map((u) => join(f, u, 'table'));
  await until(() => lines.every((l) => l.last));
  const speaker = f.people.indexOf(lines[0].last?.view.speaker);
  const want = everybody.map((l) => l.filter((x) => x !== speaker));
  check('whoever describes is heard by nobody and hears all the others', speaker >= 0 && (await heard(phones, want, 12_000)), [speaker, await now(phones), lines[0].last]);
  const s = await phones[speaker].state();
  check('their phone says why, and nobody else is told their microphone is open', s.say === false && s.note === 'describing' && (await phones[(speaker + 1) % 4].state()).people.find((x) => x.id === f.people[speaker]).mic === false, s);
  await db.client(f.people[0], 'game_cancel_room', { room: f.room });
  for (const l of lines) l.close();
  await all(phones, (p) => p.page.close());

  console.log('== Gemideki Hain (an arena game): silent at work');
  const g = await table('starship', 2, {});
  const crew = await all(g.people, (u, i) => phone(u, g.room, i));
  await speak(crew);
  check('in the waiting room they talk', await heard(crew, [[1], [0]], 10_000), await now(crew));
  g.session = await db.start(g.room, g.people);
  await open(g, g.people[0]);
  await all(crew, (p) => p.run(() => window.call.look()));
  const arena = g.people.map((u) => join(g, u, 'arena'));
  await until(async () => (await crew[0].state()).note === 'silent', 10_000);
  check('on board nobody hears anybody, and the phone says why', JSON.stringify(await now(crew)) === '[[],[]]' && (await all(crew, (p) => p.state())).every((x) => x.note === 'silent' && !x.say && x.mic === 'on'), [await now(crew), await all(crew, (p) => p.state()), arena.map((x) => x.broken)]);
  const still = await rate(4000);
  check('and nothing is sent, although the microphones are on', still.up < 2 * 3.5 && still.down === 0, still);
  for (const l of arena) l.close();
}

try {
  await { sound, trouble, rules, venue }[PART]();
} catch (e) {
  failed += 1;
  console.log('  FAIL', e.stack);
} finally {
  if (failed && games) console.log(games.output().split('\n').filter((l) => !/info/.test(l)).slice(-25).join('\n'));
  if (failed) console.log(voice.output().split('\n').filter((l) => /rror|voice/.test(l)).slice(-15).join('\n'));
  await browser.close();
  voice.stop();
  games?.stop();
  web.close();
  web.closeAllConnections();
  db.stop();
  rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed, ${passed} passed` : `\nall ${passed} passed`);
process.exit(failed ? 1 : 0);
