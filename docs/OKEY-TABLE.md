# The Okey table

The table is **flat only**: the owner had the 3D table taken away on 2026-12-31 (section 7). Do not bring it back unasked.

Status (2026-12-31): **rebuilt**, `WEB_TESTED` on this machine (desktop Chromium). **Not tried on a phone** (`DEVICE_TESTED` is not claimed). The owner found the
old table ugly in 2D and 3D, was shown drafts, corrected the 101 cloth with a picture of the real game and approved ("Tamam uygula bu şekilde merge et").
Rules, bots, servers and database are not touched by any of this: `docs/OKEY.md`.

## 1. The layout
`client/tableLayout.ts` is pure: from the size of the screen, its safe edges, the mode (classic or 101), the helper and "only watching" it gives every rectangle: my rack and
its thirty places, the buttons beside it, the four people, the piles, the indicator, the turn note, the 101 cloth with its cells. People, words, buttons and tiles read these rectangles (`components/TableView.tsx`, `Person.tsx`).
The classic table does not depend on whose turn it is; 101 has two states (section 2a).
Tests: nothing overlaps and nothing leaves the screen on five phone sizes and a tablet, in both modes, with and without helper, playing and watching, on my turn and on another's.

## 2. The 101 cloth (the owner's reference picture)
- The cloth has **two halves, each 13 columns from left to right and 13 rows from top to bottom**; one group in a row, column = number (`client/meldGrid.ts`).
- **Pairs have their own place at the far right**: three lanes of 13 rows, one pair in a row.
- A brass line parts the two halves and the three places for pairs; there is no gap between them. The rules of the table, indicator, draw pile and my points stand in a narrow column between the numbers and the pairs.
- Sharing a row between groups, fewer rows and headings over the columns were tried and **refused by the owner**: do not bring them back.
- A coloured line under a group tells whose it is (`MELD_OWNER`), the same colour as the frame of that person's picture.
- 10,000 hands of the computer players: at most 22 groups (room for 26) and 29 pairs (room for 39).

## 2a. The 101 table around the cloth (2026-12-31, after three more pictures of the owner: "sen bizimkinin burdaki gibi yap", draft approved with "Tamam bu şekilde uygulamaya geçir")
`layout101` in `client/tableLayout.ts`, the parts in `components/PlusParts.tsx`.
- **Another's turn:** everybody has a long **name bar** (picture with corners, name, score): the two at the sides stand upright at the edge between the two thrown tiles of that side, the person across lies at the
  top, mine over my rack. Whoever plays has their bar **filled with their time**, which runs out of it (green, yellow, red: `turnColor.ts`).
- **My turn:** the bars go. The clock runs along the top with what to do now ("Sıra sende: bir taş at"; a tap opens the helper on assisted tables), Seri Aç, Çift Aç, Geri Topla and Taşları İşle stand where the
  next player's bar was, and **the cloth grows** to the left and down to the rack, the pairs to the right (`GrowingCloth`: the cells get their new size at once, a scale of 200 ms on the native side lets the picture grow into it; none with Reduce Motion).
- **What never moves:** rack, indicator, pile, the four thrown tiles, rules, points, arranging buttons, and the edge from which the cloth grows (tested).
- Thrown tiles: lower left is the one I may take, lower right is mine, upper right the next player's, upper left that of the person across.
- After opening, small tiles beside the bar say **what somebody opened with** ("102", for pairs "5×2"; `engine/openings.ts`, kept by the referee, so who comes back late sees it too; a match begun before this shows a tick).
- The balloon over the rack: blue = worth of the groups on my rack, green = enough to open, red = points I still hold after opening. With folding above 101 it shows "96/113".
- The rules in the middle column: four plates. Folding, extra penalties and records take the place of "no folding" and then of the helper's plate; the score card lists all of them.
- A tile looks the same on the cloth as on the rack: the okey golden with its own number, the false okey a star (2026-12-31, the owner: "hiçbir taş şekil değiştirmez"). Laying by hand and the green cells: `docs/OKEY.md`.
- Çift Diz left and Seri Diz right of the rack, only on assisted tables. The rack keeps 15 places a shelf (the owner's pictures have 16).
- Not shown any more: how many tiles the others hold, the words under indicator and pile (screen readers still get the pile).

## 3. The classic table
A wide table: draw pile and indicator in the middle, a small fan of the last thrown tiles in each corner, the okey named in words under the indicator.

## 4. The parts
`TableCloth.tsx` (wooden rim, brass line, blue cloth, stitched flower, cells of 101), `RackView.tsx` (walnut, brass ends), `OkeyTile.tsx` (ivory tile on the rack; `LaidTile` small on the
cloth), `MeldsView.tsx`, for 101 `PlusParts.tsx`. Colours only in `components/art.ts`; worn looks of the store (tile, rack, cloth) in `skins.ts`.

The stitched flower of the classic cloth is `assets/okey/ornament.png` (`python3 tools/okey/build_ornament.py`); oak and felt are the shared pictures of `assets/games/textures/`.

## 5. A tile under the finger
**A tile that is let go moves from the finger straight to where it belongs** (`components/useCarry.ts`): its place on the rack, or the place for thrown tiles, where it waits for the server's answer
(2.5 s, then back to the rack). It is never put back first: until 2026-12-31 it was, and the owner saw it jump to its old place and back on the phone. Reduce Motion jumps to the end of every movement.

**Store:** the goods (tile, rack, cloth) are drawn from their palettes (`shop/previewsArena.tsx`); the fitting room shows the real parts of the table (`components/OkeyDisplay.tsx`).

## 6. What was checked
- Unit tests: `client/__tests__/{layout,meldGrid,turnColor}.test.ts`, `engine/__tests__/openings.test.ts`.
- Desktop Chromium on the web build: 640x360, 667x375, 844x390, 915x412 and 1133x744, classic and 101 with an empty, half full and full cloth; whole turns of 101 played (draw,
  move a tile, add to a group, throw by tap and by drag, the computer's turns); worn looks; Arabic, Russian, French, Indonesian, Portuguese, Hindi and
  Vietnamese beside Turkish.
- **Not checked:** any phone, notches on a real screen, Safari, a table with real people after this change.

## 7. History
- 2026-12-21: first 3D table (PR #125 to #127): a table model generated with Meshy, everybody's groups in front of their own rack, a camera that went close to another player's groups, a room painted in
  code. 2026-12-31: replaced by the above. The model (`table.glb`, `table.jpg`), the rack wood and the close look are gone; with the cells of 101 the same in both pictures nobody has to go close.
  Chairs and seated avatars stay out (the owner, 2026-12-21; RULES.md M). The old plan and the Meshy task ids are in the git history of this file.
- 2026-12-31, later the same day: **the 3D table is removed** (the owner: "3d ile 2d birebir aynı olmuş 3d yi kaldır ozaman", then "1 ve 2 evet yap"). With it went `render3d/`, `Table3D`, `Rack3DTouch`, the 2D/3D
  switch in the table menu and in the settings, the coffeehouse picture and the store's photographs of that scene. They are in the git history before that change. The atlas of tile faces left the app for `tools/okey/tiles_atlas.png`: the okey tables of the venues are made with it (`tools/venues/game_tables.py`).
- 2027-01-01: the owner asked for a **new drawing** of a 3D table, on a canvas only (tiles laid as in 2D, "Büyüt" brings the camera to the cloth and the other racks leave the picture). Nothing in the app changed;
  it waits for the owner's word. Cameras and sizes: `PROJECT_PROGRESS.md` §10ja.
