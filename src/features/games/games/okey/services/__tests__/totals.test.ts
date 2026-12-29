import assert from 'node:assert/strict';
import test from 'node:test';

import { totals } from '../totals.ts';
import type { OkeyStatRow } from '../totals.ts';

const row = (key: string, games: number, wins: number, hp: number, hw: number): OkeyStatRow => ({ combo_key: key, with_bots: false, games, wins, hands_played: hp, hands_won: hw, score_total: 0, last_played: null });

test('totals add up every table kind and give the win rate as wins / games', () => {
  const t = totals([row('classic:solo:nofold:nohelp', 4, 1, 12, 3), row('e101:team:fold:help', 6, 3, 18, 7)]);
  assert.deepEqual(t, { games: 10, wins: 4, handsPlayed: 30, handsWon: 10, winRate: 0.4 });
});

test('no games: win rate is 0, not NaN', () => {
  const t = totals([]);
  assert.equal(t.games, 0);
  assert.equal(t.winRate, 0);
});
