# Okey (Classic and 101) — architecture, rules, protocol, deployment

Status labels (2026-12-19): engine, bots, rooms, takeover, protocol `COMPLETED` and tested; game server `REALTIME_CONNECTED` (local server, independent
client processes, **not** deployed); database `LOCAL_SQL_VERIFIED` (throw-away Postgres 16, **not** applied to the live project); screens `UI_ONLY`
checked in headless Chromium only. **Nothing was tested on a phone (`DEVICE_TESTED` is not claimed).**

**Since 2026-12-25 Okey is a game of the shared rooms** like every other card game: room, invitations, quick match, chips, coins, missions and results come from the games module (migration `20270208000000_okey_rooms.sql`), the match runs on the table server (`docs/TABLE-SERVER.md`). The rules engine and the table screens are unchanged. What this page says about the separate server, its lobby and its room manager describes the way old apps still play.

The table is drawn in 3D by default (switch to the flat 2D table from the table menu): `docs/OKEY-3D.md`.

## What it is

Two games on one engine, played at a table of four:

| | Classic Okey | 101 Okey |
| --- | --- | --- |
| Goal | finish the hand: 14 tiles in sets/runs + one thrown, or seven pairs | open with 101 points (or 5 pairs), add tiles to melds, get rid of all tiles |
| Score | winner `+` / losers `-` per hand (zero-sum). Finishing on the okey tile x2, with seven pairs x2, both x4 | penalty points, **lowest total wins**: winner -101, unopened 202, opened = sum of the tiles left + 101 for every okey left; x2 okey throw, x2 pairs finish, x2 "elden" (opened and finished in the same turn); the multipliers multiply (up to x8) |
| Options | single or teams, assisted or not | single or teams, assisted or not, **folding** (katlamalı) |

12 table kinds exist (`engine/config.ts`, `allCombinations`); folding is 101 only, and nothing else can be created (also checked by the server).

Tiles: ids 0..105. 0..103 are the 104 numbered tiles (4 colours x 13 x 2); 104 and 105 are the two **false okeys**. The indicator is never a false okey;
the real okey is the indicator's colour with value + 1 (13 wraps to 1). **Only the real okey is a wildcard. A false okey is an ordinary tile that wears
the okey's face** (the solver of the ZIP the owner sent treated it as a wildcard; that is the one rule we do differently, see `NOTICE.okey.md`).

Turn order runs to the right; a player takes the top tile of the previous seat's ground pile or the draw pile, then throws. Classic: the starter has 15 tiles, the others 14 (48 in the pile). **101: the starter has 22, the others 21, 20 tiles stay in the pile** (the owner's rule text; pagat.com says the same).

### 101 details implemented (rules of the owner's text "101 Okey – A'dan Z'ye", checked against pagat.com and okey.gg, 2026-12-19)

- **Deal** 22 / 21 / 21 / 21, indicator, 20 in the pile. **12-13-1 is not a run** (classic: it is; the flag `Okey.runWrap === false` travels with the round's okey), 13-1-2 never.
- **Opening:** groups worth >= 101 in total (an okey counts as the tile it stands for), or >= 5 pairs. Folding: after an opening, the next opener needs that total + 1 (pairs: count + 1).
- **Ground tile:** a tile taken from the previous player's ground pile must be used in the same turn: by an unopened player in the opening, by an opened player added to a meld (`must_use_taken_tile`).
  If it cannot be used, `takeBack` with nothing laid puts it back on the ground **for free** and the player draws from the pile instead.
- **Wrong opening** (not enough points/pairs, invalid group, opening without the taken tile, a tile that does not fit a meld): accepted as a move, nothing is laid, the tiles stay in the hand, **101 penalty** (`PublicEvent penalty`). The screen asks first.
- **Geri Topla** (`takeBack` action): everything laid or added in this turn goes back to the hand (opening, limits and melds are restored from `hand.undo`), **101 penalty**.
- After opening: more melds and adding single tiles to melds on the table (işleme, own or other players'); "Taşları İşle" in the app adds every fitting tile at once. Pair openers cannot add. The last tile cannot be added, it must be thrown.
- **Scoring:** winner -101 x multiplier; unopened 202 x multiplier; opened = value of the tiles left x multiplier + 101 for every okey left (the 101 is not multiplied); penalties of the hand (wrong opening, Geri Topla) are added to the player who caused them.
  Multipliers: finishing by throwing the real okey x2, finishing with pairs x2, **elden** (the finisher opened in this very turn) x2, they multiply. Teams: the finisher's partner takes 0.
  A drawn game (empty pile) has no winner and no multiplier.
- **Clocks:** one minute per turn for every person (server and offline game). The clock is per turn, a move does not restart it; **when the player opens, a fresh minute starts** (for adding and laying more).
  Running out plays the rest of the turn for the person (medium level); after 2 missed turns a bot takes the seat.
- Not taken from the sources, said plainly: pagat/okey.gg also give 101 for throwing the okey, 101 for throwing a tile that could have been added to a meld, a "siler" bonus (opening with 150+) and swapping an okey out of a meld. The owner's text does not list them, so they are **not** implemented.

### The table screen (felt grid, işlek)

Places and looks of both pictures, flat and 3D: `docs/OKEY-3D.md`.

- **Felt grid** (`client/meldGrid.ts`, `components/MeldsView.tsx`): each half of the felt is 13 columns x 13 rows, column k is tile number k. A run starts under its first number; a set of value v starts at v when v <= 7 and ends at v above 7 (this reproduces the reference picture: 5-5-5 at 5..7, 9-9-9 at 7..9, 13-13-13 at 11..13). One meld per row, left half top to bottom, then the right half; in order of the meld id, so the picture is the same on every phone and a meld keeps its row when it grows. Okey sits in the column of the number it stands for.
- **Pairs strip:** three lanes of 13 rows, one pair per row, filled lane by lane (the reference shows them stacked vertically; the exact fill order of the real game is not known).
- **İşlek:** on assisted tables only, on my turn, after opening with runs/sets, a tile of my rack that fits a meld on the table gets a red bullseye in its ring (`OkeyTile islek`, `rackModel.islekTiles`). The real okey is never marked, nor the last tile. Selecting a tile makes the melds that can take it glow; tapping one adds it. Unassisted tables show nothing.
- **Two states of the 101 table (2026-12-31, the owner's pictures):** on another's turn the four name bars; on my turn the clock along the top with what to do (draw, use the taken tile, add n tiles, throw), Seri Aç, Çift Aç, Geri Topla and Taşları İşle at the right, and a larger cloth. Rack, piles and thrown tiles never move: `docs/OKEY-3D.md` section 2a. **On assisted tables only** the button that fits turns golden and the bar counts the tiles that can be added; without the helper there is no Çift Diz, no Seri Diz, no green line under finished groups, no bullseye and no green cell. The classic table is one screen that never changes.
- **Turn clock:** in 101 the name bar of the seat to move is filled with the time that is left, mine is the bar at the top; in classic it is the ring around the picture (`components/TurnRing.tsx`). Colour from `client/turnColor.ts`: green 100-70 %, yellow 70-35 %, red 35-0 %, blended smoothly at the borders. Only people have a clock.
- **Where to draw from:** while I still have to draw, the draw pile and the previous player's top discard pulse softly in green (`Blink`).
- **Seri Diz** also sorts the tiles that belong to no group: by colour, then by number (`sortLoose` in `engine/assist.ts`, 2026-12-31).
- **İşlek places (assisted tables):** selecting a tile that fits one or more melds makes the **empty cell where it would go** pulse green (left of the red 7-8-9 for a red 6, right of a set of 5s, left of a set of 12s). One tile can light several places. Tapping the cell (or the meld) adds the tile. Without assistance nothing glows, but a meld can still be tapped (a wrong add costs 101).
- **Pairs after a series opening:** a player who opened with runs/sets may lay pairs too, once somebody has pairs on the table (`planOpenPairs`); a pair opener may always lay more pairs. Without pairs on the table laying pairs after a series opening is refused (no penalty). Our reading of the owner's text; the real-game rule was not found in the sources.
- **Scoreboard:** the podium button in the top bar opens it at any time, also in the first hand: every seat, one column per hand (finished hands show their points, the running one shows "…"), and the total; lowest wins in 101, highest in classic. Since 2026-12-21 it is a score card in a wooden frame laid over the table (`components/ScoreBoard.tsx`), not a full-screen sheet; the leader's total is circled.
- Cells are small but larger than before 2026-12-31, because the cloth reaches the top of the screen: 13 x 19 pt at 640x360, 18.5 x 20 at 844x390, 20 x 21 at 915x412.

### Not implemented (said plainly)

Swapping the okey out of a laid meld, ending a hand by *adding* the last tile (101 variant), "ceza" extras, XP/rewards for Okey (stats are separate on purpose),
voice/video. Folding changes only the opening limits.

## Code map

```
src/features/games/games/okey/
  engine/    pure rules (no React, no network): tiles, melds, solver, classic, e101, game (the only judge), view, assist, bots
  room/      protocol.ts (wire types + strict parser), manager.ts (RoomManager: rooms, seats, timers, bot takeover, persistence hooks)
  client/    session.ts (interface), remote.ts (WebSocket), local.ts (offline vs bots), rackModel.ts, tableLayout.ts, board.ts (what lies on the cells), meldGrid.ts, host.ts, start.ts, config.ts
  components/  OkeyTile, RackView, TableView, TableCloth, Table3D, useCarry (a tile under the finger), Person (classic), TurnRing, PlusParts (the 101 table: name bars, clock, buttons, growing cloth), MeldsView, ScoreBoard, WaitingRoom, TableSheets, RulesForm
  screens/   OkeyLobbyScreen, OkeyTableScreen
  services/  stats.ts (my numbers and history, RPC), totals.ts
server/okey/ Node + ws process around RoomManager, Supabase Auth check, persistence (src/server.ts, src/persistence.ts)
supabase/migrations/20261221000000_okey.sql   (+ rollback, + verification/local_okey.py)
tools/okey/  live-client.ts, live-match.mjs (real server process + 4 independent client processes)
```

Okey is one of the games of the games module (since 2026-12-29; before, it was a module of its own). `rules.ts` is what the referee and the servers use of it. It imports `@/features/friends` (block), `@/features/moderation`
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
  A timed-out turn is auto-played once at medium level (60 s turn clock; a fresh 60 s once the player has opened in 101).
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
(a score sent by a phone cannot be trusted, RULES.md J.9). Rollback: `supabase/rollback/20261221000000_okey.down.sql`. Second migration `20261222000000_okey_multiplier_up_to_8.sql` (+ rollback): the hand multiplier CHECK is 1..8 because okey throw, pairs and elden multiply. Verification: `python3 supabase/verification/local_okey.py ok`
(49 checks against a throw-away Postgres). **Not applied to the live project**: the `deploy.yml` workflow applies it after the merge to `main`.

## Chip tables (`docs/GAME-CHIPS.md`)

`create` and `quick` take an optional `stake` (50, 250, 1000; missing = friendly, so older phones and servers keep working). A chip table has no computer players. `RoomManager` asks its `Bank` (`SupabasePersistence`)
before a person sits, takes the four entries when the game starts and only then deals. Somebody short gives the seat back (`chips_short`) and the others go on waiting. When the bank does not answer, the entries are given back
and the table closes (`chips_off`). A seat that a computer still plays at the end counts as left (`absent`): the entry is lost, no coins. Chip tables need `SUPABASE_SERVICE_ROLE_KEY`; without it `welcome.chips` is false.
Since the same migration a finished match of four people without a computer at the table also gives coins and XP like the other long games.

## Where it runs

On Cloudflare (`docs/GAMES-SERVER.md`): nothing for the owner to do, no service key outside Supabase. The Node server below was never deployed and stays as another way to run it.

## Deploying the Node server on Render (not needed)

1. Render dashboard -> New -> Blueprint -> this repository. `render.yaml` now has `okey-server` next to `nightfall-server` (the arena games).
2. When asked for `SUPABASE_SERVICE_ROLE_KEY`, paste it **in the Render dashboard only** (Supabase -> Project Settings -> API -> `service_role`). It is never written to the repository.
   Without it the server still plays, but finished games and snapshots are not saved (`persistence off` in its log).
3. Note the service address Render gives (like `okey-server-xxxx.onrender.com`). In the app: Okey -> **Game server -> Change server address** -> `wss://<that address>/ws`.
   (Or set `EXPO_PUBLIC_OKEY_SERVER_URL` in the EAS `preview` environment.) The default `wss://okey-server.onrender.com/ws` is a guess that only works if Render gives exactly that name.
4. The free plan sleeps when idle: the first connection can take about a minute.

Environment of the server: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public), `SUPABASE_SERVICE_ROLE_KEY` (secret), `PORT`; test only: `OKEY_ALLOW_GUESTS=1`, `OKEY_FAST=1`.

## Tests and how they were run

- `npm test` (engine 12-combination bot simulations, the 101 rules file `rules101.test.ts`, hidden-information checks, assistant, 101 edge cases, room manager incl. takeover/reclaim/restart/rate limit, protocol, sessions with fake sockets and timers, layout for six phone sizes).
- `node tools/okey/live-match.mjs`: starts the real server process and four independent client processes; a full 3-hand game of 219 moves (classic; `OKEY_LIVE_MODE=e101` runs the same with a 101 table, 17/17 as well), all clients saw identical final scores; one client dropped briefly (no bot), one long (bot took over, then the person came back), one left for good (a bot finished). No message contained another player's tile or the pile. Run with guests and without persistence.
- `python3 supabase/verification/local_okey.py ok`: 57/57 on a local Postgres 16 (both migrations, rollbacks, a recorded x8 hand, x9 refused).
- Web export checked in headless Chromium at 844x390 and 667x375: table renders, a tile can be selected, thrown (button and drag-up), reordered by drag, the bots answer, the draw pile works.

## Known limits

No physical device run; no deployed server run; no test with more than the four live clients; auth against the real project and the Render deployment unverified;
the table art is original and follows the layout of the owner's reference screenshot (rack with end caps, side plates, badges, indicator and pile), it was not compared pixel by pixel;
no sound; animations are limited to selection lift, discard pop-in, drag, turn glow and the turn clock (no flying tiles).
