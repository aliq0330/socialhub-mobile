/**
 * Cheats at the arena games on this machine (docs/ANTI-CHEAT.md): the real Worker in Cloudflare's own runtime (workerd), a real Postgres with every
 * migration, the real Edge Function handlers, and phones that lie. Every line says what must NOT work; a FAIL is an open hole.
 *   createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cheat && node supabase/verification/local_referee.mjs cheat none
 *   node tools/games/cheat-arena.mjs [database=cheat]        Needs: npm ci --prefix server/games. Takes about a minute and a half.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import WebSocket from 'ws';

import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';

import { whole } from '../../src/features/games/kit/arena/party.ts';

import { liveDb, token } from './live-db.mjs';
import { startWorker } from './worker.mjs';

const [API, PORT] = [18790, 18791];
const SECRET = 'x'.repeat(48);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let [passed, failed] = [0, 0];
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 500)); };

const old = 'http://old.server/arena';
/** Does the deployed function still ask a second server? What it is given here is what `index.ts` gives it. */
const second = /arenaBefore\s*:/.test(readFileSync(new URL('../../supabase/functions/game-referee/index.ts', import.meta.url), 'utf8'));
/** What a lone player can make an old arena say about any match: the rival never came there, so it is a walkover. */
const lone = { over: true, score: [1, 0], won: 0, how: 'walkover', stats: {} };
let db = null;
const http = async (input, init) => {
  const url = String(input);
  if (url.startsWith(old)) return Response.json(lone);
  return url.startsWith(`http://127.0.0.1:${PORT}`) ? fetch(url, init) : db.service(input, init);
};
db = await liveDb(process.argv[2] ?? 'cheat', API, {
  'game-referee': (r) => referee(r, { url: 'http://db', serviceKey: 'k', arena: `http://127.0.0.1:${PORT}/arena`, ...(second ? { arenaBefore: old } : {}) }, http),
  'okey-bank': (r) => bank(r, { url: 'http://db', serviceKey: 'k', secret: SECRET }, db.service),
});
const worker = await startWorker(PORT, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET });

/** Every phone has an address of its own, or the door of the Worker (120 a minute from one) would close on the honest ones. */
let address = 0;
const from = () => { address += 1; return { headers: { 'CF-Connecting-IP': `10.0.${address >> 8}.${address & 255}` } }; };

/** A phone without the app: it says whatever it wants. */
function phone(user, room, o = {}) {
  const p = { ws: null, got: [], over: null, seat: null, errors: [], closed: false, last: null, open: false };
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/arena?room=${o.path ?? room}`, ['sh1', token(user)], from());
  p.ws = ws;
  p.done = new Promise((r) => { ws.onclose = () => { p.closed = true; r(); }; });
  ws.onerror = () => {};
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.t === 's') { p.last = whole(m.s, p.last); o.see?.(p.last); return; }
    p.got.push(m);
    if (m.t === 'hello') p.seat = m.seat;
    if (m.t === 'over') { p.over = m.result; p.last = m.s; }
    if (m.t === 'error') p.errors.push(m.code);
  };
  p.ready = new Promise((r) => { ws.onopen = () => { p.open = true; ws.send(JSON.stringify({ t: 'join', room, token: token(user), look: '' })); r(true); }; setTimeout(() => r(false), 8000); ws.addEventListener('close', () => r(false)); });
  p.say = (x) => { try { if (ws.readyState === 1) ws.send(typeof x === 'string' ? x : JSON.stringify(x)); } catch { /* gone */ } };
  // as the app does: who says nothing for twenty seconds is taken for gone
  const beat = setInterval(() => p.say({ t: 'ping', at: 1 }), 3000);
  p.done.then(() => clearInterval(beat));
  let q = 1;
  p.play = (i) => { p.say({ t: 'i', q, l: [i, i] }); q += 2; };
  p.end = () => { try { ws.close(); } catch { /* gone */ } };
  return p;
}
const REST = { hockey: [0, 620], headball: [0], korebe: [0, 0, 0], starship: [0, 0, 0, 0], hideseek: [0, 0, 0], dragon: [0, 0, 0], giantball: [0, 0, 0, 0, 0], dodgeball: [0, 0, 0, 0, 0], copsrobbers: [0, 0, 0], balloons: [0, 0, 0, 0, 0] };
/** Keeps an honest phone in the match. */
const hold = (p, game) => { const t = setInterval(() => p.play(REST[game]), 66); p.done.then(() => clearInterval(t)); return p; };
const ask = async (user, room, action = null, path = room) => {
  const r = await fetch(`${db.url}/functions/v1/game-referee`, { method: 'POST', headers: { Authorization: `Bearer ${token(user)}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ room: path, ...(action ? { action_id: randomUUID(), action } : {}) }) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const match = async (game, n = 2, settings = {}, before = null) => {
  const people = await Promise.all(Array.from({ length: n }, (_, i) => db.person(`P${i}`)));
  const room = await db.room(game, people, settings);
  if (before) await before(room);
  const session = await db.start(room, people);
  for (const p of people) await ask(p, room);
  return { room, session, people };
};
const results = async (m) => JSON.parse(await db.admin(`select coalesce(jsonb_object_agg(user_id, outcome), '{}') from public.game_results where session_id = '${m.session}';`));
const status = (m) => db.admin(`select status from public.game_sessions where id = '${m.session}';`);
const watchers = (m) => db.admin(`update public.game_rooms set allow_spectators = true where id = '${m.room}';`);

const attacks = {
  async 'a win from another server, or one that is only claimed'() {
    const m = await match('headball');
    const [cheat, fair] = m.people;
    const [a, b] = [hold(phone(cheat, m.room), 'headball'), hold(phone(fair, m.room), 'headball')];
    await Promise.all([a.ready, b.ready]);
    await wait(1500);
    const r = await ask(cheat, m.room, { type: 'report' });
    check('a lone match on an old server decides nothing', (await status(m)) === 'in_progress', [r.error, await results(m)]);
    await ask(cheat, m.room, { type: 'report', report: lone, result: lone, score: [99, 0], won: 0 });
    check('a result inside the message is not read', (await status(m)) === 'in_progress');
    await ask(cheat, m.room, { type: 'report' }, m.room.toUpperCase());
    check('the room written in capitals is no other room', (await status(m)) === 'in_progress');
    const ghost = phone(cheat, m.room, { path: m.room.toUpperCase() });
    check('... and opens no second match', !(await ghost.ready));
    a.end(); b.end();
  },
  async 'looking into a match without being in the room'() {
    const m = await match('starship', 2);
    const [a, b] = m.people.map((p) => hold(phone(p, m.room), 'starship'));
    await Promise.all([a.ready, b.ready]);
    const spy = phone(await db.person('Spy'), m.room);
    await spy.ready;
    await wait(8000);
    check('a stranger is not let into a public match', spy.last === null && spy.seat === null, { seat: spy.seat, saw: spy.last && Object.keys(spy.last) });
    await db.client(m.people[1], 'game_leave_room', { room: m.room });
    b.end();
    const back = phone(m.people[1], m.room);
    await back.ready;
    await wait(1000);
    check('who has left the room does not play on', back.seat === null, back.seat);
    a.end(); spy.end(); back.end();
  },
  async 'a second account as a spectator'() {
    const go = async (game, bad, seconds) => {
      const m = await match(game, 2, {}, null);
      await watchers(m);
      const eye = await db.person('Eye');
      const joined = await db.client(eye, 'game_join_room', { room: m.room, as_spectator: true });
      const ps = m.people.map((p) => hold(phone(p, m.room), game));
      await Promise.all(ps.map((p) => p.ready));
      let [leak, seen] = [null, 0];
      const w = phone(eye, m.room, { see: (s) => { seen += 1; leak ??= bad(s); } });
      await w.ready;
      await wait(seconds * 1000);
      check(`${game}: a proper spectator is let in and sees the match`, !joined.error && seen > 20, [joined, seen]);
      check(`${game}: ... and is told no secret`, leak === null, leak);
      w.say({ t: 'i', q: 1, l: [REST[game]] });
      [...ps, w].forEach((p) => p.end());
    };
    await Promise.all([
      go('starship', (s) => (s.ph === 'play' && s.men.some(Boolean) ? { ph: s.ph, men: s.men.filter(Boolean).length } : null), 24),
      go('hideseek', (s) => (s.ph === 'hide' && (s.men.some((p, i) => p && s.side[i] === 0) || s.things.length > 0) ? { ph: s.ph, hiders: s.men.filter((p, i) => p && s.side[i] === 0).length, things: s.things.length } : null), 24),
    ]);
  },
  async 'switching the internet off and on while behind'() {
    const m = await match('headball', 2, { length: 60 });
    const [cheat, fair] = m.people;
    const b = hold(phone(fair, m.room), 'headball');
    await b.ready;
    const from = Date.now();
    let n = 0;
    while (Date.now() - from < 50_000 && !b.over) { const a = phone(cheat, m.room); await a.ready; await wait(150); a.end(); n += 1; await wait(600); }
    check('it does not hold the match for ever', b.over !== null, { seconds: (Date.now() - from) / 1000, drops: n });
    await ask(fair, m.room, { type: 'report' });
    const r = await results(m);
    check('... the one who stayed wins', r[fair] === 'win' && r[cheat] === 'loss', r);
    await wait(1000);
    const told = JSON.parse(await db.admin(`select coalesce(jsonb_agg(jsonb_build_object('user', user_id, 'sign', detail->>'sign')), '[]') from public.security_events where kind = 'game_cheating' and resource_id = '${m.session}';`));
    check('... the staff are told, and only about the cheat', told.some((x) => x.sign === 'stalling') && told.every((x) => x.user === cheat), told);
    b.end();
  },
  async 'a match for chips that one simply does not come back to'() {
    const m = await (async () => {
      const people = await Promise.all([db.person('Rich'), db.person('Fair')]);
      for (const p of people) await db.client(p, 'chips_me', { game: 'headball' });
      const made = await db.client(people[0], 'game_create_table', { game: 'headball', room_name: 'T', room_visibility: 'public', max_people: 2, room_settings: {}, spectators: false, stake: 50 });
      if (made.error) throw new Error(`table: ${made.error}`);
      const room = typeof made.value === 'string' ? made.value : made.value.room ?? made.value.id;
      await db.client(people[1], 'game_join_room', { room });
      await db.client(people[1], 'game_set_ready', { room, ready: true });
      const s = await db.client(people[0], 'game_start', { room });
      const session = s.value ?? await db.admin(`select id from public.game_sessions where room_id = '${room}';`);
      for (const p of people) await ask(p, room);
      return { room, session, people };
    })();
    const chips = async (u) => Number(await db.admin(`select balance from public.chip_wallets where user_id = '${u}' and game_id = 'headball';`));
    const [cheat, fair] = m.people;
    const [a, b] = [phone(cheat, m.room), hold(phone(fair, m.room), 'headball')];
    await Promise.all([a.ready, b.ready]);
    const held = [await chips(cheat), await chips(fair)];
    check('both entries lie on the table', held[0] === 950 && held[1] === 950, held);
    await wait(500);
    a.end();
    await Promise.race([b.done, wait(26_000)]);
    await ask(fair, m.room, { type: 'report' });
    check('the entry is lost, the winner gets both', (await chips(cheat)) === 950 && (await chips(fair)) === 1050, [await chips(cheat), await chips(fair)]);
    b.end();
  },
  async 'a side that is ahead (or behind) switches the internet off together'() {
    const m = await match('giantball', 2);
    const ps = m.people.map((p) => hold(phone(p, m.room), 'giantball'));
    await Promise.all(ps.map((p) => p.ready));
    await wait(1500);
    ps.forEach((p) => p.end());
    const k = ps[0].last?.k ?? 0;
    await wait(6000);
    const back = hold(phone(m.people[0], m.room), 'giantball');
    await back.ready;
    await wait(700);
    check('the match went on without them', (back.last?.k ?? 0) > k + 150, [k, back.last?.k]);
    back.end();
  },
  async 'who leaves loses, and nobody plays in their place'() {
    // Gemideki Hain without a computer on board: were it the traitor, it would win by the rules as soon as only one of the crew is left.
    // people go one after another, as the button does it, until the match is decided
    const go = async (game, n, settings = {}) => {
      const m = await match(game, n, settings);
      const ps = m.people.map((p) => hold(phone(p, m.room), game));
      await Promise.all(ps.map((p) => p.ready));
      await wait(6000 + Math.random() * 3000);
      const left = [];
      for (let i = 0; i < n - 1 && !ps.some((p) => p.over); i += 1) {
        ps[i].say({ t: 'bye' });
        const r = await db.client(m.people[i], 'game_leave_room', { room: m.room });
        if (r.error) check(`${game}: leaving works`, false, r);
        await ask(m.people[i], m.room);
        ps[i].end();
        left.push(i);
        // eleven matches at once on one machine: the answer may take a moment
        await Promise.race([Promise.any(ps.slice(i + 1).map((p) => p.done)), wait(2500)]);
        if (i === 0 && n > 2 && !ps[1].over) {
          const seen = ps[1].last;
          check(`${game}: the others are told who is gone`, ((seen?.gone ?? 0) & 1) === 1, seen?.gone);
          const again = phone(m.people[0], m.room);
          await again.ready;
          await wait(400);
          check(`${game}: ... who does not come back`, again.seat === null || again.seat === -1, again.seat);
          again.end();
        }
      }
      const rest = m.people.filter((_, i) => !left.includes(i));
      check(`${game}: the last one of a side ends it at once`, ps.some((p) => p.over?.how === 'walkover'), { left, over: ps.map((p) => p.over?.how ?? null) });
      await ask(rest[0], m.room, { type: 'report' });
      const r = await results(m);
      check(`${game}: who left has lost, who stayed has won`, left.every((i) => r[m.people[i]] !== 'win' && r[m.people[i]] !== 'draw') && rest.some((p) => r[p] === 'win'), { left, r: m.people.map((p) => r[p] ?? null) });
      ps.forEach((p) => p.end());
    };
    await Promise.all([
      go('dodgeball', 4), go('giantball', 4), go('hideseek', 4), go('copsrobbers', 4), go('balloons', 4), go('starship', 6, { company: 6 }), go('korebe', 3), go('dragon', 3), go('hockey', 2), go('headball', 2),
    ]);
  },
  async 'a line that breaks: thirty seconds in the whole match'() {
    const m = await match('dodgeball', 4);
    const ps = m.people.map((p) => hold(phone(p, m.room), 'dodgeball'));
    await Promise.all(ps.map((p) => p.ready));
    await wait(4000);
    ps[0].end();
    await wait(12_000);
    const back = hold(phone(m.people[0], m.room), 'dodgeball');
    await back.ready;
    await wait(500);
    check('back after twelve seconds: the same seat', back.seat === 0, back.seat);
    back.end();
    await wait(15_000);
    if (!ps[1].over) check('twenty-seven seconds in all: still in it', ((ps[1].last?.gone ?? 0) & 1) === 0, ps[1].last?.gone);
    await wait(7000);
    if (!ps[1].over) check('more than thirty: out', ((ps[1].last?.gone ?? 0) & 1) === 1, ps[1].last?.gone);
    ps.forEach((p) => p.end());
  },
  async 'the internet goes and comes, in every arena game'() {
    await Promise.all(Object.keys(REST).map(async (game) => {
      const m = await match(game, ['korebe', 'dragon'].includes(game) ? 3 : game === 'starship' ? 6 : 2);
      const others = m.people.slice(1).map((p) => hold(phone(p, m.room), game));
      let me = hold(phone(m.people[0], m.room), game);
      await Promise.all([me, ...others].map((p) => p.ready));
      await wait(1000);
      const seat = me.seat;
      const seats = [];
      for (const away of [400, 1500, 5000]) {
        me.end();
        await wait(away);
        if (others[0].over) break;
        me = hold(phone(m.people[0], m.room), game);
        await me.ready;
        await wait(900);
        seats.push(me.seat, (me.last?.k ?? 0) > 0);
      }
      check(`${game}: three breaks, back on the same seat each time, and the match runs`, seat !== null && (others[0].over !== null || seats.every((x) => x === seat || x === true)), { seat, seats, over: others[0].over?.how });
      check(`${game}: ... nobody was thrown out or has lost by it`, others[0].over?.how !== 'walkover' && ((others[0].last?.gone ?? 0) & 1) === 0, { over: others[0].over?.how, gone: others[0].last?.gone });
      [me, ...others].forEach((p) => p.end());
    }));
  },
  async 'messages nobody would send'() {
    const m = await match('dodgeball', 3);
    const ps = m.people.map((p) => phone(p, m.room));
    await Promise.all(ps.map((p) => p.ready));
    hold(ps[0], 'dodgeball'); hold(ps[1], 'dodgeball');
    const bad = ['{', 'null', '[]', '1', '"i"', '{"t":"i"}', '{"t":"i","q":-1,"l":[[0,0,0,0,0]]}', '{"t":"i","q":1e999,"l":[]}', '{"t":"i","q":1,"l":[[1e999,0,0,0,0]]}', '{"t":"i","q":1,"l":[[101,0,0,0,0]]}', '{"t":"i","q":1,"l":[{"__proto__":{"x":1}}]}', '{"t":"over","result":{"won":0}}', '{"t":"i","q":1,"l":[[0.5,0,0,0,0]]}',
      JSON.stringify({ t: 'i', q: 1, l: Array(61).fill([0, 0, 0, 0, 0]) }), JSON.stringify({ t: 'join', token: 'x'.repeat(5000), room: m.room })];
    let kept = 0;
    for (const x of bad) { const p = phone(m.people[2], m.room); await p.ready; p.say(x); await Promise.race([p.done, wait(1200)]); if (!p.closed) kept += 1; p.end(); }
    check('each of them closes the line of who sent it', kept === 0, kept);
    const flood = phone(m.people[2], m.room);
    await flood.ready;
    for (let i = 0; i < 1500; i += 1) flood.say({ t: 'ping', at: i });
    await Promise.race([flood.done, wait(4000)]);
    check('a flood is cut off', flood.closed && flood.errors.includes('rate_limited'), flood.errors);
    const before = ps[0].last?.k ?? 0;
    await wait(1200);
    check('the others play on meanwhile', !ps[0].closed && (ps[0].last?.k ?? 0) > before, [before, ps[0].last?.k]);
    ps.forEach((p) => p.end());
  },
  async 'the doors of the database'() {
    const m = await match('hockey');
    const [cheat] = m.people;
    const v = Number(await db.admin(`select version from public.game_sessions where id = '${m.session}';`));
    const step = { state: { scores: { [cheat]: 9 }, views: {} }, phase: 'done', round: 1, deadline: null, done: true, event: 'MATCH_OVER' };
    const tries = {
      referee_commit: { p_user: cheat, p_room: m.room, p_session: m.session, p_version: v, p_action_id: randomUUID(), p_step: step },
      referee_open: { p_user: cheat, p_room: m.room, p_action_id: null }, game_talk_set: { p_room: m.room, p_session: m.session, p_talk: null },
      _game_finish: { sid: m.session }, _game_cancel: { sid: m.session }, arena_signals: { p_room: m.room, p_session: m.session, p_signals: [] },
    };
    for (const [fn, args] of Object.entries(tries)) { const r = await db.client(cheat, fn, args); check(`a phone cannot call ${fn}`, Boolean(r.error), r); }
    const act = await db.client(cheat, 'game_act', { room: m.room, action_id: randomUUID(), action: { type: 'report', won: 0 } });
    check('game_act does not end it either', (await status(m)) === 'in_progress', act);
    const set = await db.client(cheat, 'game_create_room', { game: 'starship', room_name: 'T', room_visibility: 'public', room_settings: { wish: 'traitor', bots: 'easy', match: 'x', plan: '01' } });
    const kept = JSON.parse(await db.admin(`select settings from public.game_rooms where id = '${set.value}';`));
    check('no own rules in the settings of a room', !('wish' in kept) && !('match' in kept) && !('plan' in kept), kept);
  },
};

const only = process.argv[3];
await Promise.all(Object.entries(attacks).filter(([n]) => !only || n.includes(only)).map(async ([name, run]) => {
  try { await run(); } catch (e) { check(name, false, String(e?.stack ?? e)); }
}));
console.log(`\n${passed} passed, ${failed} failed`);
const wrong = worker.output().split('\n').filter((l) => /uncaught|exception|arena signs|arena message/i.test(l));
if (wrong.length) console.log(wrong.slice(0, 10).join('\n'));
worker.stop();
db.stop();
process.exit(failed ? 1 : 0);
