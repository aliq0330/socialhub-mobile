# Game engine (Phase 7)

> **2026-12-25:** the rules of trivia, word chain and memory are no longer in SQL for new matches: one TypeScript engine each, judged on the table server
> (`docs/TABLE-SERVER.md`, `docs/GAME-REFEREE.md`). Rooms, lobby, sync, results and matchmaking below are unchanged.

How games work end to end, and how to add one. Decisions and the audit: `docs/PHASE-7-AUDIT.md`. Status: `docs/PHASE-7-GAMES.md`.

## 1. Principle: the server is the only judge

The client sends **intents** (`{type: 'answer', choice}`, `{type: 'word', word}`, `{type: 'flip', index}`) and shows what the server
returns. Turn order, timing, validity, points, winners and results are decided in Postgres functions
(`supabase/migrations/20260901000000_games_phase7.sql`), under row locks, with the server clock. Fields a client adds to an action
(`score`, `points`, …) are ignored. Clients cannot read or write any game table except the `games` catalogue.

```
 app (intent) ──rpc game_act(room, action_id, action)──▶ _game_dispatch ─▶ <game>_handle(state, kind, actor, payload)
                                                              │                       │ new state / phase / deadline / event
                                                              ▼                       ▼
                                                      _game_apply: version+1, game_events row (seq = version), _emit hint
                                                              │
 app ◀── Broadcast "changed" on private topic game:<room> ────┘   (no data in the hint)
 app ──rpc game_state(room)──▶ _game_advance (overdue timers) ─▶ per-viewer view (<game>_view) + scores + results
```

## 2. Server parts

| Part | What it does |
| --- | --- |
| `games` | Catalogue: id, category, version, seat range, spectators, minutes, icon, manifest flags. Readable by signed-in users (active rows only). |
| `game_rooms` / `game_room_participants` | Room (visibility public/friends/private, 6-character code, status, settings, host) and people (player/spectator, ready, joined/left/kicked, `last_seen_at`). |
| `game_sessions` | One active session per room: `state` (secret, full), `phase`, `round`, `deadline`, `version`, players. Never readable by clients. |
| `game_events` | Append-only log of accepted moves and timer steps; `seq = version`; unique `(session, actor, client_action_id)` makes retries harmless. |
| `game_results` | Written once per player when a session ends (`_game_finish`): score, rank, win/draw/loss, duration, `left`. Immutable for clients. |
| `game_invitations`, `game_matchmaking_queue` | Friend invitations (with a `notification_events` row) and the quick-match queue. |
| `_game_dispatch(s, kind, actor, payload)` | Calls the handler of the session's game with `kind` = `init` / `action` / `timeout` / `leave`. Handlers return the next state, phase, deadline, round, an event type/payload and `done`. |
| `_game_advance(session)` | Lazy timers: while `deadline < now()`, runs `timeout` (max 60 steps), under `FOR UPDATE`. Called by `game_state` and `game_act`. |
| `_game_settings(game, json)` | Validates and completes room settings; unknown keys dropped. |
| `game_state(room)` | Snapshot for the caller: room, me, participants (online = seen in the last 45 s), session (redacted view), results. Also the presence heartbeat. |
| `game_act(room, action_id, action)` | One move. Rule violations are **answered** (`{ok:false, error:'not_your_turn'}`), not raised, so they still count towards the rate limit. |
| `can_use_game_topic(topic)` | RLS on `realtime.messages`: only joined members receive `game:<room>` hints. |

Lock order everywhere: participant row → session → room. Host hand-over after the host has been gone 90 s (lobby, and since
`20261214000000_racing_lobby.sql` also the results screen); the host can hand over by hand (`game_transfer_host`); idle lobbies expire after 2 h.
Rate limits (`chat_limits`): `game_room_create` 20/h, `game_action` 40/10 s, `game_invite` 40/h, `game_queue` 30/min, `game_join` 60/min,
at most 5 open rooms per user.

## 3. The three games

| Game | Rules on the server | Hidden from clients |
| --- | --- | --- |
| Trivia (2–12) | Same question for all; choices shuffled per session; correct = 100 + ⌊50 × time left / total⌋, wrong 0; reveal when all answered or time is up (4 s), then the next question; ends after 5/10/15 questions. A player who leaves keeps their points but is ranked last with a loss; the others play on. | The right answer and everyone's choices until the reveal; the score change of the open question. |
| Word chain (2–8) | Turn order; the word must start with the last letter of the previous word (a final "ğ" passes the letter before it), be in the room-language dictionary and unused (if no unused word exists for the letter, any letter is allowed); points = letters; timeout costs a life; last player standing +15; ends at the word limit. | nothing secret (the dictionary is not readable as a table). |
| Subway race (2–7) | Countdown 6 s, then everyone rides the same course; a finish counts only after the server (Cloudflare, `docs/GAMES-SERVER.md`; way back: Edge Function `subway-verify`) replayed the rider's input tape (service-role `subway_submit_record`); cut = min(3 min, first finish + 1 min); place by time, points (n − place + 1) × 100. Details: `docs/SUBWAY-GAME.md` §5. | Nothing secret; ghost poses go over a separate private topic and decide nothing. |
| Racing (2–8) | Room settings circuit / laps (1/2/3/5) / mode (classic, nitro, drift) / nitro; countdown 8 s to the green light (`start_at`); everyone drives their own car, the others are ghosts; a finish counts only after the server (Cloudflare, `docs/GAMES-SERVER.md`; way back: Edge Function `racing-verify`) replayed the driver's tape in pieces (service-role `racing_submit_record`); cut = min(10 min, first finish + 1 min); place by time (drift mode: drift score, then time), points (n − place + 1) × 100. Phase 3: action `crossed` (the server notes its own clock once), a result more than 10 s + 5 % behind the real time is refused (`behind_clock`); `racing_leaderboard` / `racing_history`. Phase 4: car and paint per driver in the lobby (`racing_set_car`, `lobby.cars`, locked at start, replayed with by the verifier). Details: `docs/RACING-GAME.md` §3, §8, §9. | Nothing secret; ghost poses go over the room's private ghost topic and decide nothing. |
| Memory (1–4) | Board 4×3 / 4×4 / 4×5 / 5×6 shuffled on the server; flip two cards on your turn; pair = 100 and you go again; mismatch shown for 1.5 s, turn passes; solo bonus max(0, 50 × pairs − 10 × misses). | Symbols of face-down cards. |

## 4. Client parts (`src/features/games`)

| Folder | Content |
| --- | --- |
| `engine/` (pure, unit-tested, relative `.ts` imports) | `types.ts`, `manifest.ts` (validation codes), `registry.ts` (register/enable/disable, duplicate and invalid manifests rejected), `catalog.ts` (client manifests + settings fields, mirrored from the migration), `lifecycle.ts` (room transitions, lobby state), `sync.ts` (snapshot ordering by version, clock offset, countdown, poll interval), `rules/` (mirrors for forms and early warnings), `matchmaking.ts`, `discovery.ts` (search/filters/home sections), `mappers.ts` (defensive JSON parsing). |
| `services/` | `GamesService` port, `SupabaseGamesService` (RPC only + `subscribeRoom`), `unavailableGamesService` (no backend → every call says so; never made-up games). Error codes → `games.errors.*`. |
| `hooks/` | TanStack Query hooks, `useGameRoom` (snapshot + realtime hint + polling safety net + deadline refetch + app-foreground refetch; newer version always wins), `useQuickMatch`, `useRoomCommand`. |
| `games/` | One view per game (`trivia/TriviaView`, `word_chain/WordChainView`, `memory/MemoryView`) and `registry.ts` that registers each manifest with its view. |
| `components/`, `screens/` | Tiles, rows, lobby, score board, countdown, results, invite panel; home, detail, create, room, quick match, leaderboard, history. |

Tests that keep both sides in step: `engine/__tests__/serverParity.test.ts` reads the migration (seeded games = client manifests, room
statuses, settings bounds, scoring and tolerance formulas, every raised error code has a translation, RLS on every table) and
`services/__tests__/gamesService.test.ts` checks every RPC call against the function's real parameter names.

## 5. Adding a game

1. **Server** (new migration): insert the `games` row; add `_<game>_handle(s, kind, actor, payload)` and `_<game>_view(s, viewer)`;
   add its branch to `_game_dispatch`, `_game_view_of` and `_game_settings`; tests in a local verification script; rollback.
2. **Client (the game contract, since 2026-12-13):** a game is ONE folder `games/<id>/` (all its code, assets, tests and licence record live there):
   * `definition.ts` (pure TypeScript): its `GameDefinition` = manifest + create-room settings (`engine/definition.ts`). Its rules/constants
     (`rules.ts` or `room.ts`, the room's view of the server's JSON) sit next to it.
   * `client.ts` (UI): its `GameClient` = the room view contract (`GameViewProps` view, optional `Results`, `Lobby`, `PlayerTag`, `fullScreen`) and,
     for a game with its own routes, its `screens` (`play`, `leaderboard`, ...), typed with their real props (`satisfies GameClient`).
   * `look.ts` (pure): the game's own theme (colours, typeface, corners, artwork), one line in `games/looks.ts` (`docs/GAME-LOOKS.md`).
   * Two single lists, one line each: `games/definitions.ts` (pure) and `games/clients.ts` (UI). `engine/catalog.ts` (`GAME_MANIFESTS`,
     `GAME_SETTINGS`) and `games/registry.ts` are DERIVED from them and name no game; `index.ts` only gates the screens a client declares.
   * The action type in `GameAction`; texts under `games.catalog.<id>.*` (tr + en).
   `games/__tests__/contract.test.ts` enforces this: folder + definition + client per game, both lists in step, catalog/registry/index name
   no game, and no new platform file may import a game folder. Still known (listed in that test): the shared service/query layer
   (`services/gamesService.ts`, `supabaseGamesService.ts`, `hooks/gameQueries.ts`) speaks racing and subway board types, `labels.ts` uses their
   status types, `public.ts` exports racing paints to the rewards module and the solo list reads the subway best time.
3. Run `npm test` (the parity test fails until both sides agree), the local SQL script, and a live multi-user run.

Options added with the Subway race (2026-12-12):
* manifest `autoStart: true`: `_game_join` starts the room by itself when the seats are full (`_game_autostart`); the create screen then asks only
  for the number of players and the lobby says how many are still missing.
* client module `fullScreen: true`: while the game runs, the room screen hides its header and swipe-back and the view gets `onLeave`;
  `Results`: an extra component above the common results.
* A result that needs heavy checking (replaying inputs) is not sent through `game_act`: an Edge Function verifies it and applies it with a
  service-role-only function; the handler accepts that kind only from there.

Options added with the racing lobby (2026-12-12, `20261214000000_racing_lobby.sql`):
* A quick-match room of an `autoStart` game starts by itself 20 s after it starts waiting (`game_rooms.auto_start_at`, set and cleared by a
  trigger; `game_state` starts it lazily with at least 2 players). `game_state` returns `lobby` (`auto_start_at` and game-specific data).
* client module `Lobby`: the game's own part of the lobby (racing: car and paint); `PlayerTag`: a line under each player's name.

## 6. Realtime and reconnection

The hint topic is private; a client that loses Realtime keeps working through polling (2.5 s in a game, 4 s in a lobby; 8–15 s while
Realtime is connected). After a reconnect or when the app returns to the foreground the screen fetches a snapshot; an older snapshot can
never replace a newer one (`isNewer`: session id/start time, then version, then server time). Countdowns use the measured clock offset
and are display-only.

**Latency policy for fast games (future reflex game):** not built. It needs a server-stamped "go" time, a tolerance window and rejection of
answers faster than human reaction; the current hint + snapshot model is only for turn/round games.

## 7. Game tables in a Virtual Venue

- **World side** (`src/features/world`): every venue layout has an interaction point of kind `game` ("Game table"). When the local
  avatar stands at it in a live room, the world screen offers a "Game table" button that opens a sheet with `VenueGameTables`
  (exported by the games module). The world module only shows the sheet; it never reads or decides game state. While the games
  screen is on top, the 3D view stops drawing (`paused`) and the world UI refreshes every 500 ms instead of every frame; the venue
  presence heartbeat keeps running, so the user stays in the room.
- **Server side** (`20261001000000_games_venue_chat.sql`): `game_rooms.venue_room_id` links a game room to a virtual room.
  `game_venue_rooms`, `game_create_venue_room` and `game_join_venue_room` require `public.in_room(venue, caller)` (the venue lease);
  at most 6 open tables per venue room (`game_venue_tables`, advisory lock per venue). A venue table is private by default: it is
  joined through the venue (or by code / invitation), never just because its id is known. Blocks with the host hide its tables.
- **Separate states:** venue movement and presence stay on the world's channels; the game uses its own room, session and topic. The
  link is only the column. A user can be in several game rooms (limit 5) while in one venue room; leaving the venue does not end the
  game and vice versa. "Back to the venue" (`router.dismissTo(worldRoom)`) appears in the lobby and on the results, not during play.

## 8. Sharing a game room into a chat

- Only `game_share_to_chat(room, conversation, client_id)` writes a `game_invite` message (`send_message` still accepts only
  text/image/video/audio/file). The caller must be a joined member of a waiting room and allowed to post in the DM or group
  (`_can_post`: blocks, mutes, closed chats); message and `game_chat_share` limits apply; `client_id` makes a retry return the same message.
- The message holds only `{room_id, game_id}` and the room name. The chat module renders it through the extension point
  `chat.messageCard` (`CHAT_MESSAGE_CARD_EXTENSION`, `src/features/chat/messageCards.ts`); the games module registers `GameInviteCard`.
  Chat never imports games. Without the games module the bubble falls back to a plain "Game invitation" label.
- The card asks `game_chat_invite(message)` for the current state: `open`, `joined`, `full`, `in_progress`, `closed`, `expired`
  (the sharer left), `not_allowed` (private/friends rules, kicked) or `unavailable` (room gone or a block). It never returns the code,
  settings or participants. `game_join_from_chat(message)` re-checks the same rules and then joins through the normal `_game_join`.
- Notifications: the existing chat trigger writes the usual in-app `direct_message` / `group_message` event (preview = room name).
  No push sender exists.

## 9. Capacity

Measured traffic per game and the Free-plan quota comparison: `docs/PHASE-7-GAMES.md` ("Realtime capacity and quota") and
`supabase/verification/live_games_load.py`. Every state change writes one `game_events` row and one Realtime hint to the room topic;
no other realtime messages or database writes were added for venues or chat cards (venue tables are polled every 5 s only while
the sheet is open; chat cards are fetched once and refreshed every 30 s while visible).
