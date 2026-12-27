# Catpa, the mascot: pictures

Source: `source/sheet-1..6.webp`, the owner's 24 poses (four a sheet, light blue ground), and `drawings.cjs`, the head as vectors.

```bash
W=<a folder outside the repository>
python3 tools/mascot/cut.py $W/cut            # the poses, cut out
node tools/mascot/sprites.cjs $W/sprites      # hearts, stars, the frame, the icon (needs playwright)
python3 tools/mascot/build.py $W [pose ...]   # everything in assets/ (about 25 s); with names only those stickers
```

Writes `assets/art/stickers/` (24, two sizes), `assets/art/catpa/` (empty screens, winner), `assets/art/frames/catpa.webp`, `assets/icon.png`,
the splash picture, Android's three icon layers and the favicon.

A new sticker: a pose in a new sheet (`SHEETS` in `cut.py`), its movement (`st(...)` in `build.py`), its id and emoji in
`src/features/chat/domain/stickers.ts`, the two files in `StickerView.tsx`, its name in both languages. Rules: RULES.md I.10 and M.7.
