import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapBag, type BagItem } from '../../../rewards/public.ts';
import { affordable, bagView, forMe, isFresh, playedGames } from '../bag.ts';
import { guestShelf } from '../shelf.ts';

const now = Date.parse('2027-01-10T12:00:00Z');
const raw = (id: string, game: string, slot: string, more: object = {}) => ({ id, game_id: game, slot, global_slot: null, rarity: 'rare', acquired_at: '2027-01-09T12:00:00Z', worn: false, on_profile: false, ...more });
const answer = {
  items: [
    raw('chess_board_royal', 'chess', 'board', { worn: true }), raw('global_frame_neon', 'global', 'frame', { global_slot: 'frame' }), raw('balloons_suit_x', 'balloons', 'suit'),
    raw('chess_title_master', 'chess', 'title', { global_slot: 'title', on_profile: true }), raw('chess_title_own', 'chess', 'title'), raw('chess_set_gold', 'chess', 'set'), raw('global_emote_x', 'global', 'emote'), { broken: true },
  ],
  totals: { chess: 20, balloons: 'x' },
};

describe('the bag', () => {
  const bag = mapBag(answer);
  it('reads the answer of the server and drops what it cannot read', () => {
    assert.equal(bag.items.length, 7);
    assert.deepEqual(bag.totals, { chess: 20, balloons: 0 });
    assert.deepEqual(mapBag(null), { items: [], totals: {} });
  });
  it('sorts things into games and the profile', () => {
    const v = bagView(bag, ['chess', 'balloons']);
    assert.deepEqual(v.games.map((g) => [g.gameId, g.owned, g.total, g.worn.length]), [['chess', 4, 20, 1], ['balloons', 1, 1, 0]]);
    assert.deepEqual([v.profile.frame.length, v.profile.title.length, v.profile.badge.length], [1, 1, 0]);
    assert.equal(v.items.length, 6);
  });
  it('leaves the things of a closed game out', () => assert.deepEqual(bagView(bag, ['chess']).games.map((g) => g.gameId), ['chess']));
  it('marks what is new until it is worn', () => {
    const i = (x: Partial<BagItem>) => ({ ...bag.items[2]!, ...x });
    assert.equal(isFresh(i({}), now), true);
    assert.equal(isFresh(i({ worn: true }), now), false);
    assert.equal(isFresh(i({ acquiredAt: '2027-01-01T00:00:00Z' }), now), false);
    assert.equal(isFresh(i({ acquiredAt: '' }), now), false);
  });
});

describe('goods for me', () => {
  it('takes my games, the most played first', () => assert.deepEqual(playedGames([{ gameId: 'chess', games: 2 }, { gameId: 'ludo', games: 9 }, { gameId: 'pool', games: 0 }, { gameId: 'gone', games: 50 }], ['chess', 'ludo', 'pool']), ['ludo', 'chess']));
  it('offers nothing I own', () => {
    const first = forMe(['chess', 'ludo'], new Set(), '2027-01-10');
    assert.equal(first.length, 4);
    const next = forMe(['chess', 'ludo'], new Set(first.map((i) => i.id)), '2027-01-10');
    assert.ok(next.every((i) => !first.some((f) => f.id === i.id)));
  });
  it('shows only what my coins and level reach', () => {
    const goods = guestShelf('chess');
    assert.deepEqual(affordable(goods, 1, 0), []);
    const two = affordable(goods, 1, 250, 99);
    assert.ok(two.length > 0 && two.every((i) => i.rules[0]!.price <= 250));
  });
});
