import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SHELVES } from '../../engine/shelves.ts';
import { GAME_LINES, firstKind, mapGameStats, mapGameStatsOf, playTime, shownNumbers, winShare } from '../engine.ts';

const of = (numbers: Record<string, { n?: number; sum?: number; max?: number }>, more = {}) => mapGameStatsOf({ quick: { games: 4, wins: 1, numbers, ...more } }).quick;

describe('game statistics', () => {
  it('reads the answer of the server, and survives a strange one', () => {
    const s = mapGameStats({ hidden: false, achievements: 3, quick: { games: 4, wins: 3, losses: 1, best_streak: 2, form: ['win', 'x', 'loss'], by_game: [{ game_id: 'chess', games: 4, wins: 3 }, { games: 1 }] } });
    assert.deepEqual([s.quick.games, s.quick.bestStreak, s.quick.form, s.quick.byGame.length, s.room.games], [4, 2, ['win', 'loss'], 1, 0]);
    assert.equal(mapGameStats(null).quick.games, 0);
    assert.equal(mapGameStatsOf('x').level, 1);
    assert.equal(mapGameStats({ hidden: true, user: null }).hidden, true);
  });

  it('KD is hits by times hit, and has an end when nobody ever hit them', () => {
    const kd = (hits: number, outs: number) => shownNumbers('dodgeball', of({ hits: { sum: hits }, outs: { sum: outs } }))[0];
    assert.deepEqual(kd(9, 6), { line: 'kd', value: 1.5, as: 'ratio' });
    assert.equal(kd(5, 0)?.value, 5);
    assert.equal(kd(0, 0)?.value, 0);
  });

  it('a number nobody counted is left out instead of a nought', () => {
    assert.deepEqual(shownNumbers('dodgeball', of({ dodges: { sum: 7 } })), [{ line: 'dodges', value: 7, as: 'number' }]);
    assert.deepEqual(shownNumbers('chess', of({})), []);
    assert.deepEqual(shownNumbers('dodgeball', { ...of({ dodges: { sum: 7 } }), games: 0 }), []);
  });

  it('shares and bests', () => {
    assert.deepEqual(shownNumbers('hoops', of({ made: { sum: 30 }, thrown: { sum: 40 }, row: { sum: 12, max: 6 } }, { best_score: 88 })).map((n) => [n.line, n.value]), [['accuracy', 0.75], ['made', 30], ['inRow', 6], ['bestScore', 88]]);
    assert.equal(winShare({ games: 0, wins: 0 }), null);
    assert.equal(winShare({ games: 4, wins: 1 }), 0.25);
  });

  it('opens on quick matches, unless there are only others', () => {
    assert.equal(firstKind({ quick: { games: 1 }, room: { games: 9 } }), 'quick');
    assert.equal(firstKind({ quick: { games: 0 }, room: { games: 9 } }), 'room');
    assert.equal(firstKind({ quick: { games: 0 }, room: { games: 0 } }), 'quick');
  });

  it('hours and minutes', () => {
    assert.deepEqual([playTime(0), playTime(5), playTime(3725)], [{ hours: 0, minutes: 0 }, { hours: 0, minutes: 1 }, { hours: 1, minutes: 2 }]);
  });

  it('names only games that exist', () => {
    const all = Object.values(SHELVES).flat() as string[];
    for (const id of Object.keys(GAME_LINES)) assert.ok(all.includes(id), id);
  });
});
