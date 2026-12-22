# Arena: two-player games of reflexes (Hava Hokeyi, Kafa Topu)

These games need a simulation that never stops, so they do not run in the Edge Function. They run on the **arena**, a second, separate part of the
NIGHTFALL server process (`server/nightfall/src/arena.ts`; WebSocket `/arena`). Lobby, invitations, quick match, results and rewards stay with the platform.

| Step | Who |
| --- | --- |
| Room, ready, start | Supabase, as in every room game; `game-referee` opens the match (`kit/arena/referee.ts`, game flag `arena: true`) |
| Joining | The phone sends its login and its room. The arena asks Supabase **with that login** (`/auth/v1/user`, `rpc/game_state`) who this is, who plays and by which rules |
| Playing | Arena: 60 steps a second, 30 pictures a second to the phones. The phones send only inputs (where the finger points, which buttons are held) |
| The end | `game-referee` asks the arena itself: `GET /arena/result?session=<id>`. What a phone reports is only a hint to look |

## The pieces (`src/features/games/kit/arena/`)
- **`types.ts`**: `ArenaSim` = `create, clean, step, snap, points, bot, stats`. A simulation is pure, deterministic (`+ - * /`, `sqrt`, `kit/physics/num.ts`) and its state is plain JSON.
- **`match.ts`** `ArenaMatch`: seats, countdown, pause when a line breaks, walkover (45 s to come at the start, 20 s to come back), the queue of inputs. A burst of
  inputs never gains extra steps.
- **`predict.ts`**: `Predictor` shows my own move at once and corrects itself softly when the server disagrees; `Solo` is the match against the computer, without any
  network. Goals and other important events are told only when the server has confirmed them.
- **`link.ts`** `ArenaLink`: the connection with reconnecting; **`useArena.ts`**: the hook for a screen (`hud` for React, `frame()` for the 3D scene);
  **`ArenaCards.tsx`**, **`HoldButton.tsx`**: clock, waiting card, statistics, big buttons that work with several fingers.

## Rules the server enforces
- Inputs are cleaned (`clean`): whole numbers in range or nothing. A mallet has a top speed and cannot leave its half, whatever the phone says.
- 75 messages a second (bursts of three times that), 8 KB a message, 16 matches being played and 30 spectators a match. More: `server_busy`.
- Only the two players of a running session move something; everybody else in the room watches.
- Results stay in memory for 15 minutes. **After a restart of the server a running match starts again from 0 : 0**; a match whose result never arrives ends without a winner
  (`how: 'lost'`), the referee stops waiting about 3 minutes after the time that the match could have taken.

## Hosting
The Render service of NIGHTFALL (`render.yaml`, `autoDeploy` from `main`); nothing to set up. The free plan sleeps after 15 minutes without visitors: the first match shows
"the server is waking up" for up to a minute. Addresses: app `EXPO_PUBLIC_ARENA_URL`, function `ARENA_URL`; both have the deployed server as their default.
`/status` shows `arena: { matches, connections }`.

## Tests
- `src/features/games/kit/arena/__tests__/arena.test.ts`: simulations, matches, prediction with a 120 ms line, two phones and the hub with a broken line, who may join, the referee.
- `node tools/nightfall/arena-live.mjs 10 60`: the built server process, a pretend Supabase, real WebSockets, ten matches at once; prints the server's CPU.
- `supabase/verification/local_referee.sh hockey headball`: result, double reports and rewards in a real Postgres.
