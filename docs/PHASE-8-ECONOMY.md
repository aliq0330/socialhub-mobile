# Phase 8: Advanced progression, game-specific economy and reward ecosystem

Status: `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. Not `BACKEND_CONNECTED` (no live run with real throwaway users), not `DEVICE_TESTED` (no phone).
Migration: `supabase/migrations/20261218000000_economy_phase8.sql` · rollback: `supabase/rollback/20261218000000_economy_phase8.down.sql` · SQL check: `supabase/verification/local_economy.py`.

## Two layers, strictly separated
- **Global** (`economy_scopes.id = 'global'`): global XP/level (`reward_profiles`), the coin wallet, the daily login streak, global achievements/missions/store items, global leaderboard and season.
- **Per game** (one `economy_scopes` row per `games.id`, created by a trigger on `games`): XP/level/career (`game_player_progress`), reward configuration (`game_reward_configs`, versioned), items, unlock rules, missions, achievements, leaderboard, season.
A game's XP, level and unlocks are never read for another game: every table carries `game_id`, every unlock rule is checked against the item's own `game_id`, and changing one game's config creates a new version for that game only. Adding a game needs data (a `games` row + config rows), not code.

## Server-only rewards
`_reward_book_session` is the single engine. It runs from the award triggers on `game_results` / racing results; clients cannot call it. It books XP and coins idempotently (`xp_transactions` unique on user + scope + source + event; `wallet_transactions` idempotency key), applies the config version, event multipliers (capped), daily caps (global 8000 XP / 3000 coins; per game daily reward count) and flags. The wallet row lock is the per-user mutex for concurrent purchases, gifts and claims.
Clients only read through SECURITY DEFINER functions (`rewards_me`, `game_career`, `economy_items`, `mission_list`, `achievement_list`, `wallet_history`, `leaderboard_get`, `season_info`, `gift_history`, `economy_public_profile`, `game_my_reward`) and write through `store_purchase`, `inventory_equip/unequip`, `mission_claim`, `daily_login_claim`, `gift_send`, `showcase_set`. All new tables have RLS on and no client grants. No `service_role` key is in the app.

## Items and usage scope
`game_items.usage_scope`: `game_only`, `socialhub_global`, `multi_context` (+ `contexts`: game, profile, venue, chat). Unlock rules: starter, level, wins, achievement, mission, event, coin, collection (several per item = several ways). Duplicate policy per item: `deny` or `coins` (refund). Racing: 5 cars (starters nomad_x, falcon_s; aurora_gt level 5 or 500 coins; vortex_r level 10 / 900 coins; pulse_e level 15), paints, wheels, liveries, neon, titles, badges, a garage collection. The racing lobby only offers owned cars (`usableVehicle`).

## Leaderboards and seasons
Boards: `xp`, `wins`, `coins` (coins = `earned_play` ledger entries only, so spending or gifts cannot move it). Periods: all, week, season. Seasons roll lazily; closing is idempotent, rewards are paid once, items stay.

## Rate limits
`inventory_equip`, purchases, gifts, claims are rate limited. A refused call rolls its own counter back, so the limit counts successful calls.

## What is verified (local Postgres 16)
`local_economy.py`: 280 checks (RLS/grants, SQL = client parity tables, isolation, versioning, caps, multipliers, 80-game scale and index use, idempotency, 8-thread concurrent booking/purchase, daily login, missions, achievements, gifts, showcase, seasons, rate limits, tamper attempts, backfill of legacy data, rollback and re-apply). Older local scripts still pass (game_rewards 59, racing_rewards 94, racing_boards 77, games_integration 104, racing_lobby 89, racing 82, games 183). TypeScript: `economy.test.ts` 23 tests (parity with the SQL tables).

## What is NOT done / NOT verified
- Not run on the live Supabase project with real users; migration is applied by `deploy.yml` after merge.
- No device run. No room larger than 3 real users.
- 3D rendering of wheels, liveries, neon and the 3D venue showcase is not implemented (the items and data exist, the profile/showcase list them as text/cards).
- Avatar clothing/hair/accessory store categories exist but have no items yet; trivia/memory/word themes are titles and badges only.
- The garage "equip" is stored on the server (profile/public profile); the lobby car choice is restricted to owned cars but is a separate preference.
