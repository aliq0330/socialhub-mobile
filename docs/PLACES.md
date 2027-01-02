# The venues and what one does in them (2026-12-27)

The owner: too many venues and nothing of their own in them. Six stay open, each with something that exists only there. Code: `src/features/places/`; database: `20270215000000_open_rooms.sql` (rooms),
`20270216000000_places.sql` (tables, treats, club, cinema), `20270217000000_weddings.sql` (boutique, marriage). Checked by `supabase/verification/local_places.py` (parts `rooms`, `tables`, `club`, `cinema`, `wedding`).

## 1. Which venues
Open: `cafe`, `game-arcade`, `nightclub`, `cinema-hall`, `wedding-registry-office`, `home`. The other nine (park, beach, stadium, shopping mall, concert arena, restaurant, hotel lobby, courtroom, festival) were
**taken away on 2026-12-29** (the owner's decision, for the space): their scenes, light, layouts and the models nothing else used are gone; git history has them. What stays: their names and list pictures (old posts, events and
communities still show them), their closed rows in `venue_doors` (the server refuses rooms in them), and the garden and beach on the map, which are the map's own models. The furniture people can put in their homes stays too.

A venue's own content hangs on the extension `world.places` (`WorldPlace`: `usePlace(context)` returns signs, buttons, banner, sheets, camera; `Card` stands on the venue's page). The room itself stays the world module's.

## 2. Rooms people run themselves (2026-12-28)
Nobody is put into a random room any more. Somebody opens a room and runs it, the others choose from the list. Database: `20270225000000_hosted_rooms.sql`; checks: `local_hosted_rooms.mjs` (every person their own login) and
`tools/live/venue.mjs` (the app on four screens with the real relay and voice server).

| Venue | In the room | Spectators | Talking seats |
| --- | --- | --- | --- |
| Café | 12 | 28 | 2 / 4 / 6 / 8, first 8 |
| Arcade | 16 | 34 | first 8 |
| Night club | 16 | 34 | first 6; the DJ gets one |
| Cinema | 20 | 30 | first 4 |
| Wedding hall | 20 | 30 | 8, fixed: couple, two witnesses, four guests |
| A visit at home | 8 | none | none: everybody talks |

- **Opening is free**, one room per person at a time, open for three hours. Coins are asked for a password (100, once per room) and for more hours (six at most). Never for more people. Prices: `place_prices`.
- **Who keeps order:** the owner and at most two helpers: seats, silence, showing somebody out. The owner alone changes the settings and picks helpers. When the owner leaves, the room goes to a helper; without one it closes after three minutes.
- **Leaving and closing are two things (2026-12-28).** Guests, and an owner who is alone, go out with one tap on the door. An owner with people inside gets a sheet (`components/LeaveSheet.tsx`, sentences from
  `engine/leaving.ts`) that says what leaving does (who runs the room then, or that it waits three minutes) and offers to close it for everybody; "Close room" in the settings opens the same sheet. A closing that fails keeps one in the room, with
  "Try again". The others hear of it at once (`WorldEngine.closed` sends `room_closed`, the relay checks it with the database; the 20 s heartbeat is only the fallback). Who was the last one in a room nobody paid for closes it by leaving
  (`leave_room`, `20270227000000_leave_or_close.sql`); a lost line is not leaving, then it waits as before. A paid room waits for its owner until its time is over.
  **The view of the room goes before the room is forgotten** (`useExit` in `WorldScreen.tsx`): the view sends whoever is not in the room to the join page, which used to bring people straight back in. Checks: `local_leave_or_close.mjs`, `tools/live/leaving.mjs`.
- **Talking seats** are the circles at the top, not chairs of the 3D room: whoever has one walks, dances and sits as they like. The first is the owner's. A free one is taken with a tap, or asked for, as the owner chose. The keepers mute, take
  off and lock. Fewer seats throw nobody off: the surplus closes as it empties. During a wedding ceremony only the couple and the witnesses may talk. When a film starts the keepers are offered to silence the seats with one tap.
- **Spectators** see themselves see-through; nobody else sees them, they send no position. They hear, write (one message per three seconds) and send emotes, which fly up at the side with their name (six at once, the rest counted as "×12").
  They take no table, desk, seat or dance; in the cinema they may sit down on their own screen. The keepers can show them out, switch spectators off or stop their writing. "Odaya gir" takes them in without leaving when a place is free.
- **Full:** watch, be told when a place is free (`room_waits`, notification `room_place`), or look at rooms like it. Guests of a wedding who find it full come in as spectators.
- **Walking:** the joystick, or a tap: on a chair, a table's sign or any spot of the floor (the bar, the dance floor) and the avatar walks there by itself (`onSelectGround`, `WorldEngine.goNear`).
- **Seats travel** as one small hint (`{what:'seats'}` on `room:<id>:chat`) plus a number (`rev`) that heartbeat and relay carry; a phone asks `room_seats` only when the number changed. `engine/seats.ts` reads it.
- Older apps: `create_room` and `quick_join` still work and give or find the same rooms. Old rooms that belonged to nobody closed with the migration; private rooms already paid stay to their end.
- One's own home stays free and without a clock. The ready-made `home` venue is never listed (`isVenueListed`): "Evim" is the one home; the server keeps the door open because a visit is a room of this venue.

## 3. Tables and machines (café, arcade)
Each table or machine belongs to one game (`engine/spots.ts`, the same list in SQL; a test compares them): the café four square okey tables for four (one chair on each side) and three small tables for backgammon; the arcade air hockey, pool, basketball, bowling, racing, football heads and others.
Sit down, "Play": the first one waits and everybody in the room sees "Ali is looking for a player" with a button that leads to the chair and into the match. A full table starts by itself; afterwards one is back on the same chair.
The pill at the top ("Choose a table / machine") lists all of them; a tap walks there (`WorldEngine.goNear` for machines without chairs).
Others can watch. **Boards:** the café's masters of the week (wins, new every Monday), the arcade's records per machine. Whoever loses a first place is told (`place_record_beaten`).

## 4. Treats
At the counter: tea, coffee, lemonade, cake, popcorn... for oneself or somebody in the room. Coins go through the ledger (`_place_pay`, one id per purchase); nothing is ever paid from person to person.

## 5. Night club (its people, lights and sound: §11)
One desk, a queue of DJs, three tracks each. The server says what plays since when, so everybody hears the same second; light and dancers follow the beat. Flames for the DJ raise the energy; enough of them (half of the listeners, one where there is only one)
and it rains confetti. "Hands up!" lifts everybody's hands. DJs earn titles by their flames. Music: ten tracks by Kevin MacLeod (CC BY 4.0), `public/media/club/`, served by our site.

## 6. Cinema
The owner of the room picks the film and the time (until 2026-12-28 an open hall followed a shared programme; the app still reads one). "Sit and watch" leads to the best free seat, the film lies exactly over the wall screen, at the same second for all. Reactions, a ticket stub for the album after 80 % of a
film, stars. Films: the Blender Foundation's open films (CC BY), streamed from the Internet Archive.

### YouTube in the hall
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
- **After:** certificate on `/wedding`, a card on both profiles (the two avatars can also stand together there: `docs/PROFILE-PAIRS.md`), a wish every month. Presents (flowers, gold coin, bracelet) are keepsakes, never coins.
- **Boutique:** fourteen garments cost coins (`creator3d/engine/boutique.ts` = `wardrobe_items` + `place_prices`), everything else stays free. Trying on is free; the server refuses to save a look with something not bought.
- **Movements for two** (2026-12-28, `assets/avatars/pairs.glb`, `docs/ANIMATIONS.md`): walking in arm in arm; the kiss; a handshake of the registrar with each of the two; 45 seconds of salsa danced by a real couple.
  Each half stands at the place it was made for (`pairPlace`) and both are held at the same second (`Pose.held`), so the hands meet on every phone. Before one begins and after it ends bodies blend for a quarter of a second.
- **Signing** (32 seconds, `sign`): the two sit down at the table, one after the other takes the pen, writes and lays it down. The register, the pen and the ink are drawn by `rendering/three/register.ts`; what is written follows the tip
  of the pen (`registerAt`; `pairData.ts` is written by the same tool as the movement). The camera goes over the shoulder down to the page.
  The hand holds the pen between thumb, first and middle finger with its side on the page (`tools/avatars/body/pen.py`); after a change of the pen's way or lean, build the movement again (`docs/ANIMATIONS.md`).
- **How long steps take** stands twice: `STEP_SECONDS` in `ceremony.ts` and `_wedding_seconds` (`20270301000000_wedding_steps.sql`); a test compares them. An older app shows its own shorter pictures and waits for the step to end.
- **Music:** Bridal Chorus, Pachelbel's canon, "Notanico Merengue" for the dance (cut and slowed by 5 % to the couple's step), "There is Romance" for the party. `waltz.m4a` stays for older apps.
- **Looking at it without a phone:** `node tools/avatars/pictures/ceremony.mjs out.jpg sign:9,18 dance:12 --who ff` (pictures or a film from the real hall), `node tools/live/wedding.mjs` (the whole app, two phones).

## 10. The café, finished as the example for the others (2026-12-28)
**The barista** (`engine/barista.ts`, `components/useBarista.tsx`). Drawn like a person of the room, but with the name of the job in the app's own colour over the head; not in the list of people, not counted, nobody can take them for a player.
- Says hello by name with a wave to who comes in (once more when the scene was drawn only after the first hello: a slow phone) and turns the head after people; wipes the bar and works at the coffee machine; takes an order, makes it (cup, steam), carries it on a tray around the furniture to the chair of the one it is for, puts it down and goes back. The card "Afiyet olsun" comes when the cup stands there. Who stands finds the order on the bar. What was served stays for four minutes, or until shortly after its owner has gone.
- Somebody alone is asked once, after 24 seconds, whether to play Okey: "Oynayalım" opens `/games/solo/okey?now=1`, dealt at once against the computer; leaving goes back to the same chair. It is in the menu too, with the music.
- A tap on the name opens the orders.
- **Nothing is sent or stored for them**: every phone works the barista out from the people in the room and the server's news of an order, so two phones may see them at slightly different steps. The one with no 3D gets the same words and cards.
- Movements: `assets/avatars/staff.glb` (`tools/avatars/build_staff.py`, `docs/ANIMATIONS.md`). Things in the hands: `world/rendering/three/crewThings.ts`. Where a cup stands for each chair: `SERVE_AT`; the test asks for a place to stand and a way to it for every chair, with every other chair taken.
**What one hears** (`hooks/useCafeSound.ts`, `engine/cafeMusic.ts`): soft jazz, the same second of the same song on every phone from the clock alone; the murmur of a coffee house under it; the cup, the machine's steam, the bell of the door. Quiet while a game lies over the room; "Müziği kapat" in the menu. Sources: `ASSET_CREDITS.md`.
**Light of the hour:** day, sunset (about an hour and a half around it, by month) and evening, with the same canal outside: `docs/VENUE-SCENES.md`.
**Getting up and coming back:** one stands up on open floor beside the chair at every seat (`standUp`, tested), and every way out of a game that began at a table leads back into the room (`games/exit.ts`): leaving half-way, the back button, the result, watching, a table that was closed, the app opened again in the middle.
**Camera of who comes in** (2027-01-02): 6.7 m behind, and at a door with a wall right behind it higher up with a wider lens (`ROOM_ZOOM`, `CLIMB_TO`, `lensFor`).
**Camera of who sits** (`seatYaw`, `src/shared/venue/camera.ts`): lower and nearer, turned by itself to where there is room, so that one sees oneself and the table also from a chair at the wall; lamps and beams between the camera and the head fade. No rings on the floor.
**For the next venue the same list:** somebody behind the counter who does the venue's work, sounds, corners to sit in, light of the hour where there are windows, camera at every chair, every way back.

## 11. The night club, finished after the café (2026-12-29)
Three people work here, by the café's rules: the name of the job over the head, not in the list, not counted, worked out by every phone for itself, nothing sent or stored (`engine/clubStaff.ts`, `components/useClubStaff.tsx`).
- **Bartender** (the café's engine `createBarista` with another `Counter`: `CLUB_COUNTER`): says hello to who comes to the bar, shakes a cocktail and pours it, pours the simple drinks, sets them on the bar or carries them to every booth and high table. For who dances the glass waits on the bar. A drink can be ordered at the bar, from any seat and from the menu.
- **House DJ**: plays while nobody has the decks, every movement on the beat of the track that runs; steps aside when a player takes them and comes back afterwards. **The player who is DJ is brought up the steps to the decks** (once; they may walk away) and plays with the same movements for everybody who looks.
- **Doorman**: at the desk by the entrance, says hello by name once to each who comes in.
**The show** (`rendering/three/venue/show.ts`, `danceLights.ts`): one beat, three colours (the DJ's light) and one number for how wild the hall is go to all shaders. The dance floor has three patterns that take turns, the light wall five pictures (one is the cat of the app), neon and lamps take the DJ's colours, four nozzles blow smoke on "hands up", three times when the hall goes wild and now and then with a DJ. "Reduced motion" keeps it calm.
**What one hears** (`hooks/useClubSound.ts`, `engine/clubSound.ts`): on the floor the track in full; at the bar, in the booths and by the doors the same second of a muffled file (`public/media/club/far/`), faded into each other; shaker, pouring, glass, and a cheer when the hall goes wild. Sources: `ASSET_CREDITS.md`.
**The place**: steps to the stage on both sides, high tables, a corner with wings of light to be photographed at, a mirror and desk at the entrance, the cat in neon. The numbers of the plan stand in `layouts/nightclub.ts`, `scenes/nightclub.py` and `clubStaff.ts`; `clubStaff.test.ts` compares them, serves all seats and walks to the decks.
**No rings on the floor in any venue** since this day (owner's wish): seats and places are offered by the button when one is near.
**One comes in on the carpet**, so that the doorman, the floor and the stage are in the first picture. The black marble is dull enough not to draw the rings of the ceiling on the floor; the lamps over the booths fade before the camera. The DJ is drawn complete from everywhere (`star`).
Tried with two browsers and a real database: `tools/live/club.mjs` (not on a phone).

**On light levels (2026-12-29):** who works in a venue is a full avatar only within `staffRange` (9 m at "Very low", 16 m at "Medium"), farther off the light figure in the same clothes, at work all the same; they are built after the venue. The muffled music file is opened when one first leaves the floor. Numbers: `docs/MOBILE-3D-PERFORMANCE.md`.

## 12. People at work in the arcade, the cinema and the wedding hall (2026-12-29)
By the same rules as in the café and the club: the job over the head, not in the list, not counted, worked out by every phone, nothing sent. Places and jobs: `engine/venueStaff.ts` (`ARCADE_COUNTER`, `CINEMA_COUNTER`, `TICKETS_AT`, `HOST_AT`).
- **Arcade, snack bar:** says hello to who comes near, pops corn, pours, and carries it to every chair at the card tables and to the two lounge seats at the round table. Who sits at a machine, on the stage or in the other armchairs, or stands, finds it on the counter. Orders from those chairs, at the counter and from the menu.
- **Cinema, snack bar:** the same work, everything is fetched: nobody carries a tray through the dark hall. **Ticket desk:** welcomes by name and says what is on.
- **Wedding hall, host:** stands on the edge of the runner before those who come in and names the couple, or says that the hall is free. Not there while a ceremony is led.
- **Sounds:** the machines of the arcade from afar (`public/media/arcade/hall.m4a`, off in the menu) and popping corn, both made by `tools/venues/sounds.py`; in the foyer the café's jazz, quiet as soon as a film runs. Counter sounds fade with the distance.
- `venueStaff.test.ts` serves every one of those chairs and compares the counters with the scenes. Tried in a browser with a real database: `tools/live/staff.mjs` (not on a phone).

## Not there yet
A tournament evening in the arcade, booths for groups in the club, a whisper to the neighbour in the cinema. Not seen on a phone: see `PROJECT_PROGRESS.md` 10fz.
