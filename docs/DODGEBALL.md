# Yakan Top (Dodgeball)

Two teams of four in a sports hall, on a beach, on a rooftop or on an ice rink, up to eight people; empty places are played by the computer. Added 2026-12-24 at the owner's request, four courts and special balls since 2027-01-02 (version 2).
Game id `dodgeball`, on the arena server (`docs/ARENA.md`).

## Rules in short
- Both teams wait on their own half: 3, 2, 1, **Başla!** Then the balls in the middle are free and everybody runs for them. Nobody may leave their own half (with a little room past the line).
- **At** (throw): press and hold, pull towards somebody, let go. The longer the hold, the harder the ball. A short tap throws at the nearest rival. **Vazgeç** keeps the ball. **Pas** gives it to a team mate.
- A ball that hits a rival before it touches the floor: the rival flies back, falls and goes to the bench.
- **Tut** (catch) at the right moment: the ball is yours and **the thrower is out**. Caught in the last instant = perfect, more points. Pressed too early or too late: hit. A rim closes around the player as the ball comes (can be switched off).
- Dodge by walking, **Zıpla** (over low balls) or **Kay** (under high ones).
- A ball from the middle line is "cold": carry it back behind the dashed line (or pass it) before it may be thrown. Nobody may hold a ball longer than nine seconds.
- A round ends when a team has nobody left, or with the time: more people standing win; if equal, up to 35 seconds of extra time with faster balls and a shorter court. First to two rounds wins the match; the winners dance, the others watch.
- Room settings: people a team (2-4), sides (mixed, or people against the computer), rounds, time, balls, how easy catching is, whether a catch brings a team mate back, how good the computers are.

## Four courts (`map`: surprise, gym, beach, roof, ice)
The court, its lines and the rules are the same everywhere; each place changes one thing, and everybody feels it the same way. `surprise` draws one from the number of the match.

| Court | What is different |
| --- | --- |
| **Spor Salonu** (gym) | nothing: the classic |
| **Kumsal** (beach) | sand: one runs a little slower and slides shorter, balls roll out soon. Every 20 seconds a **wave** runs up the sea side of the court, pulls lying balls along and makes wet feet slow; the water draws back first and the match calls it out |
| **Çatı** (roof) | four **blowers** in the floor, two and two by turns: whoever jumps on one that blows flies high over the balls, and a ball over it is carried up |
| **Buz Pisti** (ice) | whoever keeps going gets faster than elsewhere, but everybody **glides**: starting, stopping and turning take longer, sliding goes far; whoever slides into a rival knocks them over for a moment. The boards throw balls back harder |

## Special balls (`special`: on, off)
Every round one of the balls in the middle has a trick, and looks it from afar (own colours, a rim of light while they lie there): the **boomerang** misses, turns and comes back to the thrower; the **twin** splits in two in flight;
the **heavy** ball is slow, and shakes whoever stands near where it lands; the **spring** ball still counts after two bounces. With it goes the **last breath**: the last one standing of a team runs faster for seven seconds, once a round.
All of it is free for everybody and decided by the server; the computer plays with it too.

## Where things are (`src/features/games/games/dodgeball/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts`; sizes of the court `engine/court.ts` |
| The four courts: ground under the feet, the wave, the blowers | `engine/places.ts` |
| Computer players | `engine/bot.ts` |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene, camera, what happens at a hit, catch, near miss | `view/scene.ts` |
| The other three courts: sky, sea, nets, air, snow | `view/place.ts`; dots of the throw and marks on the ground `view/marks.ts` |
| Hall with baked light | `view/hall.ts`; players `view/players.ts`; ball and tail `view/ball.ts`; rings, sparks, glow `view/effects.ts` |
| Screen and controls | `DodgeballView.tsx`, `view/hud.ts`; the throwing button `kit/arena/AimButton.tsx` |
| Colours and goods | `skins.ts`, `look.ts` |

The ball flies by gravity and bounces off floor and boards; the server decides every hit and catch. A phone moves the own player at once and lets the ball wait at a body until the server says what became of it.

## Camera and catching (2026-12-30)
The camera stands nearer and follows the player more. The computer catches more often (`grab`), so that catching is worth trying: 1.3 catches a match instead of 0.9.

## Look and speed
- **On its side.** The match turns the phone itself (`useTurned`, setting `hold`, default `wide`), like Kafa Topu and Efsane Geçitler; the settings then open as a view over the match. Upright works as well.
- **Light without lamps.** `light_hall.jpg` and `light_court.jpg` hold three baked lights in their three colours: the lamps, the neon of the blue half, the neon of the red half. The shader adds them up, so the
  hall lights up in a team's colour at a hit and changes its mood (goods "Işık") for the price of one picture. No shadow maps.
- The players are the app's two avatars in the registered clothes, coloured per team in the shader, with a number. Far players use the light model (`kit/stage/thin.ts`); one's own player and, when the camera comes close at the end, everybody is the full one (on Low only the winners).
- Mirror of the floor, sparks and number of particles depend on the quality level; on Low there is no mirror. Resolution goes down before the frame rate does.
- Roof trusses between the camera and the court are left out while the camera is above them (`hall.roof`).
- "Reduce motion" of the phone: no shaking, flashes, tails or rings.
- In a GLSL shader `long` is a reserved word; an exported build does not report shaders that fail (`checkShaderErrors` is off): look for `useProgram: program not valid` in the console.

## The three courts outside
`tools/games/dodgeball/places.py` builds them in Blender with the same kit as the islands of Efsane Geçitler (`tools/games/dragon/worlds/kit.py`) and bakes colour times light into one picture a part: the court (72 dots a
metre), what stands near it, and what is far away. The two ends are meshes of their own: the game leaves out the one the camera stands in. Paint and lines are not in the picture, they come from the mask of the hall
(`dodgeball/court.jpg`) in the colours of the own floor, in the light of the place.
```bash
python3 tools/games/dodgeball/places.py <work>/beach beach look 0 6.5 15.5 0 .6 -2 24   # a quick look from a point
python3 tools/games/dodgeball/places.py <work>/beach beach court   # then near, far: the files in assets/games/dodgeballbeach
```
What moves is made by the graphics chip: sea, wave, gulls, clouds, stars, northern lights, air over the blowers, snow. Old phones draw the largest pieces only (`FEW` in `view/place.ts`; the pieces lie sorted by size,
`worlds/order.py`), one curtain of light instead of three, no mirror in the ice.
Each court has a pack of its own, so a phone loads only the one it plays on.

**Feeling of a throw (2027-01-02):** the way of the ball is shown in dots while one aims (shorter when the room makes catching hard), a ball is pressed flat where it bounces, a hit holds everything for a blink, sliding leaves marks.

## Making the hall, movements and sounds
```bash
python tools/games/dodgeball/hall.py <work> . bake       # 1 build the hall and work out its light
python tools/games/dodgeball/finish.py <work> .          # 2 small pictures for the phone (RANGE there = the numbers in view/hall.ts)
python tools/games/dodgeball/build_clips.py --source <fbx-animations-curated>    # docs/ANIMATIONS.md
```
If the court, the boards or the benches move in `hall.py`, move them in `engine/court.ts` too. Music: `tools/games/music.py dodgeball`; effects: `tools/games/effects.py`.
Store pictures: `tools/store-pictures/` (`beat` and `moving` were added for the tail and the burst).

The files of the hall and the movements reach the phone in one pack (`game-dodgeball.bin`): run `node tools/packs.mjs` after changing one.

## Checks
- `node --test src/features/games/games/dodgeball/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 5 60`: the built server with real connections; every fifth match is this one with five people and three computers.
- `sh supabase/verification/local_referee.sh dodgeball`: result and rewards in a real Postgres.

## The room people wait in
A 3D room of its own, from the same kit as the other games: `lobby/`, `docs/GAME-LOBBY.md`.
