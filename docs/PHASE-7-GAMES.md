# Phase 7: games (first PR and continuation) and what is NOT done

Read with `docs/PHASE-7-AUDIT.md` (audit and decisions), `docs/GAME-ENGINE.md` (architecture, adding a game) and
`docs/PHASE-7-DEVICE-TEST.md` (iPhone readiness and the two-account device scenario).
**Current state: see "Continuation" below; the first table is the record of PR #33 and is kept as it was.**
**Phase 7 is not complete**: this PR delivers the engine, three real multiplayer games, rooms, invitations, quick match, results,
history and leaderboard. Teams, tournaments, more games, Virtual Venue and chat integration, push and device tests are open.

## Status labels at PR #33 (kept as a record; superseded by the continuation table)

| Feature | Label | Proof / limit |
| --- | --- | --- |
| Game catalogue / discovery (search, category, filters, home strip) | `BACKEND_CONNECTED` | Catalogue comes from `game_catalog()` (live counters: open rooms, playing now, plays in 7 days). Seen in a headless browser against the live project. |
| Rooms and lobby (create, join, join by code, ready, kick, settings, leave, host hand-over, expiry) | `REALTIME_CONNECTED` | Live run with real independent users: the lobby of the browser user updated by itself when the second user joined and pressed Ready (Realtime hint + snapshot). |
| Trivia (2–12) | `REALTIME_CONNECTED` | Live: 3 real users, 5 rounds, server scoring checked round by round, hidden answer, duplicate/late/second answers refused, results and ranks. Browser: question, answer, reveal, leave. |
| Word chain (2–8) | `REALTIME_CONNECTED` (Node only) | Live: 2 real users; turn, dictionary, wrong letter, used word, points per letter, timeout → out → winner with bonus. Not played in the browser UI. |
| Memory (1–4) | `REALTIME_CONNECTED` (Node only, solo) | Live: hidden board, flips, mismatch phase, board cleared, score = pairs + solo bonus. Multiplayer memory only in the local SQL tests. Not played in the browser UI. |
| Invitations (friends only) + `game_invite` notification | `BACKEND_CONNECTED` | Live: non-friend refused, friend invited, notification row with params, accept joins. **No push** (no sender exists). |
| Quick match | `BACKEND_CONNECTED` | Live: two real users matched into one ready room; leaving the queue cancels. Not tried with many simultaneous users. The arena games have a hall since 2026-12-31: `docs/GAME-HALLS.md`. |
| Results, history, leaderboard (week/month/all, global/friends) | `BACKEND_CONNECTED` | Live: results immutable for clients; leaderboard and history from verified results only. |
| Realtime room topic | `REALTIME_CONNECTED` | Live: members get hints; a stranger subscribing to a private room's topic got none (channel refused). |
| Teams, tournaments, dice, card, reflex, team challenge, achievements | `NOT_STARTED` | The home page says tournaments are not available yet. |
| Virtual Venue integration, sharing a room into a chat, community/event rooms | `NOT_STARTED` | |
| Anything on a phone | **not done** | No `DEVICE_TESTED` claim. |

## What the PR contains

- **Migrations** `20260901000000_games_phase7.sql` (10 tables, RLS on all, 59 functions; internal ones not executable by clients;
  realtime policy `game_topic_receive`; rate-limit rows) and `20260901000001_games_content.sql` (85 bilingual questions in 10
  categories, 631 Turkish and 345 English words, written for this project). Rollbacks in `supabase/rollback/`. Both are idempotent and
  were applied to the live project by hand (Management API) on 2026-12-10 so they could be tested; they are not in Supabase's
  migration history, and the Deploy workflow applies them again after the merge (harmless).
- **App** `src/features/games` rewritten (the mock module is gone): engine, service, hooks, components, three game views, seven screens;
  routes `/games`, `/games/[gameId]`, `/games/[gameId]/new`, `/games/[gameId]/match`, `/games/room/[roomId]`, `/games/leaderboard`,
  `/games/history`; notification type `game_invite` (tr/en) opens the room from the in-app notification list.
- **Texts** in `src/core/i18n/locales/{tr,en}/games.ts` (all screens in both languages).

## Verification (as run on 2026-12-10)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm test` | 660/660 (incl. 29 new game tests: engine, server parity, service) |
| `npm run i18n:check` | passed |
| Local SQL `supabase/verification/local_games.py` (throwaway Postgres 16) | 183/183: idempotent double apply, grants/RLS, validation, joins, visibility, blocks, capacity, codes, topic access, lobby, the three games, invitations, quick match, host hand-over, expiry, rate limits, leaderboard/history, rollback and re-apply |
| Live `supabase/verification/live_games.py` (3 throwaway users, real service class) | 95/95; afterwards users back to 8, 0 game rows left, email auto-confirm off |
| Live browser `supabase/verification/live_games_ui.py` (web export, headless Chromium as user A, user B through the service) | 10/10: home, detail, create, lobby code, B joins + ready appears live, start, question with countdown, answer, reveal, leave |
| `expo export` web / iOS / Android | see PROJECT_PROGRESS.md section 10i |

Found and fixed by these tests: a word starting with the wrong letter was accepted (inverted condition); the trivia score jump revealed
correctness during an open question; the right answer had a fixed position per question (now shuffled per session).

## Known limits

- One machine; no room with more than 3 real users; no phone; Realtime quota on the free plan not measured.
- Trivia goes on for the players who stay when someone leaves; the leaver is ranked last with a loss.
- Timers are lazy: a phase ends when someone next asks for the room (clients do this right after a deadline). With every client gone,
  nothing advances until someone opens the room; idle lobbies expire after 2 hours.
- Push notifications for invitations do not exist; only the in-app list.
- The word dictionary is small (631 / 345 words); a valid word that is not in it is refused (`unknown_word`).

## Continuation (branch `phase-7-games-integration`, 2026-12-10)

Adds the Virtual Venue game tables, sharing a game room into a chat, two-browser UI tests for Word Chain and Memory, a load and quota
run, the device-test plan and the J.1 production rules (`RULES.md`). Nothing was run on a phone.

### Acceptance criteria and labels (evidence-based, RULES.md J.1.12)

| Criterion | Label | Evidence | Missing |
| --- | --- | --- | --- |
| Trivia, real multiplayer | `REALTIME_CONNECTED` | `live_games.py` 95/95 (3 users), `live_games_ui.py` (browser) | iPhone |
| Word Chain, real multiplayer | `REALTIME_CONNECTED` | `live_games_ui2.py`: two users in two browsers — create, join by code, ready, turn control, unknown word, wrong letter, valid word + score, turn passes, timeout ends the game (1 life), winner, rematch, leave mid-game; `live_games_integration.py` simultaneous moves | iPhone |
| Memory, real multiplayer | `REALTIME_CONNECTED` | `live_games_ui2.py`: 12 hidden cards, other player's board disabled, mismatch, match, score text, a disconnected player's turn passes by the timer, reconnect shows the same board, results; `live_games_load.py` 3 rooms at once | iPhone |
| Room create / join with real users | `REALTIME_CONNECTED` | all live runs use independent throwaway users with their own tokens | iPhone |
| Reconnect and concurrency | `REALTIME_CONNECTED` | load run (22 s offline, one fetch to catch up), duplicate action id, simultaneous moves, out of turn, expired move, fake score, move after the end (`live_games.py`, `live_games_integration.py`) | iOS background/suspend behaviour |
| Virtual Venue game tables (criterion 15) | `BACKEND_CONNECTED` + browser UI | `local_games_integration.py`, `live_games_integration.py` (outsider refused, cap, link, blocks), `live_games_ui2.py` (create hint, server link, "Back to the venue" → `/world/…`, the other user sees the table) | the 3D walk to the table marker was not driven in the browser (opened by URL); iPhone |
| Share a room into chat (criterion 16) | `BACKEND_CONNECTED` + browser UI | card with icon, game, room, inviter, players/max, state and Join; full / started / ended / not allowed / expired / blocked states; join re-checks the room rules; a code in a message grants nothing (all in `live_games_integration.py`, UI in `live_games_ui2.py`) | iPhone; no push (in-app list only, by design) |
| RLS and server authority | kept | parity test, local SQL grants, `send_message` unchanged and cannot write `game_invite` | — |
| iPhone | `NOT_STARTED` (no `DEVICE_TESTED`) | `docs/PHASE-7-DEVICE-TEST.md` lists the 14 steps | the owner's run |
| Android | `NOT_STARTED` on a device | `expo export --platform android` bundles | a device run |
| Teams, tournaments, dice, card, reflex, achievements, game economy, virtual currency, rewards, push server, Phase 9 moderation, Phase 10 analytics | `NOT_STARTED` | out of scope (brief section 12) | future phases |

No feature is `PRODUCTION_READY` and none is `DEVICE_TESTED`. **Phase 7 is not COMPLETED**: completion item 3 (a real iPhone test) is open.

### Phase 7 completion checklist (brief section 13)

| # | Item | Met? |
| --- | --- | --- |
| 1 | Three games are real multiplayer | yes (live, independent users) |
| 2 | All three tested in the browser UI | yes (Trivia `live_games_ui.py`; Word Chain and Memory `live_games_ui2.py`) |
| 3 | Real iPhone test | **no** |
| 4 | Room create/join with real users | yes |
| 5 | Reconnect and concurrency tested | yes (browser/Node; not on iOS) |
| 6 | Venue integration | yes (backend + browser UI; not on a phone) |
| 7 | Chat sharing | yes (backend + browser UI; not on a phone) |
| 8 | RLS and server authority kept | yes |
| 9 | Critical tests pass | yes (see below) |
| 10 | Docs updated | yes |

### Migration `20261001000000_games_venue_chat.sql`

`game_rooms.venue_room_id` (nullable, `on delete set null`), message type `game_invite` with a check that it carries `room_id` and
`game_id`, limits `game_venue_tables` (6 open tables per venue room) and `game_chat_share` (20 per hour), and the functions
`game_create_venue_room`, `game_venue_rooms`, `game_join_venue_room`, `game_share_to_chat`, `game_chat_invite`, `game_join_from_chat`
(SECURITY DEFINER, empty `search_path`, `authenticated` only; helpers not executable by clients). `_game_room_json` now also returns
`venue_room_id` to joined members only. Rollback: `supabase/rollback/20261001000000_games_venue_chat.down.sql` (turns existing
invitation messages into text first). Applied to the live project by hand (Management API) on 2026-12-10 to test it; it is not yet
in Supabase's migration history (the Deploy workflow records it after the merge; the file is idempotent).

### Verification (as run on 2026-12-10)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm test` | see PROJECT_PROGRESS.md (all pass) |
| `npm run i18n:check` | passed |
| Local SQL `local_games_integration.py` (throwaway Postgres 16) | 104/104 incl. rollback + re-apply |
| Local SQL `local_games.py` with the new migration on top (backward compatibility) | 186/186 |
| Live `live_games_integration.py` (3 users) | 61/61 |
| Live `live_games.py` after the migration (backward compatibility) | 95/95 |
| Live browser `live_games_ui2.py` (2 users, 2 Chromium windows) | 43/43, no page errors |
| Live load `live_games_load.py` (8 users, 4 rooms at once) | 13/13 |
| `expo export` web / iOS / Android | see PROJECT_PROGRESS.md |

Found by these tests and fixed: a venue table created without a visibility failed (NOT NULL); deleting an invitation message broke the
new check (deleted messages are now exempt); the score board cut the "pairs · moves" line on a phone-width screen (own line now).

### Realtime capacity and quota (measured, then extrapolated)

Measured on the live project (`live_games_load.py`, bots play much faster than people):

| Per two-player game | Memory (easy, 6 pairs) | Word Chain (1 life) |
| --- | --- | --- |
| Server events / realtime messages written to the room topic | 20–26 / 21–27 (one per state change + start) | 14 / 15 |
| `game_state` calls per phone | 21–36 (≈70 % triggered by hints, the rest polling and deadline fetches) | 19 |
| `game_act` calls per phone | 2–16 | 6 |
| Idle lobby | 6 `game_state` calls per phone per minute (15 s poll while Realtime is connected + hints) | |

Supabase Free plan (docs, 2026-12-10: `realtime/quotas`, `platform/billing-on-supabase`): 200 concurrent Realtime connections,
100 messages/s, 100 channel joins/s, 100 channels per connection, 2 million Realtime messages (billing period), 500 MB database,
5 GB egress. Extrapolation, assuming each delivered copy counts as a message (Supabase does not say on these pages how broadcasts to
several subscribers are counted): a two-player game ≈ 50 deliveries, so ≈ 40 000 games per 2 M messages; a room with 8 players ≈ 8× the
deliveries per event. 100 messages/s is about 50 two-player rooms changing state every second at the same time — human play is much
slower. Each phone holds one socket for the whole app, so 200 connections = 200 people online in the app, not only in games.
Database: all game tables together were about 1 MB after the runs.

**Not measured:** real Realtime message accounting on the dashboard (no usage API was used), Supabase-side latency (sandbox latency
includes the agent proxy and is not quoted), more than 8 simultaneous users, iOS network handover.

### Known issues found in this continuation

- **Rate limiter was approximate under exact concurrency** (pre-existing `_check_rate`, shared with chat): it counted, then inserted,
  without a lock. In one live load run 45 simultaneous moves gave 42 accepted answers instead of 40; in the next run exactly 40. Sequential
  moves were always limited. **Fixed** (owner approved, 2026-12-11) by `20261101000000_rate_limit_lock.sql`: a transaction-scoped advisory
  lock per (user, action) around the count-then-insert. Local proof (`local_rate_limit.py`, 90 real parallel connections released at the
  same instant, 5 rounds): before the fix 81–88 of 90 got through (limit 40); after it exactly 40 every round, no other error (no
  deadlock). Live (2026-12-11, after the merge and Deploy): the lock is in the live function; `live_games_load.py` 13/13 (45 simultaneous moves: exactly 40 accepted) and `live_chat.py` 147/147.
- **A call that raises does not count towards its limit** (pre-existing): the rate counter is inserted in the same transaction and is
  rolled back with the error (e.g. a move in a finished room). Rule violations inside a running game are answered, not raised, so they
  are counted. A fix needs a counter that survives the rollback; not done here.
- The chat list preview check of a brand-new account first meets the required avatar creator (existing onboarding, by design).
- **A room link opened cold said "Room not found"** (found 2026-12-11 while walking to the venue table in a browser): the join screen ran before the
  account was known, so the world still used the demo backend. **Fixed**: the join screen waits (at most 5 s) until the auth state is
  resolved and the account record is filled (`world/engine/joinReadiness.ts`, 5 unit tests). Checked in the browser: opening
  `/world/join/<room>` cold now joins the room.

## Solo games (2026-12-12)
The server catalogue and the rooms above are for server-judged multiplayer games. Games that run on the phone alone (no room, no server score) live in
`src/features/games/solo/`. The first was the Subway Game, since 2026-12-23 Rüzgâr Kuryeleri (five worlds, three levels, changing obstacles):
`docs/SUBWAY-GAME.md`.

## Subway race (2026-12-12)
Fourth server game: up to 7 riders race the Subway course at the same time; times are verified by replaying input tapes in the Edge Function
`subway-verify`; day/week/year/all-time leaderboards for solo and race. Migration `20261212000000_subway_race.sql` (applied to the live project by
hand through the Management API, so not in Supabase's migration history), rollback, `local_subway.py` 95/95, `live_subway.py` 32/32.
Everything, including what is not verified: `docs/SUBWAY-GAME.md` §5.

