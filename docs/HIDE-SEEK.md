# Hangisi Sahte? (Spot the Fake), game id `hideseek`

Four hide as furniture, four search, in an **old school at night**: eleven closed rooms with ceilings, seen from behind the shoulder. (The first version was a sunny villa seen from above; the owner turned it down on 2026-12-24:
"istediğim bu değildi aslında asla", "Gece vakti eski bir okul olur".) Own name, own design, own characters. It plays on the arena server
(`docs/ARENA.md`, "Matches for more than two"), like Körebe and Gemideki Hain; alone it plays on the phone against the computer.

## Rules (decided by the owner, 2026-12-23/24)
| | Hiders (4) | Seekers (4) |
| --- | --- | --- |
| **Dönüş** (turn) | always on the screen; copies a thing within 1.75 m, rather the one looked at. At once, then after 3, 6, 9 ... seconds. A thing can walk | no |
| **Karşı saldırı** (counter-attack) | only on foot; dazes seekers within 2.6 m for 3 s. At once, then after 10, 20, 30 ... seconds. Nobody near: it is not used up | no |
| **Radar** | the other side in red through the walls for 3 s, once every 60 s, for the one who pressed | the same, for the first time 60 s after the search began |
| **Dokun** (touch) | no | a disguised person comes out and may run (faster for 2.8 s, cannot be caught for 1.4 s); a person on foot is out. A real thing costs nothing |

- A match is 25 s of hiding (the seekers' eyes are closed) and 3 minutes of searching. All four out: the seekers win. One left at the end: the hiders win.
- Who is out watches the friends who are left (arrows change the friend).
- Always eight in the school: the computer takes the empty seats. At least two people in a room; alone there is practice.
- Settings of the room: minutes 2 to 5, one or two halves (two: the teams change places), hiding 15/25/40 s, few/normal/many things, radar on/off, level of the computer.
- **Choices of ours that the owner did not decide**: the computer fills empty seats, one half as the default, the seekers' first radar after a minute.
- Whoever has the woman's avatar plays the girl, whoever has the man's the boy (`look` of the seat). Everybody has the same two people; only the band on the arm shows the side.

All numbers: `TIME`, `SPEED`, `REACH`, `POINTS` in `games/hideseek/engine/sim.ts`.

The radar draws whoever is outside the picture as a red arrow on the ground around the player, pointing to them.

## While the others hide, and after being caught (2026-12-30)
- **The tour:** while the things hide, the seekers are shown four real rooms (`TOUR`, `tourOf` in the engine) as they are without fakes; whoever remembers them finds more. No real place of a player is sent.
- **The rattle:** a thing that was caught may make a real thing near a seeker clatter (button "Şaşırt", every nine seconds): the caught still play.
- A thing sees itself from further away and higher, and the camera turns to the roomiest side. Between computers the seekers won 9 (easy), 10 (medium) and 16 (hard) of 24 matches.

## The camera and the hands
- The left thumb walks, the right one looks: a finger on the free part of the picture turns it (`orbit.drag` in `view/scene.ts`; speed and distance in the settings). Where the player looks travels with every input as a
  fourth number (whole degrees, `Man.a`): the seeker's hand and torch follow it, and a hider copies what they look at.
- The camera hangs 1.6 to 2.3 m behind the shoulder. `reach(..., HIGH)` keeps it in front of walls and high furniture, it stays under the frames of doors, and the own figure fades when it is very near.
  A friend or a high thing between the camera and the player is left out while it stands there. Whoever is out watches a friend from the side with the most room, a little from above. As a thing the
  camera sinks to the size of the thing; two buttons turn the thing while they are held.
- With a keyboard: WASD, space, E counter-attack, Q radar, Z and X turn the thing, the mouse looks.

## On its side
The owner's rule (2026-12-24): the match is played with the phone **on its side**. It turns by itself (`useTurned`) and back after the match; the 3D view is built once, after the turn. Settings → Screen has "Upright"
for those who want it. On its side all words stand on one row at the top, the thumbs have the lower corners. The fitting room leaves the phone as it is; a browser cannot be turned, there the window's shape decides.

## What a phone is told
The disguise is the whole secret, so it is not in the message. `view(state, seat)`:
- A seeker gets ONE sorted list of the things in sight (`listed`), real ones and people, with numbers that say nothing; a new disguise takes a new number. A disguised person is `null` among the people.
- What is behind a wall is not sent (what the camera could show round a corner is: `sees` looks from the person and from eight camera places around them), and nothing at all while the seekers' eyes are closed. The red shapes are sent only during one's own radar.
- A changed app could still notice which thing **moves**; everybody can see that, it is the game.

Only rows of the list that changed travel (`rows` of a `PartySim`, `thin`/`whole` in `kit/arena/party.ts`). A picture that the hub leaves out for a slow phone does not count as told.

## Pieces
| Where | What |
| --- | --- |
| `engine/school.ts` | the plan: rooms, walls, doors, windows, fixed furniture, the 31 kinds of things and the 186 places where they stand. The Blender script reads this same file |
| `engine/sim.ts`, `engine/bot.ts` | rules and the computer's players (they know only what a person in the seat knows) |
| `view/scene.ts`, `school.ts`, `things.ts`, `people.ts`, `pace.ts` | the picture: camera, torches, rooms in sight, the night behind the windows, things, people |
| `HideseekView.tsx`, `view/hud.ts` | buttons with their waiting time, who is left, spectator, results |
| `skins.ts`, `shop/` | clouds of the disguise, waves of the counter-attack, marks on the ground, skies: looks only |

**Spectators** are told what the seekers know together: nothing while people hide, and then a disguised person is one of the things. Until the end no name goes with it (`docs/ANTI-CHEAT.md`).

## Light and weight
- **All light is worked out beforehand** (Cycles): `light.jpg` = moon, lamps that shine all the time, exit signs; `flicker.jpg` = what the tired tubes add, multiplied in the game by how they shine now (never faster than twice a
  second, and steady when the phone asks for less motion). Surfaces = one picture of sixteen small tiles x light. Every surface has its own rectangle in the light (`pack` in `school.py`), at least one point apart; the light has no smaller versions of itself (mipmaps), they would mix neighbours. Small ornaments carry the light in their points; things and people take the light of the ground where they stand (`view/shine.ts`).
- **Torches** are the only live light: up to four cones in the shader (two on Low), ended by the wall they meet (`reach`). No shadow maps.
- **Only rooms in sight are drawn**: `roomsInView` walks from the camera's room through the doors that lie in the view; walls, furniture, things and people of the other rooms are left out, and in a room seen through a door also the things beside the opening (`view/rooms.ts`).
- Things are instanced, one draw per kind. On Low: light models of the people, two torches, no moonbeams, no dark edges. The game's files travel in one pack (`assets/packs/hideseek.bin`): after a change `node tools/packs.mjs`.

**What the rules cost** (2027-01-02): on the owner's iPhone the longest picture was 119 ms, 87 of them rules and bots. Distances are now worked out only as far as somebody asks
(`kit/arena/ways.ts`), and `clear` / `free` ask the likely walls first (`engine/school.ts`). Four matches with the same seed play exactly as before, a step takes 1.0 instead of 4.2 ms on
average and 17 instead of 60 at most (`node --jitless`, no phone).

## Making the files again
```bash
python tools/games/hideseek/fetch.py <work folder>              # Poly Haven models and surfaces, shapes of the land for the globe
python tools/games/hideseek/props.py <work folder>              # things and furniture, lighter; the school's own ones (locker, skeleton, globe ...); then again with `sheet` for a picture of all
python tools/games/hideseek/school.py <work folder> . preview <eye> <target> [name] [fov] [things]   # one picture of a room, half a minute
python tools/games/hideseek/school.py <work folder> . bake      # rooms and both lights, about 15 minutes (`--fast`: one minute, only to try)
python tools/games/hideseek/finish.py <work folder> .           # small files for the phone and view/shine.ts
python tools/games/hideseek/people.py ...                       # the two Meshy people, lighter; the sources are never committed
python tools/games/hideseek/build_clips.py ...                  # movements on their skeletons (docs/ANIMATIONS.md)
python tools/games/music.py hideseek && python tools/games/effects.py poof shock dazed
```
Licences: `assets/games/THIRD_PARTY.md`.

## Tests
`games/hideseek/__tests__/hideseek.test.ts` (the plan, light in every room, a camera that stays inside, rules, waiting times, what a seat is told, pictures left out, the computer) · `node tools/games/arena-live.mjs 3 30 hideseek` (the built server, real
WebSockets, six people and two computers) · `supabase/verification/local_referee.sh hideseek`, `local_game_stores.py`, `local_store_offers.py`, `local_game_chips.py`.
**Not done:** a phone, a match between real people over the real network.

## The room people wait in
A 3D room of its own, from the same kit as the other games: `lobby/`, `docs/GAME-LOBBY.md`.
