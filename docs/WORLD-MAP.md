# World map: the Dünya tab as a map

Module `src/features/map/` (id `map`). The Dünya tab opens with a 3D map of the islands: drag, pinch, tap. The list of venues (`WorldDiscoverScreen`) stays one tap away and
stands in by itself when the map cannot be drawn or the module is off (`screens/WorldTabScreen.tsx`).

Status: `CODE_COMPLETE`, engine `UNIT_TESTED`, screens `WEB_TESTED` in demo mode (Chromium at phone size, software drawing). **Never run on a phone.**

## Parts
| Where | What |
| --- | --- |
| `engine/layout.ts` | Where everything lies: 15 venues, their zones, the neighbourhoods and every plot, for the main island and for island 2, 3, ... without an end. Pure numbers; the server keeps only names and prices |
| `engine/terrain.ts` | Coast and hills |
| `engine/camera.ts` | The camera without three.js: drag, zoom at a point, flights, gliding, `project` and `ground`. `rendering/eye.ts` hands it to three.js; a test proves that both agree |
| `engine/labels.ts` | Which signs are shown at which distance, never one over another |
| `engine/daylight.ts` | Night and golden light by the hour of the phone |
| `rendering/kit.ts` | Low-poly pieces written straight into number arrays (no three.js object per piece), so an island is built in about a tenth of a second and tested in Node |
| `rendering/venueModels.ts`, `islandModel.ts` | The 15 venues drawn small, ground, roads, trees, people, clouds |
| `rendering/mapRenderer.ts` | The scene: one material for everything built, one shadow that follows the view |
| `components/MapSurface.tsx` | Drawing surface, touches, the frame loop |
| `components/SignLayer.tsx` | The signs: ordinary views; their places go to the screen through one shared value, never through React |

## Rules
- No picture files and no downloads: everything on the map is made by code from the layout. (An Expo update carries at most 1000 files.)
- A new venue type needs a place in `VENUE_SPOTS`, a zone and a model in `venueModels.ts`; a test fails without them.
- Plots never move: their number is their place, and the server sells numbers. Add islands or neighbourhoods, never reorder rows.
- A still map costs little: 20 pictures a second for sea and cars, none after about half a minute without a touch, none while the tab is not in view; 1.5 s after leaving, the graphics are given back.
- Reduced motion: no flights, no gliding, no moving sea.
- Low quality has no shadows; the resolution steps down by itself when the camera is slow.

## Not proven
Frame rate, warmth, memory and touch on a real iPhone; how closely the signs follow the picture while dragging there.
