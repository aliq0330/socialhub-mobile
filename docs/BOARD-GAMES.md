# The board games: Dama, Dörtle, Mangala, Domino

Added 2026-12-23 (third wave of the owner's list; migration `20270120000000_games_wave10.sql`). Four referee games (`docs/GAME-REFEREE.md`) that share one way of being seen: a
round table in a real room, the 3D picture fills the whole screen, and the players float over it on glass plates.

| | Dama (`checkers`) | Dörtle (`fourup`) | Mangala (`mangala`) | Domino (`domino`) |
| --- | --- | --- | --- | --- |
| Players | 2 | 2 | 2 | 2 to 4, or two pairs |
| Room settings | Turkish or diagonal rules, time | 1, 3 or 5 rounds; frame 7×6, 8×7, 9×7; time | 1, 3 or 5 sets, time | draw or block, goal 25 to 150, alone or in pairs, time |
| Hidden | nothing | nothing | nothing | the tiles of the others and the stock (`view`) |
| Computer (`engine/think.ts`) | alpha-beta over whole chains | alpha-beta over bit boards | alpha-beta, extra turns included | weighs pips, doubles, what the others have shown they lack |

## Rules that are easy to get wrong
- **Dama, Turkish:** men step forward or sideways, never diagonally; taking is a must and the way that takes the most men must be played; a king flies; men are taken off one by one during a
  chain, so a square freed on the way may be used. One man against one king or man each: draw. Three times the same position or 60 plies without a capture or a man's step: draw.
- **Dama, diagonal:** the international rules on 8×8 (flying kings, the most men must be taken, taken men leave the board only after the chain).
- **Dörtle:** whoever lost a round begins the next one. A round is 7 seconds of looking (`BREAK_MS`), or until both press on.
- **Mangala:** the Turkish championship rules: the first stone stays in its own hollow (a single stone moves on), the treasure of the other is skipped; last stone in my treasure: again;
  last stone makes a hollow of the other even: I take it; last stone in an empty hollow of mine opposite a filled one: I take both; who runs dry takes what the other still has.
- **Domino:** the highest double opens; who cannot play draws (or passes: the referee does it); a blocked hand goes to the lowest side, a tie to nobody. In pairs both hands count.

## Where things are
- `games/<id>/engine/`: pure rules, tested by whole matches of the computer (`__tests__/`); `view/scene.ts`: the 3D scene; `skins.ts`: the looks the store sells; `<Name>View.tsx`.
- **`kit/stage/room.ts` + `rooms.ts`**: ten rooms (`assets/games/rooms/`, made by `tools/games/rooms/build_rooms.py` from Poly Haven panoramas, blurred like the background of a lens). One picture is
  the background, the reflections and the ambient light. `lightRoom(renderer, scene, id, { front, wide, lift, dim })`; the key lamp stands behind the table, `front` is a lamp at my shoulder.
- **`createRoundTable`** (`kit/stage/table.ts`): ten table tops (`tables.ts`) with a turned edge and two lines of brass.
- **`makeFinish`** (`finish.ts`): one description (`color`, `rough`, `metal`, `glass`, `grain`) for wood, stone, metal, glass and lacquer. `glass` is a trick of two passes of light, not real refraction.
- **`createSeatCamera`** (`seatCamera.ts`): fits the corners of what must be seen into the part of the screen the plates leave free (`pad`), walks back when the table grows.
- **`HudStage`, `PlayerPlate`, `RoundCard`** (`kit/`): the plates; the card after a round lifts the picture so that the winning line stays in sight.
- `tools/games/ornaments/build.mjs`: the inlay (tulip border, corner, rosette, star) and the digits of Mangala, drawn as SVG in this repository.

## What it costs
Desktop Chromium, software WebGL, high quality: 7 to 18 draw calls, 10 000 to 147 000 triangles a picture, no shadow maps. Pictures are drawn only while something moves. **No phone has run them.**
