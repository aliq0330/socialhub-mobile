# Engine trial (Motor denemesi)

A trial, not a feature: would our games stutter less if another engine drew them? One scene is drawn in three ways, and each is measured on the same phone.
Staff panel → Motor denemesi (`/admin/engines`, admins only). No game uses any of it.

| Way | Who draws | Where the code runs |
| --- | --- | --- |
| `app` | three.js through expo-gl, as in every game today | the app's own JavaScript (Hermes; no JIT) |
| `web` | the same three.js code | a web page in `react-native-webview` (WebKit; JIT) |
| `godot` | Godot 4.5.1, web export, one thread, Compatibility renderer | the same kind of web page (WebAssembly) |

## The same scene
The street of Dev Top, its ball and the eight dressed figures of a real match (about 150,000 triangles with eight people); one plays, the others run, stand and jump by themselves.
- Same files: `public/engines/files/`. Same number of pixels (`PIXELS`, about a million), no smoothing of edges.
- Same steps: `src/features/moderation/engines/world.ts` and its twin `tools/engines/godot/world.gd` (`__tests__/engines.test.ts` compares the numbers).
- Same colours: the shaders share their text (`shades.ts`, `COMMON`); `build.mjs` writes the Godot ones from it.
- `app` and `web` share `scene.ts` to the last line; only the place where it runs differs.

Not in it: the network, sounds, the score, other parts of a match. It measures drawing and moving people, so a good number here is no promise for a whole game.

## Measuring
"Ölç" shows 8, 16 and 32 people, ten seconds each after 2.5 seconds to settle (`meter.ts`): pictures a second, the gap that one picture in a hundred exceeds, the longest gap, and the engine's own work for a picture.
The app's way and the two pages report to the same list; it stays on the phone (`results.ts`). "Safari'de aç" shows its table on the page only.
An iPhone draws web pages at 60 a second at most, and at 30 in Low Power Mode: with equal FPS compare the slow pictures and the work.

## Building
The pages lie in `public/engines/` and go to GitHub Pages with the web site, so the phone can open them only after a merge. The app carries none of it; the `app` way fetches the files once (13 MB) into its cache.
```bash
EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --no-minify --output-dir <dist>
node tools/engines/capture.cjs <dist> <folder>             # the figures, out of a running match
node tools/engines/assets.mjs <folder>                     # public/engines/files
GODOT=<Godot 4.5.1> node tools/engines/build.mjs           # both pages; needs the web export templates of the same version
node tools/engines/try.cjs <pictures> web,godot --measure  # opens them here
node tools/live/engines.mjs <database> <dist> <pictures>   # the page in the app
```
After a change of the files raise `FOLDER` in `engines/files.ts`. Downloads: three.js page about 13 MB, Godot page about 16 MB.
Godot is under the MIT licence (`public/engines/godot/LICENSE.txt`).

## State
Tried in Chromium on a computer without a graphics card: it opens, plays and measures. Those numbers say nothing about a phone. **Not yet run on a phone.**
When the owner has decided, take the losing ways out again (the pages are 29 MB in the repository).
