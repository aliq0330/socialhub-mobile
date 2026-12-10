# Phase 7: games (first PR) and what is NOT done

Read with `docs/PHASE-7-AUDIT.md` (audit and decisions) and `docs/GAME-ENGINE.md` (architecture, adding a game).
**Phase 7 is not complete**: this PR delivers the engine, three real multiplayer games, rooms, invitations, quick match, results,
history and leaderboard. Teams, tournaments, more games, Virtual Venue and chat integration, push and device tests are open.

## Status labels (honest)

| Feature | Label | Proof / limit |
| --- | --- | --- |
| Game catalogue / discovery (search, category, filters, home strip) | `BACKEND_CONNECTED` | Catalogue comes from `game_catalog()` (live counters: open rooms, playing now, plays in 7 days). Seen in a headless browser against the live project. |
| Rooms and lobby (create, join, join by code, ready, kick, settings, leave, host hand-over, expiry) | `REALTIME_CONNECTED` | Live run with real independent users: the lobby of the browser user updated by itself when the second user joined and pressed Ready (Realtime hint + snapshot). |
| Trivia (2–12) | `REALTIME_CONNECTED` | Live: 3 real users, 5 rounds, server scoring checked round by round, hidden answer, duplicate/late/second answers refused, results and ranks. Browser: question, answer, reveal, leave. |
| Word chain (2–8) | `REALTIME_CONNECTED` (Node only) | Live: 2 real users; turn, dictionary, wrong letter, used word, points per letter, timeout → out → winner with bonus. Not played in the browser UI. |
| Memory (1–4) | `REALTIME_CONNECTED` (Node only, solo) | Live: hidden board, flips, mismatch phase, board cleared, score = pairs + solo bonus. Multiplayer memory only in the local SQL tests. Not played in the browser UI. |
| Invitations (friends only) + `game_invite` notification | `BACKEND_CONNECTED` | Live: non-friend refused, friend invited, notification row with params, accept joins. **No push** (no sender exists). |
| Quick match | `BACKEND_CONNECTED` | Live: two real users matched into one ready room; leaving the queue cancels. Not tried with many simultaneous users. |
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
