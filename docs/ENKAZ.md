# ENKAZ

A game of its own at `https://aliq0330.github.io/socialhub-mobile/enkaz/`: 12 people with hooks against a monster that builds its body from the city it
eats. First step (2026-12-22): one person plays, the other 11 are played by the computer. It is a web page, not a module of the app, and the app shows it: `enkaz/` has its own
`package.json`, its own three.js (0.188, WebGPU, with WebGL 2 where there is none) and shares no code, account or database with SocialHub.

## A match
Meteor (10 s, can be skipped), 5 minutes, end. The monster grows from 13 m to 88 m with what it swallows; every piece on its body is a real piece of the city.
Hold **Hook** to swing, let go to fly, hold **Jump** in the air to glide. A hook on a glowing plate pulls the person there; hold **Rip** to tear it off, then
hurl it: a hit makes the monster stagger. Six plates appear as it grows (0, 0, 24, 38, 50, 64 m). With no plate left its chest opens for 24 seconds:
tear out the heart to win. The monster takes the tower crane as an arm, the clock tower on its back and the train as a tail. A building whose lower
floors are gone comes down, wherever it stands.

## Where things are
| Folder | What |
| --- | --- |
| `src/sim/` | The whole match without a picture: city, falling buildings, rubble, monster, people, computer people. Fixed 60 steps a second, everything random comes from one seed, no three.js. A later server can run exactly this. |
| `src/render/` | Draws the state of `sim/`. `shared.ts` `TIERS` is what Light, Medium and High mean. |
| `src/play/` | Touch, mouse, keys and gamepad; camera; `director.ts` turns events into effects, sound and words |
| `src/audio/sound.ts` | Every sound and the music are made while playing; there is no sound file |
| `src/ui/` | Words (`text.ts`, Turkish and English) and the display |
| `tools/` | `sculpt_monster.py`, `build_assets.py` (make `assets/*.bin` from the repository's own files), `look.mjs` (pictures of any moment) |

## Rules that keep it fast on a phone
- Pieces of rubble and particles are not moved by the processor: each carries how it started, and the graphics chip works out where it is.
- What is behind the camera is not drawn; people, cars and buildings have a light version for the distance. Measured: 290 000 to 610 000 triangles and
  about 125 to 135 draw calls (Medium, High), 190 000 on Light.
- It starts on the level that suits the device (the app sends the phone's class as `?phone=`; Very low to High and the resolution are in its settings), lowers the sharpness while the pace is under 50 pictures a second, and stops doing that when it does not help.
- **What is made for one match is given back after it:** geometry and materials through `Stage.clear`, textures and mirrors through `ofMatch()`.
  Without that every new match kept 18 textures and 13 render targets.
- If WebGPU ended the page once, the next visit uses WebGL 2.

## In the app
Games page → "Telefonda oyna" → ENKAZ (`/games/solo/enkaz`, `src/features/games/games/enkaz/`): the page over the whole screen with the phone on its side, through
`react-native-webview` (in Expo Go) and an `<iframe>` in the web build. The app opens it with `?app=1&lang=..`; the page then has a "back to the app" button and says
`enkaz:leave`. It needs the internet; without it the app offers to try again. A new version of the game reaches the app with the web site, without an app update.

## Commands (in `enkaz/`)
```bash
npm ci
npm run check && npm test      # types; tests also run with the repository's `npm test`
npm run serve                  # http://localhost:8791
npm run build                  # -> dist/ (the Web workflow builds into dist-web/enkaz)
npm run look -- --gl "e.w.begin();e.live(40,'bot')"   # pictures; needs `serve`
```
Address options: `?q=low|medium|high`, `gl=1` (WebGL 2), `lang=tr|en`, `seed=11`.

## Not there yet
- **Other real people.** Needs a server of its own (like `server/nightfall/`, RULES.md J.11) that runs `src/sim/` and receives only inputs.
- Playing as the monster; accounts, coins, missions and a store (RULES.md L.9).
- Never run on a phone: frame rate, heat, touch feel and sound are unknown. In the test computer there is no graphics chip, so its pace says nothing.

Sources and licences: `enkaz/THIRD_PARTY.md` (also shown from the game's settings: the ninja outfit is CC BY and its author must stay named there).
