# 3D games on phones four or five years old

Owner's request (2026-12-23): the 3D games stutter badly on phones four or five years old; scan them all, fix it, add picture settings.
Rules: RULES.md J.13, J.14, J.17. No frame rate in this file was measured on a phone: numbers here are counted in a browser (draw calls, triangles, calls).

## What was wrong
1. The kit's games drew at the phone's full sharpness (about 3 million pixels) with full materials, a polish layer, reflections and fourfold smoothing, and only got softer after stuttering.
2. Metro (Subway) had fourfold smoothing by expo-gl's default, no pixel limit, no picture queue and sent whole buffers for small changes.
3. Okey had no picture settings, no limit and no queue. Racing began at Medium on every iPhone.
4. expo-gl ignores the last two arguments of `bufferSubData`: every small change sent the whole array.

## How it works now
- **Phone class** (`src/core/gl/phone.ts`, `phoneMemory.ts`): `weak` / `middle` / `strong` from the name of the graphics chip (iPhone: A12 and older / A13-A15 / newer).
  A game that finds the phone slower than its name keeps that for 14 days. An unknown chip is `middle`, a browser is `strong`.
- **Quality**: Auto, Very low, Low, Medium, High. **Resolution**: Auto, 35, 50, 70, 100 %. Both on the "Görüntü" tab of the settings screen every game shares (`docs/GAME-KIT.md`), in Racing and Rüzgâr Kuryeleri too. A game without a 3D scene (Okey while its flat table is chosen, `deep` in `KitSpec`) has Auto, Low, Medium and High only: Low stills decoration and sparks (`kit/fine.ts`).
  Auto resolution measures the phone behind the loading screen and steps down while playing (`stage/relief.ts`); a number the player chose is never changed.
- **What a level means** (`kit/stage/plan.ts`; Auto = Low / Medium / full picture for the three classes):

| Level | Most pixels | Materials | Detail | iOS smoothing (still / always moving) |
| --- | --- | --- | --- | --- |
| Very low | 0.30 M | simple | 0.6 | 0 / 0 |
| Low | 0.48 M | simple | 0.6 | 0 / 0 |
| Medium | 1.05 M | full, no polish | 0.8 | 2 / 0 |
| Auto on a strong phone | 2.3 M | all | 1 | 4 / 0 |
| High | the screen's own | all | 1 | 4 / 2 |
| Ultra (only games in `ULTRA_GAMES`: Dev Top, Hırsız Polis) | the screen's own | all | 1 | 0 (the finishing pass smooths) |

- **Simple materials** (`stage/plain.ts`): the scene's materials are changed in place to a cheap light model. Avatars keep theirs (their shader is written into the full material).
- **Fewer draws** (`stage/still.ts`): `joinStill(root, moving)` joins what never moves; `swarm` draws only living sparks; `crowd.ts` writes only the height of the spectators.
- **Light figures** (`stage/thin.ts`, `thinFigure`): an avatar that is small on the screen is drawn with a third of its triangles. Points at one place always move together (no tears at the
  seams of the picture), cloth keeps its outermost points and skin its innermost (skin never comes through), open hems stay straight, the two sides of a finger stay apart. Equal pieces are worked
  out once. Until 2026-12-25 the points were joined by place and picture alone: arms, shoes and coats were torn. When the camera comes close, show the full figure.
- **Everybody is there before the opening starts** (`stage/together.ts`): a scene awaits `together(first, all)` in its `build`, at most 9 seconds, and `Stage3D` draws four pictures behind the
  loading screen. An avatar built while the opening camera flies stops the picture each time (its files, its pictures, its shaders). A group match opens its line to the arena server only when
  the scene can be drawn (`useParty`, 12 seconds at the latest), so nobody misses the opening; the server waits 25 seconds for everybody.
- **Ultra** (`stage/ultra.ts`, `stage/castShadow.ts`; Dev Top is the first, 2026-12-26): the scene is drawn into a picture brighter than white, then glow, edge smoothing and colours; people
  and cars throw a real shadow on the ground. Only the player chooses it, Auto never does. A phone that cannot draw such a picture, or gets a black one, shows High. A scene gets `ultra` in its
  `build` and answers with `finish`; what is mixed over the picture (nets, curtains of light) needs paler colours there, because light now adds up truly (`DEEP` in `street.ts`).
  `FinishLook` can also ask for `contact` (darkness where things touch, half the picture's size; needs depths that can be read, else it is left out) and `grain`. Hırsız Polis: 58-61 -> 101-104 drawing calls
  and 147-153k -> 242-248k triangles in the three fixed views, about three times the time of High on a computer without a graphics chip. No phone has been measured.
- **Large pictures in half size on weak phones** (`core/gl/halve.ts`): `large(texture)` marks a picture without writing or faces; on simple materials, or after the phone reported short memory,
  `halveLarge` makes it half as wide and high on the graphics chip. Never cards, signs, written surfaces or faces.
- **Ways of the computer's players** (`kit/arena/ways.ts`): `warm(goals)` works them out in small steps behind the loading screen (`inSteps`). Found while playing they stopped the picture.
- **Bones** of people who are outside the picture do not move; far ones move with every second picture (Hırsız Polis, Dev Top).
- **Power saving and short memory** (`core/gl/lowPower.ts`, `shortMemory.ts`): with the phone's Low Power Mode, Auto draws 30 pictures a second and 85 % of the sharpness and says nothing about the
  phone's class; a memory warning empties the caches of pictures and starts Auto with smaller ones for 14 days. What the player chose by hand stays.
- **Numbers from real phones** (`core/gl/watch.ts`): every 3D view sends `perf_sample` (pictures a second, longest picture, stops a minute, loading time, chip, level) when the person shares usage
  data; staff see it in Yönetim paneli → Performans (`admin_perf_summary`).
- **`sendOnlyTheChange(gl)`** (`core/gl/webgl2.ts`): hands expo-gl only the changed part of an array.
- **Racing** `engine/quality.ts` (Very low added, pixel limit per level, Auto by class).

## Counted in a browser (draw calls / thousand triangles / WebGL calls per picture)
| Game | Before | Now, Auto on a strong phone | Now, Low |
| --- | --- | --- | --- |
| Kafa Topu (with the sculpted players, phone on its side) | 139 / 109 / 749 | 67 / 155 / 432 | 59 / 114 / 351 |
| Bowling | 115 / 155 / 491 | 26 / 155 / 196 | 21 / 25 / 154 |
| Hava Hokeyi | 92 / 16 / 396 | 60 / 16 / 275 | 60 / 15 / 258 |
| Basket Atışı | 64 / 92 / 327 | 28 / 91 / 178 | 28 / 61 / 148 |
| Bilardo | 60 / 63 / 291 | 32 / 62 / 175 | 37 / 49 / 179 |
| Gemideki Hain | 55 / 294 / 815 | 57 / 315 / 828 | 40 / 97 / 554 |
| Yakan Top (new, 2026-12-24) | - | 67 / 145 / - | 70 / 95 / - |
| Hırsız Polis (new, 2026-12-26; running through the streets, then the most: all of a gang close together, rain) | - | 28-42 / 68-140 / -, most 84 / 175 | 28-31 / 51-67 / -, most 78 / 130 (Very low, the dance at the end) |
| Okey, 3D table (new, 2027-01-01; classic, as `games.cjs` plays it) | - | 4 / 4 / - | 4 / 3 / - |
| Balon Savaşı (Gökyüzü Adaları) | - | 88 / 233 / - | 86 / 133 / - |
| Balon Savaşı, Şeker Dünyası | - | 84 / 278 / - | 83 / 148 / - |
| Balon Savaşı, Korsan Filosu | - | 85 / 258 / - | 85 / 143 / - |
| Balon Savaşı, Uzay İstasyonu | - | 86 / 229 / - | 86 / 126 / - |
| Körebe | 26 / 122 / 289 | 34 / 173 / 317 | 16 / 54 / 142 |
| Dev Top (High: every second picture draws the wet ground's mirror as well, counted in) | - | 82 / 154 / 1020 | 61 / 94 / 664 |
| Hangisi Sahte? (hideseek, phone on its side; the school of 2026-12-24, eleven rooms measured) | - | 25-58 / 90-176 / - (corridor the most) | 30 / 60 / - (corridor) |
| Racing (before the six worlds of 2026-12-25; now: `docs/RACING-GAME.md` §15) | 59 / 419 / 380 | 59 / 419 / 380 | 42 / 250 / - (Very low) |

Scenes with people differ with who is in view, so Körebe and Gemideki Hain are not the same moment before and after. King, 51 and Blöf (5 draws, 20-26 thousand triangles; Low 8-11) and the board games were light already (8-24 draws); for them pixels and materials are what counts.

## Making or changing a 3D game
- A scene of the kit takes `detail` and `reflections` from `build` and calls `joinStill` at the end; it never asks for the quality itself.
- `Stage3D` builds the scene again when the player chooses another quality. In `onReady` count up (`setLive((n) => n + 1)`), so that every effect sends the match to the new scene:
  switching a boolean off and on can be joined into one step by React, and then the new board stays empty.
- Build every figure behind the loading screen (`together`), never while the opening runs.
- Never step the quality down by itself while playing; only sharpness and `lighten()`.
- Look at the game on Low and on Auto, and change the quality in the middle of a match.
- Measure it and write the numbers down; `npm test` asks for them and refuses a game that is too heavy:
  `EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <folder outside the repo>`, then `node tools/perf/games.cjs <folder> <game> auto,low --save`
  (`tools/perf/games.json`). The tool also fails when a shader does not compile, and it makes the browser as poor as expo-gl on a phone: no `gl.canvas`, and what expo-gl has not written throws. Quality `short` is Auto after a memory warning: code that only such phones run must be opened too (`games.cjs <folder> all short`). `--time` compares JavaScript per picture of two versions, `--look <png>` takes a picture.

## 2026-12-26: freezes in Hırsız Polis, and what the same search found elsewhere
JavaScript per picture in a browser without its compiler, one computer, Auto, a match against the computer. **No phone's numbers.**

| Game | Before: average / longest (ms) | After | What it was |
| --- | --- | --- | --- |
| Hırsız Polis | 9.6 / 115 | 8.2 / 21 | the ways of the bots were worked out while playing, the display drew the whole screen again, all bones moved |
| Hangisi Sahte? | 5.4 / 172 | 4.3 / 15 | ways of the bots; which rooms are in sight was walked again and again |
| Gemideki Hain | 7.3 / 78 | 6.7 / 48 | ways to the jobs |
| Dev Top | 13.3 / 44 | 11.2 / 18 | bones of people nobody sees |

Memory of the pictures on Low (MB): Hırsız Polis 103 → 70, Dev Top 137 → 77, Yakan Top 102 → 58, Hangisi Sahte? 107 → 83. Auto on a strong phone is unchanged.
Occlusion (not drawing what walls hide) was checked and not built: Hangisi Sahte? already draws only the rooms in sight (19 calls), Gemideki Hain looks from above, where nothing is hidden.
