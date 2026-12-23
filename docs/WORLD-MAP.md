# World map: the Dünya tab as a map

Module `src/features/map/` (id `map`). The Dünya tab opens with a 3D map of the islands: drag, pinch, tap. The list of venues (`WorldDiscoverScreen`) stays one tap away and
stands in by itself when the map cannot be drawn or the module is off (`screens/WorldTabScreen.tsx`).

Since 2026-12-23 there is land: free and paid plots in the neighbourhoods, people's homes on them, visits and knocking.

Status: `CODE_COMPLETE`, engine `UNIT_TESTED`, database `LOCAL_SQL_VERIFIED`, screens `WEB_TESTED` (Chromium at phone size, software drawing): in demo mode, and as two people against a local copy of the database. **Never run on a phone.**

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

## Land
Server: `supabase/migrations/20270110000000_land.sql` (rollback beside it, check: `supabase/verification/local_land.py`, 68 checks, also in CI).

| What | How |
| --- | --- |
| Neighbourhoods | `land_areas`: `i1-a` Çınar (18 plots, free), `i1-b` Tepe (10, 500 coins), `i1-c` Sahil (18, 800; front row from no. 13: 1200). Later islands: two free ones of 20 and a shore of 14 (900) |
| One plot each | `land_claims` (owner is the key, plot is unique). Two at once: one gets it, the other pays nothing |
| Price | the place, plus `land_move_fee` (250, `economy_settings`) for whoever had a plot before. The first ordinary plot is free. Paid through the ledger as `store_purchase` with `detail.land` |
| New islands | `_land_grow`: the next island opens when fewer than 6 free plots are left in the ordinary neighbourhoods, or 85 % of everything is taken |
| Reading | `land_map()`: what is taken, my plot, prices. `land_area(id)`: who lives there, only for the neighbourhoods the camera is close to (`nearAreas`, at most 3) |
| Look | `land_styles`: own home, cottage, villa, tower are free; treehouse 900, lighthouse 1200, dome 1500, castle 2500. Ten roof colours |
| My own home | its outline (`homes/engine/mini.ts`, at most 5.6 KB) goes up by itself whenever the home has a new version; the first one replaces the cottage, never a house that was chosen |
| Hidden | "Adımı haritada gizle": friends still see the name, everybody else an unnamed house |
| Long away | `land_sweep()` (pg_cron, 02:17 UTC): 90 days without a visit = a notification, 14 days later the plot is free, the home is kept and coming back costs no fee |
| Without an account | `PhoneLandService`: one free plot kept on the phone, no neighbours |

Prices may be changed with SQL (`land_areas`, `land_styles`, `economy_settings`); then change `PRICES` / `STYLE_PRICES` in `engine/land.ts` with a migration, or the test fails.
Until the migration has run, the neighbourhoods say "Araziler yakında" and nothing else changes.

## Rules
- No picture files and no downloads: everything on the map is made by code from the layout. (An Expo update carries at most 1000 files.)
- A new venue type needs a place in `VENUE_SPOTS`, a zone and a model in `venueModels.ts`; a test fails without them.
- Plots never move: their number is their place, and the server sells numbers. Add islands or neighbourhoods, never reorder rows.
- A still map costs little: 20 pictures a second for sea and cars, none after about half a minute without a touch, none while the tab is not in view; 1.5 s after leaving, the graphics are given back.
- Reduced motion: no flights, no gliding, no moving sea.
- Low quality has no shadows; the resolution steps down by itself when the camera is slow.

## Not proven
Land and knocking between real accounts on Supabase; what many islands cost a phone (every open island is built).
Frame rate, warmth, memory and touch on a real iPhone; how closely the signs follow the picture while dragging there.
