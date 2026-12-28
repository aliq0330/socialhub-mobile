# Data use: what a phone downloads, and how it stays small

Written 2026-12-25 (`PROJECT_PROGRESS.md` sections 10fg and 10fh). Three habits, for every list, hint and picture of the app.

## 1. A list comes a page at a time

- `usePaged` (`src/shared/paging/`) loads the first page; `<LoadMore query={...} />` under the list asks for the next one ("Daha fazla göster"). When the list
  is refreshed or left, only its first page is kept.
- `readPage` asks a database function with `lim` and `off` for one page. It also names the older function that gives everything: a database without the paged
  one is asked with that, and the search is done on the phone (RULES.md D.3).
- **The server searches.** A field that filters what happens to be loaded misses the rest. `useSettled` waits until the typing pauses.
- **A number is not a list.** Counts come from their own small function (`friends_summary`, `community_waiting`, `event_invited_count`, `missions_waiting`).
- **A few people are not a list** either: `friends_among`, `friend_requests_page(people)`, `event_people_meta_of` answer for those on the screen (at most 60).

## 2. After a change only what changed

- A hint says what changed; only that is asked for: `conversation_changes(ids)` for a chat row, `get_receipts_of(cid, people)` for a reader. After the phone was
  away: `conversation_changes(since)`.
- Lists that are asked again and again go through "only if it changed": the phone sends the hash of the answer it has (`seen`) and the server says
  `{same: true}` (14 bytes) or sends the new one with its hash (`_if_changed` in SQL, `SeenAnswers` in `src/shared/utils/seen.ts`).
  Used by: `land_map_seen`, `building_get_seen`, `room_page`, `room_faces_seen`, `list_events_seen`, `game_catalog_seen`, `economy_seen`, `home_street`.
- A neighbourhood of the map goes further: `land_area_seen` compares house by house, and a house whose small model is the same comes without it
  (`src/features/map/services/areaMemory.ts`).
- The chat of a game room asks for the lines after the last ones it has (`games/engine/roomChat.ts`).
- The server still works out the answer: this saves data and the phone's work, not the database's.

## 3. Pictures

- **Shrunk before upload** (`preparePhoto`): photos to 1920 pixels on the long side, covers 1440, faces 512, as JPEG (WebP when it may be see-through). The copy
  has no place or camera data.
- **A small copy for lists** (800 pixels, `smallCopy`). The photo's name says that it has one: `<id>.jpgl` has `<id>.jpgs` beside it. The database keeps one path,
  and the same storage policy covers both files. A photo from before 2026-12-25 has no copy; lists show the photo itself.
- **Kept on the phone:** files never change under their name, so they are sent with `cache-control` of a year, and `Photo` keeps them on the disk under a name
  made from the path, not from the signed address, which is new every hour (`photoCache.ts`). They are forgotten when the account changes.
- Videos and voice messages of a chat are downloaded when they are played.

## 4. The wardrobe
Clothes and hair are not in the app: each file comes once from the file server, the first time somebody in sight wears it, and stays on the phone (`docs/ONLINE-FILES.md`).
Colours of one garment share its mesh and folds, all hair shares one picture. A garment is about 0.2 to 0.5 MB.

## Measured (2026-12-25, local Postgres, uncompressed answer of the function; not a phone and not the live project)

| What | Before | Now |
| --- | --- | --- |
| Friend list with 1000 friends | 334 KB | 10 KB a page (30) |
| The number of friends on the profile | 334 KB | 71 bytes |
| Game catalogue | 28 KB, stale after 30 s | 13 KB once, then 14 bytes |
| Finished missions on the games page | 102 KB | a few numbers |

## Adding something

A list that can grow gets a paged function with a total order (end the `order by` with the id), `lim` capped in SQL, and `LoadMore`. A screen that asks again by
itself uses `seen` or an "after" argument. A picture picker calls `preparePhoto`, an upload `sendFile`, a screen `Photo`.

SQL: `supabase/migrations/20270203000000_lighter_lists.sql` (only new functions, rollback beside it); check: `supabase/verification/local_lighter_lists.py`.

## Limits

- Offset pages can miss a row when somebody leaves the list between two pages; pulling to refresh shows it. A row that comes twice is shown once.
- `my_communities` and the friends' suggestions are still one answer (small, capped or bounded by what one person joins).
- Not measured on a phone: the use of the disk cache, scrolling, and the data of a whole evening.
