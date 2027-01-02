# Efsane Geçitler (Legendary Passes; until 2027-01-02 "Ejderha Geçidi")

Game id `dragon` (never changes). Two to eight people cross a dangerous way that a guardian defends, in one of four passages (setting `map`, default a surprise, drawn from the
match's id so that every phone and the server agree; free for everybody). One engine, one screen: what differs stands in the files of the passage.

| Passage | The way | What counts | Guardian | Rules in `engine/` |
| --- | --- | --- | --- | --- |
| Ejderha Geçidi (`dragon`) | glass over lava; one glass in three is false | who stands in the nest at the end, in the order of arrival | dragon | `sim.ts` |
| Kraken Koyu (`kraken`) | planks to a sinking ship; a plank holds the first step, cracks under the second, floats up again after 5 s | gold brought to the boat; up to three pieces, each makes legs and jumps heavier; a push takes one | kraken | `kraken.ts` |
| Saat Kulesi (`clock`) | gears up a tower (0.42 m a row); the gap of every row moves on by the beat and is announced; pendulums; the owl turns the clockwork back | how often one rang the bell; landings are kept after a fall | mechanical owl | `clock.ts` |
| Yılan Tapınağı (`temple`) | stones between two homes; the false ones show for a moment, then one has to remember | two sides, four against four: suns on the own altar; the sun stone is carried or thrown | two stone serpents | `temple.ts` |

`maps.ts` holds the list, `course.ts` where things lie, `walkers.ts` how the computer walks. A match begins with 7 seconds: four with the passage's story, then 3-2-1. Looks of the guardians
(four each) are in the store: `dragon_kraken_*`, `dragon_owl_*`, `dragon_snake_*` (migration `20270404000000_legendary_passes.sql`).

**The view.** `view/scene.ts` builds a `Place` by the passage (`crater`, `cove`, `tower`, `jungle`); way, tiles, people, fire and camera are shared. A new passage needs: an entry in `MAPS`, a place, a
guardian, its texts (`arcade.dragon.room.map_*`, story, scenes, calls), a pack, a picture (`tools/store-pictures/places.mjs`) and a line in `tools/perf/games.cjs`.
**Lava** (2027-01-02): a crust that cracks, drifts and lets bubbles burst, glowing falls, its light on glass and people; one shader, one draw.
**Assets** of the new passages: `tools/games/dragon/worlds/{kraken,clock,temple}.py <work folder> near|far|guard` -> `assets/games/dragon{kraken,clock,temple}/`, one pack each, so a phone loads only the
passage it plays. Afterwards `worlds/order.py` on `near.glb` and `far.glb` (pieces from large to small, for old phones). What shines by itself (lamps, windows, dials) is written into the picture by the
same run; `... near 64 shine` writes only that, in half a minute. Models are our own; surfaces are CC0 pictures of Poly Haven (`ASSET_CREDITS.md`).
**Cheating**: as with the glass, which stone of the temple is false is never sent after it was shown (tested).

## Ejderha Geçidi

Two to eight people cross a glass bridge over boiling lava, inside a volcano; a dragon does its best to stop them. Empty places are played by the computer. Added
2026-12-24 at the owner's request; the rules were agreed with the owner, look, names and everything on the picture are our own.

## Rules in short
- Three glasses in every row: two hold, one is false. A false one breaks under your feet: you fall and start again from the ledge. Nobody is ever out of the match.
- Glass that has held once shows a mark. A broken one stays a hole. **Every 30 seconds all glass comes back and the false ones are drawn anew**; three seconds before, the bridge warns.
  The glass somebody stands on at that moment stays safe under them.
- **Zıpla** (jump) crosses the gaps, **İt** (push) throws others off the glass, also in the air. Who has just come back cannot be pushed for a moment.
- **The jump button held = gliding**: at the top of the jump the body hangs a little and then sinks slowly, and the stick carries it to the next column in comfort (about a second in the air). Along the
  bridge gliding is slower, so no row can be left out: the furthest is always the next one (tested).
- Who is pushed shoots backwards, turned towards the one who pushed, and cannot steer for a third of a second.
- The finish is the dragon's nest with the golden egg. **Your place is the order of arrival of those who stand in the nest at the end**: thrown out of it, you lose your place and start again.
- The dragon announces every attack: fire along one column, a wall of fire across two rows, a low sweep of the tail to jump over, fire on one half of the nest. The first 20 seconds are quiet;
  in the last minute a second dragon joins.
- A match lasts 4 minutes, or ends early: when everybody is in the nest, a last short brawl decides.
- Room settings: minutes (3 to 6), length of the bridge (10, 12, 15 rows), how often the glass comes back, the dragon's temper, whether held glass is marked, number of people, how good the computers are.

## Where things are (`src/features/games/games/dragon/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts`; the bridge `engine/course.ts`; the dragons' attacks `engine/drakes.ts` |
| Computer players | `engine/bot.ts`: know what a person sees, never which glass is false (tested) |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, effects | `view/scene.ts` |
| Volcano and lava / bridge / fire / egg | `view/{volcano,glass,fire,egg}.ts` |
| The dragon: skeleton, wings, flight | `view/dragon.ts`, `view/flight.ts` |
| People: the players' own avatars | `view/people.ts` |
| Screen, controls, results | `DragonView.tsx`, `view/hud.ts` |
| The match for up to eight | `kit/arena/party.ts` (`docs/ARENA.md`) |

**Nobody can cheat with the phone.** Which glass is false is never in a message (`View` has no field for it); the server alone decides whether a glass holds. The phone moves only its own body ahead.

## Pushes (2026-12-30)
After a push nobody can be pushed again for 1.4 s (`TIME.spare`), one comes back after 1.8 s, and the computer pushes less on easy and medium: 51 falls a match on medium instead of 73.

## Look and speed
- All light on rock, ledge and nest is baked (`near`: what is close, `far`: the crater); the lamps only light people and dragon. No shadow maps: round shadows under feet.
- **The pit is 13 m deep** (`LAKE`). A fall takes about a second and a half: the camera of the one who falls dives after them (from the side of the gap, or from outside when they are thrown out of the nest), stays above
  the lava and shows the whole fall until the splash. The baked stone stays as it is; its shader stretches what lies below the ledge.
- Movement: the players' own twelve clips (`clips.glb`) through `kit/stage/mover.ts` (`docs/ANIMATIONS.md`, "Yumuşak hareket"): leap, hop, glide, landing, push with the arms only, a throw, a fall on the back.
- Lava, glass, fire and falls are small shaders over one noise picture (`heat.jpg`). They are compiled before the match, none while playing.
- Measured in the browser (not on a phone), eight avatars: 57 to 70 draw calls, 145,000 to 175,000 triangles at full quality; 43 to 50 calls and 82,000 to 105,000 at low quality. Only the player's own avatar
  and the winners' dance use every triangle of a figure; the others wear a thinned twin (`avatar/creator3d/figure/thin.ts`). At low quality the others' bones move with every second picture.
- Avatars come one after the other; until one is there a coloured pawn stands in its place, so the match never waits for them.
- **On its side.** The match turns the phone itself (`useTurned`, setting `hold`, default `wide`), like Kafa Topu; the settings then open as a view over the match. Upright works as well.
- On an upright screen the dragon circles high, on a long one low, otherwise nobody would see it.

## Making the assets
```bash
python3 tools/games/dragon/dragon.py            # the dragon: model, skeleton, picture
python3 tools/games/dragon/volcano.py <work folder> near|far   # ledge, heads, nest | crater, with baked light (pip install bpy)
python3 tools/games/dragon/pictures.py          # the noise of lava and fire
python3 tools/games/dragon/build_clips.py --source <motions>  # the players' movements and view/pace.ts
node tools/games/dragon/cover/run.mjs           # the cover, photographed from the model (Playwright)
python3 tools/games/music.py dragon             # its music; its sounds: tools/games/effects.py
node tools/packs.mjs                            # the files travel in one pack (assets/packs/game-dragon.bin)
```

## Store
Glass, dragon, lava and egg (the rings went on 2027-01-02), victory show with the egg, missions, achievements, three titles: `skins.ts`, `games/shop/catalog.ts`, migration `20270128000000_games_wave12.sql`.

## What is proven
Rules, computer players and result: `__tests__/dragon.test.ts` (glass) and `__tests__/maps.test.ts` (the other three). Real server process with five connections a match: `node tools/games/arena-live.mjs 5 60`. Look: browser, upright and long, both languages.
**Not on a phone yet**: speed, the feel of stick and buttons, sound.

## The room people wait in
A 3D room of its own, from the same kit as the other games: `lobby/`, `docs/GAME-LOBBY.md`.
