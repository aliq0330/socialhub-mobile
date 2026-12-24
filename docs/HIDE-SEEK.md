# Hangisi Sahte? (Spot the Fake), game id `hideseek`

Four hide as furniture, four search, in a sunny villa with a garden and a pool. Own name, own design, own characters. It plays on the arena server
(`docs/ARENA.md`, "Matches for more than two"), like Körebe and Gemideki Hain; alone it plays on the phone against the computer.

## Rules (decided by the owner, 2026-12-23/24)
| | Hiders (4) | Seekers (4) |
| --- | --- | --- |
| **Dönüş** (turn) | always on the screen; copies the nearest thing (1.75 m). At once, then after 3, 6, 9 ... seconds. A thing can walk | no |
| **Karşı saldırı** (counter-attack) | only on foot; dazes seekers within 2.6 m for 3 s. At once, then after 10, 20, 30 ... seconds. Nobody near: it is not used up | no |
| **Radar** | the other side in red through the walls for 3 s, once every 60 s, for the one who pressed | the same, for the first time 60 s after the search began |
| **Dokun** (touch) | no | a disguised person comes out and may run (faster for 2.8 s, cannot be caught for 1.4 s); a person on foot is out. A real thing costs nothing |

- A match is 25 s of hiding (the seekers' eyes are closed) and 3 minutes of searching. All four out: the seekers win. One left at the end: the hiders win.
- Who is out watches the friends who are left (arrows change the friend).
- Always eight in the villa: the computer takes the empty seats. At least two people in a room; alone there is practice.
- Settings of the room: minutes 2 to 5, one or two halves (two: the teams change places), hiding 15/25/40 s, few/normal/many things, radar on/off, level of the computer.
- **Choices of ours that the owner did not decide**: the computer fills empty seats, one half as the default, the seekers' first radar after a minute.
- Whoever has the woman's avatar plays the girl, whoever has the man's the boy (`look` of the seat). Everybody has the same two people; only the band on the arm shows the side.

All numbers: `TIME`, `SPEED`, `REACH`, `POINTS` in `games/hideseek/engine/sim.ts`.

The radar draws whoever is outside the picture as a red arrow on the ground around the player, pointing to them.

## On its side
The owner's rule (2026-12-24): the match is played with the phone **on its side**. It turns by itself (`useTurned`) and back after the match; the 3D view is built once, after the turn. Settings → Screen has "Upright"
for those who want it. On its side all words stand on one row at the top, the thumbs have the lower corners. The fitting room leaves the phone as it is; a browser cannot be turned, there the window's shape decides.

## What a phone is told
The disguise is the whole secret, so it is not in the message. `view(state, seat)`:
- A seeker gets ONE sorted list of the things in sight (`listed`), real ones and people, with numbers that say nothing; a new disguise takes a new number. A disguised person is `null` among the people.
- What is behind a wall is not sent, and nothing at all while the seekers' eyes are closed. The red shapes are sent only during one's own radar.
- A changed app could still notice which thing **moves**; everybody can see that, it is the game.

Only rows of the list that changed travel (`rows` of a `PartySim`, `thin`/`whole` in `kit/arena/party.ts`). A picture that the hub leaves out for a slow phone does not count as told.

## Pieces
| Where | What |
| --- | --- |
| `engine/villa.ts` | the plan: rooms, walls, fixed furniture, the kinds of things and the places where they stand. `tools/games/hideseek/villa.py` builds the same plan |
| `engine/sim.ts`, `engine/bot.ts` | rules and the computer's players (they know only what a person in the seat knows) |
| `view/scene.ts`, `villa.ts`, `things.ts`, `people.ts`, `pace.ts` | the picture: wide camera from above, walls between the camera and the person open in a dot pattern, what is out of sight is shaded (`kit/stage/sight.ts`) |
| `HideseekView.tsx`, `view/hud.ts` | buttons with their waiting time, who is left, spectator, results |
| `skins.ts`, `shop/` | clouds of the disguise, waves of the counter-attack, marks on the ground, skies: looks only |

## Weight
Everything is baked: walls and floor = small tiles x one light picture; furniture = one picture. The things are instanced, one draw per kind, and take the daylight of the ground where they stand
(`view/shine.ts`, half-metre grid). No live lights, no shadow maps; soft round shadows are one instanced draw. On Low the people are the light models. The game's files travel in one pack
(`assets/packs/hideseek.bin`): after a change of a file `node tools/packs.mjs`.

## Making the files again
```bash
python tools/games/hideseek/villa.py <work folder> ...    # Blender (bpy): plan -> meshes, light (Cycles); things, shell, stuff
python tools/games/hideseek/finish.py <work folder> .     # small files for the phone and view/shine.ts
python tools/games/hideseek/people.py ...                 # the two Meshy people, lighter; the sources are never committed
python tools/games/hideseek/build_clips.py ...            # movements on their skeletons (docs/ANIMATIONS.md)
python tools/games/music.py hideseek && python tools/games/effects.py poof shock dazed
```
Licences: `assets/games/THIRD_PARTY.md`.

## Tests
`games/hideseek/__tests__/hideseek.test.ts` (rules, waiting times, what a seat is told, pictures left out, the computer) · `node tools/nightfall/arena-live.mjs 3 30 hideseek` (the built server, real
WebSockets, six people and two computers) · `supabase/verification/local_referee.sh hideseek`, `local_game_stores.py`, `local_store_offers.py`, `local_game_chips.py`.
**Not done:** a phone, a match between real people over the real network.
