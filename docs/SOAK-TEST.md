# Long play: does a game grow, slow down or close?

Added 2026-12-27. Two parts: a browser measures what grows, a phone shows heat and iOS closing the app. Neither replaces the other.

## 1. On the computer: `tools/perf/soak.cjs`
```bash
EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <folder outside the repo>
node tools/perf/soak.cjs <folder> <games> --open 6     # opens, plays, leaves, again and again: what is not given back
node tools/perf/soak.cjs <folder> <games> --stay 30    # stays in it for 30 minutes, a finished match starts again
```
After a full clean-up of the memory it notes the JavaScript heap, page nodes, listeners, timers, sounds, 3D contexts, what lives on the graphics chip and
the JavaScript time per picture. "LOOK AT IT" means that something is a fifth above the beginning and still climbs, or that an error was thrown.
Nothing is painted, so the numbers are no phone's. It covers the games with a match against the computer (`/games/solo/<game>`); Racing, Rüzgâr Kuryeleri, NIGHTFALL,
the venues, homes and the world map have their own screens and are **not** covered.

## 2. On the iPhone (owner)
Battery above 50 %, not charging, no case, brightness in the middle, Expo Go freshly opened. Write down: game, minute, what happened.

| Test | Do | Good | Tell us |
| --- | --- | --- | --- |
| A. Long match | One 3D game for 30 minutes, match after match | as smooth at minute 30 as at minute 1; warm, not hot | stutter that grows, screen that dims by itself (heat), battery drop above 15 % |
| B. In and out | Enter and leave the same avatar game 15 times | the 15th opening is as quick as the 2nd | the app closes or starts again |
| C. Tour | Venue → world map → home → three different 3D games, twice | no black or empty scene | which screen, which turn |
| D. Interruptions | During a match: another app for a minute, a call, lock and unlock | the match goes on, sound comes back | frozen picture, no sound |

Do A with Yakan Top and Gemideki Hain (many avatars) and one table game. A result counts as `DEVICE_TESTED` only for the game, phone and version written down.
