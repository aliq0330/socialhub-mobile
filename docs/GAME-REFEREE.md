# Referee games: one rule book for server, phone and tests

Games without real-time movement do not have their rules in SQL (the three of Phase 7 followed on 2026-12-25: Bil Bakalım, Kelime Zinciri, Hafıza). Each has one pure TypeScript engine (`games/<id>/engine/engine.ts`,
interface `RefereeGame` in `referee/types.ts`) that is run in three places:

| Where | What runs it |
| --- | --- |
| Online rooms | Edge Function `game-referee` (`supabase/functions/game-referee/`), bundle built by `npm run referee:build` |
| Against the computer | `referee/local.ts` on the phone (`solo/PracticeScreen.tsx`) |
| Tests | `node --test`, and `supabase/verification/local_referee.sh` against a real Postgres |

**All games but the arena ones** run the same engines on a table server with a permanent line (`docs/TABLE-SERVER.md`, 2026-12-25); this function is their way back:
`referee_open` says who holds a match, and the function takes it back when a phone cannot use the line.

**`onlineOnly`** in a manifest: a referee game without a match against the computer and without a settings page of its own (Bil Bakalım, Kelime Zinciri, Hafıza). Their engines are in
`games/serverGames.ts`, not in `games/referees.ts`: that list is part of the app, and with the questions in the app anybody could read the answers.
Content: `tools/games/content.py` (questions) and `tools/games/words/` (dictionaries), then `npm run referee:build`; in a chat İsim Şehir and Çiz ve Tahmin Et have engines of their own
(`games/chatEngines.ts`, `docs/CHAT-GAMES.md`). Add questions at the end of the list (running matches know them by their place).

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

## A game in a chat
`{chat: <message id>}` in place of `room` (`docs/CHAT-GAMES.md`): the same engines through `chat_judge_open` / `chat_judge_commit`. Two differences (`games/chat/engine/judge.ts`): a round played alone
draws its chance from the seed of the message, so everybody gets the same course and the round can be replayed; a board in turns has no clock of the engine, the database gives a day for every turn.

## Empty chairs and live pictures
- `cpu:n` ids inside a state are chairs played by the engine itself (Batak, Vampir Köylü): the engine moves them on `timeout`, so any phone's tick keeps them going.
- **Live drawing (Çiz ve Tahmin Et):** the lines never go through the referee. The one who draws broadcasts on the private topic `game:<room>:draw:<their id>` through the relay on Cloudflare (`docs/ROOMS-SERVER.md`)
  (`gamesService.drawing`; policy `can_use_draw_topic`: only that person sends, only the room receives), in packets of new points every 110 ms and the whole sheet every
  4 s for late joiners and lost packets. `view/ink.ts` checks everything that arrives. The word, the guesses and the points are the referee's alone.
- Against the computer the phone looks at the drawing with a small network (`view/recognise.ts`, trained by `tools/games/sketch/`); nothing is sent anywhere.

## Games with physics (Bilardo, Mini Golf, Basket Atışı)
- The referee and every phone run the **same small steps** (`games/<id>/engine/physics.ts`). A simulation uses only `+ - * /`, `Math.sqrt` and the `sin` / `cos` of
  `kit/physics/num.ts`: the functions of `Math` differ in their last digit between V8, Hermes and JavaScriptCore, and billiards magnifies it.
- A move is only what the hand did (direction, strength, spin, moment), in whole numbers. The phone plays its own move at once; the referee plays it again and decides.
- **Bilardo** has turns. **Mini Golf** and **Basket Atışı** have none: everybody plays at the same time. Their moves carry `tick` / `t`, the moment the player saw (sails, swinging
  hoop); the referee accepts it only near its own clock. Basket Atışı sends the throws of a slow line several at once (`{ from, throws }`; `from` makes a repeated message harmless).
- Computers in such games have no clock either: a move that comes too early is refused (`too_fast`) and tried again. Their thinking time goes on when others move.

- **Bowling** has no turns either: everybody bowls the same frame at the same time, each on an own lane. The phone sends only `{ x, aim, power, spin }`; ball, pins, oil and gutters
  are run again by the referee (240 steps a second). The lane is drawn shorter than it is (`SHORT` in `view/scene.ts`), so scene places are not engine places.

## Sides
A game with sides names the winners in its last step (`Step.winners`: Batak in pairs, Vampir Köylü, Yasak Kelime, Gemideki Hain, Dev Top, Yakan Top, Hırsız Polis, Balon Savaşı). They reach the database as `state.winners` and `_game_finish`
(migration `20270107000000_team_wins.sql`) writes `win` for each of them, `loss` for the others. Without the list the best score wins and an equal best score is a `draw`.
Before this every side that won together was recorded as a draw, so its "win" missions never moved.

## Names of events
`Step.event` must match `^[A-Z_]{3,40}$` (check of `game_events.type`): any other name makes the database refuse the move. `referee/__tests__/events.test.ts` plays every game and looks.

## Games of reflexes (Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Hangisi Sahte?, Dev Top, Yakan Top, Hırsız Polis, Balon Savaşı)
They run on the arena server (docs/ARENA.md). Their referee game has `arena: true`: it starts the match and later books the result, which the function fetches from the arena itself
(`ctx.report`) when a phone says the match is over, when the time is up or when somebody left. The phones' own numbers are never used.

## A new game
1. `engine/engine.ts` with `init, act, timeout, leave, view, bot`; tests with `seeded`, `makeMatch`, `playOut` (`referee/__tests__/support.ts`).
2. One line in `games/referees.ts`, `definition.ts` with `referee: true`, one line in `games/definitions.ts`.
3. A migration `..._games_wave<n>.sql` with the row in `games` (manifest with `"referee": true` and the settings) and the reward policy; its rollback.
4. The screen (docs/GAME-KIT.md), then `npm run referee:build`; a test fails when the bundle is older than the engines.

## Who may write to whom
A game with `talk()` has its word told to the database after every step (`game_talk_set`), by this function or by the games server: `docs/MATCH-TALK.md` §3.
