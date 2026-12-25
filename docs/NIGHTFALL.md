# NIGHTFALL – Tactical Bomb FPS

A first-person tactical shooter in the games module: two teams (attackers and defenders, 1v1 up to 10v10, 4v4 by default), a bomb that the
attackers plant at site A or B and the defenders stop or defuse, money and a buy menu between rounds. It plays only online, against other
people, on the NIGHTFALL game server (`docs/NIGHTFALL-SERVER.md`). Route: `/games/solo/nightfall` (games home → "Play alone" → NIGHTFALL card;
the route sits under `solo/` for its place on the games home, the game itself is multiplayer). iOS, Android and the web build share the code.

Since 2026-12-25 matches with people start in the shared game rooms (`/games/room/<id>`, up to 10 people, team or together against computers); the screen below stays for training and playing against computers.

Status labels (2026-12-18, RULES.md J.1): see §8. In short: server, rules and network code are tested with real independent clients
(`LOCAL_SERVER_VERIFIED`), the app screens were driven in a desktop browser and an emulated phone browser against a real server
(`WEB_TESTED`, software rendering); **not run on a phone (`DEVICE_TESTED` is not claimed), and the Render server is not deployed yet**.

## 1. Rules

- Rounds: 12 seconds buy time (frozen), 1:55 round, 40 s bomb timer, 6 s between rounds; first to 7 wins, sides swap after round 6
  (money reset), 6-6 after 12 rounds is a draw. A normal match needs at least 2 players, one per team, everybody ready (against computer players one is enough, §1b); a 5 s countdown starts it.
- Win a round: eliminate the other team; attackers also by the bomb exploding, defenders by defusing it or by the clock running out
  without a plant. A team whose players all left loses by forfeit (60 s).
- Bomb: one attacker carries it (dropped on death, picked up by walking over it). Plant: inside site A or B, standing still, hold Use 3.2 s.
  Defuse: within 1.6 m, hold Use 10 s (5 s with a kit). Letting go cancels. The explosion damages everyone nearby.
- Money: start $800 (max $9000). Win $3250 ($3500 by bomb or defuse); loss $1900 + $500 per earlier loss in a row (max $3400); a plant gives
  the whole attacking team $800 and the planter $300 more, a defuse $300; kills pay by weapon (below). Buying only inside your buy zone,
  during buy time and 15 s into the round.
- Grenades: HE ($300; 1.6 s fuse, up to 98 damage within 7 m, less through armour and with distance), smoke ($300; 17 s cloud that blocks
  sight, also for the server's visibility filter). Armour: kevlar $650, helmet $350 more, kit $400 (defenders).

| Weapon (in-game name) | Style | Price | Damage | RPM | Mag/reserve | Reload s | Kill reward | Side |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Volk AR | AK-style rifle | 2700 | 36 | 600 | 30/90 | 2.45 | 300 | attackers |
| Talon M4 | M4-style rifle | 3100 | 33 | 667 | 30/90 | 3.05 | 300 | defenders |
| Hornet SMG | MP5-style SMG | 1500 | 27 | 800 | 30/120 | 2.6 | 600 | both |
| Longbow | bolt-action sniper, 4x scope | 4750 | 115 | 41 | 5/30 | 3.6 | 100 | both |
| Breacher | pump shotgun | 1200 | 24 × 9 pellets | 68 | 7/32 | shell by shell | 900 | both |
| Viper | Glock-style pistol (start) | 200 | 28 | 400 | 20/120 | 2.2 | 300 | both |
| Judge | Deagle-style heavy pistol | 700 | 63 | 222 | 7/35 | 2.2 | 300 | both |
| Knife | always carried | – | 40 slash, 65 stab, 180 backstab | – | – | – | 1500 | both |

Head ×4, stomach ×1.25, legs ×0.75; armour absorbs body hits (and head hits with a helmet) by each weapon's armour penetration. Spread grows
when moving, jumping and spraying and shrinks when crouching and aiming; every weapon has its own recoil pattern. All numbers live in
`engine/weapons.ts` and `engine/economy.ts` and are used by both the server and the screens (stat bars, buy menu, how-to text).

## 1b. Playing alone: training range and computer players

Both modes run on the same server and the same rules; a room has a `mode` (`normal`, `bots`, `training`). They are private rooms for one
person (a friend can still join a bot room with the code and takes the place of a bot).

- **Training range** (menu: *Antrenman alanı*): no rounds, no bomb, no score. Eight dummy targets stand at 9-44 m from the spawn (standing,
  crouching, strafing and patrolling), fall when shot and stand up again after 3 s. You respawn 2.2 s after dying. Everything in the buy menu
  is free, at any time, for any team; ammo and money never run out. Nothing is added to the career numbers. The range closes 3 s after you
  leave.
- **Against computer players** (menu: *Botlara karşı*, difficulty *Kolay / Orta / Zor*): a normal match (rounds, economy, bomb). One ready
  person starts it; both teams are filled with bots up to the chosen team size, again at every round when somebody left. The difficulty is
  chosen in the menu (kept in the settings) and can be changed in the lobby before the start. The bots are named in the roster and the
  scoreboard with a BOT tag. A person who joins a running bot match takes the place of a bot. Matches against bots are not added to the
  career numbers.

How the bots play (`engine/bots.ts`, `engine/nav.ts`): a bot is a room player whose commands come from a brain instead of a socket. Each
tick the room hands the brain what that player may know (its own state, teammates, the sounds it can hear, and enemies only after the
brain's own field-of-view and line-of-sight test plus a reaction time), and the brain returns one input command and a shopping list that
go through exactly the same checks as a phone's (fire rate, speed, buying rules, plant and defuse). Bots cannot see through walls. They
walk a graph of ~8 000 ground points built by running the real movement code (about 1 s once per process, preloaded at server start).
They buy by round and money, attackers carry the bomb to a site and plant it (the others cover), defenders hold a site and rotate when a
shot is heard or a teammate reports an enemy, retake and defuse when the bomb is down.

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Reaction to a new enemy | ~0.8 s | ~0.4 s | ~0.3 s |
| Aim error / recoil control | large / none | small / 55 % | smaller / 80 % |
| Sight range | 30 m | 42 m | 58 m |
| Remembers an enemy | 1.5 s | 4 s | 8 s |
| Hears shots and steps | no | shots to 45 m, steps to 8 m | shots to 70 m, steps to 14 m |
| Smart buying, counter-strafing, scoping | no | partly | yes |
| Tells teammates where it saw an enemy | no | yes | yes (longer reach) |

Measured in headless bot-vs-bot matches (4v4, same code as the server): hard beat easy and medium clearly (about 33:3 and 34:2 rounds
in 36-round samples), medium beat easy; mirrored matches favour the attackers (about 60-65 % of rounds). The levels are tuned to feel
different against a person, not balanced against each other. **Not verified against a real person on a phone.**

Limitations: bots do not throw grenades or use smoke, do not use the knife, and hold their sites with one plan per round (A or B);
they do not learn from the person's habits. The attacker side is easier than the defender side.

## 2. The maps

| Map (id) | Place and light | Size | Way to site A / B, attackers and defenders |
| --- | --- | --- | --- |
| Industrial District (`industrial`) | rainy night, blue hour | 128 x 104 m | §2a |
| Red Bazaar (`bazaar`) | desert town, late sun: square with a fountain, covered market, bath house, house with a roof, arcade court, city walls | 112 x 92 m | A 87 / 32 m, B 94 / 41 m |
| Glacier Base (`glacier`) | research base in the snow, cold morning sun: radar dome, lab, hangar with a gallery, ice tunnel, landing pad | same | A 105 / 33 m, B 94 / 41 m |

**Choosing** (`components/MapPicker.tsx`): cards in the main menu and on the practice page (Random is the default and is kept on the phone); the one
who opened a private or bot room can still change the map in its lobby until the countdown. A quick match joins a waiting room of the asked map, or
opens one. The app tells the server which maps it has (`hello.maps`), so an older app is never put on a map it cannot draw; an older server just
plays the first map.

**One map = data + a look:** `engine/maps/<id>.ts` (boxes, props, sites, spawns; the only source for collision), `render/looks.ts` (sun, sky, fog,
weather, colour grade, sounds), `render/dress<Map>.ts` (what has no collision), `assets/nightfall/maps/<id>/`. Models, surfaces and skies of the two later
maps are Poly Haven, CC0. All models of a map are one file with one pair of pictures, in two versions: near, and far with about a third of the triangles; only
the ones in view are sent. The sun's shadow of everything that stands still is drawn once at the start (`render/sunShadow.ts`).

**Adding or changing a map:** edit the map file, then bake the light (about 10 s): `node tools/nightfall/bake_light.mts <work> <id>` and
`python tools/nightfall/build_pictures.py <work> assets/nightfall/maps/<id> light`; look at it without the app with
`node tools/nightfall/preview/run.cjs <id> <out> 960 540 medium name:x,y,z,yaw,pitch top:top [--people]`. `engine/__tests__/maps.test.ts` checks every map: free spawns,
both sites reachable and nearer for the defenders, nobody can walk out, light baked from the present layout, menu picture.

### 2a. Abandoned Industrial District

128 × 104 m, night and rain (`engine/map.ts` is the single source for collision, sites, spawns and buy zones; `render/world.ts` draws exactly
those boxes). Attacker spawn in the south, defender spawn in the north between the sites; site A in the north-west yard by the warehouse,
site B in the north-east by the loading docks. Routes: long west street, the factory hall in the middle (with a control room upstairs reached
by stairs), the east alley and the canal side. Cover from car and APC wrecks, barriers, sandbags, containers, crates, pallets, tyres, pipes and
a water tower (CC0 models whose collision boxes are tested against the built models). Breakable glass in the office windows (server-side
state: a broken pane no longer stops bullets for anyone). Wet asphalt with lamp reflections and puddles, rain streaks and splashes,
flickering street lamps with light cones, fog, smoke, lit and dark windows, a distant skyline, lightning with thunder. Every walkable route
is checked by a test (`engine.test.ts`: both teams can walk from their spawn to both sites; no spawn inside a solid; stairs climbable).

## 3. Code map

```
src/features/games/games/nightfall/
  engine/      pure, deterministic, shared with the server: map, movement (30 Hz), combat, weapons, economy, protocol, room,
               bots (computer players), nav (walk graph), lightGrid (grid of the baked light, map fingerprint),
               (authoritative match), matchmaker, netclient (clock, interpolation, prediction + reconciliation)
  client/      net.ts (WebSocket client, reconnect, zustand UI store), input.ts, useKeyboardMouse.ts, useGyroAim.ts + gyroMath.ts (pure), audio.ts
               (expo-audio, 3D panning by position and distance), settingsModel.ts / settingsStore.ts (persisted settings,
               loadouts, career), layout.ts (pure: where buttons and panels sit), hud.ts (HUD frame store), orientation.ts (landscape lock), feel.ts (pure: what a hit, shot, landing or
               explosion does to the head and the ears), haptics.ts, music.ts
  render/      three.js: world + dressing (decals, cables, windows, skyline), sky, baked (light pictures in the materials), post
               (bloom, grading, hit look), characters (four soldiers) + limbs (arm and leg IK) + grips (hand points per weapon),
               rig + poseRate (cheap skeletons), lamps, viewmodel (gloved arms and weapon) + weaponLook, effects + surface (which way a wall faces), hero (menu scene),
               preview (3D weapon showroom), view (camera, quality), loader / textures / assetFiles (names inside the packs of tools/packs.mjs: run it after changing a file)
  components/  NightfallStage (GL view + 30 Hz input loop), NightfallHud, TouchControls, HudEditor (button layout), BuyMenu, Scoreboard, LoadoutView,
               SettingsPanel, MapPicker, MenuHero (live 3D menu scene), MenuViews (menu, lobby, results, career, how to play), MatchView
  screens/     NightfallScreen (route screen: menu → lobby → match → results)
server/nightfall/   Node WebSocket server (hub.ts, server.ts), esbuild bundle
tools/nightfall/    asset build scripts, nav graph, live test clients
assets/nightfall/   models, textures, maps, audio, hero.jpg + THIRD_PARTY.md (CC0 sources and own work)
```

The network code knows nothing about rendering: `client/net.ts` + `engine/netclient.ts` produce snapshots, predicted local state and
events; the stage reads them every frame. Wire format and authority: `docs/NIGHTFALL-SERVER.md`.

### Networking
- Client → server: one input command per 33 ms, quantised exactly like the server reads it (`wireRound`), so the phone predicts the same
  numbers. Server → client: a snapshot per tick (30 Hz) with your own full state, visible players only, round, bomb, grenades, smokes,
  dropped items and events; the scoreboard every second.
- Prediction: the phone moves its own player immediately and replays unconfirmed commands when a snapshot arrives; positions are rounded to
  millimetres on both sides (`quantizeMove`). Corrections smaller than 2 cm are ignored. Others are drawn 100 ms in the past, interpolated.
- Shots are shown at once on the phone (muzzle flash, sound, recoil) but hits, damage and kills only come from the server.
- Reconnection: a dropped connection retries every 1.5 s for 90 s with the secret rejoin token and gets the same seat, team, money and
  weapons back. Closing the game screen leaves the room.
- Scale: rooms of any team size 1..10 (10v10); each player gets only what they can see, so bandwidth grows slowly with the room size
  (measured: about 11 KB/s per client in 1v1 and about 17 KB/s per client in 4v4; 10v10 was not measured).

## 4. Controls

- **Phone (landscape):** left joystick (push fully forward to sprint), drag anywhere on the right to look, big fire button (drag on it while
  shooting to aim), small second fire button next to the joystick, aim (hold or tap, setting), reload, switch weapon, use (lights up where
  you can plant or defuse), jump, crouch (toggle). Top right: quick buy (your loadout), buy menu, scoreboard, pause menu. Dead: "Next
  player" to change the teammate you watch. Two fingers work at once (react-native-gesture-handler).
- **Button layout** (`components/HudEditor.tsx`, rules in `client/layout.ts`; Settings → Controls, or the pause menu of a match): every button and
  panel is dragged where the player wants it (it lines up with the others), with its own size (60-180 %) and visibility (15-100 %); with nothing
  selected the sliders change all buttons. The left fire button, quick buy, minimap, score and kill feed can be hidden; what the game cannot be
  played or left without cannot. Three saved layouts, ready-made ones for two (default), three and four fingers, fine arrows, undo, reset per item, a warning when
  buttons overlap. Only changes are stored, as shares of the screen, so a layout fits another phone; items always stay wholly on the screen,
  and the left-handed setting mirrors the buttons. A new button or panel must be added to `layout.ts` (it then appears in the editor).
- **Gyroscope aim** (expo-sensors): on/off, sensitivity, separate aiming sensitivity, horizontal and vertical each on/off, invert each,
  The mapping comes from gravity (accelerometer), not from a screen-orientation flag: yaw = rotation about the world's vertical, pitch = rotation about the screen's horizontal axis, so it is right in both landscape directions and portrait (`client/gyroMath.ts`, tested with the physical cases).
- **Menus over the match** (pause, buy, settings) are plain views (`components/MatchSheet.tsx`), not native Modals: an iOS Modal is another view controller with its own orientation and turned the locked landscape screen (Expo Go closed when settings opened).
  calibration (measures the sensor's drift while the phone lies still), follows the screen orientation; a small dead zone removes jitter.
- **Keyboard and mouse (web):** WASD/arrows, mouse look with pointer lock (click the view; Esc releases), left click fire, right click aim,
  middle click knife stab, wheel or 1-6 weapons, Q last weapon, R reload, Space jump, Ctrl/C crouch, Shift sprint, E/F use, G drop, B buy,
  Tab scoreboard (hold), Esc pause menu. A browser on a touch device gets the touch controls instead.

## 5. Settings (persisted on the device, `nightfall:settings:v1`)

Graphics: presets Ultra / High / Medium / Low / Very low and Custom (changing any value makes it Custom), a device-based suggestion
(web with a large screen: High, other web: Medium, phones by class: Very low / Low / Medium, `docs/GAME-PERFORMANCE.md`), resolution scale 30-100 %, shadows off/low/high, textures
low/high, rain-smoke-particle amount, wet reflections, number of moving lights (0-8), view distance 50-160 m, anti-aliasing, FPS limit
30/45/60/unlimited, brightness, finishing effects (bloom, grading, hit look; off on Low and Very low), automatic quality drop (three 2-second windows below 72 % of the target frame rate lower the preset by one step), FPS and
ping display. Controls: look sensitivity, aiming sensitivity, invert Y, button layout (§4), button size, left-handed layout, hold-to-aim, gyroscope (§4).
Sound: master, effects, ambience, interface, music. Gameplay: vibration (phones), field of view 60-100°, crosshair colour and size, minimap. Game server address.
Reset to defaults (keeps name and server). Loadouts per side and the career numbers (matches, wins, losses, draws, kills, deaths, K/D,
headshots, damage, plants, defuses, MVPs) are stored on the device too and never sent anywhere.

## 6. Presentation (blue hour look, 2026-12-22)

- **Light.** The scene is the blue hour: navy sky with afterglow and moon, warm street lamps, light rain. Lamp light, moon shadows and sky
  light are computed once on a computer (`tools/nightfall/bake_light.mts`, then `build_pictures.py`) into two pictures the materials read, so
  the phone draws hundreds of lamps for the price of two texture reads. `light.json` holds the fingerprint of the map it was made from;
  `engine/__tests__/light.test.ts` fails when the map changes and the light was not baked again.
- **Finishing** (`render/post.ts`, presets Medium and up): bloom, colour grading, vignette, grain, and the look of being hit. Low and Very low
  draw straight to the screen.
- **Characters:** two soldiers per team (attackers: balaclava, shemagh; defenders: sentinel, visor), the same one for the same player on every
  phone; idle, walk, run, crouch, jump, plant and death clips, hands placed on the held weapon by IK, a cool light rim.
- **First person:** gloved arms of your own team, weapon with draw, fire, reload in steps (magazine out, in, bolt), aim, knife, scope.
- **Effects:** muzzle flash and light, tracers, sparks / dust / wood by surface, bullet holes and soot on the wall that was hit, blood, glass,
  explosion with fire, pressure ring, dirt and light, smoke, rain, ripples, lightning.
- **Feel** (`client/feel.ts`): your shots kick the view; being hit pushes the head away from the shot and reddens that side of the screen; below
  35 health the colours fade and the heart beats; a close explosion blinds and dulls the ears; landing dips the view; bullets that pass close
  hiss. Hits show a marker (red for a headshot), kills a note with the streak. Phones vibrate (`expo-haptics`, can be switched off).
- **Audio:** real recordings (Freesound CC0) with added weight and street echo (`build_sound_design.py`), positioned by direction and
  distance; wet or dry steps, rain, thunder. Menu music, and a 40 s track that rises with the planted bomb. Music and hit tones are original.
- **No hitches:** everything is loaded and drawn once behind a black curtain ("Preparing the scene") before the match shows, so nothing is
  compiled or uploaded in a fight.
- **How soldiers and hands hold a weapon** (`render/characters.ts`, `viewmodel.ts`, `limbs.ts`, `grips.ts`): back, neck and head are led to fixed
  world turns that follow the aim, on top of the clip's own pose. three.js writes a bone only when its clip changes it, so anything added to a bone
  must start from the clip's pose again: always go through `rig.animate`, or the turn piles up (soldiers whose chest spun round and folded,
  found 2026-12-22). The wrist goes where the palm lies on the measured grip; the roll of the hand is shared between the elbow (40 %) and two extra
  forearm bones, else the skin at the wrist is wrung thin. Those bones are put into the soldier files by `tools/nightfall/add_twist.mjs` (run it after
  `build_soldiers.mjs`; a test checks they are there).
- **Looking at poses:** `node tools/nightfall/preview/poses.cjs <out> [sheet]` draws contact sheets (standing 0.5-33 s, all weapons, moving, aiming, reload,
  first-person hands from four sides); `hero.cjs` draws the menu scene over time and `hero.jpg`. Look at them after any change to these files.
- **HUD:** health and armour, money, ammo and weapon slots, round clock and score, alive counts, bomb state, kill feed, crosshair that opens with
  the real spread, hit marker, kill note, damage direction, plant/defuse progress, minimap, scoreboard, round banners.
- **Menu:** the four soldiers in the live scene; a still picture of it (`hero.jpg`) on the low presets and until the scene is ready.

## 6b. What keeps it fast (2026-12-22)

Measured in a browser without a JIT (as in Expo Go), JavaScript per frame, software GL; before → after. **Not phone numbers:** Very low
18.6-22.6 → 7.2 ms, Low 21.5-22.5 → 7.0-7.4 ms, High 22-25.9 → 11-11.5 ms, eight soldiers in view; draw calls 102 → 73, 115 → 74, 161 → 120.

- **Soldiers** (`render/rig.ts`, `limbs.ts`, `poseRate.ts`): the mixer and the arm/leg IK turn bones and work out only the matrices they
  touched; three.js's own update of every skeleton is switched off. Far soldiers are posed every second or third frame (position and direction
  every frame), nearer ones too on Low and Very low; one who shoots or is hit is posed more often. Unseen soldiers cost nothing.
- **Lamps** (`render/lamps.ts`): all bulbs, glows and light cones are three instanced draws. Things that never move keep their matrices.
- **Effects**: an empty particle pool is not drawn and not uploaded.
- **Pace** (`kit/stage/pace.ts`, `frameCost.ts`): the frame limit counts whole screen refreshes; with automatic quality the phone's real time
  for a finished picture is measured behind the "Preparing the scene" curtain and the resolution is chosen from it (at least 60 % of the preset).
- **MSAA** is asked for only when the scene is drawn straight to the screen with antialiasing on. expo-gl's default is 4 samples on iOS.
- **HUD** (`client/hud.ts` `useHudPart`): each part follows only its own numbers; no picture the size of the screen is redrawn. The crosshair
  and the minimap players are small views, the district map is drawn once.
- **Nothing is built or compiled in a match** (second report, same day): `view.warm()` draws everything hidden once behind the curtain, the
  soldiers of the whole roster are made there, and the curtain waits for the sounds. The preset is fixed for a match; a phone that falls
  behind takes small steps (`kit/stage/relief.ts`: a softer 3D picture, or soldiers posed less often, fewer splashes, the moon's shadows every
  third picture). Only if all of it was not enough is the next lower preset saved, when the match is left.
- **No pile of pictures** (`kit/stage/screenQueue.ts`): at most two are on their way to the graphics chip.
- **Own movement** is drawn between two of the 30 steps a second (`Predictor.at`, at most 33 ms later; turning the view is not delayed). A
  snapshot that agrees with the prediction is not worked out again. The clock for the others glides, and on an uneven connection they are
  drawn up to 200 ms in the past instead of 100 (`ServerClock.delay`; the server looks back 300 ms).
- **Far from the server**: commands were left out as soon as ten waited for an answer, which is normal at 330 ms there and back: the player
  stopped and went. The limit now follows the ping (`backlogLimit`).
- **Sounds** (`kit/voices.ts`): at most two start per frame, the important ones first; the same sound twice within 50 ms rings once.
- **Joystick**: moves without React.
- **Leaving** lets go of every player through `kit/releasePlayer.ts` (pause first): expo-audio's `remove()` alone leaves the music playing on iOS.

## 7. Assets and licences

Weapons, props, material textures and recordings are CC0 (Quaternius, ambientCG, Freesound; the two later maps Poly Haven); the four soldiers and their movements were made by
the owner with Meshy; light, sky, windows, decals, music and hit tones are this project's own work. Listed file by file in
`assets/nightfall/THIRD_PARTY.md`; nothing is taken from another game, weapon names are invented. The soldiers are game characters, not
avatars (RULES.md M.6).

## 8. Test results (as run on 2026-12-18; nothing here is a phone run)

Also in PROJECT_PROGRESS.md section 10bn.

| What | How | Result |
| --- | --- | --- |
| Engine and room rules | `node --test` (`engine.test.ts`, `room.test.ts`, 33 tests): map reachability, movement determinism, combat, armour, recoil, grenades, protocol hardening, 8-player lobby, buying, headshots, walls stop bullets, plant → explosion, defuse with kit, time-out, half time and draw, faster-than-30 Hz cheat, fire rate and ammo, no data about hidden enemies, hidden bomb carrier, reconnect, weapon drop/pickup | pass |
| Full app test suite | `npm test`, `npx tsc --noEmit`, `npm run i18n:check` | 1202/1202 pass, typecheck clean, 63/63 |
| Live 4v4, 8 independent clients | `node tools/nightfall/live-match.mjs 8 4 25` (8 separate processes, real WebSockets, local server, one client drops and rejoins) | **7/7 PASS**: match ended 7-1 for the attackers after 10.2 min (8 rounds), every client saw the same result, 34 kills = 34 deaths, 2 plants, 121 purchases, the dropped client got its seat back, no protocol errors; snapshot gap p50/p99 33/38 ms; server ticks over budget 2 of 18 000; 15-37 prediction corrections per client (max 0.29 m), at weapon switches and plant start; about 17 KB/s per client |
| Live 1v1 | `node tools/nightfall/live-match.mjs 2 1 4` | 4 min, 6 rounds, 6 kills, corrections 6 per client (max 0.047 m); stopped by the time limit (match not finished, no plant: the attacker won every round by elimination) |
| App screens in a browser | web export + Playwright: desktop Chromium (English) and an emulated iPhone 13 landscape (Turkish, touch), two real players against a local server: menu, loadout with 3D preview, settings, private room, join by code, ready, countdown, match with HUD and touch controls, buy menu, keyboard movement and fire, scoreboard | works; software rendering only (about 10 FPS, not a performance figure) |
| Bots and training range | `node --test` (`engine/__tests__/bots.test.ts`, 18 tests): protocol, walk graph, shopping limits, bot room fill/start/level/join/back-to-lobby, hard beats easy on both sides, training range rules (start, free buy, target respawn, no round end, closing) | pass |
| Bots and range on the real server code | local build of `server/nightfall` (esbuild bundle) and a WebSocket client: `solo` training → `match` with `mode: training`, 8 bots in the roster, 360 snapshots in 12 s; `solo` bots/hard → lobby `mode: bots, level: hard`, ready, match after the 5 s countdown with 7 bots | works (local, no phone) |
| Blue hour look (2026-12-22) | web export + Playwright (Turkish) against a local server: menu scene, loadout, training range (buy, aim, hits, headshots, streak), a match against hard bots (damage, death, spectating, next round) | works, no page errors; desktop software rendering, not a performance figure |
| Maps Red Bazaar and Glacier Base (2026-12-22) | `NF_MAP=bazaar` / `glacier` `live-match.mjs 4 2 22` (4 separate clients, local server, one drops and rejoins); `maps.test.ts`; web export + Playwright (Turkish): picker, bot room, match on both maps; old app with new server and new app with old server | both matches 7/7 PASS (9.8 min each, 7-0 and 7-1); no page errors; desktop software rendering |
| Poses and button layout (2026-12-22) | `limbs.test.ts` (400 frames without drift, forearm roll, forearm bones in all six files), `layout.test.ts` (5 screens, 3 ready-made layouts, left-handed); contact sheets of all poses; menu scene over 24 s; web export + Playwright (touch, 844x390 Turkish, 667x375 English) with a local server: editor from the settings and from the pause menu of a running training match, drag, size, visibility, undo, ready-made layouts, hide, save, then firing with the new layout | pass, no page errors; one finger at a time, desktop software rendering |
| Phone (Expo Go) | – | **not done** |
| Render deployment | – | **not done** (needs the owner's Render account, §"Deploying on Render" in NIGHTFALL-SERVER.md) |

## 9. Known limitations

- Not run on a real phone: frame rate, touch feel, gyroscope, audio latency and landscape lock on iOS/Android are unverified.
- The server must be deployed once on Render by the owner; until then the app's default address does not answer (the menu shows the
  connection error with a retry; a local server can be entered in Settings).
- Three maps; public rooms keep their map from match to match (no vote). Two soldiers per team, chosen by the game, not by the player. No voice chat, no friends invite into a room (share the code), no ranked
  matchmaking or skill rating, no spectating of enemies, no replays.
- Anti-cheat is server authority and data hiding only (no aim-bot detection, no bans).
- The free Render plan sleeps after 15 minutes without players (first connection then takes up to a minute).
- The new look was seen only in a desktop browser with software rendering; the sounds were checked by level and spectrum, not by ear.
- Changing the map means baking the light again (§6).
- Career numbers are local to the device; training and bot matches are not counted in them.
- Bots: see the limitations in §1b (no grenades, no knife, one plan per round); bot difficulty and the training range are not verified on a phone.
