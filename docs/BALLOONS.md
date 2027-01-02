# Balon Savaşı (Balloon Battle)

Four against four in the sky. Three balloons on every back: they are not lives, they are how well one flies. Two to eight people, empty places are played by the computer; also alone against the computer.
Four arenas and five ways to play, chosen in the settings of the room. Added 2026-12-29 at the owner's request: a normal game of the platform (rooms, invitations, quick match, groups, app and web). Name, sky, rules and code are our own.
Game id `balloons`.

## Rules in short
- **Balloons are flight.** With three one crosses every gap, with one hardly any; without one can still run, jump, push and shoot. A burst balloon alone never puts anybody out: only falling does.
- **Four things to do:** the balloon gun (four darts, they fill again; a dart bursts one balloon, close to a rival's line it is drawn to them), the push (hard, towards the edge), the balloon bomb (throws everybody within
  5.6 m, lifts the one who threw it), the super jump.
- **Fly:** jump, and jump again in the air; hold it to float down.
- **Rescue.** A friend who falls near by can be held on the rope: keep the push button down for a moment. It costs the fallen one a balloon and leaves both open to attack. Without a balloon one is saved once in a round.
- **The sky helps and hinders:** gusts (foretold for everybody), rising air beside the isles, gifts that bring a balloon back (up to three), and what each arena has of its own.
- Room settings (`definition.ts`): the way to play, the arena (or a surprise), rounds to win, length of a round, teams mixed or all together against the computer, wind, gifts, strength of the computer players.
- Points: balloon 10, rival out 30, rescue 25, still in the sky 20, gift 5, and for the aim of the mode: two in the king's ring, 15 for stealing, 40 for bringing home, 50 for a goal (`POINTS` in `engine/sim.ts`).

## Ways to play (`engine/modes.ts`)
| Setting `mode` | Turkish | How a round is won | Who falls |
| --- | --- | --- | --- |
| `team` | Takım savaşı | The last team in the sky. At the end of the time the storm comes: everybody keeps one balloon, the outer isles break off | is out until the next round |
| `king` | Kral balon | The golden balloon floats over the middle: the team that is alone in the ring below it holds it; 20 seconds held win. Both in it: it stands still | comes back after a few seconds |
| `survival` | Hayatta kalma | Isles break one after the other, the ring of light closes, who stands outside loses balloons; the last team wins | is out until the next round |
| `steal` | Balon kapmaca | Each team has a nest with five balloons: stand beside the rival's, take one, bring it home; three win. Who carries flies badly and is seen from far | comes back; what they carried lies there |
| `giant` | Dev balon | One giant balloon between two gates: darts, pushes and bombs move it; the first goal wins the round | comes back |

When the time is over in a mode with an aim, who is further wins; if both are equal the next step forward decides (overtime).

## Arenas (`engine/maps.ts`)
| Setting `map` | Turkish | What only it has |
| --- | --- | --- |
| `isles` | Gökyüzü Adaları | swinging bridges, two lifts, trees, a stream |
| `candy` | Şeker Dünyası | jellies that throw one up, turning lollipops, a two-armed sweet in the middle that knocks everybody over who does not jump |
| `pirate` | Korsan Filosu | three ships and islets over the sea, ropes to glide along (jump beside one), cannon balls that are shown on the ground before they strike |
| `space` | Uzay İstasyonu | less weight, no wind, rings that shoot one across, a core that loads and then throws everybody near it |

`surprise` is drawn from the number of the match, so that server and phone know the same arena without asking.

## Where things are (`src/features/games/games/balloons/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts` |
| The arenas as data: isles, stones, gifts, starts, nests, ropes, rings, cannons, core | `engine/maps.ts` |
| Where every isle is, when it breaks, wind, the closing ring, core, cannon balls, sweeper | `engine/isles.ts` |
| Aims of the ways to play | `engine/modes.ts` |
| One player: running, jumping, flying (also the phone's own prediction) | `engine/body.ts` |
| Computer players | `engine/bot.ts` |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, intro, podium, fitting room | `view/scene.ts`; what each world looks like and which files it has `worlds.ts`, sky, sea and space `sky.ts`, isles and water `arena.ts`, plants, mills and birds of the isles `green.ts`, ropes, rings, core, cannon balls and what floats in the air `extras.ts`, the king's balloon, nests, the giant one, gates and the closing wall `aims.ts`, balloons and shreds `balloons.ts`, people and gun `players.ts` |
| Screen | `BalloonsView.tsx`; controls `view/useControls.ts`, where one looks `view/look.ts`, numbers for the screen `view/hud.ts` |
| Waiting room: the balloon workshop | `lobby/` (`docs/GAME-LOBBY.md`) |

It runs on the arena server (`docs/ARENA.md`, `docs/GAMES-SERVER.md`); the server decides everything, the phone only guesses its own movement.

## Start of a round (2026-12-30)
For two seconds after the start nobody loses a balloon (before, the first one was gone after three seconds). The camera distance is a slider. Since 2027-01-02 the camera stands closer (5.35 m, upright 6.35) and figures far away carry an edge of light in the colour of their side.

## Look and speed
- **Light without lamps.** Sun and sky on the isles are worked out in Blender: a picture for the ground, two numbers a corner for everything else. No shadow maps; the round shadow under everybody comes from a formula and shows where one will land.
- **The sky is one picture without colours** (light of the sun, light of the sky, how thick the cloud is) and is painted in the colours of the hour: five skies from one file. Grass, flowers and leaves are one draw call and bend in the wind.
- **One arena, one pack.** The three newer arenas are packs of their own (`balloonscandy`, `balloonspirate`, `balloonsspace`, 2 to 4 MB each): a phone reads only the one that is played. Their places, colours and light are whole numbers (`KHR_mesh_quantization`, `write` in `kit.py`).
- **What a mode or an arena needs, only it compiles** (`defines` in `arena.ts`: ring of light, core, cannon marks, shine): the others pay nothing. The marks on the ground are part of the ground's own shader, not things that lie on it.
- Every arena has its own hour of the day; a sky bought in the store replaces it (not in space).
- **Balloons** are one mesh for all eight players: they hang on strings, bump into each other, lean into the wind, let the sun through. Shreds, darts and bombs are drawn together, too.
- Nothing hides the target: one's own balloons open a window round the crosshair, trees and posts right before the camera dissolve.
- On Low the isles, the far sky and the other players are drawn with fewer triangles, an isle far from the eye with fewer still (`thinIndex`, colours that meet stay apart).
- Sideways is the standard; upright by a setting (`hold`). A friend or a balloon right before the camera is left out.
- Everybody is the avatar of their account (RULES.md M.6). Teams are never told by colour alone: the own side is underlined, names and the words on the screen carry the side.
- "Reduce motion": no shaking, no flight over the isles at the start, no flashes.
- Measured numbers: `docs/GAME-PERFORMANCE.md`. Not measured on a real phone.

## Making the isles, the sky, movements and sounds
```bash
node --experimental-strip-types tools/games/balloons/measures.mjs > <work>/measures.json      # the measures come from the engine
python tools/games/balloons/isles.py <work> . preview          # pictures in seconds; bake 48 = the real light (two to four minutes); also candy.py, pirate.py, space.py
python tools/games/balloons/sky.py <work> .
python tools/games/balloons/build_clips.py --source <fbx-animations-curated>      # docs/ANIMATIONS.md
python tools/games/lobby/workshop.py . && python tools/games/lobby/build.py <work> . balloons bake && python tools/games/lobby/finish.py <work> . balloons
```
`kit.py` holds what the four scenes share: shapes, the bake, the file writer. Isles and stones are moved in `engine/maps.ts` only; the models follow.
Faces must look outwards: what looks inwards is baked black (`surface(..., flip=True)`). Flat faces of boxes and posts look for their light themselves in `isles.py`: a corner that stands inside another thing would be black.
Music: `tools/games/music.py balloons`; effects: `tools/games/effects.py`. The files reach the phone in one pack: run `node tools/packs.mjs` after changing one.

## Checks
- `node tools/games/balloons/balance.mjs [matches] [mode] [map] [level]`: length of the rounds, first balloon, who wins. (The computer once jumped back to its own isle for 49 seconds before anybody fought: this shows it.)
- `node --test src/features/games/games/balloons/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 2 60 balloons`: the built server with real connections.
- `supabase/verification/local_referee.sh balloons`: booking and rewards in a real Postgres.
- `python supabase/verification/local_balloon_modes.py`: the settings of a room in the database.
- `node tools/perf/games.cjs <web build> balloons,balloons+candy,balloons+pirate,balloons+space auto,low`: weight of every arena.
