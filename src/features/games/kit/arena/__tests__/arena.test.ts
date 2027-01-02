import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ArenaHub, supabaseAdmit, type Ticket, type Wire } from '../../../../../../server/arena/src/arena.ts';
import { headballSim } from '../../../games/headball/engine/sim.ts';
import { hockeySim } from '../../../games/hockey/engine/sim.ts';
import { hockeyEngine } from '../../../games/hockey/engine/engine.ts';
import { createLocalMatch } from '../../../referee/local.ts';
import { makeMatch, seeded } from '../../../referee/__tests__/support.ts';
import { ArenaLink } from '../link.ts';
import { ArenaMatch, GONE_MS, WAIT_MS } from '../match.ts';
import { Predictor, Solo } from '../predict.ts';
import { readResult } from '../referee.ts';
import { copy, type ArenaSim, type ArenaState, type Input } from '../types.ts';
import { createWays } from '../ways.ts';

const SIMS = [hockeySim, headballSim] as unknown as ArenaSim[];
const RULES = { hockey: { goals: 5, length: 90 }, headball: { goals: 3, length: 60 } } as Record<string, Record<string, number>>;
const REST: Record<string, [Input, Input]> = { hockey: [[0, 620], [0, -620]], headball: [[0], [0]] };

function play(sim: ArenaSim, seed: number, levels: ['easy' | 'medium' | 'hard', 'easy' | 'medium' | 'hard'], each?: (s: ArenaState) => void): ArenaState {
  const s = sim.create(RULES[sim.id]!, seed);
  const rand = seeded(seed);
  const [a, b] = [{}, {}];
  for (let i = 0; i < 60 * 400 && s.won === null; i += 1) { sim.step(s, [sim.bot(s, 0, levels[0], a, rand), sim.bot(s, 1, levels[1], b, rand)]); each?.(s); }
  return s;
}

describe('arena: the simulations', () => {
  for (const sim of SIMS) {
    it(`${sim.id}: a match ends, nothing leaves the field, the same inputs give the same match`, () => {
      const one = play(sim, 4, ['medium', 'medium'], (s) => { for (const v of sim.points(s)) assert.ok(Number.isFinite(v) && Math.abs(v) < 7.5, String(v)); });
      assert.ok(one.won !== null);
      assert.deepEqual(play(sim, 4, ['medium', 'medium']), one);
      assert.ok(Object.keys(sim.stats(one)).length >= 3);
    });
    it(`${sim.id}: a state that went through JSON goes on exactly the same`, () => {
      const a = sim.create({}, 9);
      for (let i = 0; i < 400; i += 1) sim.step(a, REST[sim.id]!);
      const b = copy(a);
      for (let i = 0; i < 400; i += 1) { sim.step(a, REST[sim.id]!); sim.step(b, REST[sim.id]!); }
      assert.deepEqual(a, b);
    });
    it(`${sim.id}: the better computer usually wins`, () => {
      let won = 0;
      for (let seed = 1; seed <= 40; seed += 1) if (play(sim, seed, ['hard', 'easy']).won === 0) won += 1;
      assert.ok(won >= 28, `${won} of 40`);
    });
    it(`${sim.id}: refuses inputs that are not one`, () => {
      for (const bad of [null, 1, {}, [], ['1', '2'], [NaN, 0], [1, 2, 3], [1.5], [-1], [99_999]]) assert.equal(sim.clean(bad), null, JSON.stringify(bad));
    });
  }
  it('hockey: nobody crosses the middle, whatever the hand says', () => {
    const s = hockeySim.create({}, 1);
    for (let i = 0; i < 300; i += 1) hockeySim.step(s, [hockeySim.clean([5e9, -5e9])!, hockeySim.clean([-5e9, 5e9])!]);
    assert.ok(s.mallets[0][1] >= 0.069 && s.mallets[1][1] <= -0.069);
    assert.ok(Math.abs(s.mallets[0][0]) <= 0.4301);
  });
  it('hockey: a resting puck goes over after seven seconds', () => {
    const s = hockeySim.create({ extras: 'off' }, 1);
    const side = Math.sign(s.pucks[0]![1]);
    for (let i = 0; i < 60 * 10.5; i += 1) hockeySim.step(s, [[400, 800], [400, -800]]);
    assert.equal(Math.sign(s.pucks[0]![1]), -side);
  });
  it('head football: a ball that rests on a head or is stuck between two is not a header sixty times a second', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = play(headballSim as unknown as ArenaSim, seed, ['medium', 'hard']) as unknown as ReturnType<typeof headballSim.create>;
      for (const n of [0, 1] as const) assert.ok(s.headers[n] <= (s.k / 60) * 2, `${s.headers[n]} headers in ${Math.round(s.k / 60)} s`);
    }
    const s = headballSim.create({ extras: 'off' }, 1);
    for (let i = 0; i < 60 * 30; i += 1) { s.ball = [s.men[0].x, 2.4, 0, -4]; headballSim.step(s, [[0], [0]]); }
    assert.ok(s.headers[0] <= 121, String(s.headers[0]));
  });
  it('head football: the kick needs a new press, the super shot a full bar, ice holds still', () => {
    const s = headballSim.create({ extras: 'off' }, 1);
    s.hold = 0;
    s.men[0].x = -1; s.ball = [-0.4, 0.3, 0, 0];
    headballSim.step(s, [[8], [0]]);
    for (let i = 0; i < 6; i += 1) headballSim.step(s, [[8], [0]]);
    assert.ok(s.ball[2] > 5, 'the ball flies to the right');
    for (let i = 0; i < 60; i += 1) headballSim.step(s, [[8], [0]]);
    assert.equal(s.kicks[0], 1);
    assert.equal(s.men[0].hot, 0);
    s.men[0].energy = 100;
    headballSim.step(s, [[16], [0]]);
    assert.ok(s.men[0].hot > 0 && s.men[0].energy < 10);
    s.men[1].ice = 60;
    const x = s.men[1].x;
    for (let i = 0; i < 30; i += 1) headballSim.step(s, [[0], [1]]);
    assert.ok(Math.abs(s.men[1].x - x) < 0.02);
  });
});

describe('arena: a match on the server', () => {
  const start = () => {
    const m = new ArenaMatch(hockeySim, {}, ['a', 'b'], 1, 0);
    const got: Record<string, string[]> = { a: [], b: [], w: [] };
    return { m, got, line: (who: string) => (text: string) => { got[who]!.push(text); } };
  };
  it('waits for both, then plays; spectators only look', () => {
    const { m, got, line } = start();
    assert.equal(m.join('a', 'red,flat', line('a'), 0), 0);
    assert.equal(m.phase, 'wait');
    assert.equal(m.join('x', '', line('w'), 0), -1);
    assert.equal(m.join('b', 'gold,crown', line('b'), 100), 1);
    assert.equal(m.phase, 'play');
    for (let i = 0; i < 60; i += 1) m.tick(200 + i * 16);
    assert.ok(got.w!.filter((x) => x.startsWith('{"t":"s"')).length >= 30);
    assert.ok(got.a!.some((x) => x.includes('"looks":["red,flat","gold,crown"]')));
  });
  it('gives the match to the one who came', () => {
    const { m, line } = start();
    m.join('b', '', line('b'), 0);
    m.tick(WAIT_MS - 1);
    assert.equal(m.phase, 'wait');
    m.tick(WAIT_MS + 1);
    assert.deepEqual([m.result!.won, m.result!.how, m.result!.score], [1, 'walkover', [0, 1]]);
  });
  it('stops while someone is gone, goes on when they return, ends when they do not', () => {
    const { m, line } = start();
    const [a, b] = [line('a'), line('b')];
    m.join('a', '', a, 0);
    m.join('b', '', b, 0);
    for (let i = 0; i < 30; i += 1) m.tick(i * 16);
    m.drop(a, 500);
    const k = m.peek().k;
    m.tick(5000);
    assert.equal(m.phase, 'gone');
    assert.equal(m.peek().k, k);
    m.join('a', '', line('a'), 6000);
    m.tick(6016);
    assert.equal(m.peek().k, k + 1);
    m.drop(b, 7000);
    m.tick(7000 + GONE_MS + 1);
    assert.equal(m.result!.won, 0);
    assert.ok(m.result!.score[0] > m.result!.score[1]);
  });
  it('a burst of inputs neither gains steps nor stays behind', () => {
    const { m, line } = start();
    m.join('a', '', line('a'), 0);
    m.join('b', '', line('b'), 0);
    m.input(0, 1, Array.from({ length: 40 }, () => [100, 500]));
    for (let i = 0; i < 90; i += 1) { m.input(0, 41 + i, [[100, 500]]); m.tick(i * 16); }
    assert.equal(m.peek().k, 90);
    assert.ok((m as unknown as { seats: { queue: unknown[] }[] }).seats[0]!.queue.length <= 3);
    assert.equal(m.input(0, 200, ['nonsense']), false);
  });
});

describe('arena: the phone', () => {
  it('shows my own move at once and ends where the server is, with a line of 120 ms', () => {
    for (const sim of SIMS) {
      const server = sim.create({}, 3);
      const phone = new Predictor(sim, copy(server), 0);
      const up: { at: number; q: number; i: Input }[] = [];
      const down: { at: number; s: ArenaState; a: number }[] = [];
      const rand = seeded(8);
      let ack = 0;
      let last: Input = REST[sim.id]![0];
      let worst = 0;
      for (let k = 0; k < 60 * 12; k += 1) {
        const mine = sim.bot(phone.state, 0, 'medium', {}, rand);
        phone.advance(1 / 60, mine);
        const { from, list } = phone.send();
        list.forEach((i, n) => up.push({ at: k + 4, q: from + n, i }));
        while (up[0] && up[0].at <= k) { const x = up.shift()!; last = x.i; ack = x.q; }
        sim.step(server, [last, REST[sim.id]![1]]);
        if (k % 2 === 0) down.push({ at: k + 4, s: copy(server), a: ack });
        while (down[0] && down[0].at <= k) { const x = down.shift()!; phone.correct(x.s, x.a); }
        assert.ok(phone.waiting < 20);
        const shown = phone.shown();
        if (k > 60) worst = Math.max(worst, Math.abs(shown[0]! - sim.points(server)[0]!));
      }
      assert.ok(worst < sim.snap * 1.5, `${sim.id} ${worst}`);
    }
  });
  it('against the computer: 120 pictures a second play the same time, every event is told once', () => {
    const solo = new Solo(headballSim, headballSim.create({ length: 60 }, 2), 'hard', seeded(1));
    const seen = new Set<string>();
    for (let i = 0; i < 120 * 30; i += 1) { solo.advance(1 / 120, [0]); for (const e of solo.heard()) { const id = JSON.stringify(e); assert.ok(!seen.has(id) || e[1] === 'bounce' || e[1] === 'touch', id); seen.add(id); } }
    assert.ok(Math.abs(solo.state.k - 1800) <= 2);
    assert.ok([...seen].some((x) => x.includes('"go"')));
  });
});

/** A server without a network: both ends of every line in this process. */
function world(tickets: Record<string, Ticket>) {
  let now = 1000;
  const hub = new ArenaHub(async (token, room) => (room === ROOM ? (tickets[token] ?? null) : null), () => now);
  const sockets: { close(): void }[] = [];
  const socket = (): WebSocket => {
    const ws = { readyState: 0, onopen: null as null | (() => void), onmessage: null as null | ((e: { data: string }) => void), onclose: null as null | (() => void), onerror: null, send(_: string) {}, close() {} };
    const wire: Wire = { send: (t) => queueMicrotask(() => ws.onmessage?.({ data: t })), close: () => shut(), buffered: () => 0 };
    const c = hub.open(wire);
    const shut = () => { if (ws.readyState === 3) return; ws.readyState = 3; hub.close(c); queueMicrotask(() => ws.onclose?.()); };
    ws.send = (t) => { void hub.message(c, t); };
    ws.close = shut;
    sockets.push(ws);
    queueMicrotask(() => { ws.readyState = 1; ws.onopen?.(); });
    return ws as unknown as WebSocket;
  };
  return { hub, socket, sockets, pass: (ms: number) => { now += ms; } };
}
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ticket = (user: string, over: Partial<Ticket> = {}): Ticket => ({ user, session: 's1', game: 'headball', players: ['a', 'b'], settings: { goals: 3, length: 60 }, live: true, ...over });
const quiet = () => new Promise((r) => setTimeout(r, 0));

describe('arena: phones and server together', () => {
  it('two phones play a whole match, one line breaks in the middle, and both see the same end', async () => {
    const w = world({ a: ticket('a'), b: ticket('b') });
    const link = (who: string) => new ArenaLink({ url: 'x', make: (first: ArenaState, seat: number) => new Predictor(headballSim as unknown as ArenaSim, first, seat as 0 | 1 | -1), room: ROOM, look: 'cap,tan,red', token: async () => who, changed: () => {}, socket: () => w.socket() });
    const phones = [link('a'), link('b')];
    const rand = seeded(6);
    const memory = [{}, {}];
    let cut = false;
    for (let i = 0; i < 60 * 260 && !phones.every((p) => p.status === 'over'); i += 1) {
      phones.forEach((p, n) => { if (p.runner) p.advance(1 / 60, headballSim.bot(p.runner.state, n as 0 | 1, n ? 'easy' : 'hard', memory[n]!, rand)); });
      w.hub.tick();
      w.pass(1000 / 60);
      if (i % 2 === 0) await quiet();
      if (i === 900) { cut = true; w.sockets[1]!.close(); }
      if (phones[1]!.status === 'connect' && cut) await new Promise((r) => setTimeout(r, 60));
    }
    assert.deepEqual(phones.map((p) => p.status), ['over', 'over']);
    assert.equal(w.sockets.length, 3, 'the second phone came back once');
    assert.deepEqual(phones[0]!.result, phones[1]!.result);
    assert.deepEqual(w.hub.result('s1'), phones[0]!.result);
    assert.ok(readResult(phones[0]!.result));
    assert.deepEqual(phones[0]!.looks, ['cap,tan,red', 'cap,tan,red']);
    phones.forEach((p) => p.close());
  });

  it('lets nobody in who may not play, and nobody shout', async () => {
    const w = world({ a: ticket('a'), old: ticket('a', { session: 's9', live: false }), chess: ticket('a', { session: 's8', game: 'chess' }), proto: ticket('a', { session: 's7', game: 'constructor' }) });
    const talk = async (...texts: string[]) => {
      const out: string[] = [];
      let closed = '';
      const c = w.hub.open({ send: (t) => out.push(t), close: (_, r) => { closed = r; }, buffered: () => 0 });
      for (const t of texts) await w.hub.message(c, t);
      w.hub.close(c);
      return { out, closed };
    };
    const join = (token: string, room = ROOM) => JSON.stringify({ t: 'join', token, room });
    assert.equal((await talk(join('nobody'))).closed, 'not_found');
    assert.equal((await talk(join('a', 'x'))).closed, 'invalid_action');
    assert.equal((await talk(join('old'))).closed, 'not_in_progress');
    assert.equal((await talk(join('chess'))).closed, 'unknown_game');
    assert.equal((await talk(join('proto'))).closed, 'unknown_game');
    assert.equal((await talk('{no')).closed, 'invalid_action');
    assert.equal((await talk('null')).closed, 'invalid_action');
    assert.equal((await talk(join('a'), JSON.stringify({ t: 'i', q: 1, l: [[1.5]] }))).closed, '', 'before the match starts inputs are not looked at');
    assert.equal((await talk(...Array.from({ length: 400 }, () => JSON.stringify({ t: 'ping', at: 1 })))).closed, 'rate_limited');
    assert.deepEqual(w.hub.result('unknown'), { over: false });
  });

  it('plays 16 matches at once and says so when it is full', async () => {
    const tickets: Record<string, Ticket> = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`t${i}`, ticket('a', { session: `s${i}` })]));
    const w = world(tickets);
    const answers: string[] = [];
    for (let i = 0; i < 17; i += 1) {
      const c = w.hub.open({ send: () => {}, close: (_, r) => { answers.push(r); }, buffered: () => 0 });
      await w.hub.message(c, JSON.stringify({ t: 'join', token: `t${i}`, room: ROOM }));
    }
    assert.deepEqual(answers, ['server_busy']);
    assert.equal(w.hub.stats().matches, 16);
  });

  it('asks the database with the login of the player', async () => {
    const asked: string[] = [];
    let me: unknown = { role: 'player', status: 'joined' };
    const http = (async (url: string, init: { headers: Record<string, string>; body?: string }) => {
      asked.push(`${url} ${init.headers.Authorization} ${init.body ?? ''}`);
      if (url.endsWith('/auth/v1/user')) return new Response('{"id":"u1"}');
      return new Response(JSON.stringify({ room: { game_id: 'hockey', settings: { goals: 5 } }, session: { id: 's', status: 'in_progress', players: [{ id: 'u1', username: 'ayse', display_name: 'Ayşe' }, { id: 'u2', username: 'can', display_name: null }] }, me }));
    }) as unknown as typeof fetch;
    const token = 'x'.repeat(30);
    assert.deepEqual(await supabaseAdmit('https://db', 'anon', http)(token, ROOM), { user: 'u1', session: 's', game: 'hockey', players: ['u1', 'u2'], names: ['Ayşe', 'can'], settings: { goals: 5 }, live: true });
    assert.equal(asked.length, 2);
    assert.ok(asked.every((x) => x.includes(`Bearer ${token}`)));
    assert.equal(await supabaseAdmit('https://db', 'anon', http)('bad token\n', ROOM), null);
    // a public room can be read by everybody: that is no seat in the match, and no place to look on from
    for (me of [null, { role: 'player', status: 'left' }, { role: 'player', status: 'kicked' }, { role: 'spectator', status: 'left' }]) assert.equal(await supabaseAdmit('https://db', 'anon', http)(token, ROOM), null, JSON.stringify(me));
  });
});

describe('arena: the referee', () => {
  const RESULT = { over: true, score: [3, 1], won: 0, how: 'played', stats: { kicks: [4, 5] } };
  it('waits for the arena and never believes the phone', () => {
    const m = makeMatch(hockeyEngine, ['a', 'b'], { length: 90 });
    assert.equal(m.act('a', { type: 'report', result: RESULT }), 'wrong_phase');
    assert.equal(m.act('a', { type: 'win' }), 'invalid_action');
    for (let i = 0; i < 20 && !m.done; i += 1) m.expire();
    assert.ok(m.done);
    assert.deepEqual(m.last.state.scores, { a: 0, b: 0 });
  });
  it('reads only what it knows', () => {
    assert.deepEqual(readResult(RESULT), RESULT);
    for (const bad of [null, {}, { ...RESULT, over: false }, { ...RESULT, score: [1] }, { ...RESULT, score: [1, -1] }, { ...RESULT, won: 2 }]) assert.equal(readResult(bad), null);
    assert.deepEqual(readResult({ ...RESULT, stats: { 'x<y': [1, 2], good: [1, '2'], hits: [1, 2] } })!.stats, { hits: [1, 2] });
  });
  it('who leaves loses; on the phone the local result counts', () => {
    const m = makeMatch(hockeyEngine, ['a', 'b'], {});
    m.leave('a');
    assert.deepEqual(m.last.state.scores, { a: 0, b: 1 });
    const person = (id: string) => ({ id, username: id, displayName: null, avatarUrl: null });
    const l = createLocalMatch({ game: hockeyEngine as never, me: person('me'), bots: [{ person: person('b'), level: 'hard' }], settings: {}, clock: true, rand: seeded(1) });
    for (let i = 0; i < 3000; i += 1) l.advance(500);
    assert.equal(l.snapshot().room.status, 'in_progress', 'no clock of its own');
    assert.deepEqual(l.snapshot().lobby.raw, { levels: { b: 'hard' } });
    assert.equal(l.act({ type: 'report', result: RESULT }), null);
    assert.equal(l.snapshot().results[0]!.userId, 'me');
  });
});

describe('ways worked out beforehand', () => {
  const plan = { w: 12, h: 9, cell: 0.5, from: [1, 1] as const, standable: (x: number, z: number) => x > 0.5 && z > 0.5 && x < 11.5 && z < 8.5 && !(x > 4 && x < 5 && z < 7) && !(x > 8 && x < 10 && z > 3 && z < 5 && !(x > 8.6 && x < 9.4)) };
  const goals = [{ x: 9, z: 2 }, { x: 2, z: 7 }, { x: 11, z: 8 }];
  it('are the same as those found while playing, in small steps', () => {
    const [ready, late] = [createWays(plan), createWays(plan)];
    let steps = 0;
    for (const _ of ready.warm(goals)) steps += 1;
    assert.ok(steps >= 18 + goals.length);
    for (let x = 0.7; x < 11.5; x += 0.9) for (let z = 0.7; z < 8.5; z += 0.7) for (const g of goals) {
      assert.equal(ready.length(x, z, g.x, g.z), late.length(x, z, g.x, g.z));
      assert.deepEqual(ready.to(x, z, g.x, g.z), late.to(x, z, g.x, g.z));
    }
  });
  it('are the same when they are worked out only as far as somebody asked', () => {
    const whole = createWays(plan);
    for (const _ of whole.warm(goals)) { /* every place */ }
    // near ones first, then farther ones from the same goal, then over again when many others were asked for in between
    const bit = createWays(plan);
    const places: [number, number][] = [];
    for (let x = 0.7; x < 11.5; x += 0.5) for (let z = 0.7; z < 8.5; z += 0.5) places.push([x, z]);
    for (const g of goals) for (const [x, z] of [...places].sort((a, b) => Math.hypot(a[0] - g.x, a[1] - g.z) - Math.hypot(b[0] - g.x, b[1] - g.z))) {
      assert.deepEqual(bit.to(x, z, g.x, g.z), whole.to(x, z, g.x, g.z));
      assert.equal(bit.length(x, z, g.x, g.z), whole.length(x, z, g.x, g.z));
      assert.equal(bit.length(g.x, g.z, x, z), whole.length(x, z, g.x, g.z), 'as far there as back');
    }
  });
  it('may be asked for a way before they are done', () => {
    const [half, late] = [createWays(plan), createWays(plan)];
    const work = half.warm(goals);
    for (let i = 0; i < 5; i += 1) work.next();
    assert.equal(half.length(1, 1, 9, 2), late.length(1, 1, 9, 2));
    for (const _ of work) { /* the rest */ }
    assert.equal(half.length(1, 1, 11, 8), late.length(1, 1, 11, 8));
  });
});
