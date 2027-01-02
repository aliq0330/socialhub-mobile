import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ArenaHub, type Ticket, type Wire } from '../../../../../../server/arena/src/arena.ts';
import { korebeEngine } from '../../../games/korebe/engine/engine.ts';
import { BTN, korebeSim, type State, type View } from '../../../games/korebe/engine/sim.ts';
import { createLocalMatch } from '../../../referee/local.ts';
import { makeMatch, seeded } from '../../../referee/__tests__/support.ts';
import { ArenaLink } from '../link.ts';
import { LATE_STEPS, PARTY_GONE_MS, PARTY_WAIT_MS, PartyLine, PartyMatch, PartySolo, thin, whole } from '../party.ts';
import { readResult } from '../referee.ts';
import type { Input } from '../types.ts';

const SETTINGS = { minutes: 3 };
const ROOM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const quiet = () => new Promise((r) => setTimeout(r, 0));
type Told = { t: string; s?: View; a?: number; seat?: number; looks?: string[]; result?: unknown };
const read = (out: string[]): Told[] => out.map((x) => JSON.parse(x) as Told);
const beat = (m: PartyMatch<State, View>, now: number, steps: number): number => { let t = now; for (let i = 0; i < steps * 2; i += 1) { t += 1000 / 60; m.tick(t); } return t; };

describe('party: one match on the server', () => {
  it('starts when all people are there; the computers play their seats from the first moment', () => {
    const m = new PartyMatch(korebeSim, SETTINGS, ['a', 'b'], 4, 0, seeded(1));
    const [a, b]: [string[], string[]] = [[], []];
    assert.equal(m.join('a', 'girl', (x) => a.push(x), 0), 0);
    assert.equal(m.phase, 'wait');
    assert.equal(m.join('b', '', (x) => b.push(x), 0), 1);
    assert.equal(m.phase, 'play');
    const start = m.state.men.map((p) => p.x);
    beat(m, 0, 200);
    assert.ok(m.state.men.filter((p, i) => i > 1 && i !== m.state.ebe && Math.abs(p.x - start[i]!) > 0.05).length >= 4);
    const pictures = read(a).filter((x) => x.t === 's');
    assert.ok(pictures.length >= 98 && pictures.length <= 104, `${pictures.length} pictures in 200 steps`);
    assert.ok(JSON.stringify(pictures.at(-1)).length < 1500, `${JSON.stringify(pictures.at(-1)).length} bytes`);
  });
  it('starts without a person who does not come; who goes stands still, and is out after thirty seconds', () => {
    const m = new PartyMatch(korebeSim, SETTINGS, ['a', 'b', 'c'], 4, 0, seeded(1));
    const a = (_: string) => {};
    const b = (_: string) => {};
    m.join('a', '', a, 0);
    m.join('b', '', b, 0);
    let now = PARTY_WAIT_MS - 100;
    m.tick(now); m.tick(now);
    assert.equal(m.phase, 'wait');
    now += 200;
    m.tick(now); m.tick(now);
    assert.equal(m.phase, 'play');
    m.state.ebe = 3;
    now = beat(m, now, 130);
    m.drop(b, now);
    const claps = m.state.men[1]!.claps;
    now = beat(m, now, 300);
    assert.equal(m.state.men[1]!.claps, claps, 'no computer claps for them');
    assert.equal(m.join('b', '', b, now), 1);
    m.drop(b, now);
    now = beat(m, now, 400);
    assert.equal(m.join('c', '', a, now), 2, 'still in time');
    m.drop(a, now);
    now = beat(m, now, 700);
    assert.equal(m.phase, 'over');
    assert.equal(m.result?.how, 'walkover');
    assert.ok(readResult(m.result, 8, 99_999));
  });
  it('spectators see it late', () => {
    const m = new PartyMatch(korebeSim, SETTINGS, ['a', 'b'], 4, 0, seeded(1));
    const w: string[] = [];
    m.join('a', '', () => {}, 0);
    m.join('b', '', () => {}, 0);
    m.join('zz', '', (x) => w.push(x), 0);
    let now = beat(m, 0, LATE_STEPS - 4);
    assert.equal(read(w).filter((x) => x.t === 's').length, 0);
    now = beat(m, now, 60);
    const seen = read(w).filter((x) => x.t === 's');
    assert.ok(seen.length > 20);
    assert.ok(m.state.k - seen.at(-1)!.s!.k >= LATE_STEPS - 4);
    assert.equal(m.input(-1, 1, [[0, 0, 0]]), true);
  });
});

describe('party: what a phone shows', () => {
  it('my own body moves at once and stays where the server has it, 130 ms away', () => {
    const server = korebeSim.create(SETTINGS, 7, 2);
    const me = server.ebe === 0 ? 1 : 0;
    const phone = new PartyLine(korebeSim, korebeSim.view(server, me), me);
    const up: { at: number; q: number; i: Input }[] = [];
    const down: { at: number; s: View; a: number }[] = [];
    let [ack, last, worst, moved]: [number, Input, number, number] = [0, [0, 0, 0], 0, -1];
    const memory = server.men.map(() => ({}));
    const rand = seeded(3);
    for (let k = 1; k < 900; k += 1) {
      const mine: Input = k > 30 ? [Math.round(Math.sin(k / 40) * 90), Math.round(Math.cos(k / 55) * 90), k % 200 < 60 ? BTN.run : 0] : [0, 0, 0];
      phone.advance(1 / 30, mine);
      const { from, list } = phone.send();
      list.forEach((i, n) => up.push({ at: k + 2, q: from + n, i }));
      while (up[0] && up[0].at <= k) { const x = up.shift()!; last = x.i; ack = x.q; }
      korebeSim.step(server, server.men.map((_, i) => (i === me ? last : korebeSim.bot(server, i, 'medium', memory[i]!, rand))));
      if (k % 2 === 0) down.push({ at: k + 2, s: JSON.parse(JSON.stringify(korebeSim.view(server, me))) as View, a: ack });
      while (down[0] && down[0].at <= k) { const x = down.shift()!; phone.correct(x.s, x.a); }
      const at = phone.shown().at[me]!;
      if (moved < 0 && k > 30 && Math.hypot(phone.sure.own!.vx, phone.sure.own!.vz) === 0 && phone.shown().v.own!.vx !== 0) moved = k;
      if (k > 60 && server.ph === 'play' && server.ebe !== me) worst = Math.max(worst, Math.hypot(at[0] - server.men[me]!.x, at[1] - server.men[me]!.z));
      assert.ok(phone.waiting <= 8, String(phone.waiting));
    }
    assert.ok(moved >= 31 && moved <= 32, `moved at ${moved}`);
    assert.ok(worst < 0.75, `${worst} m`);
  });
  it('plays the same match however often a phone draws: who thinks between two steps thinks the same', () => {
    const play = (fps: number) => {
      const solo = new PartySolo(korebeSim, korebeSim.create(SETTINGS, 7, 5), Array.from({ length: 6 }, () => 'hard' as const), seeded(2));
      for (let i = 0; solo.sure.k < 300; i += 1) solo.advance(1 / fps, [0, 0, 0]);
      return solo.state;
    };
    const slow = play(30);
    for (const fps of [20, 45, 60, 120]) { const s = play(fps); if (s.k === slow.k) assert.deepEqual(s, slow); else assert.equal(fps, 20); }
  });
  it('the others glide: no picture jumps further than a run', () => {
    const solo = new PartySolo(korebeSim, korebeSim.create(SETTINGS, 7, 5), Array.from({ length: 6 }, () => 'hard' as const), seeded(2));
    let before = solo.shown().at;
    for (let i = 0; i < 60 * 25; i += 1) {
      solo.advance(1 / 60, [0, 0, 0]);
      const now = solo.shown().at;
      now.forEach((p, n) => { const q = before[n]; if (p && q) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.16, `${n} ${i}`); });
      before = now;
    }
    assert.ok(Math.abs(solo.state.k - 750) <= 2);
  });
});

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

describe('party: phones and server together', () => {
  it('four people and three computers play a whole match, one line breaks, all see the same end', async () => {
    const people = ['a', 'b', 'c', 'd'];
    const w = world(Object.fromEntries(people.map((p) => [p, { user: p, session: 's1', game: 'korebe', players: people, settings: SETTINGS, live: true }])));
    const phones = people.map((who) => new ArenaLink<View, PartyLine<State, View>>({ url: 'x', make: (first, seat) => new PartyLine(korebeSim, first, seat), room: ROOM, look: who === 'b' ? 'boy' : 'girl', token: async () => who, changed: () => {}, socket: () => w.socket() }));
    let cut = false;
    for (let i = 0; i < 60 * 230 && !phones.every((p) => p.status === 'over'); i += 1) {
      if (i % 2 === 0) phones.forEach((p, n) => p.advance(1 / 30, [Math.round(Math.sin(i / 90 + n) * 95), Math.round(Math.cos(i / 70 + n * 2) * 95), i % 300 < 90 ? BTN.run : i % 97 < 6 ? BTN.main : 0]));
      w.hub.tick();
      w.pass(1000 / 60);
      if (i % 4 === 0) await quiet();
      if (i === 900) { cut = true; w.sockets[1]!.close(); }
      if (phones[1]!.status === 'connect' && cut) await new Promise((r) => setTimeout(r, 60));
      const blind = phones.find((p) => p.runner && p.runner.sure.ebe === p.runner.seat && p.runner.sure.ph === 'play');
      if (blind) assert.equal(blind.runner!.sure.men.filter((x) => x !== null).length, 1);
    }
    assert.deepEqual(phones.map((p) => p.status), ['over', 'over', 'over', 'over']);
    assert.equal(w.sockets.length, 5, 'the second phone came back once');
    for (const p of phones) assert.deepEqual(p.result, w.hub.result('s1'));
    assert.ok(readResult(phones[0]!.result, 8, 99_999));
    assert.deepEqual(phones[0]!.looks.slice(0, 4), ['girl', 'boy', 'girl', 'girl']);
    phones.forEach((p) => p.close());
  });
  it('lets in two to seven people', async () => {
    for (const n of [1, 2, 7, 8]) {
      const w = world({ p0: { user: 'p0', session: `s${n}`, game: 'korebe', players: Array.from({ length: n }, (_, i) => `p${i}`), settings: SETTINGS, live: true } });
      let closed = '';
      const c = w.hub.open({ send: () => {}, close: (_, r) => { closed = r; }, buffered: () => 0 });
      await w.hub.message(c, JSON.stringify({ t: 'join', token: 'p0', room: ROOM }));
      assert.equal(closed, n === 1 || n === 8 ? 'unknown_game' : '', String(n));
    }
  });
});

describe('party: the referee', () => {
  const RESULT = { over: true, score: [310, 120, 500], won: 2, how: 'played', stats: { claps: [1, 2, 3] } };
  it('ranks the people by what the server says, and never believes the phone', () => {
    const m = makeMatch(korebeEngine, ['a', 'b'], { minutes: 3 });
    assert.equal(m.act('a', { type: 'report', result: RESULT }), 'wrong_phase');
    for (let i = 0; i < 20 && !m.done; i += 1) m.expire();
    assert.deepEqual(m.last.state.scores, { a: 0, b: 0 });
    assert.equal(readResult(RESULT), null, 'two seats stay two seats');
    assert.deepEqual(readResult(RESULT, 8, 99_999), RESULT);
  });
  it('goes on while somebody is there: the arena says who has won', () => {
    const m = makeMatch(korebeEngine, ['a', 'b', 'c'], { minutes: 3 });
    m.leave('b');
    assert.equal(m.done, false);
    m.leave('c');
    assert.equal(m.done, false);
    m.leave('a');
    assert.ok(m.done);
    assert.deepEqual(m.last.state.scores, { a: 0, b: 0, c: 0 });
  });
  it('on the phone the local result counts, for everybody in it', () => {
    const person = (id: string) => ({ id, username: id, displayName: id, avatarUrl: null });
    const m = createLocalMatch({ game: korebeEngine, me: person('me'), bots: [{ person: person('b1'), level: 'easy' }, { person: person('b2'), level: 'easy' }], settings: { minutes: 3 }, clock: true, rand: seeded(1) });
    assert.equal(m.act({ type: 'report', result: RESULT }), null);
    const snap = m.snapshot();
    assert.equal(snap.room.status, 'completed');
    assert.equal(snap.results[0]!.userId, 'b2');
  });
});

describe('party games: only what changed travels', () => {
  type Pic = { k: number; me: number; ph: string; rows: [number, string][]; deep: { a: number } };
  const pic = (k: number, rows: [number, string][], ph = 'play', a = 1) => ({ k, me: 0, ph, rows, deep: { a } }) as unknown as View & Pic;
  it('leaves out what is the same, and sends new, changed and gone rows', () => {
    const [a, b] = [pic(1, [[1, 'x'], [2, 'y'], [3, 'z']]), pic(3, [[1, 'x'], [2, 'Y'], [4, 'w']])];
    const wire = JSON.parse(JSON.stringify(thin(b, a, ['rows'])));
    assert.deepEqual(wire, { k: 3, '~': 1, '~rows': [[[2, 'Y'], [4, 'w']], [3]] });
    assert.deepEqual(whole(wire, a), b);
  });
  it('a whole picture stays what it is', () => { const a = pic(1, []); assert.equal(whole(a, null), a); assert.equal(whole(a, pic(0, [[1, 'x']])), a); });
  it('a picture the line dropped is not counted as told', () => {
    const m = new PartyMatch({ ...korebeSim, rows: [] }, SETTINGS, ['a', 'b'], 4, 0, seeded(1));
    let last: View | null = null;
    let n = 0;
    m.join('a', 'girl', (text) => {
      const msg = JSON.parse(text) as { t: string; s?: View };
      if (msg.t !== 's' || !msg.s) return true;
      n += 1;
      if (n > 5 && n % 3 === 0) return false;
      last = whole(msg.s, last);
      return true;
    }, 0);
    m.join('b', 'boy', () => true, 0);
    for (let i = 1; i < 900; i += 1) {
      m.tick(i * 34);
      if (i % 30 || !last) continue;
      const seen: View = last;
      assert.deepEqual(Object.keys(seen).sort(), Object.keys(korebeSim.view(m.state, 0)).sort());
      assert.ok(m.state.k - seen.k <= 4);
    }
    assert.ok(n > 200);
  });
});
