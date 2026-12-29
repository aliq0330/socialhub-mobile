# Balon Savaşı (Balloon Battle)

Four against four on isles in the sky. Three balloons on every back: they are not lives, they are how well one flies. Two to eight people, empty places are played by the computer; also alone against the computer.
Added 2026-12-29 at the owner's request: a normal game of the platform (rooms, invitations, quick match, groups, app and web). Name, sky, rules and code are our own. Game id `balloons`.

## Rules in short
- **Balloons are flight.** With three one crosses every gap, with one hardly any; without one can still run, jump, push and shoot. Only falling into the clouds puts somebody out of the round.
- **Four things to do:** the balloon gun (four darts, they fill again; a dart bursts one balloon, close to a rival's line it is drawn to them), the push (hard, towards the edge), the balloon bomb (throws everybody within
  5.6 m, lifts the one who threw it), the super jump.
- **Fly:** jump, and jump again in the air; hold it to float down.
- **Rescue.** A friend who falls near by can be held on the rope: keep the push button down for a moment. It costs the fallen one a balloon and leaves both open to attack. Without a balloon one is saved once in a round.
- **The sky helps and hinders:** gusts (foretold for everybody), rising air beside the isles, two lifts, two swinging bridges, gifts that bring a balloon back (up to three).
- **Storm:** at the end of the round's time everybody keeps one balloon and the outer isles break off; the large isle stays. The last team in the sky takes the round, three rounds win the match (about three to five minutes).
- Room settings: rounds to win, length of a round, teams mixed or all together against the computer, wind, gifts, strength of the computer players.
- Points: balloon 10, rival out 30, rescue 25, still in the sky 20, gift 5.

## Where things are (`src/features/games/games/balloons/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts` |
| The isles: where they are, when they break, wind, gifts, rising air | `engine/isles.ts` |
| One player: running, jumping, flying (also the phone's own prediction) | `engine/body.ts` |
| Computer players | `engine/bot.ts` |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, intro, podium, fitting room | `view/scene.ts`; sky `sky.ts`, isles, water, plants `arena.ts`, balloons and shreds `balloons.ts`, people and gun `players.ts` |
| Screen | `BalloonsView.tsx`; controls `view/useControls.ts`, where one looks `view/look.ts`, numbers for the screen `view/hud.ts` |
| Waiting room: the balloon workshop | `lobby/` (`docs/GAME-LOBBY.md`) |

It runs on the arena server (`docs/ARENA.md`, `docs/GAMES-SERVER.md`); the server decides everything, the phone only guesses its own movement.

## Look and speed
- **Light without lamps.** Sun and sky on the isles are worked out in Blender: a picture for the ground, two numbers a corner for everything else. No shadow maps; the round shadow under everybody comes from a formula and shows where one will land.
- **The sky is one picture without colours** (light of the sun, light of the sky, how thick the cloud is) and is painted in the colours of the hour: five skies from one file. Grass, flowers and leaves are one draw call and bend in the wind.
- **Balloons** are one mesh for all eight players: they hang on strings, bump into each other, lean into the wind, let the sun through. Shreds, darts and bombs are drawn together, too.
- Nothing hides the target: one's own balloons open a window round the crosshair, trees and posts right before the camera dissolve.
- On Low the far isles and the other players are drawn with fewer triangles.
- Sideways is the standard; upright by a setting (`hold`). A friend or a balloon right before the camera is left out.
- Everybody is the avatar of their account (RULES.md M.6). Teams are never told by colour alone: the own side is underlined, names and the words on the screen carry the side.
- "Reduce motion": no shaking, no flight over the isles at the start, no flashes.
- Measured numbers: `docs/GAME-PERFORMANCE.md`. Not measured on a real phone.

## Making the isles, the sky, movements and sounds
```bash
node --experimental-strip-types tools/games/balloons/measures.mjs > <work>/measures.json      # the measures come from the engine
python tools/games/balloons/isles.py <work> . preview          # pictures in seconds; bake 32 = the real light (under two minutes)
python tools/games/balloons/sky.py <work> .
python tools/games/balloons/build_clips.py --source <fbx-animations-curated>      # docs/ANIMATIONS.md
python tools/games/lobby/workshop.py . && python tools/games/lobby/build.py <work> . balloons bake && python tools/games/lobby/finish.py <work> . balloons
```
Isles and stones are moved in `engine/isles.ts` only; the model follows. Flat faces of boxes and posts look for their light themselves in `isles.py`: a corner that stands inside another thing would be black.
Music: `tools/games/music.py balloons`; effects: `tools/games/effects.py`. The files reach the phone in one pack: run `node tools/packs.mjs` after changing one.

## Checks
- `node tools/games/balloons/balance.mjs`: length of the rounds, first balloon, who wins. (The computer once jumped back to its own isle for 49 seconds before anybody fought: this shows it.)
- `node --test src/features/games/games/balloons/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 2 60 balloons`: the built server with real connections.
- `supabase/verification/local_referee.sh balloons`: booking and rewards in a real Postgres.

## Later, only when the owner asks
Other arenas (candy land, pirate ship, space) and other ways to play (balloon hunt, king balloon, survival, giant balloon): agreed as later steps on 2026-12-29.
