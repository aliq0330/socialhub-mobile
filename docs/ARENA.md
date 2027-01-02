# Arena: games of reflexes (Hava Hokeyi, Kafa Topu for two; Körebe for two to seven; Gemideki Hain, Dev Top, Yakan Top, Hırsız Polis and Balon Savaşı for two to eight)

These games need a simulation that never stops, so they do not run in the Edge Function. They run on the **arena**, their own
server process (`server/arena/src/arena.ts`; WebSocket `/arena`). Lobby, invitations, quick match (`docs/GAME-HALLS.md`), results and rewards stay with the platform.

| Step | Who |
| --- | --- |
| Room, ready, start | Supabase, as in every room game; `game-referee` opens the match (`kit/arena/referee.ts`, game flag `arena: true`) |
| Joining | The phone sends its login and its room. The arena asks Supabase **with that login** (`/auth/v1/user`, `rpc/game_state`) who this is, who plays and by which rules |
| Playing | Arena: 60 steps a second, 30 pictures a second to the phones. The phones send only inputs (where the finger points, which buttons are held) |
| The end | `game-referee` asks the arena itself: `GET /arena/result?session=<id>`. What a phone reports is only a hint to look |

## The pieces (`src/features/games/kit/arena/`)
- **`types.ts`**: `ArenaSim` = `create, clean, step, snap, points, bot, stats`. A simulation is pure, deterministic (`+ - * /`, `sqrt`, `kit/physics/num.ts`) and its state is plain JSON.
- **`match.ts`** `ArenaMatch`: seats, countdown, pause when a line breaks, walkover (45 s to come at the start, 20 s to come back, 30 s of absence in the whole match, every break costing at least 2 s), the queue of inputs. A burst of
  inputs never gains extra steps.
- **`predict.ts`**: `Predictor` shows my own move at once and corrects itself softly when the server disagrees; `Solo` is the match against the computer, without any
  network. Goals and other important events are told only when the server has confirmed them.
- **`link.ts`** `ArenaLink`: the connection with reconnecting; **`useArena.ts`**: the hook for a screen (`hud` for React, `frame()` for the 3D scene);
  **`ArenaCards.tsx`**, **`HoldButton.tsx`**: clock, waiting card, statistics, big buttons that work with several fingers.

## Matches for more than two (`party.ts`; Körebe, `docs/KOREBE.md`; Gemideki Hain, `docs/STARSHIP.md`; Efsane Geçitler, `docs/DRAGON.md`; Hangisi Sahte?, `docs/HIDE-SEEK.md`; Dev Top, `docs/GIANTBALL.md`; Yakan Top, `docs/DODGEBALL.md`; Hırsız Polis, `docs/COPS-ROBBERS.md`; Balon Savaşı, `docs/BALLOONS.md`)
- **`PartySim`**: like `ArenaSim`, but with as many seats as the rules want and **a view per seat**: `view(state, seat)` is all that a phone is ever sent. Hidden things are not in the message.
- **`PartyMatch`**: 30 steps and 15 pictures a second. The computer plays the seats that were empty from the start, **never a person's seat**. It starts when everybody is there,
  25 seconds after the first at the latest. Spectators get the picture five seconds late, and in Gemideki Hain and Hangisi Sahte? without what a player must not hear from them.
- **Who leaves (2026-12-31, owner's rule).** Whoever presses "leave" has lost at once: the app says `bye` (`sayBye`, `link.ts`), the figure is gone and the side plays on without them. A broken line: the figure stands still;
  30 seconds in the whole match, each break costs at least two (`PARTY_AWAY_STEPS`), then the person is out, too. When the last person of a side has gone, the other side has won at once, also when the computer still stands on the
  empty side; without sides (Körebe, Efsane Geçitler) the last person who is left has won. Seats that run out at the same moment go together: nobody wins then. They stand in `ArenaResult.idle` and have no share in a win or a reward.
  A simulation says what goes with them: **`quit`** (body, ball, sack, jobs, blindfold; for the whole match, also after a new round or half), **`sideOf`** and **`award`**. Every picture carries `gone` (seats as bits): `isGone` hides figure, name
  and place in the last picture, `StageNotice` names who went. Tests: `leave.test.ts` (a new game must be entered there), live `tools/games/cheat-arena.mjs` and, with the picture, `tools/live/arena-leave.mjs`.
- **Only what changed travels**: a value that is the same as in the last picture is left out (`thin`, put back by `whole`); lists named in `rows` of the simulation (each row starts with its number) send only the rows that changed. `Send` answers `false` when the hub dropped a picture for a slow phone; the next one is then measured against the last picture that really went out.
- **`PartyLine`**: the phone moves only its own body ahead of the server and smooths the others; **`PartySolo`**: the same match against the computer, on the phone. **`useParty.ts`** is the hook,
  **`Joystick.tsx`** the stick.
- A place may have a height (`Place` = x, z, turn, y), and a simulation may name **`things`** (the ball and the cars of Dev Top): they are smoothed like people. `create` learns how many seats are people.
- **`partyReferee`** (`referee.ts`) books the result; who left early gets no points.

## Kafa Topu: strip, two shots and players (2026-12-23)
Skills, pitches, own avatars and the store since 2027-01-02: **`docs/HEADBALL.md`**.
- **On its side.** The match turns the phone itself (`useTurned`, setting `hold`, default `wide`); it says when the turn has settled and only then the 3D view is built.
  The settings open as a view over the match (`kit/OverSheet.tsx`), never as a window of their own. The fitting room (`fitting`) leaves the phone as it is.
- **Two shots.** `BTN.low` (32) is hard and along the grass, `BTN.kick` (8) goes over the rival; `Man.flat` tells which one is under way. The computer uses both.
- **The strip.** All buttons stand on a strip of their own under the picture (`headball/keys.ts`, `view/Pad.tsx`, artwork `view/padArt.tsx`), moved
  with the key editor all arena games share since 2026-12-31 (`docs/GAME-KIT.md`). The player drags them; on another button they change places; they never overlap.
  Against the computer the match waits meanwhile.

### The players of head football
`python3 tools/games/headball/sculpt.py [ids… body]` (numpy, scipy, fast-simplification) sculpts 11 heads and one body as distance fields and writes
`assets/games/headball/{heads/*,body}.glb`. No outside and no generated model. Skin, hair, shirt and shorts are coloured on the phone (`view/figure.ts`, `skins.ts`): the vertex colour is a shade,
`_PART` says whose colour it takes. No skeleton: arms and boots are moved in code, the mouth is closed and opened by `view/face.ts`, eyes follow the ball. They travel in one pack (`assets/packs/headball.bin`, after a change `node tools/packs.mjs`); a match reads the two heads it needs.

## Rules the server enforces
- Inputs are cleaned (`clean`): whole numbers in range or nothing. A mallet has a top speed and cannot leave its half, whatever the phone says.
- 75 messages a second (bursts of three times that), 8 KB a message, 16 matches being played and 30 spectators a match. More: `server_busy`.
- Only the players of a running session move something; only who joined the room as a spectator watches (`supabaseAdmit` reads `me` of `game_state`; a public room can be read by everybody, that is no seat).
- What the state of a duel hides from the phones: the random numbers to come and when the next extra appears (`UNKNOWN`); a phone never makes up an extra by itself.
- Everything about cheating, the attacks and what is still possible: `docs/ANTI-CHEAT.md`.
- Results stay in memory for 15 minutes. **After a restart of the server a running match starts again from 0 : 0**; a match whose result never arrives ends without a winner
  (`how: 'lost'`), the referee stops waiting about 3 minutes after the time that the match could have taken.

## Hosting
**The app plays on Cloudflare (`docs/GAMES-SERVER.md`): one object per game room, no limit of 16 matches, no waking up, results kept for 30 minutes.** The way back is the Render service `nightfall-server` (`render.yaml`, an old name kept for its address; `autoDeploy` from `main`). Its free plan sleeps after 15 minutes without visitors: the first match shows
"the server is waking up" for up to a minute. Addresses: app `EXPO_PUBLIC_GAMES_URL` (all games) or `EXPO_PUBLIC_ARENA_URL`, function `ARENA_URL`; the defaults are the Cloudflare server.
`/status` shows `arena: { matches, connections }`.

## Tests
- `kit/arena/__tests__/cheat.test.ts`: the cheats, over every arena game (a new game must be entered there); `node tools/games/cheat-arena.mjs`: the same against the real Worker and a real database.
- `src/features/games/kit/arena/__tests__/arena.test.ts`: simulations, matches, prediction with a 120 ms line, two phones and the hub with a broken line, who may join, the referee.
- `src/features/games/games/headball/__tests__/headball.test.ts`: the two shots, the strip on every screen size, every head with its parts and size.
- `party.test.ts` (same folder) and `games/{korebe,dragon,hideseek,giantball,dodgeball,copsrobbers,balloons}/__tests__/*.test.ts`: seven seats, who leaves, what each seat is told, late spectators, the referee.
- `node tools/games/arena-live.mjs 16 60` (a third word = only these games, e.g. `3 30 hideseek,dodgeball`): the built server process, a pretend Supabase, real WebSockets, sixteen matches at once (the nine games in turn, five or six people in the last seven); prints the server's CPU. A match of Gemideki Hain needs up to ten minutes; `3 60` leaves the later games out.
- `supabase/verification/local_referee.sh hockey headball korebe starship dragon hideseek giantball dodgeball copsrobbers balloons`: result, double reports and rewards in a real Postgres.

## Looks since 2027-01-02
- **Hava Hokeyi** stands in a real arcade: a room with machines, lamps and a floor, worked out in Blender (`tools/games/hockey/hall.py <work>`) and drawn as one picture behind the table (`hockey/view/hall.ts`); the neon takes the mood of the table. Sideways the picture fills the whole screen.
- **Kafa Topu**: players of stiff pieces in one drawing (`kit/stage/rigid.ts`), flags in one drawing, and the app's own two avatars in the stands (`kit/stage/crowd.ts`, pictures by `tools/games/crowd/`). Yakan Top and Basket Atışı have the same people.
- No rings under the feet of anybody (RULES.md J.30).
