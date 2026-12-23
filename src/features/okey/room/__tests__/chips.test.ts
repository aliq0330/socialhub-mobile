import assert from 'node:assert/strict';
import { test } from 'node:test';

import { makeConfig } from '../../engine/config.ts';
import type { Bank, ChipRefusal } from '../manager.ts';
import { RoomManager } from '../manager.ts';
import { parseClientMsg } from '../protocol.ts';
import { Clock, FAST, FakeConn, MemoryStore, identity, makeEnv } from './support.ts';

/** Chip tables of the Okey server (docs/GAME-CHIPS.md): who may sit, when the entries are taken, and when they go back. */
class FakeBank implements Bank {
  refused = new Map<string, ChipRefusal>();
  held: { game: string; players: string[]; stake: number }[] = [];
  refunds: string[] = [];
  answer: 'ok' | 'down' | string[] = 'ok';
  gate: Promise<void> | null = null;
  async refusal(user: string): Promise<ChipRefusal | null> { if (this.answer === 'down') throw new Error('down'); return this.refused.get(user) ?? null; }
  async hold(game: string, players: string[], stake: number): Promise<{ ok: true } | { ok: false; short: string[] }> {
    await this.gate;
    if (this.answer === 'down') throw new Error('down');
    if (Array.isArray(this.answer)) return { ok: false, short: this.answer };
    this.held.push({ game, players, stake });
    return { ok: true };
  }
  refund(game: string): void { this.refunds.push(game); }
}

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

function setup(bank: Bank | null = new FakeBank()) {
  const clock = new Clock();
  const store = new MemoryStore();
  const mgr = new RoomManager(makeEnv(clock), FAST, store, bank);
  const conns = Array.from({ length: 5 }, (_, i) => { const c = new FakeConn(`c${i}`); mgr.attach(c, identity(i)); return c; });
  return { clock, store, mgr, conns, at: (i: number) => conns[i] as FakeConn };
}
const game = makeConfig('classic');
async function fourAtTable(bank: FakeBank, stake = 50) {
  const s = setup(bank);
  for (let i = 0; i < 4; i++) { s.mgr.receive(s.at(i), { t: 'quick', game, stake }); await settle(); }
  return s;
}

test('the wire takes only the three tables, and a chip table never has computer players', () => {
  const make = (settings: Record<string, unknown>) => parseClientMsg(JSON.stringify({ t: 'create', settings: { game, visibility: 'public', botFill: null, ...settings } }));
  assert.deepEqual(make({}), { t: 'create', settings: { game, visibility: 'public', botFill: null } }, 'an older phone sends no table');
  assert.deepEqual(make({ stake: 250, botFill: 'hard' }), { t: 'create', settings: { game, visibility: 'public', botFill: null, stake: 250 } });
  for (const stake of [1, -50, 999, '50', null === undefined]) assert.equal(make({ stake }), null, String(stake));
  assert.deepEqual(parseClientMsg(JSON.stringify({ t: 'quick', game, stake: 50 })), { t: 'quick', game, stake: 50 });
  assert.equal(parseClientMsg(JSON.stringify({ t: 'quick', game, stake: 51 })), null);
});

test('four people at a chip table: the entries are taken once, when the game starts, under the number the result is recorded with', async () => {
  const bank = new FakeBank();
  const s = await fourAtTable(bank);
  assert.equal(bank.held.length, 0, 'nothing is taken while people wait');
  s.clock.advance(1100);
  await settle();
  assert.equal(bank.held.length, 1);
  assert.equal(bank.held[0]?.stake, 50);
  assert.deepEqual([...(bank.held[0]?.players ?? [])].sort(), ['user-0', 'user-1', 'user-2', 'user-3']);
  const room = s.at(0).lastState()?.room;
  assert.equal(room?.status, 'playing');
  assert.equal(room?.id, bank.held[0]?.game);
  assert.equal(room?.settings.stake, 50);
});

test('quick match keeps the tables apart: friendly, 50 and 250 never meet', async () => {
  const s = setup();
  s.mgr.receive(s.at(0), { t: 'quick', game }); await settle();
  s.mgr.receive(s.at(1), { t: 'quick', game, stake: 50 }); await settle();
  s.mgr.receive(s.at(2), { t: 'quick', game, stake: 250 }); await settle();
  s.mgr.receive(s.at(3), { t: 'quick', game, stake: 50 }); await settle();
  const id = (i: number) => s.at(i).lastState()?.room.id;
  assert.equal(new Set([id(0), id(1), id(2)]).size, 3);
  assert.equal(id(3), id(1));
});

test('who may not sit there is told why, by quick match, by code and when opening a table', async () => {
  const bank = new FakeBank();
  bank.refused.set('user-1', 'chips_short').set('user-2', 'chips_level');
  const s = setup(bank);
  s.mgr.receive(s.at(0), { t: 'create', settings: { game, visibility: 'private', botFill: null, stake: 250 } }); await settle();
  const code = s.at(0).lastState()!.room.code;
  s.mgr.receive(s.at(1), { t: 'join', code }); await settle();
  s.mgr.receive(s.at(2), { t: 'quick', game, stake: 250 }); await settle();
  assert.deepEqual(s.at(1).errors(), ['chips_short']);
  assert.deepEqual(s.at(2).errors(), ['chips_level']);
  assert.equal(s.mgr.roomOf('user-1'), null);
});

test('a server without a bank, or one that cannot reach it, has no chip tables but plays friendly ones', async () => {
  const none = setup(null);
  none.mgr.receive(none.at(0), { t: 'quick', game, stake: 50 }); await settle();
  assert.deepEqual(none.at(0).errors(), ['chips_off']);
  const welcome = none.at(0).inbox.find((m) => m.t === 'welcome');
  assert.equal(welcome?.t === 'welcome' && welcome.chips, false);
  none.mgr.receive(none.at(0), { t: 'quick', game });
  assert.equal(none.at(0).lastState()?.room.status, 'lobby');
  const bank = new FakeBank(); bank.answer = 'down';
  const down = setup(bank);
  down.mgr.receive(down.at(0), { t: 'quick', game, stake: 50 }); await settle();
  assert.deepEqual(down.at(0).errors(), ['chips_off']);
});

test('somebody whose chips ran out meanwhile gives the seat back; the others go on waiting and nothing is taken', async () => {
  const bank = new FakeBank();
  const s = await fourAtTable(bank);
  bank.answer = ['user-2'];
  s.clock.advance(1100); await settle();
  assert.equal(bank.held.length, 0);
  assert.deepEqual(s.at(2).errors(), ['chips_short']);
  assert.equal(s.mgr.roomOf('user-2'), null);
  assert.equal(s.at(0).lastState()?.room.status, 'lobby');
  bank.answer = 'ok';
  s.mgr.receive(s.at(4), { t: 'quick', game, stake: 50 }); await settle();
  s.clock.advance(1100); await settle();
  assert.equal(s.at(4).lastState()?.room.status, 'playing', 'a fifth person fills the seat and the game starts');
});

test('when nobody knows whether the entries were taken they are given back and the table closes', async () => {
  const bank = new FakeBank();
  const s = await fourAtTable(bank);
  const id = s.at(0).lastState()?.room.id;
  bank.answer = 'down';
  s.clock.advance(1100); await settle();
  assert.deepEqual(bank.refunds, [id]);
  for (let i = 0; i < 4; i++) { assert.deepEqual(s.at(i).errors(), ['chips_off']); assert.equal(s.mgr.roomOf(`user-${i}`), null); }
});

test('somebody leaves while the entries are being taken: everybody gets them back', async () => {
  const bank = new FakeBank();
  const s = await fourAtTable(bank);
  let open = () => {};
  bank.gate = new Promise((r) => { open = r; });
  s.clock.advance(1100); await settle();
  s.mgr.receive(s.at(1), { t: 'leave' });
  open(); await settle();
  assert.equal(bank.held.length, 1);
  assert.deepEqual(bank.refunds, [bank.held[0]?.game]);
  assert.equal(s.mgr.roomOf('user-0'), null);
});

test('the result says who was absent at the end: a person who left, not one who came back', async () => {
  const bank = new FakeBank();
  const s = await fourAtTable(bank);
  s.clock.advance(1100); await settle();
  s.mgr.receive(s.at(1), { t: 'leave' });
  s.mgr.detach(s.at(2));
  s.clock.advance(11_000);
  s.mgr.attach(new FakeConn('again'), identity(2));
  for (let i = 0; i < 6000 && s.store.finished.length === 0; i++) s.clock.advance(2000);
  const seats = s.store.finished[0]?.seats ?? [];
  const absent = (u: string) => seats.find((x) => x.userId === u)?.absent;
  assert.equal(seats.length, 4);
  assert.equal(absent('user-1'), true, 'left for good');
  assert.equal(seats.find((x) => x.userId === 'user-2')?.tookOver, true);
});
