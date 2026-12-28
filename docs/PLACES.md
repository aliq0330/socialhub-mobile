# The venues and what one does in them (2026-12-27)

The owner: too many venues and nothing of their own in them. Six stay open, each with something that exists only there. Code: `src/features/places/`; database: `20270215000000_open_rooms.sql` (rooms),
`20270216000000_places.sql` (tables, treats, club, cinema), `20270217000000_weddings.sql` (boutique, marriage). Checked by `supabase/verification/local_places.py` (parts `rooms`, `tables`, `club`, `cinema`, `wedding`).

## 1. Which venues
Open: `cafe`, `game-arcade`, `nightclub`, `cinema-hall`, `wedding-registry-office`, `home`. The other nine are **hidden, not deleted**: `venue_doors.open` (SQL) says which; the app shows only open ones (`useOpenVenueTypes`),
the server opens no room in a closed one. To bring one back: set `open`, and give it something to do first.

A venue's own content hangs on the extension `world.places` (`WorldPlace`: `usePlace(context)` returns signs, buttons, banner, sheets, camera; `Card` stands on the venue's page). The room itself stays the world module's.

## 2. Rooms
- **Go in:** an open room nobody owns; the server fills one before it opens the next ("Kafe 1", "Kafe 2") and closes it when empty.
- **Private room:** costs coins for 1, 2 or 3 hours (100 / 180 / 250; `place_prices`), can be made longer up to six hours. When the time is over no new table opens; a running game is played to its end, then the room closes
  **three minutes later**. The clock stands in the room's title.
- One's own home stays free and without a clock. The ready-made `home` venue is no longer listed anywhere (2026-12-28, `isVenueListed`): "Evim" is the one home; the server keeps the door open because a visit is a room of this venue.
- Older apps: `create_room` makes the same private room for one hour at today's price.

## 3. Tables and machines (café, arcade)
Each table or machine belongs to one game (`engine/spots.ts`, the same list in SQL; a test compares them): the café four square okey tables for four (one chair on each side) and three small tables for backgammon; the arcade air hockey, pool, basketball, bowling, racing, football heads and others.
Sit down, "Play": the first one waits and everybody in the room sees "Ali is looking for a player" with a button that leads to the chair and into the match. A full table starts by itself; afterwards one is back on the same chair.
The pill at the top ("Choose a table / machine") lists all of them; a tap walks there (`WorldEngine.goNear` for machines without chairs).
Others can watch. **Boards:** the café's masters of the week (wins, new every Monday), the arcade's records per machine. Whoever loses a first place is told (`place_record_beaten`).

## 4. Treats
At the counter: tea, coffee, lemonade, cake, popcorn... for oneself or somebody in the room. Coins go through the ledger (`_place_pay`, one id per purchase); nothing is ever paid from person to person.

## 5. Night club
One desk, a queue of DJs, three tracks each. The server says what plays since when, so everybody hears the same second; light and dancers follow the beat. Flames for the DJ raise the energy; enough of them (half of the listeners, one where there is only one)
and it rains confetti. "Hands up!" lifts everybody's hands. DJs earn titles by their flames. Music: ten tracks by Kevin MacLeod (CC BY 4.0), `public/media/club/`, served by our site.

## 6. Cinema
The open hall follows a programme everybody shares; "Sit and watch" leads to the best free seat, the film lies exactly over the wall screen, at the same second for all. Reactions, a ticket stub for the album after 80 % of a
film, stars. In a private hall the host picks film and time. Films: the Blender Foundation's open films (CC BY), streamed from the Internet Archive. **Only free films in the open hall.**

### YouTube in a private hall
- **Choosing.** "Video seç" opens YouTube inside the room (`components/youtube/YoutubeBrowser.tsx`): the ordinary mobile page, nothing but YouTube and Google's cookie page opens, no sign-in. The address says which video is open; its name comes from YouTube's
  open `oembed` address (no key, no quota). "Listeme ekle" puts it on the list, "Link yapıştır" takes a copied link. On the web YouTube cannot be framed, so there is only the link. Only the host adds, plays, pauses, jumps, moves on; 20 wait at most.
- **Playing.** YouTube's own player on our own page `public/watch/index.html` (a player needs a real address it is embedded in: error 153 otherwise). It lies in front of the wall screen (`engine/youtube.ts` `playerBox`, the camera's `fit`), never under a bar, a button or
  the chat; the buttons of the room stand under it. YouTube's own buttons are switched off (`?controls=0` of our page; an older app without it keeps them) and ours are `VideoDesk.tsx`: the host has the time bar,
  10 s back and ahead, play/pause, next, list; a guest sees the time and has the sound of their own phone. An upright phone with room gets the card, a small one, an open chat and a phone on its side one row (`hasCard`). A dragged bar tells the room once, when the finger rests.
  A touch on the video itself is YouTube's (its terms forbid us to use it): it can pause, for everybody when the host does it, for oneself when a guest does.
- **Together.** The server keeps the position, the time it was true and running/paused (`cinema_screens`); `engine/follow.ts` compares that with the player twice a second and puts it right when more than 2.2 s apart. A pause of the host on the video itself goes to
  everybody. An advertisement is left alone, afterwards the phone catches up. A guest may pause for themselves ("Odaya yetiş"). A live broadcast is never moved.
- **Next.** How long a video is, only the player knows; the first to know tells the server, which goes on by itself. One that YouTube refuses (twice) is skipped.
- **Time of the room.** A film or video that runs plays to its end (two hours over the time at most), nothing new begins, three minutes later the room closes. The host is told once when a video is longer than the room.
- Database: `supabase/migrations/20270218000000_cinema_youtube.sql` (`cinema_video`, `cinema_now`), checks in `local_places.py` part `youtube`.
- From a data centre YouTube plays some videos and refuses others (150); tests use a stand-in for its script.

## 7. Marriage and the boutique
- **Who:** two friends whose bond (`docs/GAMES-TOGETHER.md`) is at least "Can Dost" (200 points). Symbolic, between two people of any gender, one partner at a time, can be ended at any time; the page says so.
- **Way:** `/wedding`: ring (150 / 400 / 900 coins, back when declined, withdrawn or unanswered for 7 days) -> engaged -> **both must wear a wedding garment they bought** -> date, two witnesses, guests (hall 200 coins) -> the hall opens
  15 minutes before -> ceremony.
- **Ceremony:** the server keeps only the step and its beginning (`weddings.step`, `step_at`; `_wedding_seconds`); every phone works out from that where the couple stands, what it does, where the camera is and what plays
  (`engine/ceremony.ts`): entrance, speech, the two questions (only the one asked can answer; a "no" goes back to the beginning), the witnesses, signatures, "I pronounce you", first dance, bouquet (a guest catches it), photograph, party.
  Guests are led to chairs and may walk about instead. `WorldEngine.setStage` leads people, `scene.shot` is the camera, `scene.crew` the registrar.
- **After:** certificate on `/wedding`, a card on both profiles, a wish every month. Presents (flowers, gold coin, bracelet) are keepsakes, never coins.
- **Boutique:** fourteen garments cost coins (`creator3d/engine/boutique.ts` = `wardrobe_items` + `place_prices`), everything else stays free. Trying on is free; the server refuses to save a look with something not bought.
- **Movements:** Yes, Kneel, Sign, Throw, Slow_dance / Slow_follow in `clips.glb`. The two halves of the dance are built for bodies `HOLD_APART` = 0.5 m apart (`build_clips.py` and `ceremony.ts`, a test compares them).

## Not there yet
A tournament evening in the arcade, booths for groups in the club, a whisper to the neighbour in the cinema. Not seen on a phone: see `PROJECT_PROGRESS.md` 10fz.
