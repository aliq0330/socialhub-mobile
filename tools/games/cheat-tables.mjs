/**
 * Cheats at the 27 games of the table server on this machine (docs/ANTI-CHEAT.md): the real Worker in Cloudflare's own runtime (workerd), a real
 * Postgres with every migration, the real Edge Function handlers, and phones that lie. Every line says what must NOT work; a FAIL is an open hole.
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cheat && node supabase/verification/local_referee.mjs cheat none
 *   node tools/games/cheat-tables.mjs [database=cheat] [1/3] [game,game|all] [lying,sleeping,flapping,together]     Needs: npm ci --prefix server/games. The three parts may run at the same time.
 */
import { randomUUID } from 'node:crypto';

import WebSocket from 'ws';

import { serverGame } from '../../src/features/games/games/serverGames.ts';
import { TABLE_GAMES } from '../../src/features/games/table/wire.ts';
import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';

import { liveDb, token } from './live-db.mjs';
import { startWorker } from './worker.mjs';

const [PART, PARTS] = (process.argv[3] ?? '1/1').split('/').map(Number);
const ONLY = process.argv[4]?.split(',');
const [API, PORT] = [18800 + PART * 10, 18801 + PART * 10];
const SECRET = 'x'.repeat(48);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let [passed, failed] = [0, 0];
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; if (!ok) console.log('  FAIL', name, JSON.stringify(info)?.slice(0, 600)); };

let db = null;
const http = (input, init) => (String(input).startsWith(`http://127.0.0.1:${PORT}`) ? fetch(input, init) : db.service(input, init));
db = await liveDb(process.argv[2] ?? 'cheat', API, {
  'game-referee': (r) => referee(r, { url: 'http://db', serviceKey: 'k', table: `http://127.0.0.1:${PORT}/table`, tableSecret: SECRET }, http),
  'okey-bank': (r) => bank(r, { url: 'http://db', serviceKey: 'k', secret: SECRET }, db.service),
});
const worker = await startWorker(PORT, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET, TABLE_FAST: '1' });

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log(`stopped\n\n${passed} passed, ${failed} failed`); worker.stop(); process.exit(1); });

/** Every phone has an address of its own, or the door of the Worker would close on the honest ones. */
let address = 0;
const from = () => { address += 1; return { headers: { 'CF-Connecting-IP': `10.${PART}.${address >> 8}.${address & 255}` } }; };

/** A phone without the app. With `honest` it plays the match by the computer's advice, up to `moves` of its own. */
function phone(user, room, game, o = {}) {
  const engine = serverGame(game);
  const p = { pic: null, acks: new Map(), no: null, over: false, moves: 0, closed: false, asleep: !o.honest };
  let [ws, at, busy, left, wire] = [null, null, false, false, true];
  const open = () => {
    ws = new WebSocket(`ws://127.0.0.1:${PORT}/table?room=${room}${at ? `&at=${at}` : ''}`, ['sh1', token(user)], from());
    ws.on('error', () => {});
    ws.on('close', () => { p.closed = true; if (!left && wire && !p.over && !p.no) setTimeout(open, 300); });
    ws.on('open', () => { p.closed = false; });
    ws.on('message', (d) => {
      const t = String(d);
      if (t === 'pong') return;
      const m = JSON.parse(t);
      if (m.t === 'pic') { o.see?.(m, p.pic); p.pic = m; void play(); }
      if (m.t === 'ack') p.acks.get(m.id)?.shift()?.(m.e);
      if (m.t === 'at') { at = m.at; ws.close(); }
      if (m.t === 'no') p.no = m.code;
      // `back`: nothing runs here any more. The app asks the room then; here the database is looked at.
      if (m.t === 'over' || m.t === 'back') p.over = true;
    });
  };
  open();
  p.say = (x) => { try { if (ws.readyState === 1) ws.send(typeof x === 'string' ? x : JSON.stringify(x)); } catch { /* gone */ } };
  p.act = (a, id = randomUUID()) => new Promise((r) => { p.acks.set(id, [...(p.acks.get(id) ?? []), r]); p.say({ t: 'act', id, a }); setTimeout(() => r('no_answer'), 3000); });
  async function play() {
    if (busy || p.asleep || !p.pic || p.over || left) return;
    const a = engine.bot(p.pic.view, user, 'medium', Math.random);
    if (!a) return;
    busy = true;
    if (o.pause) await wait(o.pause);
    if ((await p.act(a)) === null) p.moves += 1;
    busy = false;
    if (o.moves && p.moves >= o.moves) p.asleep = true;
  }
  /** The internet is gone for so long, then the app connects again. */
  p.offline = async (ms) => { wire = false; try { ws.close(); } catch { /* gone */ } await wait(ms); wire = true; if (!left && !p.over && !p.no) open(); };
  const beat = setInterval(() => { void play(); }, 250);
  const ping = setInterval(() => p.say('ping'), 5000);
  p.end = () => { left = true; clearInterval(beat); clearInterval(ping); try { ws.close(); } catch { /* gone */ } };
  return p;
}
const ask = async (user, room, action = null, id = randomUUID()) => {
  const r = await fetch(`${db.url}/functions/v1/game-referee`, { method: 'POST', headers: { Authorization: `Bearer ${token(user)}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ room, ...(action ? { action_id: id, action } : {}) }) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const manifest = async (game) => JSON.parse(await db.admin(`select manifest || jsonb_build_object('min', min_players, 'max', max_players) from public.games where id = '${game}';`));
/** Every number at its smallest: a shorter match with the same rules, and a clock of seconds. */
async function match(game, n, seconds, extra = {}) {
  const m = await manifest(game);
  const settings = Object.fromEntries(m.settings.filter((f) => typeof f.default === 'number').map((f) => [f.key, f.options ? f.options[0] : f.min]));
  const people = await Promise.all(Array.from({ length: n }, (_, i) => db.person(`P${i}`)));
  const room = await db.room(game, people, { ...settings, ...extra });
  const session = await db.start(room, people);
  if (settings.seconds) await db.admin(`update public.game_sessions set state = jsonb_set(state, '{settings,seconds}', '${seconds}') where id = '${session}';`);
  if (game === 'categories') await db.admin(`update public.game_sessions set state = jsonb_set(state, '{settings,rounds}', '1') where id = '${session}';`);
  // A match of a few seconds would be worth nothing.
  await db.admin(`update public.game_sessions set started_at = now() - interval '15 minutes' where id = '${session}';`);
  return { game, room, session, people };
}
const results = async (m) => JSON.parse(await db.admin(`select coalesce(jsonb_object_agg(user_id, jsonb_build_object('outcome', outcome, 'rank', rank, 'score', score, 'left', metadata -> 'left')), '{}') from public.game_results where session_id = '${m.session}';`));
const status = (m) => db.admin(`select status from public.game_sessions where id = '${m.session}';`);
async function ended(m, seconds) {
  for (let i = 0; i < seconds * 2; i += 1) { if ((await status(m)) !== 'in_progress') return true; await wait(500); }
  return false;
}
const people = async (game, few) => { const { min, max } = await manifest(game); return Math.max(min, few ? 2 : Math.min(max, 4)); };
const clock = (game) => (game === 'vampire' ? 3 : ['categories', 'sketch', 'word_chain'].includes(game) ? 7 : game === 'rummy51' ? 30 : game === 'forbidden' ? 3 : 2);

const attacks = {
  /** Rubbish, a stranger, somebody else's name, the doors of the database, the second judge; then the line is pulled and the computer plays on. */
  async lying(game) {
    const m = await match(game, await people(game, false), clock(game));
    const [cheat, ...fair] = m.people;
    const spy = phone(await db.person('Spy'), m.room, game);
    const c = phone(cheat, m.room, game, { honest: true, moves: 3 });
    const others = fair.map((p) => phone(p, m.room, game, { honest: true }));
    for (let i = 0; i < 40 && !c.pic; i += 1) await wait(100);
    check(`${game}: a stranger gets no picture`, spy.pic === null, spy.pic);
    spy.end();
    for (const x of ['{', '[]', 'null', '{"t":"act"}', '{"t":"pic","version":999}', '{"t":"over"}', '{"t":"back"}', JSON.stringify({ t: 'act', id: 'x', a: { type: 'x' } }), 'x'.repeat(9000)]) c.say(x);
    const bad = await Promise.all([{ type: 'timeout' }, { type: 'leave', player: fair[0] }, { type: 'finish', winners: [cheat] }, { type: '__proto__' }, { type: 'constructor', actor: fair[0] }].map((a) => c.act(a)));
    check(`${game}: made-up moves are refused with a word`, bad.every((e) => typeof e === 'string' && e !== 'server_error' && e !== 'no_answer'), bad);
    const doors = await Promise.all([
      ['table_put', { p_session: m.session, p_mode: 'end', p_version: 1, p_step: { done: true }, p_present: [cheat], p_at: 't0' }], ['table_open', { p_room: m.room, p_at: 't0' }],
      ['referee_open', { p_user: cheat, p_room: m.room, p_action_id: null, p_attempt: 0 }], ['_game_finish', { session: m.session }], ['table_lost', {}],
      ['game_act', { room: m.room, action_id: randomUUID(), action: { type: 'finish' } }],
    ].map(async ([fn, args]) => [fn, ((r) => r.error ?? r.value?.error ?? (r.value === null ? 'nothing' : 'open'))(await db.client(cheat, fn, args))]));
    check(`${game}: the doors of the judge are shut`, doors.every(([, e]) => e !== 'open'), doors);
    // The same move sent twice counts once.
    if (!c.over) { const id = randomUUID(); const a = serverGame(game).bot(c.pic?.view, cheat, 'easy', Math.random); if (a) { const [x, y] = await Promise.all([c.act(a, id), c.act(a, id)]); check(`${game}: the same move twice counts once`, !(x === null && y === null), [x, y]); } }
    for (let i = 0; i < 60 && !c.asleep && !c.over; i += 1) await wait(100);
    c.end();
    // Who is gone only for the last moments has played the match: the grace is 30 seconds, here 2.5.
    await wait(3500);
    const live = (await status(m)) === 'in_progress';
    const done = await ended(m, 150);
    const r = await results(m);
    check(`${game}: the match goes on to its end without the one whose line is gone`, done, { phase: others[0].pic?.phase });
    if (live && done) check(`${game}: the computer wins nothing for whoever pulled the line`, r[cheat]?.outcome === 'loss' && fair.some((p) => r[p].outcome === 'win' || r[p].outcome === 'draw'), r);
    const late = await ask(cheat, m.room, { type: 'finish' });
    check(`${game}: after the end nothing moves`, late.error !== null && (await status(m)) !== 'in_progress', late);
    others.forEach((p) => p.end());
  },
  /** On the line, but never a move: the computer must not win the match for them. */
  async sleeping(game) {
    // Their clocks are minutes long: tried by `npm test` (the clock of chess, `asleep` of Okey).
    if (game === 'chess' || game === 'okey') return;
    const m = await match(game, await people(game, true), clock(game));
    const [cheat, ...fair] = m.people;
    const c = phone(cheat, m.room, game);
    const others = fair.map((p) => phone(p, m.room, game, { honest: true }));
    const done = await ended(m, 170);
    const r = await results(m);
    check(`${game}: a match with a sleeper ends`, done, { phase: others[0].pic?.phase, view: JSON.stringify(others[0].pic?.view)?.slice(0, 300) });
    if (done) check(`${game}: sleeping wins nothing`, r[cheat]?.outcome !== 'win' || (r[cheat].left !== true && fair.some((p) => r[p].outcome === 'win')), r);
    [c, ...others].forEach((p) => p.end());
  },
  /** The internet goes and comes: again and again for a moment, then long enough for the computer to sit down. Nothing may break, stop or be won by it. */
  async flapping(game) {
    const m = await match(game, await people(game, true), clock(game));
    const [who, ...fair] = m.people;
    const wrong = [];
    // The same moment of the match seen again has the same clock, and nothing goes backwards.
    const see = (now, before) => { if (before && now.version < before.version) wrong.push(['back', before.version, now.version]); if (before && now.version === before.version && now.deadline !== before.deadline) wrong.push(['clock', before.deadline, now.deadline]); };
    const c = phone(who, m.room, game, { honest: true, see, pause: ['king', 'ludo'].includes(game) ? 80 : 500 });
    const others = fair.map((p) => phone(p, m.room, game, { honest: true, see, pause: ['king', 'ludo'].includes(game) ? 80 : 500 }));
    for (let i = 0; i < 40 && !c.pic; i += 1) await wait(100);
    for (let i = 0; i < 5 && !c.over; i += 1) { await c.offline(700); await wait(700); }
    const at = c.pic?.version ?? 0;
    await c.offline(3500);
    await wait(600);
    // Over while they were away: nothing to come back to, and who is gone at the end has lost.
    const early = (await status(m)) !== 'in_progress';
    if (early) console.log(`     ${game}: too short, over before the last return`);
    const back = early || (c.pic.version >= at && !c.closed && !c.pic.cpu.includes(who) && c.pic.active.includes(who));
    check(`${game}: whoever comes back has their place again`, back, { no: c.no, closed: c.closed, cpu: c.pic?.cpu, active: c.pic?.active });
    const done = game === 'chess' || game === 'okey' || (await ended(m, game === 'king' ? 330 : 170));
    check(`${game}: the match goes on to its end although the internet came and went`, done, { phase: c.pic?.phase });
    if (done && !['chess', 'okey'].includes(game)) { const r = await results(m); check(`${game}: ... with a result for everybody, and who came back has not left`, m.people.every((p) => r[p]) && (early || r[who].left !== true), r); }
    check(`${game}: no clock grew and nothing went backwards`, wrong.length === 0, wrong.slice(0, 4));
    [c, ...others].forEach((p) => p.end());
  },
  /** Everybody pulls the line; the match goes back to the database, and one comes back alone and asks the other judge. */
  async together(game) {
    const m = await match(game, await people(game, true), clock(game));
    const ps = m.people.map((p) => phone(p, m.room, game, { honest: true, moves: 2 }));
    await wait(4000);
    ps.forEach((p) => p.end());
    await wait(11_000);
    const back = phone(m.people[0], m.room, game, { honest: true });
    const done = await ended(m, 170);
    const r = await results(m);
    check(`${game}: everybody gone, one comes back: the match ends`, done, { phase: back.pic?.phase, no: back.no });
    if (done) check(`${game}: ... and whoever stayed away has not won`, m.people.slice(1).every((p) => r[p]?.outcome !== 'win' || r[m.people[0]]?.outcome === 'win'), r);
    back.end();
  },
};

const TRICKS = process.argv[5]?.split(',');
const games = (ONLY && ONLY[0] !== 'all' ? ONLY : TABLE_GAMES).filter((_, i) => i % PARTS === PART - 1);
const t0 = Date.now();
await Promise.all(games.flatMap((g) => Object.entries(attacks).filter(([n]) => !TRICKS || TRICKS.includes(n)).map(async ([name, f], i) => {
  await wait(i * 1500);
  try { await f(g); } catch (e) { check(`${g}: ${name}`, false, String(e?.stack ?? e)); }
  console.log(`     ${g}: ${name} played after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})));
const st = await fetch(`http://127.0.0.1:${PORT}/table/status`).then((r) => r.json());
check('nothing is left behind on the server', st.matches === 0, st);
const cries = worker.output().split('\n').filter((l) => /table (move|join)|TypeError|Uncaught/.test(l));
check('the server never stumbled', cries.length === 0, cries.slice(0, 5));
worker.stop();
db.stop();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
