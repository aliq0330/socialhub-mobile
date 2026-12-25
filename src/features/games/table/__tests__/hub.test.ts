import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CLOSE_AGAIN, CLOSE_DONE } from '../wire.ts';

import { TABLE_ENGINES, id, makeTable } from './support.ts';

/** Two for the duels, four where four belong together, five vampires, otherwise three. */
const people = (game: string) => ['a', 'b', 'c', 'd', 'e'].slice(0, ({ king: 4, forbidden: 4, vampire: 5, chess: 2, backgammon: 2, checkers: 2, fourup: 2, mangala: 2, battleship: 2, pool: 2 } as Record<string, number>)[game] ?? 3);
/** Everybody plays by the computer's advice until the match is over. */
async function play(t: ReturnType<typeof makeTable>, seats: Awaited<ReturnType<ReturnType<typeof makeTable>['sit']>>[], until = () => false) {
  for (let i = 0; i < 40_000 && t.db.live && !until(); i += 1) {
    let moved = false;
    for (const p of seats) {
      if (p.line.gone) continue;
      const a = t.engine.bot!(p.pic.view, p.user, 'medium', t.rand);
      if (a && t.act(p, a)?.e === null) moved = true;
    }
    await t.pass(moved ? 300 : 1500, 300);
  }
}

describe('the table server', () => {
  for (const game of TABLE_ENGINES) {
    it(`${game}: a whole match, one word to the database at the start and one at the end`, async () => {
      const t = makeTable(game, people(game));
      const seats = [];
      for (const p of people(game)) seats.push(await t.sit(p));
      await play(t, seats);
      assert.deepEqual(t.errors, []);
      assert.equal(t.db.opens, 1);
      assert.equal(t.db.whos, 0);
      assert.equal(t.db.puts.length, 1);
      const [end] = t.db.puts;
      assert.equal(end!.mode, 'end');
      assert.equal(end!.step.done, true);
      assert.deepEqual(end!.present, people(game));
      assert.deepEqual(Object.keys(end!.step.state.views).sort(), ['_', ...people(game)].sort());
      assert.match(end!.step.event, /^[A-Z_]{3,40}$/);
      for (const p of seats) { assert.equal(p.last!.t, 'over'); assert.equal(p.closed, CLOSE_DONE); }
      assert.equal(t.box.hub.stats().matches, 0);
      assert.equal(t.box.hub.next(), null, 'nothing runs any more: the object can sleep');
      assert.equal(t.saved.get('s'), null);
    });
  }

  it('nobody gets the cards of somebody else', async () => {
    const t = makeTable('pisti', ['a', 'b']);
    const [a, b] = [await t.sit('a'), await t.sit('b')];
    const hands = (t.saved.get('s')!.row.state.engine as { hands: Record<string, number[]> }).hands;
    assert.deepEqual((a.pic.view as { mine: number[] }).mine, hands.a);
    assert.deepEqual((b.pic.view as { mine: number[] }).mine, hands.b);
    assert.ok(!JSON.stringify(a.got).includes('"hands"') && !JSON.stringify(a.got).includes('"stock":['));
  });

  it('a move counts once, bad ones and too many are refused, and strangers never sit down', async () => {
    const t = makeTable('pisti', ['a', 'b']);
    const [a, b] = [await t.sit('a'), await t.sit('b')];
    const turn = (a.pic.view as { turn: string }).turn === 'a' ? a : b;
    const other = turn === a ? b : a;
    const card = (turn.pic.view as { mine: number[] }).mine[0]!;
    assert.equal(t.act(other, { type: 'card', card: (other.pic.view as { mine: number[] }).mine[0] })!.e, 'not_your_turn');
    const v = turn.pic.version;
    assert.equal(t.act(turn, { type: 'card', card }, id(77))!.e, null);
    assert.equal(turn.pic.version, v + 1);
    assert.equal(other.pic.version, v + 1);
    assert.equal(t.act(turn, { type: 'card', card }, id(77))!.e, 'duplicate');
    assert.equal(turn.pic.version, v + 1);
    for (const bad of [null, [], 'x', { type: 4 }]) assert.equal(t.act(turn, bad)!.e, 'invalid_action');
    t.box.hub.message(turn.line, 'no json');
    t.box.hub.message(turn.line, 'x'.repeat(10_000));
    let limited = 0;
    for (let i = 0; i < 60; i += 1) if (t.act(turn, { type: 'card', card })!.e === 'rate_limited') limited += 1;
    assert.ok(limited > 20);
    const stranger = await t.sit('z');
    assert.deepEqual(stranger.got, [{ t: 'no', code: 'not_a_player' }]);
    assert.equal(stranger.closed, CLOSE_DONE);
    t.db.members.z = 'spectator';
    const watcher = await t.sit('z');
    assert.deepEqual((watcher.pic.view as { mine: number[] }).mine, []);
    assert.equal(t.act(watcher, { type: 'card', card })!.e, 'not_a_player');
  });

  it('a short break changes nothing; after the grace time the computer plays, and whoever comes back has the seat again', async () => {
    const t = makeTable('pisti', ['a', 'b'], { seconds: 40 });
    const [a, b] = [await t.sit('a'), await t.sit('b')];
    t.box.hub.leave(b.line);
    await t.pass(20_000);
    const b2 = await t.sit('b');
    await t.pass(15_000);
    assert.deepEqual(a.pic.cpu, []);
    t.box.hub.leave(b2.line);
    await t.pass(31_000);
    assert.deepEqual(a.pic.cpu, ['b']);
    assert.equal(t.db.whos, 1, 'asked once whether b has left the room');
    await play(t, [a], () => (a.pic.view as { log: { by?: string }[] }).log.length > 0 && a.pic.version > 12);
    assert.ok(t.db.live);
    // The computer needs no clock to run out: b's cards come within its thinking time.
    const b3 = await t.sit('b');
    assert.deepEqual(b3.pic.cpu, []);
    assert.deepEqual(a.pic.cpu, []);
    await t.pass(3000);
    await play(t, [a, b3]);
    assert.equal(t.db.puts.at(-1)!.mode, 'end');
    assert.deepEqual(t.db.puts.at(-1)!.present, ['a', 'b']);
    assert.deepEqual(t.errors, []);
  });

  for (const game of TABLE_ENGINES) {
    it(`${game}: the computer can finish the match for everybody who is gone but one`, async () => {
      const t = makeTable(game, people(game), {}, 5);
      const seats = [];
      for (const p of people(game)) seats.push(await t.sit(p));
      for (const p of seats.slice(1)) t.box.hub.leave(p.line);
      await play(t, [seats[0]!]);
      assert.equal(t.db.puts.at(-1)?.mode, 'end');
      assert.deepEqual(t.db.puts.at(-1)!.present, ['a']);
      assert.deepEqual(t.errors, []);
    });
  }

  it('whoever leaves the room is out as soon as somebody says "look"', async () => {
    const t = makeTable('pisti', ['a', 'b']);
    const [a] = [await t.sit('a'), await t.sit('b')];
    t.db.row.active = ['a'];
    delete t.db.members.b;
    t.box.hub.message(a.line, '{"t":"look"}');
    await t.pass(500);
    assert.equal(t.db.puts.at(-1)!.mode, 'end');
    assert.ok(t.db.puts.at(-1)!.step.state.scores.a! > t.db.puts.at(-1)!.step.state.scores.b!);
    assert.equal(a.last!.t, 'over');
  });

  it('who has written in the chat says so, and only the others are told', async () => {
    const t = makeTable('pisti', ['a', 'b', 'c']);
    const [a, b, c] = [await t.sit('a'), await t.sit('b'), await t.sit('c')];
    const heard = (p: typeof a) => p.got.filter((x) => x.t === 'said').length;
    t.box.hub.message(a.line, '{"t":"said"}');
    assert.deepEqual([heard(a), heard(b), heard(c)], [0, 1, 1]);
    for (let i = 0; i < 200; i += 1) t.box.hub.message(a.line, '{"t":"said"}');
    assert.ok(heard(b) < 60, 'and not without end');
  });

  it('with nobody there the match goes back to the database, and whoever returns goes on with it', async () => {
    const t = makeTable('batak', ['a', 'b', 'c']);
    const seats = [await t.sit('a'), await t.sit('b'), await t.sit('c')];
    await play(t, seats, () => seats[0]!.pic.version > 10);
    for (const p of seats) t.box.hub.leave(p.line);
    await t.pass(181_000, 500);
    assert.equal(t.db.judge, 'free');
    assert.equal(t.box.hub.next(), null);
    const a = await t.sit('a');
    assert.ok(a.pic.version > seats[0]!.pic.version);
    assert.equal(t.db.judge, 'table');
  });

  it('gives the match to the referee function when asked, and the phones hear it', async () => {
    const t = makeTable('king', people('king'));
    const seats = [];
    for (const p of people('king')) seats.push(await t.sit(p));
    await play(t, seats, () => seats[0]!.pic.version > 6);
    t.db.down = true;
    assert.equal(await t.box.hub.giveBack('s'), false);
    await t.pass(2000);
    assert.equal(t.db.judge, 'table', 'a failed try leaves the match where it is');
    t.db.down = false;
    assert.equal(await t.box.hub.giveBack('nope'), false);
    assert.equal(await t.box.hub.giveBack('s'), true);
    assert.equal(t.db.judge, 'referee');
    for (const p of seats) assert.equal(p.last!.t, 'back');
    // The function goes on with exactly this state.
    const view = t.engine.view(t.db.row.state.engine, 'a');
    assert.deepEqual(JSON.parse(JSON.stringify(view)), (seats[0]!.pic.view));
    const again = await t.sit('a');
    assert.deepEqual(again.got, [{ t: 'back' }]);
  });

  it('a result the database did not take waits and is tried again', async () => {
    const t = makeTable('colorstorm', ['a', 'b'], {}, 3);
    const seats = [await t.sit('a'), await t.sit('b')];
    await play(t, seats, () => { t.db.down = true; return t.saved.get('s')?.done === true; });
    await t.pass(20_000);
    assert.equal(t.box.hub.stats().matches, 1);
    assert.equal(t.act(seats[0]!, { type: 'draw' })!.e, 'not_in_progress');
    // Even a restart does not lose it.
    t.box.hub = t.make();
    t.box.hub.restore([t.saved.get('s')!]);
    t.db.down = false;
    await t.pass(61_000);
    assert.equal(t.db.puts.length, 1);
    assert.equal(t.db.puts[0]!.mode, 'end');
  });

  it('comes back after a restart with newer versions than any phone has', async () => {
    const t = makeTable('bluff', ['a', 'b', 'c']);
    const seats = [await t.sit('a'), await t.sit('b'), await t.sit('c')];
    await play(t, seats, () => seats[0]!.pic.version > 9);
    const before = seats[1]!.pic;
    t.box.hub = t.make();
    t.box.hub.restore([t.saved.get('s')!]);
    const back = [await t.sit('a'), await t.sit('b'), await t.sit('c')];
    assert.equal(t.db.opens, 1);
    assert.ok(back[1]!.pic.version > before.version);
    assert.deepEqual(back[1]!.pic.view, before.view);
    await play(t, back);
    assert.equal(t.db.puts.at(-1)!.mode, 'end');
  });

  it('a full object sends new rooms on; a database that does not answer means "try again"', async () => {
    const t = makeTable('pisti', ['a', 'b']);
    t.db.down = true;
    assert.equal((await t.sit('a')).closed, CLOSE_AGAIN);
    t.db.down = false;
    const hub = t.box.hub as unknown as { most: number };
    hub.most = 0;
    const p = await t.sit('a');
    assert.deepEqual(p.got, [{ t: 'at', at: 't1' }]);
    assert.equal(p.closed, CLOSE_AGAIN);
    assert.equal(t.box.hub.stats().lines, 0);
  });

  it('a game with much arithmetic counts for several tables, and gives them back', async () => {
    const t = makeTable('bowling', ['a', 'b']);
    const hub = t.box.hub as unknown as { load: number };
    const seats = [await t.sit('a'), await t.sit('b')];
    assert.equal(hub.load, 8);
    await play(t, seats);
    assert.equal(hub.load, 0);
  });

  it('a match that everybody left is dropped', async () => {
    const t = makeTable('pisti', ['a', 'b']);
    const a = await t.sit('a');
    t.db.live = false;
    t.box.hub.message(a.line, '{"t":"look"}');
    await t.pass(500);
    assert.equal(a.last!.t, 'over');
    assert.equal(t.db.puts.length, 0);
    assert.equal(t.box.hub.stats().matches, 0);
  });
});
