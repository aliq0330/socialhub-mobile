import assert from 'node:assert/strict';
import test from 'node:test';

import { isRackOf } from '../../engine/assist.ts';
import { makeConfig } from '../../engine/config.ts';
import { seededRng } from '../../engine/tiles.ts';
import type { TileId } from '../../engine/tiles.ts';
import type { StateMsg } from '../../room/protocol.ts';
import { LocalSession } from '../local.ts';
import { RemoteSession } from '../remote.ts';
import type { SocketLike } from '../remote.ts';

/** A hand-driven clock: nothing runs until the test says so, so a whole game takes milliseconds. */
class Timers {
  now = 0;
  private jobs = new Map<number, { at: number; fn: () => void }>();
  private seq = 0;
  set = (fn: () => void, ms: number): unknown => { const id = ++this.seq; this.jobs.set(id, { at: this.now + ms, fn }); return id; };
  clear = (h: unknown): void => { this.jobs.delete(h as number); };
  get pending(): number { return this.jobs.size; }
  /** Runs the earliest job; false when none is left. */
  step(): boolean {
    let best: [number, { at: number; fn: () => void }] | null = null;
    for (const e of this.jobs) if (!best || e[1].at < best[1].at) best = e;
    if (!best) return false;
    this.jobs.delete(best[0]);
    this.now = Math.max(this.now, best[1].at);
    best[1].fn();
    return true;
  }
}

function local(timers: Timers, opts: { assisted?: boolean; hands?: number; mode?: 'classic' | 'e101' } = {}) {
  return new LocalSession({
    game: makeConfig(opts.mode ?? 'classic', { assisted: opts.assisted ?? false, hands: opts.hands ?? 1 }), levels: ['easy', 'medium', 'hard'], playerName: 'Test', rng: seededRng(7),
    setTimer: timers.set, clearTimer: timers.clear, now: () => timers.now, thinkMs: null, handPauseMs: 1000,
  });
}

/** Plays the person's seat with the plainest legal policy until the game ends or the move budget runs out. */
function playOut(s: LocalSession, timers: Timers, budget = 3000): void {
  for (let i = 0; i < budget; i++) {
    const st = s.getState();
    const v = st.view;
    if (!v) return;
    if (v.status === 'gameOver') return;
    if (v.status === 'handOver') { s.nextHand(); continue; }
    if (v.turn === 0) {
      if (v.phase === 'draw') s.move({ t: 'draw', from: 'pile' });
      else s.move({ t: 'discard', tile: v.hand.find((x) => x !== v.fromGround) ?? (v.hand[0] as TileId) });
      continue;
    }
    if (!timers.step()) return;
  }
}

test('local game: three computer players and the person play a full game by the same rules, nothing illegal happens', () => {
  const timers = new Timers();
  const s = local(timers, { hands: 2 });
  playOut(s, timers);
  const st = s.getState();
  assert.equal(st.view?.status, 'gameOver');
  assert.equal(st.local, true);
  assert.equal(st.error, null, 'no move of the computer or the person was refused');
  assert.equal(st.view?.history.length, 2);
  const total = (st.view?.scores ?? []).reduce((a, b) => a + b, 0);
  assert.equal(total, 0, 'classic scores are zero-sum');
});

test('local game: the person only ever holds their own tiles; the others are counts', () => {
  const timers = new Timers();
  const s = local(timers);
  const v = s.getState().view;
  assert.ok(v);
  assert.equal(v.seat, 0);
  assert.equal(v.hand.length, 15, 'the starter has 15 tiles');
  assert.deepEqual(v.counts.slice().sort(), [14, 14, 14, 15]);
  assert.ok(!('pile' in v), 'the draw pile is only a number');
  assert.equal(typeof v.pileCount, 'number');
  assert.equal(s.getState().rack?.filter((x) => x !== null).length, 15);
  assert.ok(isRackOf(s.getState().rack ?? [], v.hand));
});

test('local game: an illegal move is refused with a reason and changes nothing', () => {
  const timers = new Timers();
  const s = local(timers);
  const before = JSON.stringify(s.getState().view);
  s.move({ t: 'draw', from: 'pile' }); // the starter must throw first
  const st = s.getState();
  assert.equal(st.error, 'wrong_phase');
  assert.equal(JSON.stringify(st.view), before);
  s.move({ t: 'discard', tile: 999 as TileId });
  assert.ok(s.getState().error);
});

test('local game: the helper is refused at an unassisted table and works at an assisted one (only own tiles, rack stays a permutation of the hand)', () => {
  const timers = new Timers();
  const plain = local(timers);
  plain.assist('auto');
  assert.equal(plain.getState().error, 'assist_disabled');
  const helped = local(new Timers(), { assisted: true });
  for (const kind of ['straight', 'pairs', 'auto'] as const) {
    helped.assist(kind);
    const st = helped.getState();
    assert.equal(st.error, null);
    assert.ok(isRackOf(st.rack ?? [], st.view?.hand ?? []), `${kind}: the rack holds exactly the hand`);
  }
  helped.assist('countStraight');
  assert.equal(helped.getState().assist?.kind, 'countStraight');
  assert.equal(typeof helped.getState().assist?.points, 'number');
  helped.assist('countPairs');
  assert.equal(typeof helped.getState().assist?.pairs, 'number');
});

test('local game: setRack accepts only a re-arrangement of the real hand', () => {
  const s = local(new Timers());
  const hand = s.getState().view?.hand ?? [];
  const good = (s.getState().rack ?? []).slice().reverse();
  s.setRack(good);
  assert.deepEqual(s.getState().rack, good);
  const bad = good.slice();
  const at = bad.findIndex((x) => x !== null);
  bad[at] = 105 === hand[0] ? 104 : 105; // a tile the person does not hold
  s.setRack(bad);
  assert.deepEqual(s.getState().rack, good, 'a rack with foreign tiles is ignored');
});

test('local game: leaving stops every timer; no move is made after the person left', () => {
  const timers = new Timers();
  const s = local(timers);
  s.move({ t: 'discard', tile: (s.getState().view?.hand[0]) as TileId });
  assert.ok(timers.pending > 0, 'a computer player is about to move');
  s.leave();
  assert.equal(timers.pending, 0);
  assert.equal(s.getState().phase, 'closed');
  const version = s.getState().view?.version;
  timers.step();
  assert.equal(s.getState().view?.version, version);
});

test('local game: the next hand starts from the result screen and the rack is laid out fresh over both rows', () => {
  const timers = new Timers();
  const s = local(timers, { hands: 3 });
  for (let i = 0; i < 3000 && s.getState().view?.status === 'playing'; i++) {
    const v = s.getState().view;
    if (!v) break;
    if (v.turn === 0) { if (v.phase === 'draw') s.move({ t: 'draw', from: 'pile' }); else s.move({ t: 'discard', tile: v.hand.find((x) => x !== v.fromGround) ?? (v.hand[0] as TileId) }); } else if (!timers.step()) break;
  }
  assert.equal(s.getState().view?.status, 'handOver');
  s.nextHand();
  const st = s.getState();
  assert.equal(st.view?.status, 'playing');
  assert.equal(st.view?.handNo, 2);
  const rack = st.rack ?? [];
  assert.ok(rack.slice(0, 15).some((x) => x !== null) && rack.slice(15).some((x) => x !== null), 'both rows are used');
});

// ---------------------------------------------------------------- remote

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send(d: string): void { this.sent.push(d); }
  close(): void { this.readyState = 3; this.onclose?.(); }
  open(): void { this.readyState = 1; this.onopen?.(); }
  push(m: unknown): void { this.onmessage?.({ data: JSON.stringify(m) }); }
  get msgs(): { t: string }[] { return this.sent.map((x) => JSON.parse(x) as { t: string }); }
}

async function remote() {
  const sockets: FakeSocket[] = [];
  const timers = new Timers();
  let tokens = 0;
  const r = new RemoteSession({
    url: 'wss://example.invalid/ws', name: 'Ali', getToken: async () => `token-${++tokens}`,
    socket: () => { const s = new FakeSocket(); sockets.push(s); return s; }, now: () => timers.now, setTimer: timers.set, clearTimer: timers.clear, backoff: [1000, 2000, 4000],
  });
  await new Promise((res) => setImmediate(res));
  return { r, sockets, timers };
}

const welcome = (resume: unknown = null) => ({ t: 'welcome', v: 1, userId: 'u1', name: 'Ali', now: 5000, resume });

test('remote: opens with a hello that carries the account token and the protocol version, and is open after the welcome', async () => {
  const { r, sockets } = await remote();
  assert.equal(sockets.length, 1);
  sockets[0]?.open();
  const hello = JSON.parse(sockets[0]?.sent[0] ?? '{}') as { t: string; v: number; token: string; name: string };
  assert.deepEqual(hello, { t: 'hello', v: 1, token: 'token-1', name: 'Ali' });
  assert.equal(r.getState().link, 'connecting');
  sockets[0]?.push(welcome());
  assert.equal(r.getState().link, 'open');
  assert.equal(r.getState().phase, 'lobby');
  r.dispose();
});

test('remote: a lost connection retries with growing delays and the same account, and moves are never replayed afterwards', async () => {
  const { r, sockets, timers } = await remote();
  sockets[0]?.open(); sockets[0]?.push(welcome());
  sockets[0]?.close();
  assert.equal(r.getState().link, 'reconnecting');
  r.move({ t: 'draw', from: 'pile' }); // sent while offline: dropped, the state decides
  assert.equal(timers.pending, 1);
  timers.step();
  await new Promise((res) => setImmediate(res));
  assert.equal(sockets.length, 2);
  sockets[1]?.open();
  sockets[1]?.push(welcome());
  assert.equal(r.getState().link, 'open');
  assert.ok(!sockets[1]?.msgs.some((m) => m.t === 'move'), 'the offline move was not replayed');
  sockets[1]?.close();
  const before = timers.now;
  timers.step();
  assert.equal(timers.now - before, 1000, 'attempt counter resets after a successful welcome');
  r.dispose();
  assert.equal(timers.pending, 0, 'dispose cancels the retry');
});

test('remote: a welcome with a running table puts the person straight back into it (seat reclaimed by the server)', async () => {
  const { r, sockets } = await remote();
  sockets[0]?.open();
  sockets[0]?.push(welcome({ id: 'r1', code: 'ABCDE', status: 'playing', settings: { game: makeConfig('classic'), visibility: 'private', botFill: null }, seats: [], hostSeat: 0, you: 2 }));
  assert.equal(r.getState().phase, 'playing');
  assert.equal(r.getState().room?.you, 2);
  r.dispose();
});

test('remote: server state is shown as sent; the turn clock is converted to this phone\'s clock', async () => {
  const { r, sockets } = await remote();
  sockets[0]?.open();
  sockets[0]?.push(welcome()); // server now = 5000 while this phone reads 0: offset 5000
  const msg: Partial<StateMsg> = { t: 'state', room: { id: 'r', code: 'C', status: 'playing', settings: { game: makeConfig('classic'), visibility: 'private', botFill: null }, seats: [], hostSeat: 0, you: 0 }, view: null, events: [], now: 5000, turnEndsAt: 50000, rack: null };
  sockets[0]?.push(msg);
  assert.equal(r.getState().turnEndsAt, 45000);
  assert.equal(r.getState().phase, 'playing');
  r.dispose();
});

test('remote: auth_required ends the session without retrying; "replaced" (another device) closes it for good', async () => {
  const a = await remote();
  a.sockets[0]?.open();
  a.sockets[0]?.push({ t: 'err', code: 'auth_required' });
  assert.equal(a.r.getState().phase, 'error');
  assert.equal(a.r.getState().error, 'auth_required');
  assert.equal(a.timers.pending, 0, 'no reconnect loop with a refused login');
  const b = await remote();
  b.sockets[0]?.open(); b.sockets[0]?.push(welcome());
  b.sockets[0]?.push({ t: 'closed', reason: 'replaced' });
  assert.equal(b.r.getState().closedReason, 'replaced');
  assert.equal(b.timers.pending, 0);
});

test('remote: quick play asked before the connection is open is sent after the welcome, once, and not when a running table is resumed', async () => {
  const a = await remote();
  a.r.quick(makeConfig('e101', { fold: true }));
  a.sockets[0]?.open(); a.sockets[0]?.push(welcome());
  assert.equal(a.sockets[0]?.msgs.filter((m) => m.t === 'quick').length, 1);
  const b = await remote();
  b.r.quick(makeConfig('classic'));
  b.sockets[0]?.open();
  b.sockets[0]?.push(welcome({ id: 'r1', code: 'ABCDE', status: 'playing', settings: { game: makeConfig('classic'), visibility: 'private', botFill: null }, seats: [], hostSeat: 0, you: 1 }));
  assert.equal(b.sockets[0]?.msgs.filter((m) => m.t === 'quick').length, 0, 'already at a table: no second table');
});

test('remote: join codes are sent upper-case and trimmed; chat and emotes arrive as lines with this phone\'s time', async () => {
  const { r, sockets, timers } = await remote();
  sockets[0]?.open(); sockets[0]?.push(welcome());
  r.join('  ab12c ');
  const j = sockets[0]?.sent.map((x) => JSON.parse(x) as { t: string; code?: string }).find((m) => m.t === 'join');
  assert.equal(j?.code, 'AB12C');
  timers.now = 777;
  sockets[0]?.push({ t: 'chat', seat: 1, userId: 'u2', text: 'merhaba' });
  sockets[0]?.push({ t: 'emote', seat: 2, id: 'clap' });
  assert.equal(r.getState().chat[0]?.text, 'merhaba');
  assert.equal(r.getState().chat[0]?.at, 777);
  assert.equal(r.getState().emotes[0]?.emote, 'clap');
  r.dispose();
});

test('local game: the person has a one-minute turn clock; running out plays the turn for them', () => {
  const timers = new Timers();
  const s = local(timers, { mode: 'e101' });
  const st = s.getState();
  assert.equal(st.view?.hand.length, 22, '101: the starter holds 22 tiles');
  assert.equal(st.turnEndsAt, 60_000, 'one minute from the start of the turn');
  const v0 = st.view?.version ?? 0;
  while (s.getState().view?.turn === 0 && timers.step()) { /* nothing else is pending but the clock */ }
  assert.ok((s.getState().view?.version ?? 0) > v0, 'the turn was played for the person');
  assert.notEqual(s.getState().view?.turn, 0);
});
