# Okey (Classic and 101) — architecture, rules, protocol, deployment

Status labels (2026-12-19): engine, bots, rooms, takeover, protocol `COMPLETED` and tested; game server `REALTIME_CONNECTED` (local server, independent
client processes, **not** deployed); database `LOCAL_SQL_VERIFIED` (throw-away Postgres 16, **not** applied to the live project); screens `UI_ONLY`
checked in headless Chromium only. **Nothing was tested on a phone (`DEVICE_TESTED` is not claimed).**

## What it is

Two games on one engine, played at a table of four:

| | Classic Okey | 101 Okey |
| --- | --- | --- |
| Goal | finish the hand: 14 tiles in sets/runs + one thrown, or seven pairs | open with 101 points (or 5 pairs), add tiles to melds, get rid of all tiles |
| Score | winner `+` / losers `-` per hand (zero-sum). Finishing on the okey tile x2, with seven pairs x2, both x4 | penalty points, **lowest total wins**: unopened 202, opened = sum of the tiles left (real okey 25), x2 okey throw, x2 pairs finish, x4 both |
| Options | single or teams, assisted or not | single or teams, assisted or not, **folding** (katlamalı) |

12 table kinds exist (`engine/config.ts`, `allCombinations`); folding is 101 only, and nothing else can be created (also checked by the server).

Tiles: ids 0..105. 0..103 are the 104 numbered tiles (4 colours x 13 x 2); 104 and 105 are the two **false okeys**. The indicator is never a false okey;
the real okey is the indicator's colour with value + 1 (13 wraps to 1). **Only the real okey is a wildcard. A false okey is an ordinary tile that wears
the okey's face** (the solver of the ZIP the owner sent treated it as a wildcard; that is the one rule we do differently, see `NOTICE.okey.md`).

Turn order runs to the right; a player takes the top tile of the previous seat's ground pile or the draw pile, then throws. The starter has 15 tiles.

### 101 details implemented

- Opening: groups worth >= 101 points in total, or >= 5 pairs. Folding: after an opening, the next opener needs that total + 1 (pairs: count + 1).
- A tile taken from the ground by an unopened player must be used in that turn's opening.
- After opening: more melds, and adding single tiles to melds on the table (işleme). Pair openers cannot add. The last tile cannot be added, it must be thrown.
- A drawn game (empty pile) has no multiplier and no exemption.

### Not implemented (said plainly)

Swapping the okey out of a laid meld, ending a hand by *adding* the last tile (101 variant), "ceza" extras, XP/rewards for Okey (stats are separate on purpose),
voice/video. Folding changes only the opening limits.

## Code map

```
src/features/okey/
  engine/    pure rules (no React, no network): tiles, melds, solver, classic, e101, game (the only judge), view, assist, bots
  room/      protocol.ts (wire types + strict parser), manager.ts (RoomManager: rooms, seats, timers, bot takeover, persistence hooks)
  client/    session.ts (interface), remote.ts (WebSocket), local.ts (offline vs bots), rackModel.ts, tableLayout.ts, host.ts, start.ts, config.ts
  components/  OkeyTile, RackView, TableView, SeatPlate, MeldsView, WaitingRoom, TableSheets, RulesForm
  screens/   OkeyLobbyScreen, OkeyTableScreen
  services/  stats.ts (my numbers and history, RPC), totals.ts
server/okey/ Node + ws process around RoomManager, Supabase Auth check, persistence (src/server.ts, src/persistence.ts)
supabase/migrations/20261221000000_okey.sql   (+ rollback, + verification/local_okey.py)
tools/okey/  live-client.ts, live-match.mjs (real server process + 4 independent client processes)
```

Modules talk only through `@/features/okey` (screens) and `@/features/okey/public` (pure types). Okey imports `@/features/friends` (block), `@/features/moderation`
(report) and `@/features/account/public` through their public entries only.

## Authority and hidden information

`engine/game.ts#applyAction` is the single judge; the server calls it, the offline game calls it, the bots call it. A client only ever receives a `PlayerView`
(`engine/view.ts`): its own tiles, the others' tile **counts**, the pile as a **number**, public events. The draw event names no tile when drawn from the pile.
Bots receive the same `PlayerView` and nothing else (a test passes a bot another seat's view and checks it never names a tile it cannot hold).
Rack order is the player's own business; the server keeps it only so a reconnect restores it, and checks that it is a permutation of the real hand.

## Seats, takeover and reconnect (the "player leaves" rules)

- A seat has an identity (`userId`, name, avatar) and a `controller` (`human` or `bot`). A takeover changes only the controller and bumps an `epoch`; the tiles, rack,
  turn, opening state and score stay with the seat.
- Disconnect: 30 s grace (90 s when the app reported `away`), 20 s in the waiting room. Short drops change nothing. Backgrounding the app is `away`, not "left".
- After the grace, or when the player leaves, or after `maxTimeouts` = 2 missed turns: a medium-level bot plays the seat (a table's own computer seats keep their level).
  A timed-out turn is auto-played once at medium level (45 s turn clock).
- A bot move planned under an older epoch or version is dropped, so a player and a bot never move at once.
- Reconnecting with the same account reclaims the seat atomically (`epoch++`, bot timers cancelled). A second device replaces the first (`closed: replaced`).
- Server restart: snapshots (`okey_room_snapshots`, service role only) are restored; everyone starts offline with grace timers, so bots take over after the grace unless
  the people return. A running room with nobody for 120 s closes as incomplete.
- 2 or 3 leavers each get their own bot. A team seat keeps its team.

## Assistant (yardımlı)

`Çift Diz`, `Seri Diz` (side buttons), `Otomatik Diz`, `Düz Say`, `Çift Say` (helper sheet) exist only when the table is assisted. The server answers `assist_disabled`
otherwise and the buttons are not drawn. The helper reads only the player's own tiles and uses the same solver as the rules, so it never suggests an illegal group
(property test over random hands). It never draws, throws or opens for the player. Honest limit: it is enforced by server and UI; a modified client could compute the
same things locally.

## Wire protocol (WebSocket `/ws`, JSON, `PROTOCOL_VERSION` 1)

Client: `hello{v,token,name}`, `create`, `quick`, `join{code}`, `sit`, `start`, `leave`, `kick`, `move{aid,action}`, `rack{slots[30]}`, `assist{kind}`, `say`, `emote`,
`presence{online|away}`, `rooms{filter}`, `resume`, `next`, `ping`. Server: `welcome`, `room`, `state{room,view,events,now,turnEndsAt,rack}`, `rooms`, `ack`, `err{code}`, `assist`,
`chat`, `emote`, `pong`, `closed{reason}`. Every client frame is parsed strictly (`parseClientMsg`: size limit 4096 bytes, tiles 0..105, 30 rack slots, 5-character codes,
closed lists) and rate-limited per connection. Moves are never replayed after a reconnect: the next `state` decides.

## Database (`20261221000000_okey.sql`)

`okey_games`, `okey_game_players`, `okey_game_history`, `okey_game_events`, `okey_player_stats` (own rows readable by their players only through RLS and `okey_in_game`),
`okey_room_snapshots` (RLS on, no policy: service role only). `okey_record_game(jsonb)` is `service_role`-only and idempotent (a finished game is stored once);
`okey_my_stats`, `okey_my_history`, `okey_user_summary` (respects `user_blocks`). Stats are separate from XP and every other game. Offline games against bots are **not** recorded
(a score sent by a phone cannot be trusted, RULES.md J.9). Rollback: `supabase/rollback/20261221000000_okey.down.sql`. Verification: `python3 supabase/verification/local_okey.py ok`
(49 checks against a throw-away Postgres). **Not applied to the live project**: the `deploy.yml` workflow applies it after the merge to `main`.

## Deploying the server (owner steps, once)

1. Render dashboard -> New -> Blueprint -> this repository. `render.yaml` now has `okey-server` next to `nightfall-server`.
2. When asked for `SUPABASE_SERVICE_ROLE_KEY`, paste it **in the Render dashboard only** (Supabase -> Project Settings -> API -> `service_role`). It is never written to the repository.
   Without it the server still plays, but finished games and snapshots are not saved (`persistence off` in its log).
3. Note the service address Render gives (like `okey-server-xxxx.onrender.com`). In the app: Okey -> **Game server -> Change server address** -> `wss://<that address>/ws`.
   (Or set `EXPO_PUBLIC_OKEY_SERVER_URL` in the EAS `preview` environment.) The default `wss://okey-server.onrender.com/ws` is a guess that only works if Render gives exactly that name.
4. The free plan sleeps when idle: the first connection can take about a minute.

Environment of the server: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public), `SUPABASE_SERVICE_ROLE_KEY` (secret), `PORT`; test only: `OKEY_ALLOW_GUESTS=1`, `OKEY_FAST=1`.

## Tests and how they were run

- `npm test` (engine 12-combination bot simulations, hidden-information checks, assistant, 101 edge cases, room manager incl. takeover/reclaim/restart/rate limit, protocol, sessions with fake sockets and timers, layout for six phone sizes).
- `node tools/okey/live-match.mjs`: starts the real server process and four independent client processes; a full 3-hand game of 219 moves, all clients saw identical final scores; one client dropped briefly (no bot), one long (bot took over, then the person came back), one left for good (a bot finished). No message contained another player's tile or the pile. Run with guests and without persistence.
- `python3 supabase/verification/local_okey.py ok`: 49/49 on a local Postgres 16.
- Web export checked in headless Chromium at 844x390 and 667x375: table renders, a tile can be selected, thrown (button and drag-up), reordered by drag, the bots answer, the draw pile works.

## Known limits

No physical device run; no deployed server run; no test with more than the four live clients; auth against the real project and the Render deployment unverified;
the table art is original and follows the layout of the owner's reference screenshot (rack with end caps, side plates, badges, indicator and pile), it was not compared pixel by pixel;
no sound; animations are limited to selection lift, discard pop-in, drag, turn glow and the turn clock (no flying tiles).
