# Şehrin Sahibi (City Tycoon)

A property game for two to six people on a 3D board: a tour of Türkiye. Roll two dice, buy cities, let them grow from a house to their landmark, collect rent. Added 2026-12-23 at the owner's request. Name,
board, prices, cards and rules of this version are our own; nothing is taken from a trademarked game.

## Rules in short
- 32 fields: 20 cities in 7 regions, 4 sights, 3 surprises, the tax office and 4 corners (start, storm, festival, airport).
- **Buy** land, or land with a house or a block at once. On every later visit to an own city it grows one step: house, block, tower, landmark.
- **Rent** grows with the step, doubles when the whole region belongs to one player, and doubles again in the city of the festival.
- **Take over:** who has paid rent may take the city for one and a half times its worth. A landmark cannot be taken (room setting).
- **Storm:** two turns of waiting; a double or ₺100 for shelter ends it. Three doubles in a row lead there, too. **Airport:** ₺50 to any field. **Tax:** a tenth of one's money, 50 to 300.
- Whoever cannot pay sells land; with nothing left to sell they are out.
- **Winning:** two whole regions, or all four sights, or the last one standing; otherwise the richest after the last round (10, 15 or 25).
- Room settings: rounds, money at the start, taking over, seconds per turn.

## Where things are (`src/features/games/games/estate/`)
| Part | File |
| --- | --- |
| The board, prices, rents, cards | `engine/board.ts` |
| Rules (pure; phone, referee and tests use the same) | `engine/engine.ts`; computer players `engine/think.ts` |
| How long everything is shown | `engine/pace.ts` (the clock and the computer wait for it) |
| Scene and camera | `view/scene.ts`; places `places.ts`, water `sea.ts`, coins and trails `bits.ts`, the town of the fitting room `showcase.ts` |
| Money and land step by step while events are played | `view/replay.ts` (a test proves that it ends where the referee is) |
| Screen | `EstateView.tsx`, `view/{Deed,LevelIcon}.tsx` |

The referee (`docs/GAME-REFEREE.md`) rolls the dice and draws the cards; nothing is hidden, so everybody sees the whole match.

## Models (`tools/games/estate/`)
Everything is modelled in code with Blender: 24 landmarks and sights (`landmarks.py`), buildings, nine figures and corners (`pieces.py`), the relief map (`turkey.py`, outline from Natural Earth). Soft light is worked
out beforehand and stored in the corners' colours, so there are no textures and no shadow maps.
```bash
npm pack world-atlas@2.0.2                      # in an empty directory, unpack it
python3 tools/games/estate/build.py <dir>/package/countries-50m.json   # -> assets/games/estate/estate.glb (needs Blender's bpy)
python3 tools/games/estate/board.py             # -> assets/games/estate/board.png (the print of the fields)
```
A fully built board is 88,000 triangles in 56 draw calls (measured in desktop Chromium); only what stands is drawn.

## Store
Figures, boards, seas, dice, tables and trails (23 goods), 3 victory shows, 3 titles, 3 badges, 9 missions, 10 achievements: `docs/GAME-STORE.md`, migration `20270110000000_games_wave9.sql`.

## Checked
Engine, replay and place tests; whole matches of 2, 4 and 6 through the real referee in a local Postgres; whole matches in desktop Chromium at 320, 390 and 1024 wide.
**Not checked:** a phone (speed, touch), a live match between real people, the sounds by ear.
