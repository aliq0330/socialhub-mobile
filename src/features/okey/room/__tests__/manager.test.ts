import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../../engine/config.ts';
import type { TileId } from '../../engine/tiles.ts';
import type { Seat } from '../../engine/types.ts';
import { RoomManager } from '../manager.ts';
import type { ServerMsg } from '../protocol.ts';
import { Clock, FAST, FakeConn, MemoryStore, connectAgain, fourPlayers, identity, makeEnv, seatOf, send } from './support.ts';
import type { Table } from './support.ts';

const turnSeat = (t: Table): Seat => (t.mgr.gameByCode(t.code)?.hand.turn ?? 0) as Seat;
const connIndexOfSeat = (t: Table, seat: Seat): number => t.conns.findIndex((_, i) => seatOf(t, i) === seat);
const hand = (t: Table, seat: Seat): TileId[] => (t.mgr.gameByCode(t.code)?.hand.hands[seat] ?? []).slice();

/** Plays the turn of the human at connection `i` with plain legal moves (draw from the pile, throw the last tile). */
function humanTurn(t: Table, i: number): void {
  const g = t.mgr.gameByCode(t.code);
  if (!g) return;
  const seat = seatOf(t, i);
  if (g.hand.turn !== seat) return;
  if (g.hand.phase === 'draw') send(t, i, { t: 'move', aid: `a${g.version}`, action: { t: 'draw', from: 'pile' } });
  const h = hand(t, seat);
  send(t, i, { t: 'move', aid: `b${g.version}`, action: { t: 'discard', tile: h[h.length - 1] as TileId } });
}

test('four independent players meet by quick match, the table starts by itself and everyone gets only their own tiles', () => {
  const t = fourPlayers();
  assert.equal(t.mgr.stats().playing, 1);
  const seats = new Set<number>();
  t.conns.forEach((c, i) => {
    const st = c.lastState();
    assert.ok(st && st.view, `player ${i} has a game view`);
    seats.add(st.room.you as number);
    assert.equal(st.view.seat, st.room.you);
    assert.deepEqual(st.view.hand.slice().sort(), hand(t, st.view.seat).sort());
  });
  assert.equal(seats.size, 4);
  // no message to any player ever contains another seat's tiles or the draw pile
  const g = t.mgr.gameByCode(t.code)!;
  t.conns.forEach((c, i) => {
    const me = seatOf(t, i);
    for (const m of c.inbox) {
      if (m.t !== 'state' || !m.view) continue;
      const text = JSON.stringify(m);
      assert.equal(text.includes('"pile":'), false);
      const mine = new Set(m.view.hand);
      for (const other of [0, 1, 2, 3] as Seat[]) {
        if (other === me) continue;
        for (const tile of g.hand.hands[other] as TileId[]) {
          // a tile may be public later (thrown); at the start nobody's tiles are
          assert.equal(mine.has(tile), false);
        }
      }
    }
  });
});

test('moves: only the player to move, only legal moves, a duplicate message is acknowledged but not applied twice', () => {
  const t = fourPlayers();
  const g = t.mgr.gameByCode(t.code)!;
  const mover = connIndexOfSeat(t, g.hand.turn);
  const other = (mover + 1) % 4;
  const tile = hand(t, g.hand.turn)[0] as TileId;
  send(t, other, { t: 'move', aid: 'x1', action: { t: 'discard', tile } });
  assert.deepEqual((t.conns[other] as FakeConn).errors().slice(-1), ['not_your_turn']);
  send(t, mover, { t: 'move', aid: 'm1', action: { t: 'discard', tile: 105 === tile ? 0 : (hand(t, (g.hand.turn + 1) % 4 as Seat)[0] as TileId) } });
  assert.deepEqual((t.conns[mover] as FakeConn).errors().slice(-1), ['tile_not_in_hand'], 'a tile that is not mine is refused');
  send(t, mover, { t: 'move', aid: 'm2', action: { t: 'discard', tile } });
  const v1 = t.mgr.gameByCode(t.code)!.version;
  send(t, mover, { t: 'move', aid: 'm2', action: { t: 'discard', tile } });
  assert.equal(t.mgr.gameByCode(t.code)!.version, v1, 'the repeated message changed nothing');
  assert.ok(t.conns.every((c) => c.lastState()?.events !== undefined));
  // everyone sees the thrown tile at once
  const seen = t.conns.map((c) => c.states().some((s) => s.events.some((e) => e.e === 'discard' && e.tile === tile)));
  assert.deepEqual(seen, [true, true, true, true]);
});

test('a stranger who is not at the table cannot move', () => {
  const t = fourPlayers();
  const stranger = new FakeConn('s1');
  t.mgr.attach(stranger, identity(99));
  t.mgr.receive(stranger, { t: 'move', aid: 'z', action: { t: 'draw', from: 'pile' } });
  assert.deepEqual(stranger.errors(), ['not_in_room']);
});

test('a short connection loss does not hand the seat to a bot', () => {
  const t = fourPlayers();
  const i = 1;
  const seat = seatOf(t, i);
  const before = hand(t, seat);
  t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(4_000); // grace is 10 s in the tests
  const c2 = connectAgain(t, i, 'again');
  const st = c2.lastState();
  assert.equal(st?.room.seats[seat]?.controller, 'human');
  assert.equal(st?.room.seats[seat]?.presence, 'online');
  assert.deepEqual(st?.view?.hand.slice().sort(), before.slice().sort());
  t.clock.advance(30_000);
  assert.equal(t.mgr.roomOf(t.ids[i]!.userId)?.seats[seat]?.controller, 'human');
});

test('the app in the background is not "left": the longer away grace applies', () => {
  const t = fourPlayers();
  send(t, 2, { t: 'presence', presence: 'away' });
  assert.equal(t.mgr.roomOf(t.ids[2]!.userId)?.seats[seatOf(t, 2)]?.presence, 'away');
  t.clock.advance(15_000);
  assert.equal(t.mgr.roomOf(t.ids[2]!.userId)?.seats[seatOf(t, 2)]?.controller, 'human', 'away alone never triggers a takeover');
});

test('after the grace time a bot takes the seat: same seat, same player identity, same tiles', () => {
  const t = fourPlayers();
  const i = 2;
  const seat = seatOf(t, i);
  const tiles = hand(t, seat);
  const name = t.ids[i]!.name;
  t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(10_500);
  const info = t.mgr.roomOf(t.ids[i]!.userId)!;
  const s = info.seats[seat]!;
  assert.equal(s.controller, 'bot');
  assert.equal(s.userId, t.ids[i]!.userId, 'the bot does not change the account');
  assert.equal(s.name, name);
  assert.equal(s.isBot, false, 'still the person\'s seat');
  assert.deepEqual(hand(t, seat).sort(), tiles.sort(), 'the bot uses the leaver\'s own tiles');
  assert.equal(info.seats.length, 4, 'the table did not fall apart');
});

test('when the turn comes to the vacated seat the bot moves with the leaver\'s tiles; the move is checked, recorded and shown to all', () => {
  const t = fourPlayers();
  const seat: Seat = 3;
  const i = connIndexOfSeat(t, seat);
  const tiles = new Set(hand(t, seat));
  t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(10_500);
  // the other three play simple turns until the turn reaches seat 3
  for (let n = 0; n < 40 && turnSeat(t) !== seat; n++) {
    const ts = turnSeat(t);
    humanTurn(t, connIndexOfSeat(t, ts));
    t.clock.advance(50);
  }
  assert.equal(turnSeat(t), seat);
  const movesBefore = t.store.moves.filter((m) => m.actor === 'bot').length;
  t.clock.advance(400); // the bot thinks 500 ms per move: not yet
  assert.equal(t.store.moves.filter((m) => m.actor === 'bot').length, movesBefore, 'the bot does not move instantly');
  t.clock.advance(1_000); // a draw and a throw
  const botMoves = t.store.moves.filter((m) => m.actor === 'bot' && m.seat === seat);
  assert.ok(botMoves.length >= 1, 'the bot made a move');
  const thrown = botMoves.map((m) => m.action).filter((a) => a.t === 'discard');
  assert.equal(thrown.length >= 1, true);
  const first = thrown[0] as { t: 'discard'; tile: number };
  const g = t.mgr.gameByCode(t.code)!;
  assert.deepEqual(g.hand.discards[seat]!.slice(-1), [first.tile], 'the thrown tile lies in the seat\'s discard pile');
  assert.ok(tiles.has(first.tile) || g.hand.hands[seat]!.length === 14, 'thrown from the leaver\'s own tiles (or the one just drawn)');
  // others saw the discard in real time
  const watchers = t.conns.filter((_, k) => k !== i);
  for (const w of watchers) assert.ok(w.states().some((s) => s.events.some((e) => e.e === 'discard' && e.seat === seat)), 'every other player was told');
  // the game continued to the next seat
  assert.notEqual(turnSeat(t), seat);
});

test('the person comes back: control returns atomically, the bot stops, play continues from where the bot left off', () => {
  const t = fourPlayers();
  const seat: Seat = 1;
  const i = connIndexOfSeat(t, seat);
  t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(10_500);
  const epochBot = t.mgr.seatEpoch(t.code, seat);
  for (let n = 0; n < 40 && turnSeat(t) !== seat; n++) { humanTurn(t, connIndexOfSeat(t, turnSeat(t))); t.clock.advance(50); }
  assert.equal(turnSeat(t), seat);
  // the bot has planned its move (timer running); the person returns before it fires
  t.clock.advance(100);
  const versionBefore = t.mgr.gameByCode(t.code)!.version;
  const c2 = connectAgain(t, i, 'back');
  assert.equal(c2.lastState()?.room.seats[seat]?.controller, 'human');
  assert.ok(t.mgr.seatEpoch(t.code, seat) > epochBot);
  t.clock.advance(1_000); // the old bot timer would have fired by now
  assert.equal(t.mgr.gameByCode(t.code)!.version, versionBefore, 'the stale bot move was dropped');
  assert.equal(turnSeat(t), seat, 'still the person\'s turn');
  // the person plays; a second message with the old connection is refused
  humanTurn(t, i);
  assert.notEqual(turnSeat(t), seat);
  assert.equal(t.store.moves.filter((m) => m.actor === 'bot' && m.seat === seat).length, 0);
});

test('a bot-controlled seat refuses the person\'s moves until they reconnect (never both at once)', () => {
  const t = fourPlayers();
  const seat: Seat = 2;
  const i = connIndexOfSeat(t, seat);
  const stale = t.conns[i] as FakeConn;
  t.mgr.detach(stale);
  t.clock.advance(10_500);
  // a late packet from the dropped socket after the takeover
  t.mgr.receive(stale, { t: 'move', aid: 'late', action: { t: 'draw', from: 'pile' } });
  assert.equal(t.mgr.gameByCode(t.code)!.hand.turn === seat && t.mgr.gameByCode(t.code)!.hand.phase === 'act', false);
  assert.equal(stale.errors().length, 0, 'a detached socket is simply ignored');
});

test('two or three players leave: every empty seat gets its own bot and the rest keep playing', () => {
  const t = fourPlayers(makeConfig('classic', { hands: 9 }));
  for (const i of [0, 1, 3]) t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(10_500);
  const info = t.mgr.roomOf(t.ids[2]!.userId)!;
  assert.equal(info.seats.filter((s) => s.controller === 'bot').length, 3);
  assert.equal(info.seats.filter((s) => s.controller === 'human').length, 1);
  // the one remaining person plays; the bots answer; the game moves on for a good while
  const me = 2;
  const start = t.mgr.gameByCode(t.code)!.version;
  for (let n = 0; n < 60; n++) {
    humanTurn(t, me);
    t.clock.advance(700);
  }
  assert.ok(t.mgr.gameByCode(t.code)!.version > start + 30, 'the game went on');
  assert.ok(new Set(t.store.moves.filter((m) => m.actor === 'bot').map((m) => m.seat)).size >= 2, 'several bots played, one per vacated seat');
});

test('a second device takes over the seat; the first one is closed and cannot move', () => {
  const t = fourPlayers();
  const i = 0;
  const first = t.conns[i] as FakeConn;
  const second = connectAgain(t, i, 'phone2');
  assert.ok(first.inbox.some((m: ServerMsg) => m.t === 'closed' && m.reason === 'replaced'));
  assert.equal(first.closed, true);
  t.mgr.receive(first, { t: 'move', aid: 'dup', action: { t: 'draw', from: 'pile' } });
  assert.equal(second.lastState()?.room.you, seatOf(t, i) );
  assert.equal(t.mgr.stats().conns, 4);
});

test('a player who runs out of time is played for; after repeated misses a bot takes the seat', () => {
  const t = fourPlayers();
  const g0 = t.mgr.gameByCode(t.code)!;
  const seat = g0.hand.turn;
  const i = connIndexOfSeat(t, seat);
  const v0 = g0.version;
  t.clock.advance(20_100); // turn clock is 20 s
  assert.ok(t.mgr.gameByCode(t.code)!.version > v0, 'the turn was played for them');
  assert.equal(t.mgr.roomOf(t.ids[i]!.userId)?.seats[seat]?.controller, 'human', 'one miss is not abandonment');
  assert.ok(t.store.moves.some((m) => m.actor === 'timeout' && m.seat === seat));
  // keep missing: the next time this seat is to move, nobody answers
  for (let n = 0; n < 12 && t.mgr.roomOf(t.ids[i]!.userId)?.seats[seat]?.controller === 'human'; n++) {
    const ts = turnSeat(t);
    if (ts !== seat) humanTurn(t, connIndexOfSeat(t, ts));
    t.clock.advance(ts === seat ? 20_100 : 100);
  }
  assert.equal(t.mgr.roomOf(t.ids[i]!.userId)?.seats[seat]?.controller, 'bot');
});

test('the draw pile is never sent: a player only learns a tile they drew', () => {
  const t = fourPlayers();
  const g = t.mgr.gameByCode(t.code)!;
  const mover = connIndexOfSeat(t, g.hand.turn);
  humanTurn(t, mover);
  const next = turnSeat(t);
  const ni = connIndexOfSeat(t, next);
  const pileTop = g.hand.pile[g.hand.pile.length - 1] as TileId;
  assert.equal(JSON.stringify(t.conns.filter((_, k) => k !== ni).map((c) => c.inbox)).includes(`"hand":[`) , true);
  send(t, ni, { t: 'move', aid: 'd', action: { t: 'draw', from: 'pile' } });
  for (let k = 0; k < 4; k++) {
    const v = (t.conns[k] as FakeConn).lastState()!.view!;
    assert.equal(v.hand.includes(pileTop), k === ni, `only the drawer holds the drawn tile (conn ${k})`);
  }
  const drawEvent = t.conns.map((c) => c.lastState()!.events.find((e) => e.e === 'draw'));
  for (const e of drawEvent) assert.ok(e && e.e === 'draw' && e.tile === undefined, 'the draw event names no tile');
});

test('a table of four people cannot start with fewer; a table with "bots fill" starts with one person and fills the rest', () => {
  const clock = new Clock();
  const mgr = new RoomManager(makeEnv(clock), FAST, new MemoryStore());
  const a = new FakeConn('a');
  mgr.attach(a, identity(1));
  mgr.receive(a, { t: 'create', settings: { game: makeConfig('classic'), visibility: 'private', botFill: null } });
  mgr.receive(a, { t: 'start' });
  assert.deepEqual(a.errors(), ['cannot_start']);
  mgr.receive(a, { t: 'leave' });
  const b = new FakeConn('b');
  mgr.attach(b, identity(2));
  mgr.receive(b, { t: 'create', settings: { game: makeConfig('e101', { assisted: true }), visibility: 'private', botFill: 'hard' } });
  mgr.receive(b, { t: 'start' });
  const st = b.lastState();
  assert.equal(st?.room.status, 'playing');
  assert.equal(st?.room.seats.filter((s) => s.isBot).length, 3);
  assert.ok(st?.room.seats.filter((s) => s.isBot).every((s) => s.botLevel === 'hard' && s.controller === 'bot'));
});

test('join by code, host and seat management, kick, lobby leave frees the seat', () => {
  const clock = new Clock();
  const mgr = new RoomManager(makeEnv(clock), FAST, new MemoryStore());
  const host = new FakeConn('h'); const guest = new FakeConn('g'); const third = new FakeConn('t');
  mgr.attach(host, identity(1)); mgr.attach(guest, identity(2)); mgr.attach(third, identity(3));
  mgr.receive(host, { t: 'create', settings: { game: makeConfig('classic', { team: true }), visibility: 'private', botFill: null } });
  const code = host.lastState()!.room.code;
  mgr.receive(guest, { t: 'join', code });
  mgr.receive(third, { t: 'join', code: 'ZZZZZ' });
  assert.deepEqual(third.errors(), ['no_room']);
  assert.equal(guest.lastState()?.room.you, 1);
  mgr.receive(guest, { t: 'sit', seat: 2 });
  assert.equal(guest.lastState()?.room.you, 2, 'partners sit opposite: seat 2 is host\'s partner');
  mgr.receive(guest, { t: 'kick', seat: 0 });
  assert.deepEqual(guest.errors().slice(-1), ['not_host']);
  mgr.receive(host, { t: 'kick', seat: 2 });
  assert.ok(guest.inbox.some((m) => m.t === 'closed' && m.reason === 'kicked'));
  assert.equal(host.lastState()?.room.seats.filter((s) => s.occupied).length, 1);
  const rooms = mgr.list({});
  assert.equal(rooms.length, 0, 'private tables are not listed');
});

test('the open-table list filters by mode, team, fold, help, bots and fullness', () => {
  const clock = new Clock();
  const mgr = new RoomManager(makeEnv(clock), FAST, new MemoryStore());
  const mk = (i: number, game: ReturnType<typeof makeConfig>, botFill: 'easy' | 'hard' | null) => {
    const c = new FakeConn(`c${i}`); mgr.attach(c, identity(i));
    mgr.receive(c, { t: 'create', settings: { game, visibility: 'public', botFill } });
    return c;
  };
  mk(1, makeConfig('classic'), null);
  mk(2, makeConfig('e101', { team: true, fold: true, assisted: true }), null);
  mk(3, makeConfig('e101', { assisted: true }), 'hard');
  assert.equal(mgr.list({}).length, 3);
  assert.equal(mgr.list({ mode: 'classic' }).length, 1);
  assert.equal(mgr.list({ mode: 'e101', team: true }).length, 1);
  assert.equal(mgr.list({ fold: true }).length, 1);
  assert.equal(mgr.list({ assisted: true }).length, 2);
  assert.equal(mgr.list({ players: 'bots' }).length, 1);
  assert.equal(mgr.list({ players: 'humans' }).length, 2);
  assert.equal(mgr.list({ botLevel: 'hard' }).length, 1);
  assert.equal(mgr.list({ botLevel: 'easy' }).length, 0);
  assert.equal(mgr.list({ fill: 'almost' }).length, 0);
  assert.equal(mgr.list({ fill: 'open' }).length, 3);
});

test('help is enforced at the table: refused at an unassisted table, answered (with the player\'s own tiles) at an assisted one', () => {
  const plain = fourPlayers(makeConfig('classic'));
  send(plain, 0, { t: 'assist', kind: 'straight' });
  assert.deepEqual((plain.conns[0] as FakeConn).errors().slice(-1), ['assist_disabled']);
  const helped = fourPlayers(makeConfig('e101', { assisted: true }), FAST, 11);
  send(helped, 0, { t: 'assist', kind: 'straight' });
  const r = (helped.conns[0] as FakeConn).inbox.filter((m) => m.t === 'assist').pop();
  assert.ok(r && r.t === 'assist' && r.rack);
  const mine = new Set(hand(helped, seatOf(helped, 0)));
  assert.ok(r.rack.filter((x): x is number => x !== null).every((x) => mine.has(x)), 'the arrangement uses only the player\'s own tiles');
  assert.equal(r.rack.filter((x) => x !== null).length, mine.size);
  send(helped, 0, { t: 'assist', kind: 'countStraight' });
  const c = (helped.conns[0] as FakeConn).inbox.filter((m) => m.t === 'assist').pop();
  assert.ok(c && c.t === 'assist' && typeof c.points === 'number' && c.limit === 101);
});

test('the tile arrangement survives a reconnect (rack is kept on the server)', () => {
  const t = fourPlayers();
  const seat = seatOf(t, 0);
  const rack = (t.conns[0] as FakeConn).lastState()!.rack!.slice();
  const swapped = rack.slice();
  const a = swapped.findIndex((x) => x !== null);
  const tmp = swapped[a]!; swapped[a] = swapped[29] ?? null; swapped[29] = tmp;
  send(t, 0, { t: 'rack', slots: swapped });
  t.mgr.detach(t.conns[0] as FakeConn);
  t.clock.advance(2_000);
  const c2 = connectAgain(t, 0, 'r');
  assert.deepEqual(c2.lastState()?.rack, swapped);
  send(t, 0, { t: 'rack', slots: rack.map(() => null) });
  assert.deepEqual((t.conns[0] as FakeConn).errors().slice(-1), ['bad_rack'], 'a rack that is not the hand is refused');
  void seat;
});

test('a whole game: state is saved every move, the result is written once, then the table closes', () => {
  const t = fourPlayers(makeConfig('classic', { hands: 1 }), { ...FAST, turnMs: 5_000, handPauseMs: 500, finishedLingerMs: 5_000 });
  t.clock.advance(200_000);
  assert.equal(t.store.finished.length, 1);
  const f = t.store.finished[0]!;
  assert.equal(f.complete, true);
  assert.equal(f.comboKey, 'classic:solo:nofold:nohelp');
  assert.equal(f.hands.length, 1);
  assert.equal(f.scores.length, 4);
  assert.equal(t.store.rooms.size, 0, 'the live snapshot is removed once the game is over');
  t.clock.advance(10_000);
  assert.equal(t.mgr.stats().rooms, 0);
  assert.ok(t.store.moves.length > 10, 'every move is recorded by the server');
  assert.ok(t.conns.some((c) => c.inbox.some((m) => m.t === 'closed')));
});

test('server restart: the running table is restored from its saved state; people who return keep their tiles, the others get bots', () => {
  const t = fourPlayers();
  for (let n = 0; n < 6; n++) { const ts = turnSeat(t); humanTurn(t, connIndexOfSeat(t, ts)); t.clock.advance(50); }
  const snaps = [...t.store.rooms.values()];
  assert.equal(snaps.length, 1);
  const seat0 = seatOf(t, 0);
  const tiles0 = hand(t, seat0).slice().sort();
  const version = t.mgr.gameByCode(t.code)!.version;
  // a brand-new process: new manager, nobody connected
  const clock2 = new Clock();
  const store2 = new MemoryStore();
  const mgr2 = new RoomManager(makeEnv(clock2, 99), FAST, store2);
  assert.equal(mgr2.restore(JSON.parse(JSON.stringify(snaps))), 1);
  assert.equal(mgr2.gameByCode(t.code)!.version, version);
  const back = new FakeConn('back0');
  mgr2.attach(back, t.ids[0]!);
  const st = back.lastState()!;
  assert.deepEqual(st.view!.hand.slice().sort(), tiles0, 'same tiles after the restart');
  assert.equal(st.room.seats[seat0]!.controller, 'human');
  clock2.advance(10_500);
  const info = mgr2.roomOf(t.ids[0]!.userId)!;
  assert.equal(info.seats.filter((s) => s.controller === 'bot').length, 3, 'the three who did not return are played by bots');
  assert.equal(info.seats[seat0]!.controller, 'human');
});

test('a table nobody is connected to any more is closed, and the result is stored as not completed', () => {
  const t = fourPlayers();
  for (let i = 0; i < 4; i++) t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(11_000);
  assert.equal(t.mgr.stats().rooms, 1);
  t.clock.advance(31_000);
  assert.equal(t.mgr.stats().rooms, 0);
  assert.equal(t.store.finished[0]?.complete, false);
  assert.deepEqual(t.store.finished[0]?.winners, []);
});

test('team table: a bot takes the partner seat opposite, same team', () => {
  const t = fourPlayers(makeConfig('e101', { team: true }));
  const seat: Seat = 2;
  const i = connIndexOfSeat(t, seat);
  t.mgr.detach(t.conns[i] as FakeConn);
  t.clock.advance(10_500);
  const info = t.mgr.roomOf(t.ids[i]!.userId)!;
  assert.equal(info.seats[seat]!.controller, 'bot');
  assert.equal(info.settings.game.team, true);
  assert.equal(info.seats[0]!.controller, 'human');
});

test('malformed or abusive input is dropped without harm', () => {
  const t = fourPlayers();
  const c = t.conns[0] as FakeConn;
  for (let n = 0; n < 80; n++) t.mgr.receive(c, { t: 'ping', at: n });
  assert.ok(c.errors().includes('rate_limited'));
  t.clock.advance(2_000);
  send(t, 0, { t: 'say', text: 'merhaba' });
  assert.ok(t.conns.every((x) => x.inbox.some((m) => m.t === 'chat' && m.text === 'merhaba')));
});

test('101 clock: one clock per turn (a move does not restart it); after the person opens a fresh turn length starts', () => {
  const t = fourPlayers(makeConfig('e101'));
  const g = t.mgr.gameByCode(t.code)!;
  const first = g.hand.turn;
  assert.deepEqual(g.hand.hands.map((h) => h.length), g.hand.hands.map((_, s) => (s === first ? 22 : 21)));
  humanTurn(t, connIndexOfSeat(t, first)); // the starter throws first
  const seat = turnSeat(t);
  assert.notEqual(seat, first);
  const i = connIndexOfSeat(t, seat);
  const start = t.clock.t;
  t.clock.advance(10_000);
  send(t, i, { t: 'move', aid: 'draw1', action: { t: 'draw', from: 'pile' } });
  const afterDraw = t.mgr.gameByCode(t.code)!.version;
  assert.equal((t.conns[i] as FakeConn).lastState()?.turnEndsAt, start + 20_000, 'the draw did not restart the clock');
  // rig an opening for this player
  const gg = t.mgr.gameByCode(t.code)!;
  const T = (c: number, v: number, copy = 0): number => copy * 52 + c * 13 + (v - 1);
  gg.hand.okey = { color: 3, value: 9, runWrap: false };
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)];
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)];
  gg.hand.hands[seat] = [...run, ...set, ...set2, T(1, 2), T(2, 4)];
  t.clock.advance(5_000);
  send(t, i, { t: 'move', aid: 'open1', action: { t: 'open', groups: [run, set, set2] } });
  assert.equal(t.mgr.gameByCode(t.code)!.hand.opened[seat], true);
  assert.equal((t.conns[i] as FakeConn).lastState()?.turnEndsAt, t.clock.t + 20_000, 'a fresh turn length after opening');
  const v = t.mgr.gameByCode(t.code)!.version;
  assert.ok(v > afterDraw);
  t.clock.advance(19_000);
  assert.equal(t.mgr.gameByCode(t.code)!.version, v, 'still the person\'s turn inside the fresh window');
  t.clock.advance(1_500);
  assert.ok(t.mgr.gameByCode(t.code)!.version > v, 'then the turn is played for them');
  assert.ok(t.store.moves.some((m) => m.actor === 'timeout' && m.seat === seat));
});
