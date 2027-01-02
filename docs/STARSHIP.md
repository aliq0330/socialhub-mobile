# Gemideki Hain (The Traitor Aboard)

Two to eight people on a space ship; five to eight are on board and empty places are played by the computer. Most are crew with jobs to do, one or two are traitors who freeze the others in ice. At the table everybody
talks and votes; who gets the most votes leaves in an escape pod. Added 2026-12-23 at the owner's request. Name, ship, people, jobs and rules of this version are our own.

## Rules in short
- **Crew:** go to the orange marks, do the small job there (eight kinds: `engine/jobs.ts`). All jobs done, or all traitors gone: the crew wins.
- **Traitor:** freeze somebody who is alone, crawl through the air shafts, spoil the ship (light, doors, drift, reactor). As many traitors as crew left, or a reactor nobody stopped: the traitors win.
- **The ice melts nobody back:** a frozen one goes on as a hologram that nobody sees, and their jobs still count.
- **Meeting:** the red button on the table (once each) or a frozen body somebody found. Ready-made sentences ("I saw … freeze them", "I was in the lab"), then a vote. A tie throws nobody out.
- The reactor needs two pairs of hands at the same time; in the dark one sees 2.4 m.
- Room settings: how many, how many traitors, jobs each, minutes, how long the traitor waits, how far one sees, time to talk, whether the side of who left is shown.
- Nothing bloody: ice, holograms and a pod with a view.

## Where things are (`src/features/games/games/starship/`)
| Part | File |
| --- | --- |
| Rules, 30 steps a second, pure | `engine/sim.ts` |
| The ship's plan: rooms, walls, doors, jobs, shafts | `engine/ship.ts`; ways through it `engine/paths.ts` |
| Jobs and which touches are right | `engine/jobs.ts` |
| Computer players | `engine/bot.ts` (know only what a person in that seat would) |
| Booking the result | `engine/engine.ts` (`partyReferee`, `docs/GAME-REFEREE.md`) |
| Scene and camera | `view/scene.ts`; ship `ship.ts`, people `crew.ts`, stars, pod and planet `space.ts`, what one sees `sight.ts` |
| The hall people wait in | `lobby/` (`docs/GAME-LOBBY.md`) |
| Screen | `StarshipView.tsx`; `view/{Jobs,Meeting,ShipMap}.tsx`, words of the screen `view/hud.ts` |

**Nobody can cheat with the phone.** `view(state, seat)` holds only people the player can see (distance, walls, closed doors, darkness), who is frozen only after it was found, and the side of others only
for a traitor (the other traitor) and at the end. Which touches a job needs is checked by the server. A job done faster than a hand can (1.5 to 2 seconds) counts only when that time is up. Spectators see the meetings and what everybody knows, five seconds late; during play they are told nobody's place (`docs/ANTI-CHEAT.md`).

## Look and speed
- The ship is one mesh with one picture of light worked out beforehand in Blender (29,000 triangles, 2.7 MB with everything). No shadow maps; people get a soft disc and the light of their room from a formula.
- The crew are the app's two avatars in the registered clothes; no new character model (RULES.md M.6). Each one has a colour and a name, so the colour is never the only sign (no ring on the floor since 2027-01-02).
- What one cannot see is darkened with the real line of sight, and nobody is drawn there.

## Balance and first match (2026-12-30)
The crew has its own pace (`pace()` by the number of players), the computer's players notice and report by level, low walls open in front of one's own figure, the camera stands nearer. The
Alarm button counts while the table cannot be called again. Crew and traitor have a first lesson of their own. Of 60 matches between computers with seven people the traitor won 57 % (easy),
43 % (medium) and 35 % (hard); with five 80 / 65 / 40 %. `starship.test.ts` keeps the medium one between 20 and 75 %.

## Making the ship (`tools/games/starship/`)
Python with `bpy`, `numpy`, `pillow`; everything is code, nothing is downloaded.
```bash
python tools/games/starship/tiles.py <work>       # 1 surfaces
python tools/games/starship/screens.py <packages> .    # 2 the pictures on the ship's screens
python tools/games/starship/ship.py <work> . bake # 3 build it and work out its light (long)
python tools/games/starship/finish.py <work> .    # 4 small files for the phone
```
The head of each script says what it reads. If a wall, door or console moves in `ship.py`, move it in `engine/ship.ts` too.

## Checks
- `node --test src/features/games/games/starship/__tests__/*.test.ts`
- `node tools/games/arena-live.mjs 5 60`: the built server with real connections; every fifth match is this one with five people and three computers.
- `sh supabase/verification/local_referee.sh starship`: result and rewards in a real Postgres.
