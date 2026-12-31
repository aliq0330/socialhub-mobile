# Rewards for every server-judged game

> Since 2026-12-23 the coins depend on the length of the match, and there is a daily limit for mission rewards: `docs/GAME-CHIPS.md`, section Coins. The formula below is that of a short game.
> Since 2026-12-31 nothing is paid without a real person on the other side, and matches with friends pay coins five times a day: `docs/GAME-STATS.md`.

Added 2026-12-13 (migration `20261217000000_game_rewards.sql`, rollback `supabase/rollback/20261217000000_game_rewards.down.sql`).
Before this, XP, coins, levels and the daily streak were booked only for SocialHub Racing (`docs/RACING-GAME.md` §11). Now every
multiplayer game whose results the server writes through `_game_finish` pays the same currency: trivia, word chain, memory and the
subway race. Rule: `RULES.md` J.10 (the server books, a phone never sends an amount).

## How it works

* `_game_finish` writes one `game_results` row per player (rank, outcome, `metadata.left`) **after** the game was judged. The trigger
  `game_results_award` (after insert, per row, `game_id <> 'racing'`) books that player's reward into `reward_events` (`source = 'game'`).
  The unique index `(source, session_id, user_id)` makes it once. Racing keeps its own trigger (`game_sessions_racing_award`); the new one
  skips game `racing`, so nothing is paid twice.
* Amount, a pure function `_game_reward(place, players, won, first_today)`, mirrored in `src/features/rewards/engine/rewards.ts`
  (`gameReward`) and compared through `supabase/verification/game_rewards_table.json` by both the SQL script and the TypeScript test:

  ```
  xp    = 25 + 15 * (players - place) + (won ? 40 : 0) + (first rewarded game of the day ? 25 : 0)
  coins =  8 +  4 * (players - place) + (won ? 12 : 0)
  ```
  `players` = people still in the game at the end. A draw for first place is not a win.
* Nothing is paid when: the player left the game; fewer than 2 players stayed; the game lasted under 15 seconds.
* Daily cap: 20 rewarded games per day (midnight Europe/Istanbul), counted on its own (racing keeps its 20). Later games still count
  (games played, streak) but give 0 XP and 0 coins (`capped`).
* Same profile: XP, coins, level, streak and the paint shop are the racing ones (`reward_profiles`). New: counters `games`, `game_wins`,
  two achievements (`games_10`, `game_wins_5`, at the end of the list), `rewards_me()` fields `games`, `game_wins`, `games_today`,
  `game_daily_cap`. The streak counts any rewarded-game day or race day.
* `game_my_reward(sid)` returns the caller's own reward of one game (the results screen shows it); null when none was booked.
* A failure inside the award never undoes a finished game: the trigger catches errors and only raises a warning.

## What is verified (and what is not)

* `supabase/verification/local_game_rewards.py` (local throwaway Postgres 16, 59 checks): apply twice, grants/RLS, the shared table (408
  rows), amounts for trivia / memory (draw) / word chain (a player who left) / subway / alone / too short, once per game, racing not paid
  twice, the daily cap (22 games), the streak, coins spent in the paint shop, a failing award does not undo a game, rollback and
  re-apply. The games are made by the real room engine and closed by the real `_game_finish`; **the scores (and the start time) are set
  by hand** because a whole game depends on the game's own timers.
* TypeScript: the mirror, the `rewards_me` mapper, the service call and its parameter name (`gamesService.test.ts`).
* **Not done:** a live run with real, independent users on the real project (`BACKEND_CONNECTED` needs it, RULES J.10); no phone test;
  the results screen line and the profile counters were not seen on a device. Status: `LOCAL_SQL_VERIFIED` + unit-tested, not `BACKEND_CONNECTED`.
* The migration is applied to the real project by `deploy.yml` after the merge (or by hand, `CLAUDE.md`).

## Known limits

* Two accounts can play each other to farm: the cap (20 games a day, 15-second minimum) limits it, it does not prevent it.
* Coins earned in games can only be spent on racing paints today (the only shop items).
* Subway multiplayer rank comes from the server-replayed time; the solo time trials (subway, racing practice) are not rewarded (RULES J.9).

## Missions and achievements per game
Since 2026-12-22 every judged game has nine missions and ten achievements of its own, booked by the same server functions: `docs/GAME-STORE.md`.
