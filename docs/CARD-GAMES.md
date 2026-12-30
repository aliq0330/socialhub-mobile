# The 3D card games: King, 51, Blöf

Added 2026-12-23 (third wave of the owner's list, second part; migration `20270121000000_games_wave11.sql`). Three referee games (`docs/GAME-REFEREE.md`) on the round table of the
board games (`docs/BOARD-GAMES.md`), where every card, my own hand included, is three-dimensional: it flies, bends in the air and lands with its shadow. (Pişti, Batak and Renk
Fırtınası are drawn flat and stay so.) Since 2026-12-25 the online matches of all six card games run on the table server (`docs/TABLE-SERVER.md`).

| | King (`king`) | 51 (`rummy51`) | Blöf (`bluff`) |
| --- | --- | --- | --- |
| Players | 2 to 4; the computer fills the empty chairs up to four | 2 to 4 | 2 to 6 |
| Room settings | 2, 3 or 5 choices each; time | 1, 3 or 5 hands; time | 1, 3 or 5 rounds; time |
| Hidden | the others' cards | the others' cards, the stock | the others' cards **and the pile** (`view` gives only its size) |
| Computer (`engine/think.ts`) | counts what is out, dodges penalties, chooses its contract from its hand | solves its hand for the best melds, watches what fits on the table | lies more when it must, calls by how many of the rank it can account for |

## Rules that are easy to get wrong
- **King:** whoever's turn it is sees the cards first and then chooses. Penalties (`PENALTIES`, `WORTH`): a trick −50, a heart −30, a man (king or jack) −60, a queen −100, the king of hearts
  (Rıfkı) −320, each of the last two tricks −180; trumps +50 a trick. How often each may be chosen: `PLANS`. The exact numbers are the ones in `king/engine/rules.ts`.
- **51:** two packs, two jokers, 14 cards (15 for the first). The first melds of a hand must be worth at least 51. The last thrown card may only be taken by somebody who uses it in the same
  turn (`usable`, `take`, `back`). One card always stays to be thrown. A joker on the table can be taken back for the card it stands for. Who never opened pays 100; otherwise what is left in the
  hand counts (joker 25, ace 11, pictures 10). The lowest penalty wins, so the scores sent to the platform are negative.
- **Blöf:** the rank stays until somebody calls or everybody passes; two jokers are always true. For 2.2 seconds after cards were laid nobody may lay more (`GUARD_MS`, `too_early`), so that everybody can
  call. The last cards of somebody can be called for 7 seconds (`LAST_MS`), or until all others have said "I believe it". A round of more than 90 plays goes to the fewest cards.

## Where things are
- `games/<id>/engine/`: pure rules, tested by whole matches of the computer; `<Name>View.tsx`; `view/layout.ts`: where everything lies (pure numbers); `view/shown.ts` (King, Blöf): what is
  shown while the events of a move still play; `rummy51/view/hand.ts`: the order of my cards.
- **`kit/cards3d/`**, the shared table:
  - `places.ts`: `Card3` = one card and where it should be. `table`: x, z, height, turn, lean; `hand`: a place on the screen in points. The same `key` at another place makes the card fly there.
    `rack` (a fan of backs held by somebody), `handSpots` (my hand in one curved row or two or three straight ones), `chance` (untidy piles that do not jump about).
  - `table.ts` `createCardTable`: all cards are **one** draw call, their shadows a second, their glow a third. My hand hangs before the camera, so it is as sharp as the screen. Touch: a tap or a drag
    on the hand (`tap`, `carry`, `drop`), a tap on a `live` card of the table.
  - `CardStage.tsx`: the React side: bars, name plates at the chairs (`chairs`: points of the table, hidden while the camera moves), my strip, questions over the table. A game only says where cards
    are (`cards(geo)`).
  - `ChairTag.tsx`: the plate of a player; its badge says what counts (tricks, cards left).
  - `sheets.ts`: the pictures in `assets/games/cards/`: seven faces (`face_<look>.jpg`, 9 × 6 cards) and all backs in one (`backs.jpg`), rendered from the app's own `CardFace` / `CardBack` drawings by
    `tools/games/cards/build.mjs`. **After a change in `kit/cards/styles.ts` or in the drawings run it again.**
- Rooms, table tops, seat camera, plates: `docs/BOARD-GAMES.md`.

## What the store sells
Card faces and backs, places and table tops: 17 or 18 goods and three victory shows per game. Faces and backs are the ones of Pişti and Batak, but belong to each game separately (`docs/GAME-STORE.md`).

## What it costs
Desktop Chromium, software WebGL: 5 to 7 draw calls, about 22 000 triangles with some seventy cards on the table. Pictures are drawn only while something moves (a glowing card keeps it moving).
**No phone has run them.**

King's table of the hands played so far is the scoreboard since 2026-12-30 (`docs/MATCH-TALK.md`); its own button and sheet are gone.
