# The street on the Home tab

Written 2026-12-28 (`PROJECT_PROGRESS.md` section 10gj; owner's choice out of six mockups). The Home tab opens with **my street**: my house first, then up to
eight friends' houses, then empty ground. It took the place of the full-screen venues (`HomeHero`, still the opening while the map module is off) and of the row
"online friends".

## What one sees
| Friend | House | Button |
| --- | --- | --- |
| Online, in no venue | At night windows lit; by day the door and the curtains open and smoke over the chimney; their avatar stands in front (in an apartment: their face at the window of their floor) | "Go inside" when the home is open to me, else "Knock" / "Ring the bell", else their profile |
| In a venue, and I may know it | At night dark, by day the door shut and the curtains drawn; a note with the place | "Join them" |
| Not here, or it is not told | The same without a note | "Go inside" when open, else their profile |

- Somebody who hides where they are is **never** shown with a note: they look like anybody who is online. Who hides being online looks away. Both are decided by
  the database (`_friend_rows`, `live_venue_summary`), not by the page.
- Houses do not change places while one looks (`keepPlaces`). More than eight friends: "All" at the end of the faces.
- No friends: my house, two empty plots, Catpa asleep.
- An answered knock turns the button into "Go inside" (`useDoor`, the same doors as on the map).

## Day and night (2026-12-29)
The theme decides between day and night, the phone's clock what kind of day or night (`engine/sky.ts`, looked at every minute): the light theme is never dark and the dark one never
bright, so the words on the sky can always be read. With the theme on "system" the street turns with the day.

| Theme | Hours | Sky |
| --- | --- | --- |
| Light | 5-10 morning, 10-16 noon, else golden | Sun, four clouds, now and then a flock of birds |
| Dark | 5-8 and 17-21 dusk, else night | Moon with craters, twinkling stars, seldom a falling one, two dim clouds |

- **Small life:** by day a sparrow on the arm of every third lamp (it flies away when touched and is back after some seconds) and butterflies in front of the house one is at; at night an owl
  (blinks, looks to both sides, calls and spreads its wings when touched), moths at the lamps, fireflies, windows of the far town that go out and on. It is decoration and never says anything
  about people (RULES.md P.9); only smoke and the open door do, and only what the light in the windows says at night.
- **Smoke** rises only from kinds with a chimney (cottage, tower, lighthouse); the others say it with door and curtains, an apartment with the curtains of its floor. A mansion of one's own
  has a glass door that cannot be drawn open; its curtains open.
- **Catpa** says good morning in the morning, waves later and sleeps from 23 to 5 at night.
- **Cost:** everything reads one clock on the UI thread (`street/clock.ts`), which stands still when the tab is not in front, the street is scrolled away, the phone saves power or asks for less motion.
- **Light on the avatars** changes with the hour (`LIGHTS` in `StreetPeople.tsx`). Colours: `colors.street.<hour>`.
- **Sounds:** `assets/street/sounds/`, own work (`tools/street/sounds.py`); silent when the phone is on silent.

## Where the data comes from
One request, `home_street(seen)` (`supabase/migrations/20270222000000_home_street.sql`): how my home and those of the eight friends look, and whether I may go in or
knock. Every minute while the tab is in front, and only sent again when it changed. A database without it gives the friends alone (`friends_page`); every home then
is a cottage. Where somebody is comes from `useFriendPlaces` as everywhere else.

## The pictures
`assets/street/` (own work, made of the map's own models, no third-party files), each once for the evening and once for the day: 7 kinds x 10 roofs, 4 shapes of self-built homes, 7 heights of apartment
buildings, empty ground, the far town. The light of the windows (`_lit`) and, by day, the open door and curtains (`_in`) are pictures of their own, laid over the house; in a building only the owner's floor is cut out of
it (`floorBand`).
- A **self-built** home is not drawn from its plan: the ready-made plan that comes closest (storeys, roof) stands in.
- An apartment building has one colour and shape here, whatever its founder chose; only its height and the lit floor are its own.
- No place on the map yet: a cottage, always with the same roof for the same person.

Making them again (after a change of `map/rendering/homeModels.ts` or `buildingModels.ts`; about 40 minutes for the day and 25 for the evening on four processors):
```bash
node tools/street/dump.mjs <work folder> && node tools/street/dump.mjs <work folder> in
<python with bpy 5> tools/street/render.py <work folder> 640 24 evening <names of the .json files without _in>
<python with bpy 5> tools/street/render.py <work folder> 640 24 day <names of the .json files without _lit>
<python with bpy 5> tools/street/life.py <work folder>          # owl, sparrow, clouds, moon
python3 tools/street/build.py <work folder> [evening] [day] [town] [life]
```

## The people
`street/StreetPeople.tsx`: one see-through 3D view, my avatar and that of the friend I stand at (never more than two), the avatars' own files. I walk while the street
moves, a friend waves and then plays the movement of their profile. It exists only while the tab is in front, rests when the page is scrolled past it, draws 30 pictures a
second while nobody walks, and takes half-size textures unless the phone is known to be strong. When 3D cannot start the faces stay and the street works without it.
Reduced motion: no walking animation of the street, friends stand still.

## Status
`BACKEND_CONNECTED` after the migration; run in a desktop browser only. **Never run on a phone**: frame rate, memory and heat of the 3D view on the Home tab are not known.

## First steps (2026-12-30)
While somebody new has their first steps to do (`useFirstStepsOpen`), the street is up to 150 points lower, so that the card under it is seen.
