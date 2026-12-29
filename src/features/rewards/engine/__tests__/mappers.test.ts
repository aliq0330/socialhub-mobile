import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapChatGift, mapStoreOffers } from '../economyMappers.ts';
import { demoRewardsSummary, mapRewardsSummary, ownedItemIds, summaryProgress } from '../mappers.ts';
import { ACHIEVEMENTS, REWARD_ITEMS } from '../rewards.ts';

/** The shape rewards_me() returns (migrations 20261215000000_racing_rewards.sql and 20261217000000_game_rewards.sql). */
const RAW = {
  level: 2, xp: 185, level_xp: 100, next_level_xp: 300, coins: 35, races: 1, wins: 1, podiums: 1, streak_days: 1, best_streak: 1,
  daily_cap: 20, races_today: 1, games: 4, game_wins: 2, game_daily_cap: 20, games_today: 3,
  achievements: [
    { id: 'first_race', progress: 1, goal: 1 }, { id: 'first_win', progress: 1, goal: 1 }, { id: 'podiums_10', progress: 1, goal: 10 },
    { id: 'races_25', progress: 1, goal: 25 }, { id: 'wins_10', progress: 1, goal: 10 }, { id: 'streak_7', progress: 1, goal: 7 },
    { id: 'level_10', progress: 2, goal: 10 }, { id: 'games_10', progress: 4, goal: 10 }, { id: 'game_wins_5', progress: 2, goal: 5 },
    { id: 'from_a_newer_server', progress: 1, goal: 1 },
  ],
  items: [
    { id: 'racing_paint_neon_pink', kind: 'racing_paint', ref: 10, level_required: 1, cost_coins: 60, owned: true },
    { id: 'racing_paint_gold', kind: 'racing_paint', ref: 8, level_required: 3, cost_coins: 150, owned: false },
    { id: 'hat_unknown', kind: 'hat', ref: 1, level_required: 1, cost_coins: 1, owned: true },
  ],
  recent: [
    { source: 'unlock', xp: 0, coins: -60, detail: { item: 'racing_paint_neon_pink' }, created_at: '2026-12-15T10:00:00Z' },
    { source: 'racing', xp: 185, coins: 35, detail: { place: 1, drivers: 3, capped: false }, created_at: '2026-12-15T09:00:00Z' },
    { source: 'racing', xp: 10, coins: 0, detail: { place: null, drivers: 3 }, created_at: '2026-12-15T08:00:00Z' },
    { source: 'game', xp: 120, coins: 28, detail: { place: 1, drivers: 3, capped: false, game_id: 'trivia' }, created_at: '2026-12-16T09:00:00Z' },
    { source: 'gift', xp: 999, coins: 999 },
  ],
};

describe('rewards_me mapping', () => {
  it('maps the server summary', () => {
    const s = mapRewardsSummary(RAW);
    assert.equal(s.level, 2);
    assert.equal(s.xp, 185);
    assert.equal(s.nextLevelXp, 300);
    assert.equal(s.coins, 35);
    assert.equal(s.demo, false);
    assert.deepEqual(s.achievements.map((a) => a.id), ACHIEVEMENTS.map((a) => a.id), 'unknown achievements are dropped');
    assert.equal(s.achievements[0]!.icon, 'flag-outline');
    assert.deepEqual(s.items.map((i) => [i.id, i.owned]), [['racing_paint_neon_pink', true], ['racing_paint_gold', false]]);
    assert.deepEqual(s.recent.map((r) => [r.source, r.place, r.coins, r.itemId]), [
      ['unlock', null, -60, 'racing_paint_neon_pink'],
      ['racing', 1, 35, null],
      ['racing', null, 0, null],
      ['game', 1, 28, null],
    ]);
    assert.deepEqual([s.games, s.gameWins, s.gamesToday, s.gameDailyCap], [4, 2, 3, 20]);
    assert.deepEqual([...ownedItemIds(s)], ['racing_paint_neon_pink']);
    assert.equal(summaryProgress(s), (185 - 100) / 200);
  });

  it('is defensive with junk and the top level', () => {
    const s = mapRewardsSummary({ xp: -50, coins: 'many', level: 0, achievements: 'x', items: null, next_level_xp: null });
    assert.equal(s.xp, 0);
    assert.equal(s.coins, 0);
    assert.equal(s.level, 1);
    assert.equal(s.nextLevelXp, null);
    assert.equal(summaryProgress(s), 1);
    assert.deepEqual(s.achievements, []);
    assert.deepEqual(s.items, []);
    assert.deepEqual(ownedItemIds(null).size, 0);
    assert.equal(mapRewardsSummary(null).level, 1);
  });

  it('the demo is marked and owns nothing', () => {
    const d = demoRewardsSummary();
    assert.equal(d.demo, true);
    assert.equal(d.items.length, REWARD_ITEMS.length);
    assert.ok(d.items.every((i) => !i.owned));
    assert.ok(d.achievements.every((a) => a.progress <= a.goal));
    assert.ok(summaryProgress(d) > 0 && summaryProgress(d) < 1);
  });
});

describe('offers of a store', () => {
  it('reads the deal and the set', () => {
    const o = mapStoreOffers({ ends_at: '2027-01-06T00:00:00+00:00', deal: { item: 'chess_board_onyx', full: 520, price: 390 }, set: { items: ['a', 'b'], full: 1720, price: 1370, min_level: 6 } });
    assert.deepEqual(o, { endsAt: '2027-01-06T00:00:00+00:00', deal: { item: 'chess_board_onyx', full: 520, price: 390 }, set: { items: ['a', 'b'], full: 1720, price: 1370, minLevel: 6 } });
  });
  it('drops what makes no sense', () => {
    assert.deepEqual(mapStoreOffers(null), { endsAt: '', deal: null, set: null });
    assert.equal(mapStoreOffers({ deal: { item: 'x', full: 100, price: 100 } }).deal, null);
    assert.equal(mapStoreOffers({ set: { items: ['a'], full: 100, price: 80 } }).set, null);
  });
});

it('the gift of a chat: the note is only there for the two people, a strange answer opens nothing', () => {
  const g = mapChatGift({ gift_id: 'gift_crown', animation: 'burst', sender_id: 'a', recipient_id: 'b', sender: { id: 'a', username: 'ali', display_name: 'Ali', avatar_url: null }, note: 'n', accepted: true });
  assert.deepEqual([g.giftId, g.sender?.displayName, g.recipient, g.note, g.accepted], ['gift_crown', 'Ali', null, 'n', true]);
  assert.deepEqual([mapChatGift(null).giftId, mapChatGift({ accepted: 'yes' }).accepted, mapChatGift({}).note], ['', false, null]);
});
