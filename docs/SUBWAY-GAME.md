# Rüzgâr Kuryeleri / Wind Couriers (game id `subway`)

A courier on a flying board, five worlds, three levels, five couriers, and obstacles that stand somewhere else in every game. Alone against a rival
courier or two to seven friends in one race. The id, the routes and the tables kept their old name (`subway`), so rooms, times and purchases go on.

It began (2026-12-12) as a port of the MIT-licensed "Subway Game" by avenoxai; on 2026-12-23 the owner asked for a game of our own. The line, the
towers, the rider, the recorded winning run, the look and the soundtrack of that game are gone. The idea of the board that also rides a rail, the fixed
120 Hz simulation and parts of the rider's posture come from it, so its licence stays: `src/features/games/games/subway/THIRD_PARTY.md`.

Status: `CODE_COMPLETE`, database `LOCAL_SQL_VERIFIED`. **Never run on a phone.**

## 1. The game

| World | Place | Grade | Length | What one sees |
| --- | --- | --- | --- | --- |
| `reef` Mercan Derinlikleri | under the sea | 1 | 1720 m | a drowned city, fish, jellyfish, a whale, light from above |
| `canyon` Peri Bacaları | Cappadocia at sunset | 2 | 1960 m | fairy chimneys, balloons, a rock arch, a loop |
| `bosphorus` Boğaz Geceleri | the strait at night, in the rain | 3 | 2160 m | bridges, towers, neon on the water, a corkscrew |
| `glacier` Buzul Geçidi | the far north | 4 | 2320 m | northern lights, an ice cave, crystals, two loops |
| `volcano` Ejder Yanardağı | a river of lava | 5 | 2480 m | a dragon's bones to ride through, chains, embers |

Levels (`engine/rules.ts`): **Kolay** 31 m/s, five spare lives, wide openings, nothing moves, rails at the edges; **Orta** 39 m/s, three lives, obstacles
move; **Zor** 49 m/s, two lives, open edges, the rival is faster than you. A course adds its own pace and density.

Held on its side by default, home page, ride and race (option `hold` in `options.ts`; the store and the times over it stand upright).
Controls: hold left / right, one button that jumps (on the rail of light it changes to the other side), turbo from 40 of 100 energy. Beads
(nazar boncuğu) fill the energy. A fall puts you back 24 m; alone it costs a life, in a race it costs time.
Stars per course and level: finished, before the rival, without a fall; 45 in all, kept on the phone with the best times.

### Obstacles that change (`engine/layout.ts`)
A run is `{ course, level, seed }`. Walls, pillars, hurdles, missing road, blades on the rail, beads and boost plates are drawn from the seed with an
integer generator, so the same seed gives the same road on every phone and on the server. Every drawn road is first ridden by the game itself
(`engine/autopilot.ts`): one that cannot be ridden without a fall is thrown away. "Aynı engeller" repeats a seed; a new game takes a new one; in a race
the server draws one for the room.

### Couriers (`riders.ts`, `rendering/rider.ts`)
Meltem (silk scarves), Poyraz (frost beard and ribbons of ice), Lodos (a diver with an air hose), Karayel (a horned night rider with torn banners),
Imbat (a pilot with a kite's tail). Each has a body, a head, a board, a light and something long that flies behind. Only a look: all ride the same.
The suits and lights of the store colour any of them (`skins.ts`).

## 2. Files

```
src/features/games/games/subway/
  engine/      rules.ts (numbers) layout.ts (obstacles) sim.ts (one run, 120 Hz, no randomness) autopilot.ts race.ts (tape, verifier, race)
               session.ts (a run alone: fly-in, 3-2-1, ride, result; hints) best.ts stats.ts ghost.ts   all pure, node-testable
  rendering/   path.ts (the road in space) deck.ts land.ts scenery.ts worlds/* material.ts themes.ts effects.ts rider.ts view.ts (camera, draw call)
  components/  SubwaySurface (GL view, worlds swapped in one context) SubwayGame (alone) RaceStage (race, fitting room) RideHud SubwayControls useRideSound
  screens/     SubwayGameScreen RideHome (home page over the film) SubwayLeaderboardScreen
  hud.ts       what the gauges show; each gauge listens to its own numbers, so the screen is not drawn again while riding
tools/subway/build-verifier.mjs (npm run subway:verifier)   tools/subway/pictures/ (photographs for the courses, couriers, store; the game's cover is a 3D toy: `docs/design/renkli-mockup/models.py`)
tools/games/music.py wind_*   tools/games/effects.py wind_*   (music and sounds, made by code)
```
Everything in 3D is made by code: no model or texture file. The road (`rendering/path.ts`) and `COURSES[..].length / calm` belong together; a test
compares them.

## 3. Budget (desktop Chromium, software GL)
54-156 draw calls, 57 000-246 000 triangles, a world is built in 0.3-0.6 s. `plain` (quality Low and Very low, old phones by Auto) leaves out the
costly parts. Phones were not measured.

## 4. Adding a course
An id in `rules.ts` (length, grade, pace, room, rails, calm), its sections in `path.ts`, a theme, a file in `rendering/worlds/`, texts, a picture
(`node tools/subway/pictures/take.mjs course_<id>`), a piece of music, the id in `_game_settings`, `subway_submit_record` and `subway_leaderboard`
(new migration), then `npm run subway:verifier`.

## 5. Multiplayer race and server-verified leaderboards

### How a time becomes trusted
The phone never sends a time. It sends its **input tape**: for every 1/120 s step one code (steer, jump, flip, turbo), run-length encoded as
`[code, count, ...]` (`engine/race.ts`, `Recorder`). The judge on Cloudflare (`docs/GAMES-SERVER.md`, since 2026-12-25; the Edge Function **`subway-verify`** is the way back) draws the same obstacles from the setup, rides the tape with the
*same* engine code (`engine.bundle.js`, built by `npm run subway:verifier`; a test fails when the bundle is older than its sources) and records only the
time that comes out:

* **Alone** the phone sends its setup (course, level, seed). Every finished run counts, whether or not the rival was beaten.
* **In a race** the setup comes from the room (`subway_submit_open` returns it); whatever the phone says about it is ignored, and
  `subway_submit_record` refuses a run of another course, level or seed.
* Limits: 3 minutes of steps, 6 000 pairs, 256 KB per request, 30 submissions per 10 minutes per user (`chat_limits.subway_submit`).
* The function checks the caller with `/auth/v1/user`, then calls `subway_submit_open` (rate limit, room/rider state) and
  `subway_submit_record` (service role only; a client cannot call either). Results: `subway_runs` (no client access).

### Room rules (SQL, `20261212000000_subway_race.sql`, `20270126000000_wind_couriers.sql`)
* Settings `course` and `difficulty`, chosen when the room is opened; the seed is drawn when the race begins and is in the view of every rider.
* `games` row `subway`, 2–7 seats, no spectators, manifest `autoStart: true`. `_game_join` starts the room by itself when the seats are full
  (`_game_autostart`); the host may still start earlier with at least 2 riders.
* Phase `countdown` (6 s on the server clock; the phone shows 3-2-1-GO! in its last seconds) → `race`.
* The first finisher sets the cut: min(3 minutes, their time + 1 minute). The room's deadline is the cut + 5 s grace; whoever has not finished
  then is `dnf`. A finish that claims more than (server elapsed + 2 s) is `too_fast`, one past the cut `too_slow`.
* Giving up (`giveup`) or leaving makes a rider `dnf` / `left`. When nobody is still racing, the room ends: place by time, equal times share a
  place; points (n − place + 1) × 100; the usual game results (rank, win for place 1) are written once.

### Ghosts (other riders on the track)
Private topic `game:<room>:ghost` (since 2026-12-24 carried by the relay on Cloudflare, same topic name and same database permission: `docs/ROOMS-SERVER.md`; the Supabase numbers below are for the way back), event `pose`, allowed only for joined players of a waiting or running subway room
(`can_use_subway_ghost`, two `realtime.messages` policies). Each phone samples its pose 10 times a second and sends a packet every
max(0.7 s, 0.2 s × riders); others draw it `ghostDelay` seconds in the past with interpolation (`engine/ghost.ts`, `GhostTrack`). Packets are
validated on receipt (size, numbers, known rider). Ghosts are only a picture: they decide nothing.
Quota (Free plan: 100 messages/s, 2 million/month): a full 7-rider room sends about 5 packets/s and Realtime delivers each to 6 others
(about 30 deliveries/s); a 1-minute race ≈ 2 000 deliveries, i.e. roughly 1 000 seven-rider races per month before ghosts alone reach the
monthly quota. An estimate, not measured on the dashboard.

### Leaderboards
`subway_leaderboard(mode, period, lim, course, level)`: each user's best verified time on one course and level in the period. Day, week (Monday) and year
start at midnight **Europe/Istanbul**; blocked users are hidden both ways; the caller's own row comes back as `me`. An app that was not updated gets
canyon, easy. Times of the old line stay in `subway_runs` without a course and are in no list. Screen: `/games/solo/subway-leaderboard?mode=`.

### Client
`SubwayRaceView.tsx` (full screen while playing), `SubwayResults.tsx`, `components/RaceStage.tsx` (frozen until the server's green light), lobby text
"starts by itself when N more riders join". A finished run is sent up to 3 times on network errors; "Send again" stays on the card. A ghost packet also
says which courier somebody rides as (`r`, optional, checked on receipt).

### Verification (as run on 2026-12-23)
* Engine, tape, verifier (bundle = source), layouts, roads, ghosts, room mapping, SQL and client in step: see `npm test`.
* `supabase/verification/local_wind_couriers.py`: **63/63** on a local Postgres 16 with every earlier migration applied (grants, settings, race, another
  course / level / seed refused, leaderboards per course and level, rollback and re-apply). `local_subway.py` tests the first migration on its own.
* Web build in desktop Chromium (software GL): home page, ride, fall, result, race view with a stand-in room; Turkish and English, 390 x 844 and 375 x 667.

### Display and camera (2026-12-30)
The settings are the screen every game shares (`docs/GAME-KIT.md`), from the home page, the pause and during a race; the distance of the camera is a slider there. On its side the course line is short and under the clock, and what to do now stands beside the clock, not over the road.

### Honest limits
* **No phone run** (`DEVICE_TESTED` not claimed): frame rate, touch feel, loudness of the music, building time of a world are unknown.
* The new race was not played between real users against the live project; the earlier version was (2026-12-12, 32/32).
* Replaying proves that the inputs give the time, not that a person pressed them.
* The engine uses only `+ - x /`, rounding and whole-number randomness, which every JavaScript engine must compute the same way (a test keeps `sin`,
  `exp` and the like out). That a phone's Hermes and the server's V8 agree was still not measured on a device.
* The music was made by code and checked by its numbers, not by ear.

## Slow motion in a race (2026-12-31)
Crossing the line sends `game_act {"type": "crossed"}`; the server notes its own clock. A tape more than 10 s + 5 % shorter than that clock is refused (`behind_clock`), as in SocialHub Racing (`20270324000000_table_cheats.sql`). An older app sends no mark and is measured when its tape arrives.
