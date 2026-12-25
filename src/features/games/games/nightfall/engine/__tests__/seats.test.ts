import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readResult } from '../../../../kit/arena/referee.ts';
import { nightfallEngine } from '../engine.ts';
import { DT } from '../movement.ts';
import type { ServerMsg } from '../protocol.ts';
import { NightfallRoom } from '../room.ts';
import { groupOf, matchResult, roomRules, roundsOf } from '../seats.ts';

/** NIGHTFALL in a game room: the people of the room, computers in the empty places, one result for the referee. */
const U = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
const open = (people: number, settings: Record<string, unknown> = {}) => {
  const said = new Map<number, ServerMsg[]>();
  const r = roomRules(settings, people);
  const room = new NightfallRoom({ code: 'ROOMS', priv: true, size: r.size, seed: 5, mapId: 'industrial', mode: 'room', level: r.level, together: r.together, wins: r.wins, people: U.slice(0, people).map((id, i) => ({ id, name: `P${i}` })) }, (id, m) => { said.set(id, [...(said.get(id) ?? []), m].slice(-200)); });
  const join = (i: number) => room.join({ name: `P${i}`, userId: U[i]!, verified: true, rejoin: '' });
  const run = (seconds: number) => { for (let i = 0; i < seconds / DT; i += 1) room.step(); };
  const team = (i: number) => room.findByUser(U[i]!)?.team;
  const count = (t: string) => [...room.players.values()].filter((p) => p.team === t).length;
  /** Ends the round for one side at once. */
  const win = (t: 'attackers' | 'defenders') => {
    for (let i = 0; i < 400 && room.roundPhase !== 'live'; i += 1) run(0.1);
    for (const p of room.players.values()) if (p.team !== t) { p.alive = false; p.hp = 0; }
    run(0.1);
    for (let i = 0; i < 200 && room.phase === 'match' && room.roundPhase === 'end'; i += 1) run(0.1);
  };
  return { room, said, join, run, team, count, win };
};

describe('the rules of a room', () => {
  it('grow the teams to the people, and take only known values', () => {
    assert.deepEqual(roomRules({}, 2), { map: 'any', together: false, level: 'medium', wins: 7, size: 4 });
    assert.equal(roomRules({ size: 1 }, 2).size, 1);
    assert.equal(roomRules({ size: 1 }, 5).size, 3);
    assert.equal(roomRules({ size: 2, sides: 'together' }, 6).size, 6);
    assert.deepEqual(roomRules({ map: 'moon', wins: 99, bots: 'god', size: 'x' }, 10), { map: 'any', together: false, level: 'medium', wins: 7, size: 5 });
  });
  it('sit one here, one there, or all together', () => {
    assert.deepEqual([0, 1, 2, 3].map((i) => groupOf(i, false)), [0, 1, 0, 1]);
    assert.deepEqual([0, 1, 2, 3].map((i) => groupOf(i, true)), [0, 0, 0, 0]);
  });
});

describe('a match of a game room', () => {
  it('starts when everybody is here, computers in the empty places, and lets nobody else in', () => {
    const m = open(3, { size: 2 });
    assert.equal(m.room.join({ name: 'X', userId: 'someone-else', verified: true, rejoin: '' }), null);
    m.join(0); m.join(1); m.run(2);
    assert.equal(m.room.phase, 'lobby');
    m.join(2); m.run(0.2);
    assert.equal(m.room.phase, 'match');
    assert.deepEqual([m.team(0), m.team(1), m.team(2)], ['attackers', 'defenders', 'attackers']);
    assert.deepEqual([m.count('attackers'), m.count('defenders')], [2, 2]);
    assert.equal(m.room.join({ name: 'P0', userId: U[0]!, verified: true, rejoin: '' }), null, 'one player per person');
  });
  it('does not wait for ever; a late one takes the place of a computer in their own group', () => {
    const m = open(2, { size: 2 });
    m.join(0); m.run(24);
    assert.equal(m.room.phase, 'lobby');
    m.run(2);
    assert.equal(m.room.phase, 'match');
    m.join(1); m.run(0.2);
    assert.equal(m.team(1), 'defenders');
    assert.deepEqual([m.count('attackers'), m.count('defenders')], [2, 2]);
  });
  it('gives a lost place to a computer, and back with the same numbers, also after the change of sides', () => {
    const m = open(2, { size: 1, wins: 4 });
    const a = m.join(0)!; m.join(1); m.run(0.2);
    m.room.players.get(a)!.kills = 5; m.room.players.get(a)!.score = 10;
    m.win('attackers');
    m.room.disconnect(a); m.run(22);
    assert.equal(m.room.findByUser(U[0]!), null);
    assert.equal(m.count('attackers'), 1, 'a computer plays there');
    m.room.score = { attackers: 2, defenders: 0 };
    m.win('attackers');
    assert.deepEqual(m.room.score, { attackers: 0, defenders: 3 }, 'the sides changed');
    m.join(0); m.run(0.2);
    assert.equal(m.team(0), 'defenders', 'my group defends now');
    assert.equal(m.room.findByUser(U[0]!)!.kills, 5);
    assert.deepEqual([m.count('attackers'), m.count('defenders')], [1, 1]);
    m.win('defenders');
    assert.equal(m.room.phase, 'over');
    const r = readResult(JSON.parse(JSON.stringify(m.room.result)), 10, 99_999)!;
    assert.deepEqual([r.won, r.side, r.stats.rounds, r.stats.group, r.score[0]! >= 10], [0, [0], [4, 0], [0, 1], true]);
  });
  it('counts a phone that started again from its first command', () => {
    const m = open(2, { size: 1 });
    const a = m.join(0)!; m.join(1); m.run(0.2);
    m.room.players.get(a)!.lastSeq = 900;
    m.room.disconnect(a); m.run(1); m.room.reconnect(a);
    assert.equal(m.room.players.get(a)!.lastSeq, -1);
  });
  it('stays over: no lobby, no second match', () => {
    const m = open(2, { size: 1, wins: 4 });
    m.join(0); m.join(1); m.run(0.2);
    for (let i = 0; i < 4; i += 1) m.win(m.team(1)!);
    assert.equal(m.room.phase, 'over');
    assert.deepEqual(m.room.result!.side, [1]);
    const id = m.room.findByUser(U[0]!)!.id;
    assert.ok(m.said.get(id)!.some((x) => x.t === 'over'));
    m.run(30);
    assert.equal(m.room.phase, 'over');
    assert.equal(m.join(0), null);
  });
  it('ends by itself when nobody is there', () => {
    const m = open(2, { size: 1 });
    const a = m.join(0)!; const b = m.join(1)!; m.run(0.2);
    m.win('attackers');
    m.room.disconnect(a); m.room.disconnect(b); m.run(45);
    assert.equal(m.room.phase, 'over');
    assert.deepEqual([m.room.result!.how, m.room.result!.side], ['walkover', [0]]);
    assert.equal(open(2).room.phase, 'lobby');
  });
  it('gives a match of ten the right number of seats, together against computers too', () => {
    for (const [people, settings, seats] of [[10, {}, 10], [3, { sides: 'together', size: 2, wins: 4 }, 6]] as const) {
      const m = open(people, settings);
      for (let i = 0; i < people; i += 1) m.join(i);
      m.run(0.2);
      assert.equal(m.room.players.size, seats);
      const wins = roomRules(settings, people).wins;
      for (let i = 0; i < roundsOf(wins) && m.room.phase === 'match'; i += 1) m.win(m.count('defenders') && i >= roundsOf(wins) / 2 ? 'attackers' : 'defenders');
      assert.equal(m.room.phase, 'over');
      const r = readResult(JSON.parse(JSON.stringify(m.room.result)), 10, 99_999)!;
      assert.equal(r.score.length, seats);
      assert.ok(r.side!.every((s) => r.stats.group![s] === 1), 'the second group won every round');
    }
  });
});

describe('what the referee makes of it', () => {
  const start = (n: number) => nightfallEngine.init(U.slice(0, n), {}, { now: 0, rand: () => 0.5 });
  const seat = (group: 0 | 1, score: number) => ({ group, score, kills: 1, deaths: 1, assists: 0 });
  it('the people of the winning group win together', () => {
    const report = matchResult([seat(0, 4), seat(1, 9), seat(0, 0), seat(1, 30)], [7, 3], 'played');
    const out = nightfallEngine.act(start(3).state, U[0]!, { type: 'report' }, { now: 1, rand: () => 0.5, report });
    assert.deepEqual([out.done, out.winners, out.scores], [true, [U[0], U[2]], { [U[0]!]: 4, [U[1]!]: 9, [U[2]!]: 1 }]);
  });
  it('nobody wins against stronger computers, and a draw is a draw', () => {
    const lost = nightfallEngine.act(start(2).state, U[0]!, { type: 'report' }, { now: 1, rand: () => 0.5, report: matchResult([seat(0, 4), seat(0, 9), seat(1, 1), seat(1, 2)], [2, 7], 'played') });
    assert.deepEqual(lost.winners, []);
    const drawn = nightfallEngine.act(start(2).state, U[0]!, { type: 'report' }, { now: 1, rand: () => 0.5, report: matchResult([seat(0, 4), seat(1, 9)], [6, 6], 'played') });
    assert.deepEqual([drawn.winners, new Set(Object.values(drawn.scores)).size], [undefined, 1]);
  });
});
