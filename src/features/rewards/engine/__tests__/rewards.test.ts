import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ACHIEVEMENTS,
  DAILY_GAME_CAP,
  DAILY_REWARD_CAP,
  LEVEL_CAP,
  REWARD_ITEMS,
  levelOf,
  levelProgress,
  levelXp,
  paintItem,
  paintUnlocked,
  gameReward,
  racingReward,
  unlockState,
  type RaceRewardStatus,
} from '../rewards.ts';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const MIGRATION = readFileSync(`${ROOT}supabase/migrations/20261215000000_racing_rewards.sql`, 'utf8');
/** Game rewards (trivia, word chain, memory, subway race); it replaces rewards_me(), so the achievements are read from here. */
const GAME_MIGRATION = readFileSync(`${ROOT}supabase/migrations/20261217000000_game_rewards.sql`, 'utf8');
const GAME_TABLE = JSON.parse(readFileSync(`${ROOT}supabase/verification/game_rewards_table.json`, 'utf8')) as {
  game: [number, number, boolean, boolean, number, number][];
};
const TABLE = JSON.parse(readFileSync(`${ROOT}supabase/verification/racing_rewards_table.json`, 'utf8')) as {
  race: [RaceRewardStatus, number | null, number, number, boolean, number, number][];
  level: [number, number][];
};

describe('rewards: the same numbers as the server', () => {
  it('race rewards match the shared table (also checked against the SQL)', () => {
    assert.ok(TABLE.race.length > 400);
    for (const [st, place, drivers, laps, first, xp, coins] of TABLE.race) {
      assert.deepEqual(racingReward(st, place, drivers, laps, first), { xp, coins }, JSON.stringify([st, place, drivers, laps, first]));
    }
  });

  it('game rewards match the shared table (also checked against the SQL)', () => {
    assert.ok(GAME_TABLE.game.length > 400);
    for (const [place, players, won, first, xp, coins] of GAME_TABLE.game) {
      assert.deepEqual(gameReward(place, players, won, first), { xp, coins }, JSON.stringify([place, players, won, first]));
    }
  });

  it('a game winner earns more than the last player; alone or out of range earns nothing; a first game of the day adds 25 XP', () => {
    const win = gameReward(1, 4, true, false);
    const last = gameReward(4, 4, false, false);
    assert.ok(win.xp > last.xp && win.coins > last.coins);
    assert.deepEqual(gameReward(1, 1, true, true), { xp: 0, coins: 0 });
    assert.deepEqual(gameReward(0, 4, false, false), { xp: 0, coins: 0 });
    assert.deepEqual(gameReward(5, 4, false, false), { xp: 0, coins: 0 });
    assert.equal(gameReward(2, 3, false, true).xp - gameReward(2, 3, false, false).xp, 25);
  });

  it('levels match the shared table', () => {
    for (const [xp, level] of TABLE.level) assert.equal(levelOf(xp), level, `xp ${xp}`);
  });

  it('level thresholds: 50 · L · (L − 1), capped at 99', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 10].map(levelXp), [0, 100, 300, 600, 1000, 4500]);
    for (let l = 1; l <= LEVEL_CAP; l += 1) {
      assert.equal(levelOf(levelXp(l)), l);
      if (l > 1) assert.equal(levelOf(levelXp(l) - 1), l - 1);
    }
    assert.equal(levelOf(10_000_000), LEVEL_CAP);
    assert.equal(levelOf(-5), 1);
    assert.equal(levelOf(Number.NaN), 1);
  });

  it('progress inside a level', () => {
    assert.equal(levelProgress(0), 0);
    assert.equal(levelProgress(200), 0.5); // level 2: 100 -> 300
    assert.equal(levelProgress(levelXp(LEVEL_CAP) + 5), 1);
  });

  it('a winner earns more than the last driver; one driver alone earns nothing', () => {
    const win = racingReward('finished', 1, 4, 3, false);
    const last = racingReward('finished', 4, 4, 3, false);
    assert.ok(win.xp > last.xp && win.coins > last.coins);
    assert.deepEqual(racingReward('finished', 1, 1, 3, true), { xp: 0, coins: 0 });
    assert.deepEqual(racingReward('left', null, 4, 3, true), { xp: 0, coins: 0 });
    assert.deepEqual(racingReward('finished', 9, 4, 3, false), { xp: 0, coins: 0 });
  });

  it('constants, achievements and items are the ones of the migration', () => {
    const cap = GAME_MIGRATION.match(/when 'daily_cap' then (\d+)/);
    assert.equal(Number(cap?.[1]), DAILY_REWARD_CAP);
    const gameCap = GAME_MIGRATION.match(/when 'game_daily_cap' then (\d+)/);
    assert.equal(Number(gameCap?.[1]), DAILY_GAME_CAP);
    const level = GAME_MIGRATION.match(/when 'level_cap' then (\d+)/);
    assert.equal(Number(level?.[1]), LEVEL_CAP);
    const ids = [...GAME_MIGRATION.matchAll(/jsonb_build_object\('id', '([a-z0-9_]+)', 'progress', least\([^)]*\), 'goal', (\d+)\)/g)].map((m) => [m[1], Number(m[2])]);
    assert.deepEqual(ids, ACHIEVEMENTS.map((a) => [a.id, a.goal]));
    const rows = [...MIGRATION.matchAll(/\('(racing_paint_[a-z_]+)', '(racing_paint)', (\d+), (\d+), (\d+), \d+\)/g)].map((m) => ({
      id: m[1],
      kind: m[2],
      ref: Number(m[3]),
      levelRequired: Number(m[4]),
      costCoins: Number(m[5]),
    }));
    assert.deepEqual(rows, REWARD_ITEMS);
  });

  it('the free paints stay free, one item per reward paint', () => {
    assert.equal(new Set(REWARD_ITEMS.map((i) => i.ref)).size, REWARD_ITEMS.length);
    for (let p = 0; p < 8; p += 1) assert.equal(paintItem(p), undefined);
    assert.equal(paintUnlocked(3, []), true);
    assert.equal(paintUnlocked(8, []), false);
    assert.equal(paintUnlocked(8, ['racing_paint_gold']), true);
    assert.equal(paintUnlocked(8, new Set(['racing_paint_gold'])), true);
  });

  it('shop states', () => {
    const gold = REWARD_ITEMS.find((i) => i.id === 'racing_paint_gold')!;
    assert.equal(unlockState(gold, 1, 9999, false), 'needs_level');
    assert.equal(unlockState(gold, 3, 10, false), 'needs_coins');
    assert.equal(unlockState(gold, 3, 150, false), 'available');
    assert.equal(unlockState(gold, 1, 0, true), 'owned');
  });
});
