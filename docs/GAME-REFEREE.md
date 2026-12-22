# Referee games: one rule book for server, phone and tests

Turn-based games made after Phase 7 do not have their rules in SQL. Each has one pure TypeScript engine (`games/<id>/engine/engine.ts`,
interface `RefereeGame` in `referee/types.ts`) that is run in three places:

| Where | What runs it |
| --- | --- |
| Online rooms | Edge Function `game-referee` (`supabase/functions/game-referee/`), bundle built by `npm run referee:build` |
| Against the computer | `referee/local.ts` on the phone (`solo/PracticeScreen.tsx`) |
| Tests | `node --test`, and `supabase/verification/local_referee.sh` against a real Postgres |

## A move
1. The phone calls the function with the room id and `{ actionId, action }`. The function checks the session itself.
2. `referee_open` (service role only) returns the state, the seats and the server's time.
3. The engine decides: next state, phase, deadline, scores, event, done. Random numbers come from the function's secure generator.
4. `referee_commit` writes it under a row lock **only if the version is still the one that was read**; otherwise the function reads and decides again.
   The same `actionId` never counts twice.
5. The database writes the views. Everybody reads only `state.views[<own id>]`; spectators read `views._`. Hidden things (ships, words, hands) are never
   in somebody else's view (`view()` of the engine, tested per game).

A call without an action is a **tick**: when a deadline has passed, any phone in the room may ask the referee to go on (`useGameRoom`, spread out by seat).
The function checks the deadline by the server's clock, so an early tick does nothing.

## Empty chairs and live pictures
- `cpu:n` ids inside a state are chairs played by the engine itself (Batak, Vampir Köylü): the engine moves them on `timeout`, so any phone's tick keeps them going.
- **Live drawing (Çiz ve Tahmin Et):** the lines never go through the referee. The one who draws broadcasts on the private topic `game:<room>:draw:<their id>`
  (`gamesService.drawing`; policy `can_use_draw_topic`: only that person sends, only the room receives), in packets of new points every 110 ms and the whole sheet every
  4 s for late joiners and lost packets. `view/ink.ts` checks everything that arrives. The word, the guesses and the points are the referee's alone.
- Against the computer the phone looks at the drawing with a small network (`view/recognise.ts`, trained by `tools/games/sketch/`); nothing is sent anywhere.

## A new game
1. `engine/engine.ts` with `init, act, timeout, leave, view, bot`; tests with `seeded`, `makeMatch`, `playOut` (`referee/__tests__/support.ts`).
2. One line in `games/referees.ts`, `definition.ts` with `referee: true`, one line in `games/definitions.ts`.
3. A migration `..._games_wave<n>.sql` with the row in `games` (manifest with `"referee": true` and the settings) and the reward policy; its rollback.
4. The screen (docs/GAME-KIT.md), then `npm run referee:build`; a test fails when the bundle is older than the engines.
