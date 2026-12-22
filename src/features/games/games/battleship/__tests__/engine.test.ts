import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RefereeGame } from '../../../referee/types.ts';
import { makeMatch, playOut, seeded } from '../../../referee/__tests__/support.ts';
import { FLEET, FLEET_CELLS, SIZE, battleshipEngine, fleetOk, randomFleet, shipCells, specialCells, type State, type View } from '../engine/engine.ts';

const game = battleshipEngine as RefereeGame;
const P = ['a', 'b'];
/** Five ships in the first five rows, all from the left edge. */
const FLAT = FLEET.map((_, i) => ({ cell: i * SIZE, vertical: false }));

function started(settings = {}) {
  const m = makeMatch(game, P, settings, 3);
  assert.equal(m.act('a', { type: 'place', ships: FLAT }), null);
  assert.equal(m.act('b', { type: 'place', ships: FLAT }), null);
  const me = m.view<View>('a').turn!;
  return { m, me, foe: P.find((p) => p !== me)! };
}

describe('battleship rules', () => {
  it('accepts only fleets that lie on the sea without crossing', () => {
    assert.ok(fleetOk(FLAT));
    assert.equal(shipCells(0, { cell: 6, vertical: false }), null, 'over the right edge');
    assert.equal(shipCells(0, { cell: 6 * SIZE, vertical: true }), null, 'over the bottom edge');
    assert.ok(!fleetOk(FLAT.map((s, i) => (i === 1 ? { cell: 0, vertical: true } : s))));
    const rand = seeded(9);
    for (let i = 0; i < 200; i += 1) assert.ok(fleetOk(randomFleet(rand)));
  });

  it('never shows the other fleet before it is sunk, to nobody', () => {
    const { m, me, foe } = started();
    for (const viewer of [me, null]) assert.ok(m.view<View>(viewer).seas[foe]!.ships.every((s) => s === null));
    assert.ok(!JSON.stringify(m.last.state.views[me]).includes('fleets'));
    // Sink the two-cell ship (row 4).
    m.act(me, { type: 'fire', cells: [40] });
    m.act(me, { type: 'fire', cells: [41] });
    const sea = m.view<View>(me).seas[foe]!;
    assert.deepEqual(sea.sunk, [4]);
    assert.deepEqual(sea.ships.map((s) => s !== null), [false, false, false, false, true]);
  });

  it('a hit gives another shot, a miss passes the turn, a cell is shot once', () => {
    const { m, me, foe } = started();
    assert.equal(m.act(foe, { type: 'fire', cells: [0] }), 'not_your_turn');
    assert.equal(m.act(me, { type: 'fire', cells: [0] }), null);
    assert.equal(m.view<View>(me).turn, me);
    assert.equal(m.act(me, { type: 'fire', cells: [0] }), 'cell_taken');
    assert.equal(m.act(me, { type: 'fire', cells: [99] }), null);
    assert.equal(m.view<View>(me).turn, foe);
    assert.equal(m.act(foe, { type: 'fire', cells: [1, 2] }), 'invalid_action');
    assert.equal(m.act(foe, { type: 'fire', cells: [-1] }), 'invalid_action');
    const { m: m2, me: x, foe: y } = started({ again: 'off' });
    m2.act(x, { type: 'fire', cells: [0] });
    assert.equal(m2.view<View>(x).turn, y);
  });

  it('salvo: one shot per ship still afloat', () => {
    const { m, me, foe } = started({ mode: 'salvo' });
    assert.equal(m.act(me, { type: 'fire', cells: [0] }), 'invalid_action');
    assert.equal(m.act(me, { type: 'fire', cells: [40, 41, 90, 91, 92] }), null);
    assert.equal(m.view<View>(foe).salvo[foe], 4, 'the player who lost a ship has four shots');
  });

  it('arsenal: every weapon once; the radar count is private and keeps the turn', () => {
    const { m, me, foe } = started({ mode: 'arsenal' });
    assert.equal(m.act(me, { type: 'special', kind: 'radar', cell: 11 }), null);
    assert.equal(m.view<View>(me).radar[11], 9, 'three rows of ships around cell 11');
    assert.deepEqual(m.view<View>(foe).radar, {});
    assert.deepEqual(m.view<View>(null).radar, {});
    assert.equal(m.view<View>(me).turn, me);
    assert.equal(m.act(me, { type: 'special', kind: 'radar', cell: 50 }), 'no_weapon');
    assert.equal(m.act(me, { type: 'special', kind: 'bomb', cell: 11 }), null);
    assert.equal(m.view<View>(me).seas[foe]!.shots.length, 5);
    assert.deepEqual(specialCells('strike', 9), [8, 9]);
    assert.equal(specialCells('radar', 0).length, 4);
  });

  it('places a missing fleet by itself, and three sleepy turns lose', () => {
    const m = makeMatch(game, P, {}, 5);
    m.act('a', { type: 'place', ships: FLAT });
    assert.equal(m.act('a', { type: 'place', ships: FLAT }), 'already_answered');
    m.expire();
    assert.equal(m.last.phase, 'battle');
    assert.ok(fleetOk(m.engine<State>().fleets.b!));
    for (let i = 0; i < 6 && !m.done; i += 1) m.expire();
    assert.ok(m.done);
    assert.ok(m.view<View>(null).seas.a!.ships.every((s) => s !== null), 'everything is open at the end');
  });

  it('a player who leaves loses', () => {
    const { m, me, foe } = started();
    m.leave(foe);
    assert.ok(m.done);
    assert.equal(m.view<View>(me).winner, me);
    assert.ok(m.last.state.scores[me]! > m.last.state.scores[foe]!);
  });

  it('plays whole matches in every mode; the winner has the most points and the hard computer beats the easy one', () => {
    let hard = 0;
    const N = 60;
    for (let seed = 0; seed < N; seed += 1) {
      const m = makeMatch(game, P, { mode: ['classic', 'salvo', 'arsenal'][seed % 3]! }, seed);
      playOut(game, m, P, ['hard', 'easy']);
      const v = m.view<View>(null);
      const loser = P.find((p) => p !== v.winner)!;
      assert.equal(v.seas[loser]!.shots.filter((x) => x.hit).length, FLEET_CELLS);
      assert.ok(m.last.state.scores[v.winner!]! > m.last.state.scores[loser]!);
      if (v.winner === 'a') hard += 1;
    }
    assert.ok(hard > N * 0.75, `hard won ${hard}/${N}`);
  });
});
