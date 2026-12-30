# Körebe (blind man's buff)

Two to seven people in the hall of an Ottoman palace; empty places are played by the computer. One wears the blindfold (the **ebe**) and must catch somebody **and
say who it is**; then the blindfold moves on. Added 2026-12-22 at the owner's request, from the owner's mock-up and Meshy models.

## Rules in short
- The ebe sees nobody. They hear: every step, clap, giggle and gong is a ring near the place it came from. The further away, the less exact. **Dinle** (listen) stands still and hears further and
  sharper; running makes deaf.
- The others: a small push of the stick sneaks (silent), a full push walks, **Koş** runs (loud, costs breath), **Atıl** dashes. Carpets and the fountain cover steps.
- Points: staying in, staying close to the ebe, clapping (more when near), touching the ebe from behind, picking up lokum. The ebe: catching, naming right, naming fast.
- Caught: three names, clues every two seconds (girl or boy, tall or short, one name less). A wrong name gives points to the caught one and the game goes on.
- Nobody caught for 100 s: the blindfold goes to whoever wore it least. A gong tells the ebe now and then where everybody is, so hiding in a corner does not work.
- Room settings: time, pace, the ebe's ears, how many people, how good the computers are.

## Where things are (`src/features/games/games/korebe/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts`, the hall's walls `engine/hall.ts` |
| Computer players | `engine/bot.ts` (know only what a person in that seat would) |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, what is heard | `view/scene.ts` |
| Hall with baked light | `view/hall.ts` |
| People: colours, movements | `view/people.ts` |
| Screen, controls, guessing | `KorebeView.tsx`, `view/hud.ts` |
| The match for up to seven | `kit/arena/party.ts`, `useParty.ts`, `Joystick.tsx` (`docs/ARENA.md`) |

**Nobody can cheat with the phone.** The server sends each phone only what its player may know: while you wear the blindfold the others' places are not in the message at all,
only sounds with their error, and bodies within an arm's length without a name. Spectators see everything, five seconds late. Tested in `engine` tests and with real connections.

## Camera and display (2026-12-30)
Slightly nearer, with more room upright; the points stand beside the title when the phone is on its side. The distance is a slider. The blindfolded one has a first lesson of their own.

## Look and speed
- The hall is one mesh group with one 2048 px picture and light that was worked out beforehand (afternoon and lantern evening). No lamp is computed for it, there are no
  shadow maps. People are lit by two cheap lamps and take the light of the place where they stand from a formula.
- 10,000 triangles a person, 4,200 on low quality; clothes are coloured in the shader, so seven looks need two models.
- Columns between camera and player turn to glass. Mirror floor, light beams and dust only on higher quality; resolution goes down by itself before the frame rate does.

## Making the pictures and models (`tools/games/korebe/`)
Sources are the owner's Meshy models (task ids in `assets/games/THIRD_PARTY.md`), kept outside the repository. Python with `bpy`, `numpy`, `scipy`, `pillow`.
```bash
python tools/games/korebe/pieces.py <decor set .glb> <work>         # 1 the set (1.17 million triangles) into light pieces and pictures of its front
python tools/games/korebe/atlas.py <work>                           # 2 one picture for the whole hall
python tools/games/korebe/hall.py <work> . preview                  # 3 look at the hall ...
python tools/games/korebe/hall.py <work> . bake                     #   ... and bake its light (about 20 minutes)
python tools/games/korebe/finish.py <work> .                        # 4 small files for the phone
python tools/games/korebe/people.py <folder with girl.glb, boy.glb> .
python tools/games/korebe/build_clips.py --source <fbx-animations-curated>   # docs/ANIMATIONS.md
```
If a wall, column or table moves in `hall.py`, move it in `engine/hall.ts` too. Music and effects: `tools/games/music.py korebe`, `tools/games/effects.py`.

## Checks
- `node --test src/features/games/games/korebe/__tests__/*.test.ts src/features/games/kit/arena/__tests__/party.test.ts`
- `node tools/games/arena-live.mjs 9 40`: the built server with real connections, every fifth match is Körebe with five people and two computers.
- `sh supabase/verification/local_referee.sh korebe`: result and rewards in a real Postgres.

## The room people wait in
A 3D room of its own, from the same kit as the other games: `lobby/`, `docs/GAME-LOBBY.md`.
