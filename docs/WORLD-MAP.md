# World map: the Dünya tab as a map

Module `src/features/map/` (id `map`). The Dünya tab opens with a 3D map of the islands: drag, pinch, tap. The list of venues (`WorldDiscoverScreen`) stays one tap away and
stands in by itself when the map cannot be drawn or the module is off (`screens/WorldTabScreen.tsx`).

Since 2026-12-23 there is land: free and paid plots in the neighbourhoods, people's homes on them, visits and knocking.

Status: `CODE_COMPLETE`, engine `UNIT_TESTED`, database `LOCAL_SQL_VERIFIED`, screens `WEB_TESTED` (Chromium at phone size, software drawing): in demo mode, and as two people against a local copy of the database. **Never run on a phone.**

## How it looks
A canlı maket şehir (a living model city), agreed with the owner: seen from above at a slant, soft shadows, real-looking stuff, small and very detailed; never flat cartoon and never satellite pictures.
Since 2026-12-29 (the owner chose it from a drawing: a warm, realistic town on the Aegean) the centre is an old town: attached houses with tiled roofs, shutters, awnings and roof terraces around cobbled squares with fountains, umbrella pines and cypresses, dry patches in the meadows, pale sand with rows of sunshades, lamps on the piers, natural car colours, only a little of the model-city blur. The five open venues are buildings of that town (no giant cup, joystick or mirror ball). The houses are scenery: nobody lives there, they carry no name and cannot be tapped.

| From | What is seen |
| --- | --- |
| far away | sea, clouds, islands with their names, friends' pictures, my home |
| an island | neighbourhoods, hills, coast, roads, venues |
| a neighbourhood | houses, gardens, free ground, trees, cars |
| a street | balconies, fences, garden things, light in the windows of whoever is at home, names, people walking (decoration) |

Every island has a theme (`themeOf`): green (main), tropic, snow, autumn, blossom, sun. Day, evening and night follow the phone's hour; showers and snowfall come from the clock (`skyOver`), the same for everybody.
Ground nobody has taken is a small meadow with trees, so that a street is green before the first neighbour comes.

## Parts
| Where | What |
| --- | --- |
| `engine/terrain.ts`, `streets.ts` | Coast, hills, lake, themes; every street as a line |
| `engine/plotData.ts` | Where every plot stands. Written once by `tools/map/plots.mjs --write`; data from then on. **Never run it again for an island that is open** (`__tests__/places.json` fails if a plot moves) |
| `engine/layout.ts` | Neighbourhoods, plots with their height and turn, places of the islands without an end |
| `engine/ground.ts` | The ground as people made it: levelled under plots and streets |
| `engine/camera.ts` | The camera without three.js: drag, zoom at a point, turn with two fingers, flights, hills (`pick`, `floor`). `rendering/eye.ts` hands it to three.js; a test proves that both agree |
| `engine/labels.ts` | Which signs are shown at which distance, never one over another |
| `engine/daylight.ts` | Night, golden light and weather |
| `rendering/kit.ts` | Pieces written straight into number arrays with a number for their stuff (wood, tile, glass, grass, ...); tested in Node |
| `rendering/paint.ts`, `water.ts`, `fall.ts`, `post.ts` | Materials drawn by the graphics chip without pictures: patterns of every stuff, sea, rain and snow, film look (bloom at night, model-city blur, smooth edges). `post.ts` checks its own picture and gives way to plain drawing when the phone cannot do it |
| `rendering/venueModels.ts`, `homeModels.ts`, `islandModel.ts`, `roads.ts`, `flora.ts`, `landMesh.ts` | Venues, houses (three finenesses), streets, plants, ground |
| `rendering/town.ts` | The blocks of the old town: which edges of a block have houses (`BLOCKS`), a house, awnings, fountain, tables. `standsAt` in `islandModel.ts` says what a venue's place shows: the venue, a town square where a venue of the centre is shut, elsewhere a park or the beach |
| `rendering/buildingModels.ts`, `pieces.ts` | Apartment buildings; windows, doors, railings and garden things shared with the houses |
| `rendering/quarters.ts` | Houses of a neighbourhood: a coarse mesh always, a fine one only while somebody is near; one changed house does not rebuild the others |
| `rendering/mapRenderer.ts` | The scene. Long work is cut into steps of a few milliseconds (`work`) |
| `components/MapSurface.tsx`, `SignLayer.tsx` | Drawing surface, touches, frame loop; the signs as ordinary views |

## Land
Server: `supabase/migrations/20270110000000_land.sql` and `20270112000000_land_city.sql` (rollbacks beside them, check: `supabase/verification/local_land.py`, 83 checks, also in CI).

| What | How |
| --- | --- |
| Neighbourhoods | `land_areas`: `i1-a` Çınar (18 plots, free), `i1-b` Tepe (10, 500 coins), `i1-c` Sahil (18, 800; front row from no. 13: 1200), `d` Zeytinlik (26, free), `e` Yalı Boyu (26, 1000), `f` Bulut Tepesi (45, 650), `g` Göl Evleri (29, 650), `h` Bahçeli Mahalle (30, free): 202 plots. Later islands 229: `a`-`d` 33 each and free, `e` and `f` by the sea 32 each (900), `g` on the hill 33 (600) |
| One plot each | `land_claims` (owner is the key, plot is unique). Two at once: one gets it, the other pays nothing |
| Price | the place, plus `land_move_fee` (250, `economy_settings`) for whoever had a plot before. The first ordinary plot is free. Paid through the ledger as `store_purchase` with `detail.land` |
| New islands | `_land_grow`: the next island opens when fewer than 12 free plots are left in the ordinary neighbourhoods, or 85 % of everything is taken |
| Reading | `land_map()`: what is taken, my plot, prices, where my friends live, whether an island opened in the last 14 days. `land_area(id)`: who lives there, only for the neighbourhoods the camera is close to (`nearAreas`, at most 4) |
| Look | `land_styles`: own home, cottage, villa, tower are free; treehouse 900, lighthouse 1200, dome 1500, castle 2500. Ten roof colours |
| My own home | its outline (`homes/engine/mini.ts`, at most 12 KB as the database counts it: `20270114000000_land_mini.sql`) goes up by itself whenever the home has a new version or `MINI_FORMAT` was raised. The first one takes the place of the ready-made house; whoever picks another look afterwards keeps it. It carries what one recognises a home by: roof and eaves, window frames and bars, other finishes, the garden's own wall, trees, cars. `miniSpace` keeps the house large and fits the whole garden around it |
| Hidden | "Adımı haritada gizle": friends still see the name, everybody else an unnamed house |
| Long away | `land_sweep()` (pg_cron, 02:17 UTC): 90 days without a visit = a notification, 14 days later the plot is free, the home is kept and coming back costs no fee |
| Without an account | `PhoneLandService`: one free plot kept on the phone, no neighbours |

The app reads `land_map_seen`, `building_get_seen` and `land_area_seen` (`20270203000000_lighter_lists.sql`): only what changed since the last answer, and a house's outline only when it is new (`docs/DATA-USE.md`).

Prices may be changed with SQL (`land_areas`, `land_styles`, `economy_settings`); then change `PRICES` / `STYLE_PRICES` in `engine/land.ts` with a migration, or the test fails.
Until the migration has run, the neighbourhoods say "Araziler yakında" and nothing else changes.

## Apartment buildings
Server: `supabase/migrations/20270113000000_buildings.sql`, then `20270223000000_moving.sql`, which holds the current text of nearly every function, and `20270224000000_leaving.sql` (who pays, who manages) (rollbacks beside them; checks `supabase/verification/local_{buildings,moving,leaving}.py`, also in CI). App: `engine/buildings.ts`, `buildingDetail.ts`, `rendering/buildingModels.ts`, `hooks/useBuilding.ts`, `components/{BuildingSheet,AgreementCard,ManageBuilding,FoundSheet,DealBanner}.tsx`.

| What | How |
| --- | --- |
| Making one | Whoever has a plot taps "Apartman yap" (free) and lives on the ground floor. Four shapes, ten colours, a name. The choice stands on the map behind the sheet |
| Floors | `land_buildings` + one row of `land_claims` per floor (`building_id`, `floor` 0..6): one person has one place, a house or a floor. At most 7; built floors stay, an empty one has closed shutters |
| The agreement | `land_deals`: the manager invites (friends, or members of the community) or says yes to somebody who asked; then that person moves in with their own tap. Without both nothing happens. It ends 14 days after the yes, and with the manager who gave it: a new one decides anew. A yes needs a free floor; if the building fills up meanwhile the call on the map goes and the card can be declined. The card says what the person gives up by moving and asks whether to hide the name |
| Price | half of the place (free in ordinary neighbourhoods), plus the moving fee for whoever had a place before. Everybody pays only their own floor, to the game; no coins between people |
| Own outside | every floor chooses its windows (5) and balcony (5, not on the ground floor); the inside is the person's home |
| Bells | the sheet lists every floor from the top: who lives there, whether somebody is in, go in or knock. At night only floors with people at home are bright. The profile rules hold, but neighbours of one building know each other |
| Putting somebody out | more than half of all residents have to vote (`land_votes`), then 14 days (`leave_at`, `leave_why = 'vote'`). Counted again whenever somebody votes, comes or goes (`_building_settle`); neighbours who came after the majority do not save the person. A neighbour whose name one may not see can be voted about too (`building_vote_at`: floor + since when). The person keeps the home and pays no fee for the next place, also when they go before the day. A manager who has to leave hands over at once to the neighbour who has lived there longest and stays. In a building of two nobody can be put out: one is not more than half |
| Leaving | the building stays while anybody lives there; the longest resident becomes manager; the last one frees the plot (`_building_left`, a trigger, so every way out is covered) |
| Community building | made by an owner or admin; only members live there; name, picture and emblem on it. Whoever is no member any more has 14 days (`leave_why = 'club'`), called off when they come back. Taken out or banned: no moving fee. Left of their own accord (`_leaves_own`): the usual fee, also after giving the flat up or waiting for the day; its manager must be a member. Without any member left, or when the community is closed, it is an ordinary building. When it is full the sheet shows free plots nearby, where an admin with a plot can make the second one |
| Chat | an ordinary group, made when the first resident opens it; everybody comes in with their own tap |
| Name | its own, else that of its manager, and only for those who may know that name (`_building_name(b, me)`); otherwise "Apartman" |
| Changing one's mind | another empty floor of the building (`building_floor`), the management to a neighbour (`building_hand_over`), a building with one person back to a house (`building_dissolve`): all free |
| Notifications | `building_invite`, `_ask`, `_ok`, `_no`, `_joined`, `_leave`, `_club`, `_left`, `_manager`; they open `/world?building=<id>` |

The roof terrace belongs to everybody but is only a picture on the map: one cannot walk there yet. Changes of places wait for each other (one lock for the whole map, `_land_lock`; order: wallet, this lock, rate limits), so two people cannot get one floor and nothing gets stuck.

## Rules
- No picture files and no downloads: everything on the map is made by code from the layout. (An Expo update carries at most 1000 files.)
- A new venue type needs a place in `VENUE_SPOTS`, a zone and a model in `venueModels.ts`; a test fails without them.
- Plots never move: their number is their place, and the server sells numbers. Add islands or neighbourhoods, never reorder rows.
- A still map costs little: 20 pictures a second for sea and cars, none after about half a minute without a touch, none while the tab is not in view; 1.5 s after leaving, the graphics are given back.
- Reduced motion: no flights, no gliding, no moving sea.
- Levels are a table (`engine/levels.ts`); `core/gl/pacer.ts` picks the level for the phone and eases it while the map moves (`docs/MOBILE-3D-PERFORMANCE.md`). The last button on the right opens the choice.

## Not proven
The town look of 2026-12-29 on a real phone (speed, warmth, night). The pictures of the Home tab's street (`tools/street/`) still show the garden trees as they were before it.
Apartment buildings between real accounts; a street full of seven-floor buildings on a real phone (up to about 10,000 triangles each from near, 1,000 to 2,500 from above, under 600 from afar).
Land and knocking between real accounts on Supabase; what many islands cost a phone (every open island is built).
Frame rate, warmth, memory and touch on a real iPhone; how closely the signs follow the picture while dragging there.
