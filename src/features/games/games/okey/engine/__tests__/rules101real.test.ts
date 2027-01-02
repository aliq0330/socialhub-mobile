import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../config.ts';
import { applyAction, newGame, safeMove, teamTotals } from '../game.ts';
import { extendMeld, readMeld, readPair, swapOkey, type TableMeld } from '../melds.ts';
import { FALSE_OKEY_A, makeTile as T, seededRng } from '../tiles.ts';
import type { Okey } from '../tiles.ts';
import type { GameConfig, GameState, OnTable, PublicEvent, Seat } from '../types.ts';
import { shownScores, viewFor } from '../view.ts';
import { simulate } from './support.ts';

/** The rules the owner settled on 2026-12-31 and 2027-01-02 (docs/OKEY.md). The okey of every table here: yellow 9. */
const okey: Okey = { color: 3, value: 9, runWrap: false };
const OKEY = T(3, 9);
const OKEY2 = T(3, 9, 1);
const meld = (...ids: number[]): TableMeld => (ids.length === 2 ? readPair(ids, okey) : readMeld(ids, okey)) as TableMeld;
const filler = (n: number, from: number): number[] => Array.from({ length: n }, (_, i) => from + i);

interface Setup { hand: number[]; config?: Partial<GameConfig>; melds?: [Seat, TableMeld][]; opened?: Seat[]; pairs?: Seat[]; phase?: 'draw' | 'act'; before?: number; hands?: number[][] }
/** Seat 0 to move; nobody else has anything that matters. */
function table({ hand, config, melds = [], opened = [], pairs = [], phase = 'act', before, hands }: Setup): GameState {
  const g = newGame(makeConfig('e101', config), seededRng(1), 0);
  const placed: OnTable[] = melds.map(([owner, m], i) => ({ id: i + 1, owner, meld: m }));
  Object.assign(g.hand, {
    okey, indicator: T(3, 8), hands: hands ? [hand, ...hands] : [hand, filler(14, 30), filler(14, 50), filler(14, 70)], pile: [T(0, 1), T(0, 2)],
    discards: [[], [], [], before === undefined ? [] : [before]], turn: 0, phase, melds: placed, nextMeldId: placed.length + 1,
    opened: [0, 1, 2, 3].map((s) => opened.includes(s as Seat) || pairs.includes(s as Seat)), openedByPairs: [0, 1, 2, 3].map((s) => pairs.includes(s as Seat)),
  });
  return g;
}
const reasons = (events: readonly PublicEvent[]): string[] => events.flatMap((e) => (e.e === 'penalty' ? [`${e.seat}:${e.reason}:${e.points}`] : []));
const act = (g: GameState, a: Parameters<typeof applyAction>[2], seat: Seat = 0): string[] => {
  const r = applyAction(g, seat, a);
  assert.ok(r.ok, JSON.stringify(r));
  return reasons(r.events);
};
const refused = (g: GameState, a: Parameters<typeof applyAction>[2]) => { const r = applyAction(g, 0, a); return r.ok ? null : r.error; };
const red = (from: number, to: number) => meld(...Array.from({ length: to - from + 1 }, (_, i) => T(0, from + i)));

test('who opened with pairs adds tiles to the series on the table', () => {
  const g = table({ hand: [T(0, 10), T(1, 4), T(2, 4)], pairs: [0], melds: [[1, red(11, 13)]] });
  assert.deepEqual(act(g, { t: 'add', tile: T(0, 10), meld: 1 }), []);
  assert.equal(refused(g, { t: 'open', groups: [[T(1, 4), T(2, 4), T(3, 4)]] }) !== null || (g.hand.extra[0] as number) > 0, true, 'but lays no series');
});

test('two tiles at one end in a turn, not three; the other end and the next turn have their own two', () => {
  const g = table({ hand: [T(0, 8), T(0, 9), T(0, 10), T(0, 4), T(1, 1), T(2, 2)], opened: [0], melds: [[1, red(5, 7)]] });
  act(g, { t: 'add', tile: T(0, 8), meld: 1 });
  act(g, { t: 'add', tile: T(0, 9), meld: 1 });
  assert.equal(refused(g, { t: 'add', tile: T(0, 10), meld: 1 }), 'two_per_end');
  assert.equal(g.hand.extra[0], 0, 'free');
  act(g, { t: 'add', tile: T(0, 4), meld: 1 });
  const free = JSON.parse(JSON.stringify(g)) as GameState;
  assert.deepEqual(act(free, { t: 'discard', tile: T(0, 10) }), [], 'it could not be added any more, so throwing it is free');
  act(g, { t: 'discard', tile: T(1, 1) });
  assert.equal(g.hand.ends, undefined);
});

test('throwing a tile that fits the table, or the okey, costs 101, opened or not; as the last tile neither does', () => {
  for (const opened of [[], [0]] as Seat[][]) {
    assert.deepEqual(act(table({ hand: [T(0, 10), T(1, 4)], opened, melds: [[1, red(11, 13)]] }), { t: 'discard', tile: T(0, 10) }), ['0:islek:101']);
    assert.deepEqual(act(table({ hand: [OKEY, T(1, 4)], opened, melds: [[1, red(11, 13)]] }), { t: 'discard', tile: OKEY }), ['0:okey_throw:101']);
    assert.deepEqual(act(table({ hand: [T(1, 5), T(1, 4)], opened, melds: [[1, red(11, 13)]] }), { t: 'discard', tile: T(1, 5) }), []);
  }
  for (const last of [T(0, 10), OKEY]) {
    const g = table({ hand: [last], opened: [0], melds: [[1, red(11, 13)]] });
    assert.deepEqual(act(g, { t: 'discard', tile: last }), []);
    assert.equal(g.hand.over?.finisher, 0);
  }
  const classic = newGame(makeConfig('classic'), seededRng(1), 0);
  classic.hand.hands[0]![0] = OKEY; classic.hand.okey = okey;
  assert.deepEqual(act(classic, { t: 'discard', tile: OKEY }), [], 'classic knows no such penalty');
});

test('an okey in a set of three makes room for either missing colour; it can be taken once all four are there', () => {
  const three = meld(T(0, 7), T(1, 7), OKEY);
  for (const color of [2, 3] as const) assert.ok(extendMeld(three, T(color, 7), okey), `colour ${color}`);
  assert.equal(extendMeld(three, T(0, 7, 1), okey), null, 'a colour that is there');
  assert.equal(swapOkey(three, T(2, 7), okey), null);
  const four = extendMeld(three, T(3, 7), okey) as TableMeld;
  assert.equal(four.tiles.length, 4);
  assert.equal(swapOkey(four, T(2, 7), okey)?.okey, OKEY);
  assert.equal(swapOkey(four, T(3, 7, 1), okey), null, 'yellow is there already');
  assert.equal(swapOkey(meld(T(0, 7), T(1, 7), OKEY, OKEY2), T(2, 7), okey), null, 'two okeys: nobody knows which');
});

test('the real tile takes the okey out of a run or a pair; a false okey is a real tile too', () => {
  const run = meld(T(0, 11), OKEY, T(0, 13));
  assert.deepEqual(swapOkey(run, T(0, 12), okey)?.next.tiles.map((t) => [t.id, t.wild]), [[T(0, 11), false], [T(0, 12), false], [T(0, 13), false]]);
  assert.equal(swapOkey(run, T(1, 12), okey), null);
  assert.equal(swapOkey(run, OKEY2, okey), null, 'an okey for an okey is no trade');
  assert.equal(swapOkey(meld(T(2, 5), OKEY), T(2, 5, 1), okey)?.okey, OKEY);
  assert.equal(swapOkey(meld(T(3, 8), OKEY, T(3, 10)), FALSE_OKEY_A, okey)?.okey, OKEY);
});

test('taking an okey: the owner pays 101, a partner and oneself do not; Geri Topla gives everything back', () => {
  const start = (owner: Seat, team: boolean) => table({ hand: [T(0, 12), T(1, 1)], config: { team }, opened: [0], melds: [[owner, meld(T(0, 11), OKEY, T(0, 13))]] });
  const g = start(1, false);
  assert.deepEqual(act(g, { t: 'add', tile: T(0, 12), meld: 1 }), ['1:okey_taken:101']);
  assert.deepEqual(g.hand.hands[0], [T(1, 1), OKEY]);
  assert.deepEqual(act(g, { t: 'takeBack' }), ['0:take_back:101']);
  assert.deepEqual(g.hand.extra, [101, 0, 0, 0], 'the owner has the points back');
  assert.deepEqual(g.hand.melds[0]?.meld.tiles.map((t) => t.id), [T(0, 11), OKEY, T(0, 13)]);
  assert.deepEqual(act(start(0, false), { t: 'add', tile: T(0, 12), meld: 1 }), []);
  assert.deepEqual(act(start(2, true), { t: 'add', tile: T(0, 12), meld: 1 }), [], 'partner');
  assert.deepEqual(act(start(2, false), { t: 'add', tile: T(0, 12), meld: 1 }), ['2:okey_taken:101'], 'no partners in a single game');
  const closed = table({ hand: [T(0, 12), T(1, 1)], melds: [[1, meld(T(0, 11), OKEY, T(0, 13))]] });
  assert.equal(refused(closed, { t: 'add', tile: T(0, 12), meld: 1 }), 'not_opened');
});

test('strict table: a wrong add and putting the ground tile back cost 101, a used discard its number times ten', () => {
  for (const strict of [false, true]) {
    const wrong = table({ hand: [T(1, 5), T(1, 1)], config: { strict }, opened: [0], melds: [[1, red(11, 13)]] });
    if (strict) assert.deepEqual(act(wrong, { t: 'add', tile: T(1, 5), meld: 1 }), ['0:wrong_add:101']);
    else assert.equal(refused(wrong, { t: 'add', tile: T(1, 5), meld: 1 }), 'cannot_add');
    assert.equal(wrong.hand.hands[0]?.length, 2);

    const back = table({ hand: [T(1, 5), T(1, 1)], config: { strict }, phase: 'draw', before: T(0, 7) });
    act(back, { t: 'draw', from: 'discard' });
    assert.deepEqual(act(back, { t: 'takeBack' }), strict ? ['0:ground_back:101'] : []);
    assert.equal(back.hand.phase, 'draw', 'and draws from the pile');

    const used = table({ hand: [T(1, 5), T(1, 1)], config: { strict }, opened: [0], phase: 'draw', before: T(0, 7), melds: [[1, red(8, 10)]] });
    act(used, { t: 'draw', from: 'discard' });
    act(used, { t: 'add', tile: T(0, 7), meld: 1 });
    assert.deepEqual(act(used, { t: 'discard', tile: T(1, 5) }), strict ? ['3:fed:70'] : []);
  }
});

const S = { a: [T(0, 11), T(0, 12), T(0, 13)], b: [T(0, 13, 1), T(1, 13), T(2, 13)], c: [T(0, 12, 1), T(1, 12), T(2, 12)] }; // 36 + 39 + 36 = 111
test('records only where the room asks for them: 150+ points or 7+ pairs give -101, and Geri Topla takes it back', () => {
  const big = [S.a, S.b, S.c, [T(1, 11), T(2, 11), T(3, 11)], [T(1, 2), T(2, 2), T(3, 2)]]; // 150
  for (const record of [false, true]) {
    const g = table({ hand: [...big.flat(), T(1, 1)], config: { record } });
    act(g, { t: 'open', groups: big });
    assert.equal(g.hand.extra[0], record ? -101 : 0);
    act(g, { t: 'takeBack' });
    assert.equal(g.hand.extra[0], 101);
  }
  const less = table({ hand: [S.a, S.b, S.c].flat().concat(T(1, 1)), config: { record: true } });
  act(less, { t: 'open', groups: [S.a, S.b, S.c] });
  assert.equal(less.hand.extra[0], 0, '111 is no record');
  const seven = [1, 2, 3, 4, 5, 6, 7].map((n) => [T(1, n), T(1, n, 1)]);
  const pairs = table({ hand: [...seven.flat(), T(0, 1)], config: { record: true } });
  act(pairs, { t: 'openPairs', pairs: seven });
  assert.equal(pairs.hand.extra[0], -101);
});

test('katlamalı in teams: only the rivals have to beat an opening, never the partner; alone everybody has to', () => {
  const open = (team: boolean) => { const g = table({ hand: [S.a, S.b, S.c].flat().concat(T(1, 1)), config: { fold: true, team } }); act(g, { t: 'open', groups: [S.a, S.b, S.c] }); return g; };
  const limits = (g: GameState) => ([0, 1, 2, 3] as Seat[]).map((s) => viewFor(g, s).limit.points);
  assert.deepEqual(limits(open(true)), [101, 112, 101, 112]);
  assert.deepEqual(limits(open(false)), [112, 112, 112, 112]);
  const undone = open(true);
  act(undone, { t: 'takeBack' });
  assert.deepEqual(limits(undone), [101, 101, 101, 101]);
  // a rival at 106 and the partner at 121: 107 is enough
  const g = open(true);
  g.hand.teamLimits = [{ points: 107, pairs: 5 }, { points: 122, pairs: 5 }];
  assert.equal(viewFor(g, 2).limit.points, 107);
});

/** Seat 0 throws its last tile; what everybody gets. */
const finish = (o: { team?: boolean; okeyThrow?: boolean; pairs?: boolean; hands: number[][]; opened?: Seat[]; pairOpeners?: Seat[]; extra?: number[] }) => {
  const last = o.okeyThrow ? OKEY : T(1, 1);
  const g = table({ hand: [last], config: { team: o.team, hands: 1 }, opened: [...(o.pairs ? [] : [0 as Seat]), ...(o.opened ?? [])], pairs: [...(o.pairs ? [0 as Seat] : []), ...(o.pairOpeners ?? [])], hands: o.hands });
  if (o.extra) g.hand.extra = o.extra;
  act(g, { t: 'discard', tile: last });
  return g;
};
const thirty = [T(1, 10), T(1, 13), T(2, 7)];
const twenty = [T(1, 12), T(2, 8)];
test('the points of a hand, everybody alone: x1, x2, x4; a pair opener pays twice what is left', () => {
  assert.deepEqual(finish({ hands: [thirty, thirty, twenty], opened: [1], pairOpeners: [2] }).scores, [-101, 30, 60, 202]);
  assert.deepEqual(finish({ okeyThrow: true, hands: [thirty, thirty, twenty], opened: [1], pairOpeners: [2] }).scores, [-202, 60, 120, 404]);
  assert.deepEqual(finish({ okeyThrow: true, pairs: true, hands: [thirty, thirty, twenty], opened: [1], pairOpeners: [2] }).scores, [-404, 120, 240, 808]);
  assert.deepEqual(finish({ hands: [[OKEY2, T(1, 10)], thirty, twenty], opened: [1, 2, 3] }).scores[1], 9 + 10 + 101, 'an okey left in the hand');
});

test('the points of a hand in teams: the partner of whoever finishes writes 0 and keeps the penalties of the hand', () => {
  const totals = (o: Omit<Parameters<typeof finish>[0], 'team'>) => teamTotals(finish({ ...o, team: true }));
  const none = [thirty, thirty, twenty];
  assert.deepEqual(totals({ hands: none }), [-101, 404]);
  assert.deepEqual(totals({ okeyThrow: true, hands: none }), [-202, 808]);
  assert.deepEqual(totals({ okeyThrow: true, pairs: true, hands: none }), [-404, 1616]);
  assert.deepEqual(totals({ hands: none, opened: [1] }), [-101, 232]);
  assert.deepEqual(totals({ okeyThrow: true, hands: none, opened: [1] }), [-202, 464]);
  assert.deepEqual(totals({ okeyThrow: true, pairs: true, hands: none, opened: [1, 3] }), [-404, 200]);
  assert.deepEqual(totals({ hands: none, extra: [0, 0, 101, 0] }), [0, 404], 'a penalty of the partner stays');
  const g = finish({ team: true, hands: none });
  assert.deepEqual(shownScores(viewFor(g, 0)), [-101, 404, -101, 404], 'both partners show what the team has');
});

test('elden (x2) only while nobody else has opened, a partner neither, and without adding a tile', () => {
  const play = (o: { opened?: Seat[]; team?: boolean; add?: boolean; undo?: boolean }) => {
    const own = [S.a, S.b, S.c];
    const g = table({ hand: [...own.flat(), T(0, 10), T(1, 1)], config: { team: o.team }, opened: o.opened, hands: [twenty, twenty, twenty] });
    const ten = [T(0, 10), ...S.a];
    if (o.undo) { act(g, { t: 'open', groups: own }); act(g, { t: 'add', tile: T(0, 10), meld: 1 }); act(g, { t: 'takeBack' }); }
    act(g, { t: 'open', groups: o.add ? own : [ten, S.b, S.c] });
    if (o.add) act(g, { t: 'add', tile: T(0, 10), meld: g.hand.melds[0]!.id });
    act(g, { t: 'discard', tile: T(1, 1) });
    return { elden: g.hand.over?.elden === true, deltas: g.hand.over?.deltas };
  };
  assert.deepEqual(play({}), { elden: true, deltas: [-202, 404, 404, 404] });
  assert.deepEqual(play({ opened: [1] }), { elden: false, deltas: [-101, 20, 202, 202] }, 'a rival had opened');
  assert.deepEqual(play({ add: true }), { elden: false, deltas: [-101, 202, 202, 202] }, 'a tile was added');
  assert.deepEqual(play({ team: true }), { elden: true, deltas: [-202, 404, 0, 404] });
  assert.deepEqual(play({ team: true, opened: [2] }), { elden: false, deltas: [-101, 202, 0, 202] }, 'the partner had opened');
  assert.deepEqual(play({ undo: true }), { elden: true, deltas: [-101, 404, 404, 404] }, 'what was taken back (101) no longer counts as added');
});

test('the move made for somebody who sleeps does not throw the okey or a tile that fits when there is another', () => {
  const g = table({ hand: [T(1, 5), T(0, 10), OKEY], melds: [[1, red(11, 13)]] });
  assert.deepEqual(safeMove(g, 0), { t: 'discard', tile: T(1, 5) });
});

test('computers play whole matches at every kind of table without a refused move', () => {
  let swaps = 0; let penalties = 0; let turns = 0;
  for (let seed = 1; seed <= 16; seed += 1) {
    const r = simulate(makeConfig('e101', { team: seed % 2 === 0, fold: seed % 3 === 0, strict: seed % 4 < 2, record: seed % 5 === 0, hands: 1 }), ['hard', 'medium', 'easy', 'hard'], seed);
    assert.deepEqual(r.illegal, [], `seed ${seed}`);
    assert.equal(r.game.status, 'gameOver');
    swaps += r.okeysTaken; penalties += r.thrown; turns += r.moves;
  }
  assert.ok(turns > 0 && penalties <= turns / 50, `they seldom throw what costs 101: ${penalties} in ${turns} moves, ${swaps} okeys taken`);
});
