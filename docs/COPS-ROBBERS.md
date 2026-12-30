# Hırsız Polis (Cops & Robbers)

Four thieves against four policemen in an old Istanbul neighbourhood; empty places are played by the computer. Added 2026-12-26 at the owner's request.
Game id `copsrobbers`, on the arena server (`docs/ARENA.md`).

## Rules in short
- Two halves of three minutes (2, 3 or 4 in the room's settings); at half-time **the sides change**, so everybody is thief and policeman once. The gang that brought home more gold wins; a draw is settled by one last round for a single jewel in the square (45 s): nobody goes first there, and the truck waits in the south street.
- **Thieves** start five seconds ahead. They take gold at five places (jeweller, grocer, market 1 each; bank, mansion 2, which take longer), carry three at the most (every piece makes them a little slower) and throw it into **their truck**, one piece after the other (0.8 s between two). Taking gold rings the alarm bell; a place has gold again after 20 s.
- **The truck** drives slowly around the outer streets (one lap in about 75 s, 4 s of rest every 25 s), is on everybody's map, cannot be stopped and pushes people aside. A policeman who stays within 4.5 m for 4 s hears the horn; a second later gas comes and hangs there for 4 s: whoever of the police is in it is slow and can neither dive nor run (at least 10 s until the next).
- **The old depot** is only where the thieves set out. It protects them for 6 s, then the police can catch them there too.
- **Police** catch with a dive (**Yakala**); who misses lies on the ground for a moment. A caught thief loses the gold and sits in the cage for 12 s; a friend who stands at its door for 2 s lets everybody out. All four behind bars at once: the police take three pieces back; what is not in the truck yet they get from the next gold. The four go free, without the fast legs a rescue gives.
- Thieves slide (**Kay**) under a dive and throw smoke (**Sis**); the whistle (**Düdük**) shows all policemen the thieves near by. Everybody can jump, run for a while (breath), climb stairs and awnings to the roofs, and take a zip wire between them; thieves can also go through the drain.
- Once a half the big jewel lies in the square for 40 s (worth three); gazoz makes fast for a few seconds. In the last 30 s gold counts double.
- Hour (noon, evening, night) and weather (clear, rain, snow, fog) are drawn by lot or chosen in the room. Rain and snow make the ground slippery, footprints stay in the snow.
- Waiting at the door of the cage for too long makes a policeman slow, so nobody can block the game.

## Where things are (`src/features/games/games/copsrobbers/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts`; measures of the place `engine/town.ts`; the truck, its way and all its times `engine/truck.ts`; hour and weather of a match `engine/sky.ts` |
| Computer players | `engine/bot.ts`; the net of ways `engine/nav.ts` |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, podium, fitting room | `view/scene.ts` |
| Neighbourhood with baked light | `view/town.ts`, `view/light.ts` (made by `finish.py`), looks of the hours `view/look.ts` |
| People, clothes, hats and sacks | `view/people.ts`, `view/wear.ts` |
| Rain, snow, fog, cats, birds, washing, lamps | `view/weather.ts`, `view/life.ts` |
| Gold, bells, bottles, wires, marks | `view/things.ts`, `view/marks.ts` |
| The truck (made by code) | `view/truck.ts` |
| Screen and controls | `CopsrobbersView.tsx`, `view/hud.ts`, `view/useControls.ts`, map `view/TownMap.tsx` |
| Waiting room | `lobby/` (`docs/GAME-LOBBY.md`) |

A phone moves its own body at once with the engine's `drive`; everything between two people (catching, freeing, gold) is decided by the server.

## Balance
Before the truck, four policemen in front of the depot left the thieves with less than one gold a half, and the last round was always won by the thieves. After a change of the rules or of `engine/truck.ts` measure again:
```bash
node --experimental-strip-types tools/games/copsrobbers/balance.mjs 16 medium,hard      # halves, levels; the head of the file explains the tactics
```
Gold a half on 2026-12-27 (medium / hard, 14 halves each, ±1 to 2): police chase 9.4 / 9.1 · two wait ahead of the truck 8.4 / 6.1 · two stay at it 11.2 / 16.1 · all four stay at it 13.6 / 14.4 · thieves who hide in the depot 0 / 0. Last round: thieves win 59 of 120. Staying at the truck must never pay. These are the computer's players, not people.

## Camera and start (2026-12-30)
The camera stands nearer (a slider moves it); the policemen start on the open side of the square, so that no wall is behind them.

## Look and speed
- **Light without lamps.** The light of the sun, the sky and every street lamp is worked out in Blender (Cycles) for noon, evening, night and a cloudy day; the app draws one of them as a picture. No shadow maps, no live lamps. Rain, snow and fog are done on top of it in the shader, so four pictures give twelve moods.
- **The whole neighbourhood is a handful of draw calls:** one picture for all surfaces (`tiles.jpg`), joined meshes, far parts left out.
- People are the app's two avatars in registered clothes, coloured in the shader. All eight have a light model; besides one's own player only the closest one is drawn in full (never on Low). Bones of people outside the picture do not move; far ones move every second picture.
- The ways of the computer's players are worked out behind the loading screen (`engine/nav.ts` `warmWays`), and the display (`view/Display.tsx`) hears only of what changed on it: neither may ever run through the whole view while playing.
- Low and Very low: smaller picture first, less rain and snow, no sparks at the feet; the place itself stays the same.
- "Reduce motion" of the phone: no shaking, no speed zoom, no flashes.
- **Ultra** (2026-12-30, chosen by the player only; `view/fine.ts`, `view/fineShaders.ts`). The baked light stays, and on top of it:
  one computed sky (air, haze, ozone, clouds) painted once and used for the dome, the fog and the reflections; the sun taken out of the baked light and put back with a crisp shadow (houses once, 2048;
  people and the truck every picture, 1024); relief, dirt and uneven colour on walls and ground; rooms behind the windows; a small picture of the street for glass and puddles, renewed after 1.4 m;
  people and the truck in the same light; darkness where things touch; glow, smoothing, colours. By night only the moon's own share is moved, the lamps stay baked. Layout, ways and rules are the same.
  Fixed views before/after: `docs/design/hirsiz-polis/ultra/before-after.jpg` (left High, right Ultra). A phone that cannot do it shows High.
- Measured numbers: `docs/GAME-PERFORMANCE.md`. Not measured on a real phone.

## Making the neighbourhood, movements and sounds
```bash
python tools/games/copsrobbers/fetch.py <download>                          # 1 surfaces (Poly Haven, CC0), outside the repository
python tools/games/copsrobbers/tiles.py <download> . <work>                 # 2 one picture for everything built, shop windows, leaves
node --experimental-strip-types tools/games/copsrobbers/measures.mjs > <work>/measures.json   # 3 the measures come from the engine
python tools/games/copsrobbers/town.py <work> build
python tools/games/copsrobbers/town.py <work> bake <noon|golden|night|cloudy>   # up to an hour each on four cores
python tools/games/copsrobbers/finish.py <work> .                           # 4 small files for the phone, view/light.ts
python tools/games/copsrobbers/build_clips.py --source <fbx-animations-curated>    # docs/ANIMATIONS.md
```
Walls, roofs, wires and stairs are moved in `engine/town.ts` only; the picture follows. Music: `tools/games/music.py copsrobbers`; effects: `tools/games/effects.py`.
`people.py`, `street.py`, `hud.py` made the sample pictures of `docs/design/hirsiz-polis/`, not the game.
The files reach the phone in one pack (`game-copsrobbers.bin`): run `node tools/packs.mjs` after changing one.

## Checks
- `tools/games/copsrobbers/look.cjs`: the same places at the same second, to compare two versions of the look; `FILM=3` makes a short film with true blur of movement (never in the game: 16 pictures for one).
- `tools/games/copsrobbers/balance.mjs`: is it still fair? (above)
- `node --test src/features/games/games/copsrobbers/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 2 60 copsrobbers`: the built server with real connections.
- `supabase/verification/local_referee.sh copsrobbers`: booking and rewards in a real Postgres.
