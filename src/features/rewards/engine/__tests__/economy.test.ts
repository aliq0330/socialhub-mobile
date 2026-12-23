import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  SEEDED_GAME_CONFIG, SEEDED_RACING_CONFIG, applyMultiplier, bestRule, readyMissions, calcReward, canBuy, isPlayEarning, itemStatus, levelOfXp, levelProgressOf, levelXpFor,
  rarityRank, racingCarItemId, sortItems, usableIn, usableVehicle, vehicleUnlocked, winRate, type ResultStatus,
} from '../economy.ts';
import {
  mapAchievements, mapClaim, mapDailyLogin, mapEconomyMe, mapGameCareer, mapGiftPage, mapItem, mapLeaderboard, mapMissions, mapPublicEconomy, mapPurchase,
  mapRewardFeedback, mapScopeItems, mapSeasonInfo, mapWalletPage,
} from '../economyMappers.ts';
import type { EconomyItem } from '../../types/economy.ts';

const dir = new URL('../../../../../supabase/verification/', import.meta.url);
const GAME = JSON.parse(readFileSync(new URL('game_rewards_table.json', dir), 'utf8')) as { game: [number, number, boolean, boolean, number, number][] };
const RACE = JSON.parse(readFileSync(new URL('racing_rewards_table.json', dir), 'utf8')) as { race: [string, number | null, number, number, boolean, number, number][]; level: [number, number][] };

describe('the same tables as the SQL (supabase/verification/*.json)', () => {
  it('config-driven calc = every legacy game row', () => {
    for (const [place, players, won, first, xp, coins] of GAME.game) {
      assert.deepEqual(calcReward(SEEDED_GAME_CONFIG, 'finished', place, players, won, 0, first), { xp, coins }, JSON.stringify([place, players, won, first]));
    }
  });
  it('config-driven calc = every legacy racing row', () => {
    for (const [st, place, drivers, laps, first, xp, coins] of RACE.race) {
      const won = st === 'finished' && place === 1;
      assert.deepEqual(calcReward(SEEDED_RACING_CONFIG, st as ResultStatus, place, drivers, won, laps, first), { xp, coins }, JSON.stringify([st, place, drivers, laps, first]));
    }
  });
  it('level curve = the level table for the default base', () => {
    for (const [xp, level] of RACE.level) assert.equal(levelOfXp(xp), level, `xp ${xp}`);
  });
});

describe('level curve with a config base and cap', () => {
  it('level L needs base * L * (L-1)', () => {
    assert.equal(levelXpFor(1), 0);
    assert.equal(levelXpFor(2), 100);
    assert.equal(levelXpFor(3, 100), 600);
    assert.equal(levelXpFor(500, 50, 20), 50 * 20 * 19);
  });
  it('a steeper curve needs twice the XP', () => {
    assert.equal(levelOfXp(300, 100), 2);
    assert.equal(levelOfXp(300, 50), 3);
  });
  it('the level inverts the XP for every level and base, and respects the cap', () => {
    for (const base of [10, 50, 100, 333, 1000]) {
      for (let l = 1; l <= 99; l++) {
        const x = levelXpFor(l, base);
        assert.equal(levelOfXp(x, base), l, `base ${base} level ${l}`);
        if (l < 99) assert.equal(levelOfXp(levelXpFor(l + 1, base) - 1, base), l);
      }
    }
    assert.equal(levelOfXp(100_000_000, 50, 20), 20);
  });
  it('progress is a share of the way to the next level, 1 at the cap', () => {
    assert.deepEqual(levelProgressOf(150), { level: 2, from: 100, to: 300, remaining: 150, ratio: 0.25 });
    assert.equal(levelProgressOf(10_000_000).ratio, 1);
    assert.equal(levelProgressOf(10_000_000).to, null);
    assert.equal(levelProgressOf(-5).level, 1);
  });
  it('multipliers round down like the server', () => {
    assert.equal(applyMultiplier(105, 200), 210);
    assert.equal(applyMultiplier(24, 150), 36);
    assert.equal(applyMultiplier(7, 150), 10);
  });
});

const item = (over: Partial<EconomyItem>): EconomyItem => ({
  id: 'x', gameId: 'racing', category: 'racing_paint', slot: 'paint', globalSlot: null, rarity: 'common', usageScope: 'game_only', contexts: ['game'], meta: {}, sort: 0,
  owned: false, source: null, equipped: false, rules: [], listed: false, featured: false, ...over,
});

describe('items', () => {
  const coin = { kind: 'coin' as const, level: null, wins: null, ref: null, price: 100, minLevel: 3, current: 0, goal: 100, met: false };
  it('canBuy explains why not', () => {
    const it1 = item({ rules: [coin], listed: true });
    assert.equal(canBuy(it1, 2, 500), 'level');
    assert.equal(canBuy(it1, 3, 99), 'coins');
    assert.equal(canBuy(it1, 3, 100), 'ok');
    assert.equal(canBuy({ ...it1, owned: true }, 9, 999), 'owned');
    assert.equal(canBuy(item({ rules: [] }), 9, 999), 'not_for_sale');
    assert.equal(canBuy(item({ rules: [coin], listed: false }), 9, 999), 'not_for_sale');
  });
  it('status: equipped > owned > available > locked', () => {
    assert.equal(itemStatus(item({ owned: true, equipped: true }), 1, 0), 'equipped');
    assert.equal(itemStatus(item({ owned: true }), 1, 0), 'owned');
    assert.equal(itemStatus(item({ rules: [coin], listed: true }), 3, 100), 'available');
    assert.equal(itemStatus(item({ rules: [coin], listed: true }), 1, 0), 'locked');
  });
  it('bestRule prefers earning over buying', () => {
    const lvl = { kind: 'level' as const, level: 5, wins: null, ref: null, price: 0, minLevel: 1, current: 2, goal: 5, met: false };
    assert.equal(bestRule(item({ rules: [coin, lvl] }))?.kind, 'level');
  });
  it('game-only items never leave their game; multi-context ones follow their contexts', () => {
    assert.equal(usableIn(item({ usageScope: 'game_only', contexts: ['game', 'profile'] }), 'profile'), false);
    assert.equal(usableIn(item({ usageScope: 'multi_context', contexts: ['game', 'profile'] }), 'profile'), true);
    assert.equal(usableIn(item({ usageScope: 'multi_context', contexts: ['game', 'profile'] }), 'venue'), false);
  });
  it('sorting is by sort then rarity then id', () => {
    const l = sortItems([item({ id: 'b', sort: 2 }), item({ id: 'a', sort: 2, rarity: 'rare' }), item({ id: 'c', sort: 1 })]);
    assert.deepEqual(l.map((i) => i.id), ['c', 'a', 'b']);
    assert.ok(rarityRank('legendary') > rarityRank('rare'));
  });
});

describe('racing garage', () => {
  it('starter cars are always usable, others need the item', () => {
    assert.equal(vehicleUnlocked('nomad_x', new Set()), true);
    assert.equal(vehicleUnlocked('falcon_s', []), true);
    assert.equal(vehicleUnlocked('aurora_gt', new Set()), false);
    assert.equal(vehicleUnlocked('aurora_gt', new Set([racingCarItemId('aurora_gt')])), true);
    assert.equal(vehicleUnlocked('unknown_car', new Set()), true);
  });
  it('a locked wanted car falls back to an owned one', () => {
    assert.equal(usableVehicle('aurora_gt', new Set()), 'nomad_x');
    assert.equal(usableVehicle('vortex_r', new Set(['racing_car_vortex_r'])), 'vortex_r');
  });
});

describe('wallet helpers', () => {
  it('only gameplay counts as earning (spending, gifts and admin changes do not)', () => {
    assert.equal(isPlayEarning('game_reward'), true);
    assert.equal(isPlayEarning('daily_login'), true);
    assert.equal(isPlayEarning('store_purchase'), false);
    assert.equal(isPlayEarning('gift'), false);
    assert.equal(isPlayEarning('admin_adjustment'), false);
  });
  it('win rate', () => {
    assert.equal(winRate(0, 0), 0);
    assert.equal(winRate(3, 1), 33);
    assert.equal(winRate(2, 1), 50);
  });
});

describe('mappers survive garbage and unknown fields', () => {
  it('economy_me', () => {
    const me = mapEconomyMe({
      wallet: { balance: 40, total_earned: 90, total_spent: 50 },
      global: { level: 3, xp: 350, level_xp: 300, next_level_xp: 600, streak_days: 2, best_streak: 5 },
      careers: [{ game_id: 'racing', xp: 150, games: 3, wins: 1, cfg: { level: 2, level_xp: 100, next_level_xp: 300 } }, { nope: 1 }],
      games: ['racing', 7], worn: { title: 'a', bad: 3 }, login_claimable: true, missions_ready: 2, gifts_unseen: 1, showcase: ['x', 2],
    });
    assert.equal(me.wallet.balance, 40);
    assert.equal(me.careers.length, 1);
    assert.deepEqual(me.careers[0], { gameId: 'racing', level: 2, xp: 150, levelXp: 100, nextLevelXp: 300, games: 3, wins: 1 });
    assert.deepEqual(me.games, ['racing']);
    assert.deepEqual(me.worn, { title: 'a' });
    assert.deepEqual(me.showcase, ['x']);
    assert.equal(mapEconomyMe(null).wallet.balance, 0);
    assert.equal(mapEconomyMe('x').global.level, 1);
  });
  it('game_career', () => {
    const c = mapGameCareer({
      game_id: 'trivia', rewarded: true, progress: { xp: 135, level: 2, level_xp: 100, next_level_xp: 300, games: 1, wins: 1, losses: 0, podiums: 1, win_rate: 100, best_score: null, win_streak: 1, best_win_streak: 1 },
      today: { games: 1, xp: 105, coins: 24, cap: 20, xp_cap: null, coin_cap: null }, week: { xp: 135, wins: 1, games: 1 }, rank: 1, config_version: 1, items: { owned: 2, total: 6 },
      recent: [{ xp: 105, coins: 24, detail: { place: 1, drivers: 2, won: true, capped: false }, created_at: '2026-12-13T10:00:00Z' }],
    });
    assert.equal(c.progress.level, 2);
    assert.equal(c.progress.bestScore, null);
    assert.equal(c.today.xpCap, null);
    assert.equal(c.recent[0].won, true);
    assert.equal(mapGameCareer({}).progress.level, 1);
  });
  it('items and rules; unknown kinds and rarities are dropped or defaulted', () => {
    const i = mapItem({ id: 'racing_paint_gold', game_id: 'racing', category: 'racing_paint', slot: 'paint', rarity: 'mythic', usage_scope: 'weird', contexts: ['game', 'moon'], owned: true,
      rules: [{ kind: 'coin', price: 150, min_level: 3, current: 0, goal: 150, met: false }, { kind: 'alien' }], listed: true });
    assert.ok(i);
    assert.equal(i.rarity, 'common');
    assert.equal(i.usageScope, 'game_only');
    assert.deepEqual(i.contexts, ['game']);
    assert.equal(i.rules.length, 1);
    assert.equal(mapItem({}), null);
    assert.equal(mapScopeItems({ scope: 'racing', level: 0, items: [{ id: 'a' }, 5] }).items.length, 1);
  });
  it('missions, achievements, login', () => {
    assert.equal(mapMissions({ missions: [{ id: 'daily_login', period: 'weird', target: 0, progress: 1, completed: true }, {}] }).missions.length, 1);
    assert.equal(mapMissions({ missions: [{ id: 'm', period: 'weekly', target: 3 }] }).missions[0].period, 'weekly');
    assert.equal(mapAchievements({ achievements: [{ id: 'a', goal: 5, progress: 9, rarity: 'epic' }] })[0].rarity, 'epic');
    const d = mapDailyLogin({ today: '2026-12-13', claimable: true, streak: 2, cycle: [{ day_index: 1, coins: 5, xp: 10 }], calendar: [] });
    assert.equal(d.claimable, true);
    assert.equal(d.cycle[0].coins, 5);
    assert.equal(mapClaim({ xp: 10, coins: 5, items: ['a', 1] }).items.length, 1);
    assert.equal(mapPurchase({ item: 'x', price: 60, coins: 240, replayed: true }).replayed, true);
  });
  it('wallet, leaderboard, season, gifts, public profile', () => {
    const w = mapWalletPage({ balance: 10, total_earned: 80, total_spent: 70, entries: [{ id: 5, amount: -60, balance_after: 10, type: 'store_purchase', created_at: 'x' }, { id: 6, type: 'bogus' }], next_before: 5 });
    assert.equal(w.entries.length, 1);
    assert.equal(w.nextBefore, 5);
    const b = mapLeaderboard({ scope: 'racing', board: 'xp', period: 'all', entries: [{ rank: 1, user: { id: 'u', username: 'a' }, value: 9, level: 3 }, { rank: 2, user: null }], me: { rank: 4, value: 2 } });
    assert.equal(b.entries.length, 1);
    assert.deepEqual(b.me, { rank: 4, value: 2 });
    assert.equal(mapLeaderboard({ me: null }).me, null);
    assert.equal(mapSeasonInfo({ season: null }).season, null);
    assert.equal(mapSeasonInfo({ season: { id: 's', status: 'ended' }, rewards: [{ rank_from: 1, rank_to: 1, coins: 5, xp: 1 }] }).season?.status, 'ended');
    const g = mapGiftPage({ gifts: [{ id: 'g', gift_id: 'gift_rose', price: 10, direction: 'sent', created_at: 'x', other: { id: 'u', username: 'b' } }], unseen: 2 });
    assert.equal(g.gifts[0].direction, 'sent');
    assert.equal(g.unseen, 2);
    assert.equal(mapPublicEconomy(null), null);
    assert.equal(mapPublicEconomy({ level: 4, careers: [{ game_id: 'racing', level: 2, xp: 1, games: 1, wins: 0 }], achievements: 3 })?.careers.length, 1);
  });
  it('the reward feedback keeps the level change and the new items', () => {
    const f = mapRewardFeedback({ xp: 105, coins: 24, detail: { game_id: 'trivia', game_xp: 105, global_xp: 105, level_before: 1, level_after: 2, global_level_before: 1, global_level_after: 1, items: ['trivia_title_scholar'], achievements: ['trivia_first_win'], capped: false, xp_x100: 200 } });
    assert.ok(f);
    assert.equal(f.levelAfter, 2);
    assert.deepEqual(f.items, ['trivia_title_scholar']);
    assert.equal(f.multiplierPercent, 200);
    assert.equal(mapRewardFeedback(null), null);
    assert.equal(mapRewardFeedback({ xp: 1, coins: 1, detail: {} }), null);
  });
});

describe('daily missions', () => {
  const m = (id: string, period: string, completed: boolean, claimed = false) => ({ id, period, completed, claimed, target: 1, progress: 1 });
  it('only as many daily rewards are offered as today still has; weekly and one-time ones are not counted', () => {
    const missions = [m('a', 'daily', true), m('b', 'daily', true), m('c', 'daily', false), m('w', 'weekly', true), m('o', 'once', true), m('d', 'daily', true, true)];
    const ready = (claimed: number) => readyMissions(mapMissions({ missions, daily: { claimed, cap: 5 } })).map((x) => x.id);
    assert.deepEqual(ready(0), ['a', 'b', 'w', 'o']);
    assert.deepEqual(ready(4), ['a', 'w', 'o']);
    assert.deepEqual(ready(5), ['w', 'o']);
  });
  it('a server without the limit offers everything', () => {
    const board = mapMissions({ missions: [m('a', 'daily', true), m('b', 'daily', true)] });
    assert.equal(board.daily, null);
    assert.equal(readyMissions(board).length, 2);
  });
});
