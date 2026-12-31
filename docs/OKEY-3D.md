# The Okey table, flat and in 3D

Status (2026-12-31): **rebuilt**, `WEB_TESTED` on this machine (desktop Chromium). **Not tried on a phone** (`DEVICE_TESTED` is not claimed). The owner found the
old table ugly in 2D and 3D, was shown drafts, corrected the 101 cloth with a picture of the real game and approved ("Tamam uygula bu şekilde merge et").
Rules, bots, servers and database are not touched by any of this: `docs/OKEY.md`.

## 1. One layout for both pictures
`client/tableLayout.ts` is pure: from the size of the screen, its safe edges, the mode (classic or 101), the helper and "only watching" it gives every rectangle: my rack and
its thirty places, the buttons beside it, the four people, the piles, the indicator, the turn note, the 101 cloth with its cells. The flat table and the 3D table read
the same rectangles; **people, words and buttons are the same React Native parts over either picture** (`components/TableView.tsx`, `Person.tsx`). So the two never
disagree about where something is, and a person who switches finds everything in its place. The classic table does not depend on whose turn it is; 101 has two states (section 2a).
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
- Çift Diz left and Seri Diz right of the rack, only on assisted tables. The rack keeps 15 places a shelf (the owner's pictures have 16).
- Not shown any more: how many tiles the others hold, the words under indicator and pile (screen readers still get the pile).
- The 3D table has the same parts, but its cloth keeps the smaller size.

## 3. The classic table
A wide table: draw pile and indicator in the middle, a small fan of the last thrown tiles in each corner, the okey named in words under the indicator.

## 4. The flat table
`TableCloth.tsx` (wooden rim, brass line, blue cloth, stitched flower, cells of 101), `RackView.tsx` (walnut, brass ends), `OkeyTile.tsx` (ivory tile on the rack; `LaidTile` small on the
cloth), `MeldsView.tsx`, for 101 `PlusParts.tsx`. Colours only in `components/art.ts`; worn looks of the store (tile, rack, cloth) in `skins.ts`.

## 5. The 3D table
| Part | File | Notes |
| --- | --- | --- |
| Where things lie | `render3d/tableScene.ts` | Metres on the cloth, cameras. Pure, tested |
| Rack | `render3d/rackShape.ts` | The classic wedge, dark oak, brass ends. Pure, tested |
| Tile faces | `render3d/atlas.ts`, `assets/okey/tiles_atlas.png` | 2048 x 2576: faces for the rack, back, side, and narrower faces for the tiles laid on the cloth |
| Scene | `render3d/scene.ts` | three.js; table, racks and tiles are made in code, one `InstancedMesh` for the table's tiles, one for my rack |
| Movement | `render3d/tween.ts`, `intro.ts` | Flights, slides, the deal, the turn of the indicator; the switch from 2D to 3D |
| Pictures | `render3d/assets.ts` | Atlas, oak, felt, flower, the coffeehouse behind the table. Licences: `assets/okey/THIRD_PARTY.md` |
| View | `components/Table3D.tsx` | Draws when something changes, frame by frame only while something moves. A failure changes to 2D with a note |

- **Classic** is seen from my seat (`planCamera`, 52 degrees down): the camera is solved so that the table fills the space between the top of the screen and my rack, and the tile I
  may take is not behind my own picture. The labels hang on the places the scene reports (`SceneHits`).
- **101** is seen almost straight from above (`boardCamera`, 79 degrees, a narrow lens) and every tile is put **exactly under the rectangle the layout gives it** (`onCloth` finds
  the point of the cloth behind a point of the screen). Touch places are the layout's, the picture is 3D.
- My rack is a scene of its own, drawn over the foot of the picture, and fills the rectangle of the flat rack.
- Neutral tone mapping, so ink and cloth keep their colours. No shadow maps: contact shadows are painted.
- A finger touches invisible React Native places (`Rack3DTouch.tsx`), never the scene.
- **A tile that is let go moves from the finger straight to where it belongs** (`components/useCarry.ts`, the same for the flat rack): its place on the rack, or the place for thrown tiles, where it waits
  for the server's answer (2.5 s, then back to the rack). It is never put back first: until 2026-12-31 it was, and the owner saw it jump to its old place and back on the phone.
- Reduce Motion jumps to the end of every movement.

Counted on the web build at 844 x 390 (not measured on a phone): classic 23 draw calls and 29,000 triangles, 101 with a full cloth 11 draw calls and 26,000.

`python3 tools/okey/build_okey3d_assets.py` writes the pictures of `assets/okey/`. The store's photographs are taken in this scene (`tools/store-pictures/`, counters `okey_*`): take them
again after a change of the table.

## 6. What was checked
- Unit tests: `client/__tests__/{layout,meldGrid,turnColor}.test.ts`, `engine/__tests__/openings.test.ts`, `render3d/__tests__/{render3d,tween}.test.ts`.
- Desktop Chromium on the web build: 640x360, 667x375, 844x390, 915x412 and 1133x744, classic and 101 with an empty, half full and full cloth, flat and 3D; whole turns of 101 played in both (draw,
  move a tile, add to a group, throw by tap and by drag, the computer's turns); worn looks; the lowest quality; Arabic, Russian, French, Indonesian, Portuguese, Hindi and
  Vietnamese beside Turkish.
- **Not checked:** any phone, notches on a real screen, Safari, a table with real people after this change.

## 7. History
- 2026-12-21: first 3D table (PR #125 to #127): a table model generated with Meshy, everybody's groups in front of their own rack, a camera that went close to another player's groups, a room painted in
  code. 2026-12-31: replaced by the above. The model (`table.glb`, `table.jpg`), the rack wood and the close look are gone; with the cells of 101 the same in both pictures nobody has to go close.
  Chairs and seated avatars stay out (the owner, 2026-12-21; RULES.md M). The old plan and the Meshy task ids are in the git history of this file.
