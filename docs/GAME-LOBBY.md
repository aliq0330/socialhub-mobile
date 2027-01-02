# The room before a match

Every game has the same page for it (owner's rule, 2027-01-02, RULES.md J.29); eight games also have a 3D room, one tap away.

## The page every game shares (`components/LobbyView.tsx`)
- **From top to bottom:** name, number of people, microphone and gear · room code, the button to the 3D room (cube), invite · the faces · one row of the game's own (`Extra`, e.g. the car in Racing) · the chat · the box for a message beside Start / Ready.
- **Faces** (`components/RoomFaces.tsx`, sizes and rows in the pure `engine/roomFaces.ts`): a tick or a clock says who is ready, a star who made the room, an empty ring invites. Up to twelve fit a small phone.
- **Everybody in the room is seen**, friend or not: `game_room_faces` gives only what the round picture is drawn from (`hooks/useRoomFaces.ts`); whoever blocked me keeps their initial. A new part of the round picture goes into `PARTS` of `faceService.ts` **and** into that function (`services/__tests__/roomFaces.test.ts` fails otherwise).
- **The chat stands on the page** (`RoomLines`, `RoomField` in `components/RoomChat.tsx`). Who came, who left and changed settings are small lines in it, made on the phone and stored nowhere (`hooks/useRoomNotes.ts`).
- **While writing** the faces become a small strip; on a phone lying on its side they stand at the left and the chat at the right.
- **Only the colours are the game's** (`GameLookProvider plain`). Making a room, quick match and "getting ready" look the same.
- **Sides** of the team games: `docs/GAME-GROUPS.md`, "Sides in a room".
- **Coming in with a code** (games page, and the group's page for a group): one box, `components/JoinByCode.tsx`. What went wrong stands right over it (the keyboard cannot hide it there) and goes with the next letter; a code nobody has is said as such, not as "no longer available".
- Tried by `node tools/live/room.mjs <database> <dist> <folder> [sides,kinds,code,before] [language] [device]`.

# The 3D rooms people wait in

In a game for more than two, the lobby is a place: everybody walks about as their own avatar, waves, dances and writes while waiting. Eight games have one:

| Game | Room | What lives in it |
| --- | --- | --- |
| Gemideki Hain | departure hall of the ship | space and planet behind the window, the ship as a hologram, a pod flying by |
| Efsane Geçitler | the dragon keepers' hall in the volcano | the egg that stirs in its nest, lava under glass, fire, the dragon circling behind the window |
| Hangisi Sahte? | a classroom at night | the thing on the carpet that turns into another every nine seconds, moonlight |
| Dev Top | a neon arcade beside the street | one's own giant ball turning over its stand, an old sign that flickers |
| Yakan Top | the changing room beside the court | one's own ball jumping on the rack, changing sides with every bounce |
| Hırsız Polis | inside the old depot | one's own sack beside the loot, glints on the gold, the police light turning over the cage |
| Balon Savaşı | the balloon workshop | one's own balloons being filled at the bottle, spare balloons under the roof, sails turning in the window |
| Körebe (seven) | the fountain court of the palace | running water, swinging lanterns, day or night by the game's setting |

In a quick match the room belongs to nobody: a clock and a question stand where the owner's start button would be (`docs/GAME-HALLS.md`).

The page above is what opens first (since 2027-01-02; whoever had chosen the 3D room keeps it). One tap changes between the two; the choice is kept on the phone for every game (`useLobbyView.ts`). Ready, start, invite, chat, stakes and
the host's menu are the same code in both (`components/LobbyView.tsx`).

**Same as in the venue rooms (owner, 2026-12-25):** round wheel with emoji, moves and dances, a picture above the head, chat bar and panel, joystick, walking speed,
buttons and their places (RULES.md C.9, redrawn 2026-12-28; nobody runs any more). The big button at the bottom right is Ready / Start, the room's code and who is ready stand under its name. The parts are the very same files (`src/shared/venue/`), so a change there reaches both.
The view starts from further back (`scene.ts`: 0.6 in portrait, 0.75 in landscape), and the second and third place of every plan stand opposite the first, so
others are in the narrow picture of a phone held upright. Ready-made lines ("Hazır mısınız?") stand above the text box in the waiting rooms only.

**Nobody sees outside.** Four walls and a ceiling; the camera of the venue rooms stays inside (`space.ts`, tested for every place, direction, tilt and zoom). Windows show
only what belongs there.

## Where things are (`src/features/games/kit/lobby/`)
| Part | File |
| --- | --- |
| Walking, walls, what travels, how others are drawn from it; pure, tested | `walk.ts` |
| What keeps the camera inside; pure, tested | `space.ts` |
| People (each one drawing, `stage/figure.ts`), camera | `scene.ts` |
| Screen: stick, wheel, chat, names, speech bubbles | `LobbyHallView.tsx` |
| Top row, chat lines and bar, people, menu; the buttons and their icons; where each stands | `src/shared/venue/RoomHud.tsx`, `Pad.tsx`, `padIcons.ts`, `hudLayout.ts` |
| A room with baked light (surfaces, light, what shines), lamps for "everybody is ready" | `room.ts` |
| Flames, dust and embers, water | `live.ts` |
| What a game brings (`GameClientModule.Hall`) | `types.ts` |
| A game's room | `games/<id>/lobby/{plan,shine,hall}.ts`, `assets/games/<id>/lobby.glb`, `lobby_light.jpg` (some with `lobby_tiles.jpg`, `lobby_glow.jpg`) |

## What travels
- Topic `game:<room>:lobby` on the relay (`docs/ROOMS-SERVER.md`): place, direction, speed, the emote's id, the picture above the head. About 8 a second while walking,
  one every 5 s while standing, one when something changes. Nothing is stored and nothing decides about the match.
- Who is here, who is ready and who is the host come from the room's snapshot. Somebody in the list view stands at their place. The first version of the rooms
  (numbers instead of emote ids) sees people walk, not dance.
- Words never travel here: a packet only says "I wrote", the others then read the chat from the database (and look every 20 s for lines written in the list view).
- Without the relay (`EXPO_PUBLIC_GAMES_LIVE_PROVIDER=supabase`) nobody sees others walk; everything else works.
- Spectators see the room without a body in it.

## Making a hall (`tools/games/lobby/`)
Python with `bpy`, `numpy`, `pillow`. A hall is one file in `halls/`; sizes and places come from the game's `lobby/plan.ts`, so a thing is moved there.
1. Pictures, only if they change: `surfaces.py <work>/dragon` (Efsane Geçitler, saved as `lobby_tiles.jpg`), `changing_room.py .` (Yakan Top), `glows.py . <game>`
   (what shines: dragon, hideseek, dodgeball). The ship needs `tiles.py` first (`docs/STARSHIP.md`).
2. `python tools/games/lobby/build.py <work> . <game> preview <eye x y z> <target x y z> <name>` draws a picture in seconds.
3. `python tools/games/lobby/build.py <work> . <game> bake` (six to nine minutes), `python tools/games/lobby/finish.py <work> . <game>`, `node tools/packs.mjs`.

The preview draws both sides of a face, the phone only the front: a face seen from behind is missing or black there. Look at the room in the app too.

## Adding a game
A plan with eight free places (add it to `PLANS` in `kit/__tests__/lobby.test.ts`; no gaps narrower than a body, or somebody gets stuck), a hall for `build.py`, a `build`
that returns `loadRoom(...)` with what lives in it, `Hall` in the game's `client.ts`, a row in `assets/games/THIRD_PARTY.md`. On weak phones `lighten()` takes the dust away.

## Checks
`node --test src/features/games/kit/__tests__/lobby.test.ts` · `node tools/rooms/relay-check.mjs` (the real Worker, three people in a lobby).

**Orientation:** the hall opens the way its game is held (option `hold`, by default on its side) and hands the phone over to the match without turning it back. The turn button in the hall still works; the list view stands upright.

## The place of the match (2027-01-02)
Games that can be played in several places (`src/features/games/mapPictures.ts`: Efsane Geçitler, Balon Savaşı) show a picture, the name and one sentence of the chosen place under the faces; the host taps it to choose
another. The settings offer the places as pictures, a surprise as all of them together (`components/PlacePicture.tsx`). New pictures: `tools/store-pictures/places.mjs`, taken from the scenes themselves.
In quick matches the place is a surprise; people do not vote on it yet.
