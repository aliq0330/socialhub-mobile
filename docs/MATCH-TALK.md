# What lies over a match: scoreboard, written chat, the card of a person, gifts in a row

Added 2026-12-30 at the owner's request. Rule: RULES.md J.23. Everything here is one layer over a game's own view, the **desk**
(`src/features/games/kit/talk/MatchDesk.tsx`), put around the room (`GameRoomScreen`), a practice (`PracticeScreen`) and a board in a chat (`ChatGameScreen`).
In a practice there are the scoreboard and a chat that stays on the phone (§3a), in a chat only the scoreboard; nobody can be given anything there.

## 1. The buttons
`DeskButtons` stands beside the gear in every match: scoreboard and chat, with a dot while something is unread. `MatchTop` draws it for the games of the kit; a game with a header of its own
puts it there itself. Without a desk it draws nothing, so a view may always contain it.

## 2. The scoreboard
- Each game has `games/<id>/score.ts`, a pure function from **the view this phone was sent** (or, in real time, the newest picture of the server) to a table: columns, rows, sides, "hand 3 of 8",
  and one sentence that says how one wins. It cannot tell a secret, because it only knows what this phone knows. Registered as `scores` in `client.ts`.
- `kit/score/ScoreSheet.tsx` draws it in the game's look (colours, typeface, picture of `look.ts`) on a frame of a fitting stuff: paper, wood, LED, chalk, stone, marquee, metal, glass, cloth, cloud (`kit/score/boards.ts`).
  On a phone on its side two teams stand beside each other; many columns scroll under fixed names and totals.
- It is read again every 0.4 s while it is open, and only then. While the match still shows a throw or a card on its way it waits (`useScoreHold`; `usePlayback` does it by itself), so that the board never tells the end before the picture.
- **Okey, Racing and Rüzgâr Kuryeleri** keep the boards they had.
- A new game: `score.ts`, `scores` in `client.ts`, a line in `boards.ts`. A test plays every game with computers and fails without them (`kit/score/__tests__/scores.test.ts`).

## 3. The written chat
- On the picture stand **at most two lines**, without a box around them, for 6.5 seconds each. They never go lower than 57 % of the picture (`place.ts`, tested), so they never cover the stick.
  A frame of the kit says where its picture begins (`usePicture`); a game may name another place (`feed` in `client.ts`). A tap on them, or the button, opens the whole chat over the running match.
- **Who reads a line** is decided on the server when it is written, by the same words as the voice (`docs/VOICE.md`): the engine's `talk()`.

| When | Who |
| --- | --- |
| Before the match and after it | everybody in the room |
| Hırsız Polis, Balon Savaşı, Yakan Top, Dev Top, Hangisi Sahte? | the own team |
| Vampir Köylü | everybody by day, the vampires at night, the dead among themselves |
| Gemideki Hain | nobody on duty, everybody at the meeting, the thrown out among themselves |
| Yasak Kelime | whoever describes cannot write |
| Çiz ve Tahmin Et | who knows the word writes to those who know it |
| All others | everybody |

- **Database** (`20270311000000_match_talk.sql`): the judge or the games server says who hears whom through `game_talk_set` (service role only). `game_room_say` writes the readers beside the line, or answers `chat_closed`;
  `game_room_chat` gives everybody only their own lines; `game_room_talk` tells a phone whether it may write and to whom. In a game with such rules nobody writes before the server has spoken.
- Okey, Vampir Köylü and Gemideki Hain have an entry to the chat of their own (`talk: 'own'`).

## 3a. Against the computer (2027-01-01, owner's request)
- The same chat button, the same two lines on the picture, the same panel. What is written **never leaves the phone**: it is not sent, not stored and not on the disk, and it is gone when the practice screen is left.
  The panel says so (`games.talk.onlyHere`). The computer does not answer.
- `kit/talk/local.ts` keeps the lines in memory, `MatchDesk` takes them as `local`, and every chat of a game reads and writes through **`useMatchChat`** (`kit/talk/useMatchChat.ts`): with `local` the phone's memory,
  otherwise the server. Never call `gamesService.say` or `useRoomChat` from a game: a test fails.
- Okey, Vampir Köylü and Gemideki Hain open their own chat as in a room; Racing alone has it when there are computer drivers (not in a race against the clock). Rüzgâr Kuryeleri alone has no rivals and no chat.

## 4. The card of a person
A tap on a name or a face in the chat, on the scoreboard, in the list of the lobby or in a waiting room opens `PersonCard`: photo, name, level, bond, "Mesaj yaz" (a real private message, by the other one's own settings), "Profil" and the gifts.
It lies over the match, never in a window of its own.

## 5. Gifts in a row
- Everybody who sits in the same room can be given something, friends or not, as long as the coins last (owner's decision: no limit). The seven gifts and their prices are the ones of the catalogue.
- Every tap within 3 seconds makes the row longer (`combo.ts`: pure, tested). The phone sends the total of the row, not every tap: `game_gift_send(room, recipient, gift, total, request)`
  takes only what is missing from the wallet, so a repeated or late request never takes coins twice. The row is one entry of the history with its `amount`.
- Everybody in the room sees the banner grow (`GiftBanners`), through a hint on the room's line.

## 6. Tried
`supabase/verification/local_match_talk.py` (who may read, gifts, coins, rollback) and `tools/live/match-talk.mjs` (three phones, the real database, the relay: lines, chat, card, row of gifts, scoreboard, message, team chat, both races).
Not tried on a real phone.
