# Phase 8: Advanced progression, game-specific economy and reward ecosystem

> Coins by length of the match, five daily mission rewards a day, and the separate chips of 18 games (2026-12-23): `docs/GAME-CHIPS.md`.

Status: `CODE_COMPLETE` + `LOCAL_SQL_VERIFIED`. Not `BACKEND_CONNECTED` (no live run with real throwaway users), not `DEVICE_TESTED` (no phone).
Migration: `supabase/migrations/20261218000000_economy_phase8.sql` · rollback: `supabase/rollback/20261218000000_economy_phase8.down.sql` · SQL check: `supabase/verification/local_economy.py`.

## Two layers, strictly separated
- **Global** (`economy_scopes.id = 'global'`): global XP/level (`reward_profiles`), the coin wallet, the daily login streak, global achievements/missions/store items, global leaderboard and season.
- **Per game** (one `economy_scopes` row per `games.id`, created by a trigger on `games`): XP/level/career (`game_player_progress`), reward configuration (`game_reward_configs`, versioned), items, unlock rules, missions, achievements, leaderboard, season.
A game's XP, level and unlocks are never read for another game: every table carries `game_id`, every unlock rule is checked against the item's own `game_id`, and changing one game's config creates a new version for that game only. Adding a game needs data (a `games` row + config rows), not code.

## Server-only rewards
`_reward_book_session` is the single engine. It runs from the award triggers on `game_results` / racing results; clients cannot call it. It books XP and coins idempotently (`xp_transactions` unique on user + scope + source + event; `wallet_transactions` idempotency key), applies the config version, event multipliers (capped), daily caps (global 8000 XP / 1500 coins since 2026-12-31; per game daily reward count) and flags. The wallet row lock is the per-user mutex for concurrent purchases, gifts and claims.
Clients only read through SECURITY DEFINER functions (`rewards_me`, `game_career`, `economy_items`, `mission_list`, `achievement_list`, `wallet_history`, `leaderboard_get`, `season_info`, `gift_history`, `economy_public_profile`, `game_my_reward`) and write through `store_purchase`, `inventory_equip/unequip`, `mission_claim`, `daily_login_claim`, `gift_send`, `showcase_set`. All new tables have RLS on and no client grants. No `service_role` key is in the app.

## Items and usage scope
`game_items.usage_scope`: `game_only`, `socialhub_global`, `multi_context` (+ `contexts`: game, profile, venue, chat). Unlock rules: starter, level, wins, achievement, mission, event, coin, collection (several per item = several ways). Duplicate policy per item: `deny` or `coins` (refund). Racing: 5 cars (starters nomad_x, falcon_s; aurora_gt level 5 or 500 coins; vortex_r level 10 / 900 coins; pulse_e level 15), paints, wheels, liveries, neon, titles, badges, a garage collection. The racing lobby only offers owned cars (`usableVehicle`).

## Leaderboards and seasons
Boards: `xp`, `wins`, `coins` (coins = `earned_play` ledger entries only, so spending or gifts cannot move it). Since 2026-12-31 only quick matches move them: what matches with friends gave stands beside the sums (`room_xp`, `room_wins`, `room_coins`) and is left out (`GAME-STATS.md`). Periods: all, week, season. Seasons roll lazily; closing is idempotent, rewards are paid once, items stay.

## Rate limits
`inventory_equip`, purchases, gifts, claims are rate limited. A refused call rolls its own counter back, so the limit counts successful calls.

## What is verified (local Postgres 16)
`local_economy.py`: 280 checks (RLS/grants, SQL = client parity tables, isolation, versioning, caps, multipliers, 80-game scale and index use, idempotency, 8-thread concurrent booking/purchase, daily login, missions, achievements, gifts, showcase, seasons, rate limits, tamper attempts, backfill of legacy data, rollback and re-apply). Older local scripts still pass (game_rewards 59, racing_rewards 94, racing_boards 77, games_integration 104, racing_lobby 89, racing 82, games 183). TypeScript: `economy.test.ts` 23 tests (parity with the SQL tables).

## What is NOT done / NOT verified
- Not run on the live Supabase project with real users; migration is applied by `deploy.yml` after merge.
- No device run. No room larger than 3 real users.
- ~~3D rendering of wheels, liveries and neon~~: done 2026-12-22 (`docs/GAME-STORE.md`). The 3D venue showcase is not implemented.
- Avatar clothing/hair/accessory store categories exist but have no items yet; ~~trivia/memory/word themes are titles and badges only~~ (every game has a store since 2026-12-22, `docs/GAME-STORE.md`).
- The garage "equip" is stored on the server (profile/public profile); the lobby car choice is restricted to owned cars but is a separate preference.

## Frames and gifts with pictures (2026-12-22, migration `20270102000000_frames_and_gifts.sql`)
- The profile frame a person wears is drawn round their picture at every size, everywhere the shared `Avatar` stands for a person (since 2026-12-28; before only from 44 up), as a 3D picture:
  `FRAME_ART` in `src/core/frames` (item id -> `assets/art/frames/*.webp`). An id without a picture is not drawn, so a new frame needs the item, its coin rule, its store
  row, a translation **and** a picture.
- `people_frames(uuid[])` answers which of up to 200 people wear which frame: everybody's, unless its owner turned off "Everyone sees my frame" in the privacy settings
  (`user_privacy_settings.show_frame`, on by default; off: only people who may see the profile, `can_view_profile`) or one of the two blocked the other (`20270226000000_frame_sight.sql`). The phone asks once per person and run
  (`src/core/personCache.ts`, the same cache as the faces); my own changes at once. Ids that are no account (computer players) are never sent, because one of them would fail the
  question for everybody; a failed question is asked again up to three times (`personQueue.ts`).
- Every `<Avatar>` of a person passes `userId`; `src/shared/components/__tests__/avatarFrames.test.ts` fails otherwise. Where a ring round the face says something (a player's colour,
  chosen, talking) `snug` keeps the frame inside it. Not framed: groups, communities, and the profile pages, which show the 3D avatar instead of a picture.
- What somebody else puts on, or stops showing, appears on my phone at the next start of the app (answers are kept for the run).
- New in the store: spring and ice (450 coins), flame (600 coins, level 5). Neon 300, gold 800 and champion (25 wins) are unchanged.
- The mascot's frame, id `global_frame_limo`, drawn as Catpa the cat since 2026-12-27 (300 coins, no level; migration `20270103000000_frame_limo.sql`, owner's price of 2026-12-22).
- New gifts: cake (80) and rocket (500). Every gift has a picture (`giftArt.ts`); giving or opening one fills the screen for 2.4 seconds (`GiftBurst`), led by the `animation` key of
  the catalogue: `pop`, `float`, `sparkle`, `burst`, `rain`, `fly`.
- Verified by `supabase/verification/local_frames_gifts.py` (on a local Postgres 16, also in CI): buying, wearing, who sees a frame (friend, stranger, blocked, anonymous, the wearer's choice),
  the new gifts, rollback and re-apply. Not run with real users on the real project.

## Offers of the game stores (2026-12-22, `20270105000000_store_offers.sql`)
Each game store has one deal a day (25 % off) and its set in one purchase (20 % off). Both are priced and booked by the server (`store_offers`, `store_buy`, `store_buy_set`; ledger lines like every other purchase). Details: `docs/GAME-STORE.md`.

## The bag (2027-01-01, `20270330000000_bag.sql`)
`my_bag()` gives everything the caller owns over all games in one answer (read only, limit `economy_read`). Details: `docs/GAME-STORE.md`, "The bag".
