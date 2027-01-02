# Dev Top (Giant Ball)

Four against four in a neon street with a football ten metres high. Everybody has a hook on a rope: it holds on to houses (swing) and to the ball (pull). Two to eight people, empty places are played by the
computer; also alone against the computer. Added 2026-12-24 at the owner's request: a normal game of the platform (rooms, invitations, quick match, app and web). Name, street, rules and code are our own.

## Rules in short
- **Goal:** the ball goes into the goal of the other side at the end of the street. After four minutes the side in front wins.
- **Draw: golden goal.** The ball catches fire and gets faster every second; the next goal wins. After 90 seconds without one it is a draw.
- **Hook:** *Swing* throws it at a house, a bridge or the cube where the ring shows; let go on the way up. *Pull* throws it at the ball: it comes to you, and two who pull together make it very fast.
- **Shoot:** a dash forward. The harder you fly into the ball, the harder the shot; whoever you dash into falls over. It fills again in 1.35 s.
- **Jump, hold it: glide** on wings. A second jump at a wall pushes off from it.
- The ball bounces off houses, pushes cars away and rolls over rivals. Nobody is ever out: up again in under two seconds and safe for a moment.
- **Spheres of fire** (four, high up): 14 seconds of burning shots.
- Room settings: minutes, goals that end the match, teams mixed or all together against the computer, weight of the ball, spheres, strength of the computer players.

## Where things are (`src/features/games/games/giantball/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts` |
| The street: walls, goals, bridges, cars, spheres, where a hook holds | `engine/field.ts` |
| One player: running, jumping, rope, wings, dash (also the phone's own prediction) | `engine/body.ts` |
| Computer players: keeper, striker, wings | `engine/bot.ts` |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, fitting room | `view/scene.ts`; street and wet ground `street.ts`, ball `ball.ts`, people `players.ts`, sparks `fx.ts`, cars `cars.ts` |
| Screen | `GiantballView.tsx`; controls `view/useControls.ts`, where one looks `view/look.ts`, numbers for the screen `view/hud.ts` |

It runs on the arena server like Körebe (`docs/ARENA.md`); the server decides everything, the phone only guesses its own movement. The kit learnt two things for it: people have a height, and things (ball, cars)
are smoothed like people (`Place`, `things` in `kit/arena/party.ts`).

## Camera (2026-12-30)
**Closer since 2027-01-02** (the owner: the figure is too small): 5.15 m behind the player instead of 6.7, lens 53 degrees long and 64 upright, so the player fills about a third of the height; feet stay in the picture. A
coloured edge of light (own side, other side; `docs/GAME-KIT.md`, "Edge of light") tells friend from rival without rings.

Nearer than before and with less widening at speed (`view/scene.ts`), the slider of the kit moves it. The wet ground has no stripes any more (`view/street.ts`).

## Look and speed
- The street is one mesh of 29,000 triangles with one picture of light worked out beforehand in Blender; 4 MB with everything. No shadow maps: the ball, the people and the glow of the seams come from formulas.
- **Wet ground.** On good phones (quality High, or Auto on a strong phone) the street is drawn once more upside down into a small picture, every second time. All others get streaks worked out from the
  light along the houses (`view/shine.ts`), without a second picture; the match changes over by itself when a phone is slow (`lighten`).
- **Ultra** (chosen by the player only): real shadows of people and cars, glow of the neon, smoothed edges, a sharper mirror (`kit/stage/ultra.ts`, `castShadow.ts`).
- The ball shows the houses, the neon and the sky in its skin by a formula, so it costs no reflection picture.
- Everybody is the avatar of their account (RULES.md M.6), posed by bones on the rope, on wings and in the dash. Far away they are simple bodies.
- Teams are never told by colour alone: the own side is underlined in the score, names and goals carry the side.
- Settings: quality (Auto to Ultra), resolution, frames per second, their display, and eleven of its own (sideways or upright, camera follows the ball or the finger, distance, speed of looking, names, trails,
  stick, size of the buttons, left-handed, shake).

## Keyboard (web)
WASD runs, the mouse or the arrows look, space jumps and glides, E or shift swings, Q pulls, F or X shoots.

## Making the street (`tools/games/giantball/`)
Python with `bpy`, `numpy`, `pillow`; everything is code. Only the asphalt and the three cars come from elsewhere (CC0, `assets/games/THIRD_PARTY.md`).
```bash
python tools/games/giantball/tiles.py <work>        # 1 surfaces
python tools/games/giantball/signs.py .             # 2 neon signs, boards, digits
python tools/games/giantball/street.py <work> . bake 2048  # 3 build it and work out its light (about 15 minutes)
python tools/games/giantball/finish.py <work> .     # 4 small files for the phone, and view/shine.ts
node tools/packs.mjs                                # 5 the pack the app reads
```
The head of each script says what it reads. If a wall, bridge or goal moves in `street.py`, move it in `engine/field.ts` too.

## Checks
- `node --test src/features/games/games/giantball/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 5 60`: the built server with real connections; every fifth match is this one with five people and three computers.
- `sh supabase/verification/local_referee.sh giantball`: result and rewards in a real Postgres.

## The room people wait in
A 3D room of its own, from the same kit as the other games: `lobby/`, `docs/GAME-LOBBY.md`.
