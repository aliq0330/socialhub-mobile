# Phase 7.0: repository audit (games, multiplayer engine, social activities)

Date: 2026-12-10. Written before any Phase 7 code, then kept as the record of the decisions. Status words follow RULES.md
(UI_ONLY, MOCK, BACKEND_CONNECTED, REALTIME_CONNECTED, DEVICE_TESTED, PRODUCTION_READY). Nothing below was run on a phone.

## 1. What already existed (verified in the repository and the live database)

| Area | What is there | Status before Phase 7 |
| --- | --- | --- |
| Games module (`src/features/games`) | One screen with hard-coded games from `gamesService.ts`, a `GameCard`, a home-page strip. No rooms, no rules, no server | **MOCK** (removed in this phase) |
| Auth / profiles | Supabase Auth, `profiles` (username, display name, avatar URL), `useCurrentUserId()` | BACKEND_CONNECTED |
| Friends / blocks | `friendships`, `user_blocks`, SQL helpers `are_friends(a, b)` and `is_blocked_between(a, b)`; app hook `useFriendsList()` | BACKEND_CONNECTED |
| Presence | `user_presence` (Phase 3) and Realtime Presence in rooms (Phase 4) | REALTIME_CONNECTED (Node harness) |
| Virtual Venue Engine | Pure venue engine + real rooms (`virtual_rooms`, `room_participants`, …) with Broadcast movement (Phase 4) | REALTIME_CONNECTED (Node harness, 3 users) |
| Realtime | Private Broadcast topics written only by the database through `public._emit(topic, event, payload)`; read access through RLS policies on `realtime.messages` (Phase 5 chat) | REALTIME_CONNECTED |
| Rate limits | `chat_limits` (action, max, window) + `rate_events` + `_check_rate(action)` (Phase 5) | BACKEND_CONNECTED |
| Notifications | `notification_events` outbox (user, type, params, `dedupe_key`), text built on the device from type + params (`notifications/messages.ts`); in-app list in the chat module; **no push sender** | outbox BACKEND_CONNECTED, push missing |
| Chat / communities / events | Phase 5 chat and communities, Phase 6 events (`world_events` extended) | BACKEND_CONNECTED |
| Voice / video | Interface only (Phase 6: `unavailable` provider) | not available |
| Edge Functions, scheduler | none (no `supabase/functions/`, no `pg_cron`) | missing |
| UI system | `src/shared/components` (Screen, Card, Button, Chip, Badge, Notice, ListItem, Avatar, ProgressBar, TextField, …), `useStyles`, i18n with getters | in use |

## 2. Answers to the ten questions of the brief

1. **Is there a game engine?** No. Only the mock list. A new engine was needed.
2. **Is there a game room system?** Not for games. Phase 4 `virtual_rooms` are spatial chat rooms with movement leases; their lifecycle
   (host lease, sweeping, map) does not fit turn/round games. Decision: **separate `game_rooms`**, reusing the same patterns (SECURITY
   DEFINER functions, row locks, host hand-over, private Realtime topics). A later step can place a game room inside a venue (see §4).
3. **Realtime infrastructure for games?** The Phase 5 pattern: the database emits a private Broadcast **hint** (`game:<room id>`, event
   `changed`, no game data) via `_emit`, and clients fetch a redacted snapshot with `game_state(room)`. Reasons: hidden information
   (trivia answers, memory board) must never be broadcast; snapshots are ordered by a server version, so lost or reordered hints cannot
   corrupt state; polling is a safety net when Realtime is down. Client-to-client Broadcast is **not** used for moves.
4. **Friend invitations?** `game_invite(room, target)`: friends only (`are_friends`), blocks respected, rate limited, writes a
   `game_invitations` row **and** a `notification_events` row of type `game_invite` (params `sender_name`, `room_name`, `room_id`, …),
   which the existing in-app notification list shows and opens. Push: not available (no sender exists yet).
5. **Avatars in games?** The 2D avatar component (`Avatar` with `avatarUrl` from profiles) in lobbies, score boards, results and the
   leaderboard. 3D avatars in a venue game table are future work (venue integration).
6. **Reusable tables:** `profiles`, `friendships`, `user_blocks`, `chat_limits`/`rate_events`, `notification_events`, `realtime.messages`
   policies. Not reused: `virtual_rooms` (different lifecycle), `world_events` (could host tournaments later).
7. **New tables:** `games` (server catalogue), `game_trivia_questions`, `game_words`, `game_rooms`, `game_room_participants`,
   `game_sessions` (authoritative state, never readable by clients), `game_events` (versioned action log, idempotency key),
   `game_results` (immutable, written once), `game_invitations`, `game_matchmaking_queue`. A leaderboard cache table was **not** created:
   the leaderboard is computed from `game_results` (indexed) until volume requires a cache.
8. **Security risks and the answer to each:**
   client-sent scores → clients send intents only (`answer`, `word`, `flip`); scores are computed in SQL and extra fields are ignored ·
   reading the answer early → answers and face-down cards are redacted per viewer in `game_state`; tables are not readable ·
   score jumps leaking correctness → during an open trivia question, scores are shown without that round's points ·
   late answers → the server clock and deadline decide (`too_late`) · replayed requests → `client_action_id` unique per session/actor
   (`duplicate`) · acting out of turn or in a foreign room → `not_your_turn`, `not_a_player` · topic snooping → `can_use_game_topic`
   policy on `realtime.messages` · spam → rate limits per action · private-room discovery → private rooms are unlisted, code only for members,
   blocked users cannot join each other's rooms · kicked players cannot rejoin.
9. **Performance risks:** polling load (mitigated: polling slows to 8–15 s while Realtime is connected, stops for closed rooms); one
   `game_state` call per hint per client (snapshots are small; trivia view excludes other rooms' data); lazy timers (each call advances
   at most 60 overdue steps under `FOR UPDATE`, no background job); leaderboard aggregation on demand (indexed by game/user/time).
   Not measured on the free plan: Realtime message quota under many rooms (**Doğrulanması gerekiyor**).
10. **Order of work:** 7.1 engine contracts, registry, manifests, lifecycle (pure, tested) → 7.2 schema + RLS + functions (local Postgres
    tests) → 7.3 rooms/lobby/invitations → 7.4 sessions, versioned state, lazy timers → 7.5 trivia, word chain, memory handlers →
    7.6 matchmaking → 7.7 results, history, leaderboard → 7.8 UI + i18n → 7.9 live multi-user test with real users → later PRs: teams,
    tournaments, more games, venue and chat integration, push, device tests.

## 3. Decisions

- **Server authority lives in Postgres functions**, not in Edge Functions: there is no Edge Function deploy path, and the games are
  short-turn games whose validation fits in SQL under row locks. A reflex game (sub-second timing) would need a different design
  (server-stamped start, tolerance window); it is not built.
- **Lazy timers**: a phase deadline is enforced when anyone next calls `game_state` / `game_act` (clients call shortly after a deadline).
  No scheduler is needed; correctness does not depend on client timers.
- **Settings are validated and completed on the server** (`_game_settings`), mirrored in the client form, and kept in step by a test
  that parses the migration.
- **No demo games**: without a backend the screens say games are unavailable. Demo mode cannot join rooms.

## 4. Not in the first Phase 7 PR (deliberately)

Teams, tournaments, dice, card, reflex and team-challenge games, achievements, Virtual Venue integration (a game table inside a venue),
sharing a room into a chat conversation, community- or event-scoped rooms, a paused state, region matching, push notifications,
device tests. See `docs/PHASE-7-GAMES.md` for the status of everything that was built.

## Addendum 2026-12-10: continuation

Virtual Venue integration (criterion 15) and chat sharing (criterion 16), which this audit listed as open, are built in the
continuation branch `phase-7-games-integration`: see `docs/PHASE-7-GAMES.md` ("Continuation") and `docs/GAME-ENGINE.md` sections 7–9.
The decisions above still hold: game rooms stay separate from `virtual_rooms` (linked only by `game_rooms.venue_room_id`), and
Realtime stays a hint. The device test is still open (`docs/PHASE-7-DEVICE-TEST.md`).
