# The street on the Home tab

Written 2026-12-28 (`PROJECT_PROGRESS.md` section 10gj; owner's choice out of six mockups). The Home tab opens with **my street**: my house first, then up to
eight friends' houses, then empty ground. It took the place of the full-screen venues (`HomeHero`, still the opening while the map module is off) and of the row
"online friends".

## What one sees
| Friend | House | Button |
| --- | --- | --- |
| Online, in no venue | Windows lit; their avatar stands in front (in an apartment: their face at the window of their floor) | "Go inside" when the home is open to me, else "Knock" / "Ring the bell", else their profile |
| In a venue, and I may know it | Dark, a note with the place | "Join them" |
| Not here, or it is not told | Dark | "Go inside" when open, else their profile |

- Somebody who hides where they are is **never** shown with a note: they look like anybody who is online. Who hides being online looks away. Both are decided by
  the database (`_friend_rows`, `live_venue_summary`), not by the page.
- Houses do not change places while one looks (`keepPlaces`). More than eight friends: "All" at the end of the faces.
- No friends: my house, two empty plots, Catpa asleep.
- An answered knock turns the button into "Go inside" (`useDoor`, the same doors as on the map).

## Where the data comes from
One request, `home_street(seen)` (`supabase/migrations/20270222000000_home_street.sql`): how my home and those of the eight friends look, and whether I may go in or
knock. Every minute while the tab is in front, and only sent again when it changed. A database without it gives the friends alone (`friends_page`); every home then
is a cottage. Where somebody is comes from `useFriendPlaces` as everywhere else.

## The pictures
`assets/street/` (own work, made of the map's own models, no third-party files): 7 kinds x 10 roofs, 4 shapes of self-built homes, 7 heights of apartment
buildings, empty ground, the far town. The light of the windows is a picture of its own, laid over the dark house; in a building only the owner's floor is cut out of
it (`floorBand`).
- A **self-built** home is not drawn from its plan: the ready-made plan that comes closest (storeys, roof) stands in.
- An apartment building has one colour and shape here, whatever its founder chose; only its height and the lit floor are its own.
- No place on the map yet: a cottage, always with the same roof for the same person.

Making them again (after a change of `map/rendering/homeModels.ts` or `buildingModels.ts`; about 25 minutes on four processors):
```bash
node tools/street/dump.mjs <work folder>
<python with bpy 5> tools/street/render.py <work folder> 640 24 <names of the .json files>
python3 tools/street/build.py <work folder>
```

## The people
`street/StreetPeople.tsx`: one see-through 3D view, my avatar and that of the friend I stand at (never more than two), the avatars' own files. I walk while the street
moves, a friend waves and then plays the movement of their profile. It exists only while the tab is in front, rests when the page is scrolled past it, draws 30 pictures a
second while nobody walks, and takes half-size textures unless the phone is known to be strong. When 3D cannot start the faces stay and the street works without it.
Reduced motion: no walking animation of the street, friends stand still.

## Status
`BACKEND_CONNECTED` after the migration; run in a desktop browser only. **Never run on a phone**: frame rate, memory and heat of the 3D view on the Home tab are not known.
