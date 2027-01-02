# The Okey table

The table is **flat by default**; who wants it chooses the **3D table** in the settings of the game, page Görüntü, "Masa görünümü" (section 8). The first 3D table was taken away on 2026-12-31 (section 7); this one is a new one, asked for by the owner on 2027-01-01.

Status (2027-01-01): **rebuilt**, with themes, a chat panel, tiles carried in every direction and effects (sections 4a to 5a), `WEB_TESTED` on this machine (desktop Chromium). **Not tried on a phone** (`DEVICE_TESTED` is not claimed). The owner found the
old table ugly in 2D and 3D, was shown drafts, corrected the 101 cloth with a picture of the real game and approved ("Tamam uygula bu şekilde merge et").
Rules, bots, servers and database are not touched by any of this: `docs/OKEY.md`.

## 1. The layout
`client/tableLayout.ts` is pure: from the size of the screen, its safe edges, the mode (classic or 101), the helper and "only watching" it gives every rectangle: my rack and
its 32 places, the buttons beside it, the four people, the piles, the indicator, the turn note, the 101 cloth with its cells. People, words, buttons and tiles read these rectangles (`components/TableView.tsx`, `Person.tsx`).
The classic table does not depend on whose turn it is; 101 has two states (section 2a).
Tests: nothing overlaps and nothing leaves the screen on five phone sizes and a tablet, in both modes, with and without helper, playing and watching, on my turn and on another's.

## 2. The 101 cloth (the owner's reference picture)
- The cloth has **two halves, each 13 columns from left to right and 13 rows from top to bottom**; one group in a row, column = number (`client/meldGrid.ts`).
- **Pairs have their own place at the far right**: three lanes of 13 rows, one pair in a row.
- A bright line of the theme parts the two halves and the three places for pairs; there is no gap between them. The rules of the table, indicator, draw pile and my points stand in a narrow column between the numbers and the pairs.
- Sharing a row between groups, fewer rows and headings over the columns were tried and **refused by the owner**: do not bring them back.
- A coloured line under a group tells whose it is (`MELD_OWNER`), the same colour as the frame of that person's picture.
- 10,000 hands of the computer players: at most 22 groups (room for 26) and 29 pairs (room for 39).

## 2a. The 101 table around the cloth (2026-12-31, after three more pictures of the owner: "sen bizimkinin burdaki gibi yap", draft approved with "Tamam bu şekilde uygulamaya geçir")
`layout101` in `client/tableLayout.ts`, the parts in `components/PlusParts.tsx`.
- **Another's turn:** everybody has a long **name bar** (picture with corners, name, score): the two at the sides stand upright at the edge between the two thrown tiles of that side, the person across lies at the
  top, mine over my rack. Whoever plays, **a computer player too**, has their time running round the **frame of their bar** (green, yellow, red: `turnColor.ts`). A computer's clock is only a picture of its turn: it is counted on the phone from the moment the turn came to it.
- **My turn:** the bars go. The clock runs along the top with what to do now ("Sıra sende: bir taş at"; a tap opens the helper on assisted tables), Seri Aç, Çift Aç, Geri Topla and Taşları İşle stand where the
  next player's bar was, and **the cloth grows** to the left and down to the rack, the pairs to the right (`GrowingCloth`: the cells get their new size at once, a scale of 200 ms on the native side lets the picture grow into it; none with Reduce Motion).
- **What never moves:** rack, indicator, pile, the four thrown tiles, rules, points, arranging buttons, and the edge from which the cloth grows (tested).
- Thrown tiles: lower left is the one I may take, lower right is mine, upper right the next player's, upper left that of the person across.
- After opening, small tiles beside the bar say **what somebody opened with** ("102", for pairs "5×2"; `engine/openings.ts`, kept by the referee, so who comes back late sees it too; a match begun before this shows a tick).
- The balloon over the rack: blue = worth of the groups on my rack, green = enough to open, red = points I still hold after opening. With folding above 101 it shows "96/113".
- The rules in the middle column: four plates. Folding, extra penalties and records take the place of "no folding" and then of the helper's plate; the score card lists all of them.
- A tile looks the same on the cloth as on the rack, the false okey a star (2026-12-31, the owner: "hiçbir taş şekil değiştirmez"). **The okey lies on the cloth face down and white**, a thin frame and a paw on it (2027-01-01, the owner: "okey yere açınca yine istakadaki gibi ters dursun beyaz olsun"). Laying by hand and the green cells: `docs/OKEY.md`.
- Çift Diz left and Seri Diz right of the rack, only on assisted tables. **The rack has 16 places a shelf** (2027-01-01, the owner), a small gap between the tiles, and is no longer than before; a rack kept on the phone from before gets its new places at the end of the shelves (`keptRack`).
- Not shown any more: how many tiles the others hold, the words under indicator and pile (screen readers still get the pile).

## 3. The classic table
A wide table: draw pile and indicator in the middle, a small fan of the last thrown tiles in each corner, the okey named in words under the indicator.

## 4. The parts
`TableCloth.tsx` (cloth of the theme **to all four corners**: no rim and no line at the very outside, the owner, 2027-01-01), `RackView.tsx` (a rack closed on all sides, with a well and a lip for each shelf), `OkeyTile.tsx` (ivory tile with
a paw under the number; `TileBack`; `LaidTile` small on the cloth), `MeldsView.tsx`, for 101 `PlusParts.tsx`, `OkeyIcon.tsx` (our own two-coloured icons: cat on the podium, bubble with ears, gear with a paw, cat door ...),
`MenuCard.tsx`, `TalkPanel.tsx`, `Said.tsx`, `DrawTile.tsx`, `Trail.tsx`, `Effects.tsx`. What is the same in every theme (ink of the tiles, signs, colours of the owners) is in `components/art.ts`, everything else in `themes.ts`.

The stitched flower of the classic cloth is `assets/okey/ornament.png` (`python3 tools/okey/build_ornament.py`), the flame of a throw that costs `flame-out.webp` and `flame-in.webp` (`python3 tools/okey/build_flame.py assets/okey`); the felt is the shared picture of `assets/games/textures/`.

## 4a. Themes (the owner, 2027-01-01: "okey oyununun teması kahverengi olmasın", "Varsayılan catpa moru olsun")
- One theme colours **everything**: cloth, field, rack, buttons, icons, score card, menu, chat, settings, back of the tiles, effects (`themes.ts`, `useOkeyTheme`, `useThemed`, `lookOf` for sheets and settings).
- **Catpa moru** is everybody's and free. Sold as `cloth`: Turkuaz, Gece Mavisi, Zümrüt, and the cloths from before (green, burgundy, violet, black, gold), each grown into a whole theme. Nobody lost a thing they had bought.
- A rack or tiles worn on their own go over those of the theme. **No brown** (`__tests__/themes.test.ts` refuses it, and asks 4.5:1 for every word in every theme).

## 4b. Menu and chat
- The three dots hold two things: game settings and leave the table. The card opens to the side that has room (`menuAt`): to the right in classic, where the button stands at the left edge, to the left in 101 (until 2027-01-02 it was cut off in classic). The score card has its own button (on my turn in 101: the plate with the hand).
- **The chat is a panel at the right**, the table stays visible: three tabs at the far right (stickers, ready words, the conversation), close above them, text field and send always below. What somebody says stands **beside their
  name** for a moment, a sticker as a picture. Against computers what one writes stays on the phone and the panel says so (`useMatchChat`, `docs/MATCH-TALK.md` §3a); there is nobody to report. Stickers are those of the chat module (`chat/public`).

## 5. A tile under the finger
**A tile that is let go moves from the finger straight to where it belongs** (`components/useCarry.ts`): its place on the rack, or the place for thrown tiles, where it waits for the server's answer
(2.5 s, then back to the rack). It is never put back first: until 2026-12-31 it was, and the owner saw it jump to its old place and back on the phone. Reduce Motion jumps to the end of every movement.

Where a tile can be carried (`client/zones.ts`, `client/board.ts`, `DrawTile.tsx`; a tap still does all of it):
| From | To | What happens |
| --- | --- | --- |
| draw pile, or the tile of the neighbour | a place on my rack | it is drawn and stands in the nearest free place (`nearestEmpty`) |
| rack | the whole right column ("Taşı at", yellow) | thrown |
| rack, the tile I took from the left | the whole left column ("Geri bırak", green) | given back; the strict table asks first |
| rack | near a group it fits (36 pt around the cell, the nearest wins) | laid there; with the helper the area is green and the tile shows as a shadow |
| rack | empty cloth | **it goes home** (until 2027-01-01 it was thrown) |

**Before I have drawn** (2027-01-01, the owner): the pile and the tile on my left glow strongly (`Blink strong`: thick line, light around it, quick pulse). Who tries to throw all the same gets their tile back and reads "Önce taş çekmelisin"; the words go as soon as a tile is drawn.

## 5a. Effects (the owner chose them on a drawing; switch "Masa efektleri" on the page Görüntü of the settings)
- **Trail** of the finger: a ribbon, paws and small bolts in the colours of the theme (`Trail.tsx`, a fixed number of pieces that are used again, moved on the native side).
- No flames over groups that are ready, on neither table (the owner, 2027-01-02); the green line under them says it on tables with the helper.
- **A throw that costs** burns where it lies, an angry flame beside it says what it cost.
- **Opening:** the tiles fly group by group from the rack (or from the name of who opens) to their cells, then "Açtın!" and the points (`client/opening.ts`).
- **The okey stands face down** on my rack, a golden back with a paw; drawn or dealt it shows its face first and turns over. On the cloth it lies face down too, white.
- Off with Reduce Motion, and fewer pieces at a low quality.

**Store:** the goods (theme, rack, tiles) are drawn from their palettes (`shop/previewsArena.tsx`); the fitting room shows the real parts of the table (`components/OkeyDisplay.tsx`).

## 6. What was checked
- Unit tests: `client/__tests__/{layout,meldGrid,turnColor,hands}.test.ts`, `__tests__/themes.test.ts`, `engine/__tests__/openings.test.ts`.
- Desktop Chromium on the web build: 640x360, 667x375, 844x390, 915x412 and 1133x744, classic and 101 with an empty, half full and full cloth; whole turns of 101 played (draw,
  move a tile, add to a group, throw by tap and by drag, the computer's turns); worn looks; Arabic, Russian, French, Indonesian, Portuguese, Hindi and
  Vietnamese beside Turkish.
- 2027-01-01, the same way: all drags of section 5, opening, a burning throw, the clock of computers, chat, menu, score card, settings, four themes, the store, 640x360, 844x390 and 1180x820, Arabic, Russian, Vietnamese.
- **Not checked:** any phone, notches on a real screen, Safari, a table with real people after this change.

- 2027-01-01, the 3D table: 640x360, 667x375, 844x390 and 1180x820, classic and 101, my turn and another's, a full cloth; drawing, throwing by drag, the refusal before drawing, adding, opening with its flight, the score card, switching in the settings during a hand, one other set of goods, Arabic. `client/__tests__/view3d.test.ts` asks on six screens that nothing covers another thing. Weight: `tools/perf/games.json`.

## 7. History
- 2026-12-21: first 3D table (PR #125 to #127): a table model generated with Meshy, everybody's groups in front of their own rack, a camera that went close to another player's groups, a room painted in
  code. 2026-12-31: replaced by the above. The model (`table.glb`, `table.jpg`), the rack wood and the close look are gone; with the cells of 101 the same in both pictures nobody has to go close.
  Chairs and seated avatars stay out (the owner, 2026-12-21; RULES.md M). The old plan and the Meshy task ids are in the git history of this file.
- 2026-12-31, later the same day: **the 3D table is removed** (the owner: "3d ile 2d birebir aynı olmuş 3d yi kaldır ozaman", then "1 ve 2 evet yap"). With it went `render3d/`, `Table3D`, `Rack3DTouch`, the 2D/3D
  switch in the table menu and in the settings, the coffeehouse picture and the store's photographs of that scene. They are in the git history before that change. The atlas of tile faces left the app for `tools/okey/tiles_atlas.png`: the okey tables of the venues are made with it (`tools/venues/game_tables.py`).

## 8. The 3D table (2027-01-01, the owner: "önerilerin gibi olsun 3d ayarlar görünüm kısmından geçilsin, mevcut alev vs diğer animasyonları da buna ekle")
Seen from my own chair: the same cloth, lying on a table with a rim, real tiles with a thickness, the racks of the three others with as many blank tiles as they hold.
- **Chosen in the settings** (`kit.ts`: option `tableView`, `flat` or `deep`; `deep` in `KitSpec` brings resolution and frame rate into the settings while it is on). It is kept on the phone, and changes at once, during a hand too.
- **The camera moves by itself, no button:** near on my turn (the whole cloth as large as on the flat table), farther while another plays (the others' racks are seen). 650 ms; with Reduce Motion it is simply there. The racks slide away on my turn, because my buttons stand there.
- **One layout for both tables.** `client/view3d.ts` (pure, tested) puts the flat table of my turn on a plane, finds the two cameras and says where every place is then seen. `seenLayout` gives `TableView` the moved rectangles, and
  `GridPlan.seen` those of the cells. So taps, drops, green cells, the burning throw, flying tiles, the trail and "Açtın!" are the same code on both tables. A change of the flat layout moves the 3D one along.
- **What is drawn in 3D:** `client/model3d.ts` (pure) lists the tiles, `render3d/scene.ts` draws them: all tiles are one drawing call, their shadows another one. A tile that is new on the table flies there from the rack of who laid it. Pictures: `assets/okey/faces.png` (`tools/okey/build_faces.py`).
  Colours come from the theme, rack and tiles one wears. The lower half of a laid tile has the colour of who laid the group, as the line on the flat table.
- **The racks face their owners** (`racks` in `client/view3d.ts`, tested): the front with the tiles looks away from the table, so from my chair one sees the back of a low rack and the backs of the tiles above it. Until 2027-01-01 all three were turned the other way.
- **What stays flat:** my own rack (in front of the table, so that dragging stays immediate), names, buttons, rules, clock.
- **If the phone cannot draw it** the flat table stays (`Stage3D` `onFail`), and until the picture is ready as well.
- **When the phone's memory runs short** (`useMemoryRelief`, `core/gl/memoryRelief.ts`): after two warnings in a match the table becomes flat (the match goes on, a line says why), after two more the effects stop. Each step is reported (`MemoryShort`, source `memory`), so that one sees which of the two held the memory. On 2027-01-01 the app was closed after 14 minutes at the 3D table with 19 warnings; the cause is not proven (our own GL objects and the JavaScript heap stay level in a browser).
- **Edges are smoothed twice at most** (`smoothest` of `Stage3D`), at High too: each step holds the whole picture once more in colour and once in depth. At full sharpness on an iPhone 14 Pro four steps are about 92 MB (reckoned), two are 46.
- **The time that is left is drawn by the small part that shows it** (`useTurnLeft` in `TurnRing` and `TurnTrack`), on both tables. Never read a clock in `TableView`: until 2027-01-02 it drew the whole table four times a second, and every tile of the rack told the phone its gesture again (50 to 70 times a second, measured). `useCarry` therefore keeps one gesture object for the life of a tile.
- No model, no chair, no character (RULES.md M); no bright line round the table.

**Held upright** (2027-01-02) the line of the turn is 72 % of the width of the classic table, or its words could not be read (`client/__tests__/layout.test.ts`). The buttons of the classic table are at least 44 points there; the two beside the rack reach above it.
