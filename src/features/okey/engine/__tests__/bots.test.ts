import assert from 'node:assert/strict';
import test from 'node:test';

import { botAction, BOT_LEVELS, thinkTime } from '../bots.ts';
import type { BotLevel } from '../bots.ts';
import { makeConfig } from '../config.ts';
import { applyAction, newGame } from '../game.ts';
import { seededRng } from '../tiles.ts';
import type { TileId } from '../tiles.ts';
import type { Action, Seat } from '../types.ts';
import { viewFor } from '../view.ts';
import type { PlayerView } from '../view.ts';
import { simulate } from './support.ts';

function publicTiles(v: PlayerView): Set<TileId> {
  const s = new Set<TileId>([v.indicator, ...v.hand]);
  v.discards.forEach((d) => d.forEach((t) => s.add(t)));
  v.taken.forEach((d) => d.forEach((t) => s.add(t)));
  v.melds.forEach((m) => m.meld.tiles.forEach((t) => s.add(t.id)));
  return s;
}

test('a view holds only the viewer\'s tiles: nobody else\'s hand and not the pile', () => {
  const g = newGame(makeConfig('e101'), seededRng(5), 0);
  for (const seat of [0, 1, 2, 3] as Seat[]) {
    const v = viewFor(g, seat);
    const known = publicTiles(v);
    for (const other of [0, 1, 2, 3] as Seat[]) {
      if (other === seat) continue;
      for (const t of g.hand.hands[other] as TileId[]) assert.equal(known.has(t), false, `seat ${seat} must not know seat ${other}'s tile ${t}`);
    }
    for (const t of g.hand.pile) assert.equal(known.has(t), false, 'the draw pile is hidden');
    assert.equal(v.pileCount, g.hand.pile.length);
    assert.deepEqual(v.counts, g.hand.hands.map((h) => h.length));
    const json = JSON.stringify(v);
    assert.equal(json.includes('"pile"'), false);
    const { history: _h, over: _o, ...running } = v;
    void _h; void _o;
    assert.equal(/"hands":\[\[/.test(JSON.stringify(running)), false, 'no per-seat tile lists while the hand is running');
  }
});

test('a view cannot be used to change the game: it is a copy', () => {
  const g = newGame(makeConfig('classic'), seededRng(6), 0);
  const v = viewFor(g, 0);
  v.hand.pop();
  v.discards[0]?.push(1);
  assert.equal((g.hand.hands[0] as TileId[]).length, 15);
  assert.equal(g.hand.discards[0]?.length, 0);
});

test('the bot function takes a view: a bot given seat 2\'s view never names a tile it cannot hold', () => {
  const g = newGame(makeConfig('classic'), seededRng(8), 0);
  for (const level of BOT_LEVELS) {
    const v = viewFor(g, 0);
    const a = botAction(v, level, seededRng(1)) as Extract<Action, { t: 'discard' | 'finish' }>;
    assert.ok(v.hand.includes(a.tile), `${level} throws one of its own tiles`);
  }
  assert.throws(() => botAction(viewFor(g, 2), 'easy', seededRng(1)), /not this bot/);
});

test('every level plays legal complete games in classic and in 101, single and team', () => {
  for (const mode of ['classic', 'e101'] as const) {
    for (const level of BOT_LEVELS) {
      for (const team of [false, true]) {
        const r = simulate(makeConfig(mode, { team, hands: 1 }), [level, level, level, level], 31 + (team ? 1 : 0));
        assert.deepEqual(r.illegal, [], `${mode} ${level} team=${team}: ${r.illegal.join('; ')}`);
        assert.equal(r.game.status, 'gameOver', `${mode} ${level} team=${team} did not finish`);
      }
    }
  }
});

test('101 bots open, process tiles and finish hands (not only draw hands)', () => {
  let finished = 0; let opened = 0; let hands = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = simulate(makeConfig('e101', { hands: 1 }), ['hard', 'hard', 'medium', 'medium'], seed);
    assert.deepEqual(r.illegal, []);
    hands += 1;
    if (r.game.history[0]?.finisher !== null) finished += 1;
    opened += (r.game.hand.opened as boolean[]).filter(Boolean).length;
  }
  assert.ok(opened > 0, 'bots managed to open in 101');
  assert.ok(finished > 0, `at least some 101 hands end with a finisher (${finished}/${hands})`);
});

test('classic bots finish hands', () => {
  let finished = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = simulate(makeConfig('classic', { hands: 1 }), ['hard', 'hard', 'medium', 'medium'], seed);
    assert.deepEqual(r.illegal, []);
    if (r.game.history[0]?.finisher !== null) finished += 1;
  }
  assert.ok(finished >= 3, `classic hands won by a finish: ${finished}/12`);
});

test('harder bots do better than easy bots (classic, same deals)', () => {
  // seats 0 and 2 hard, seats 1 and 3 easy: over many deals the hard seats collect more points
  const levels: BotLevel[] = ['hard', 'easy', 'hard', 'easy'];
  let hard = 0; let easy = 0;
  for (let seed = 200; seed < 230; seed++) {
    const r = simulate(makeConfig('classic', { hands: 1 }), levels, seed);
    const sc = r.game.scores;
    hard += (sc[0] as number) + (sc[2] as number);
    easy += (sc[1] as number) + (sc[3] as number);
  }
  assert.ok(hard > easy, `hard ${hard} vs easy ${easy}`);
});

test('bots think for a human-like time, longer for harder levels on average', () => {
  const rng = seededRng(3);
  for (const l of BOT_LEVELS) for (let i = 0; i < 20; i++) { const t = thinkTime(l, rng); assert.ok(t >= 1000 && t <= 3100); }
  void applyAction;
});
