# The hall of a quick match

For the ten games of the arena server (Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Ejderha Geçidi, Hangisi Sahte?, Dev Top, Yakan Top, Hırsız Polis, Balon
Savaşı). Added 2026-12-31 at the owner's request. A quick match belongs to nobody: nobody starts it, changes it or sends anybody away; the server begins it. The
other games keep the quick match they had (`docs/PHASE-7-GAMES.md`), only their search changed as below.

## The search
- It lasts as long as the screen is open. The phone asks every 2.5 seconds; whoever has not asked for 20 seconds is out (`game_matchmaking_queue.seen_at`), and
  is put together with nobody. Coming back to the open screen begins the search again by itself.
- The screen says how long it usually takes (average of seven days, `game_match_wait`) and, after a minute, that few people are playing.
- After two minutes alone it asks: go on waiting, or play the computer on the phone (no rewards). It asks again after as long again.

## The hall
| What happens | What the hall does |
| --- | --- |
| Two people search | It opens, for as many as the game has seats |
| The first wait | 2 minutes; 3 minutes in Gemideki Hain, which wants a crowd |
| All seats taken | The match begins at once, without a question (Hava Hokeyi and Kafa Topu: with the second person) |
| Time is up, places empty | 15 seconds to answer: with the computer, without it, or a minute more |
| "More time" wins | One more minute, then the same question; the third time only with or without |
| Only one person left | The clock and the votes are gone. One person never begins, not with the computer either. When somebody comes the time begins from zero |
| Somebody leaves before the match | Nothing is lost. Their vote is gone |
| A line is lost | Out after 20 seconds |
| Everybody left | The hall is closed |

**Counting.** "Begin" (with and without together) against "more time" first, even = begin. Then with against without, even = with. Nobody answers = with. The vote
ends when everybody has answered. How many chose what is seen, not who. New people may come during the vote.

**Seats.** With the computer: 8 figures (Körebe 5, Gemideki Hain 7). Without: only the people. "Without" is offered from 4 people in Körebe and 5 in Gemideki Hain,
otherwise from 2. In the team games the people go one here, one there, so five are three against two and nobody has only computers on a side. The start writes this
into the settings of the room (`plan`, `company`); `game_halls.base` keeps what was there for the next match.

**Again.** Anybody may ask for another match after a quick one. The others say "ready" themselves; who does not is not taken along. In the games of two it begins
when both have said so.

**A room made with friends** keeps its owner: they set, invite and start. When the owner starts it with places left empty and there is something to choose,
everybody is asked with or without the computer, without "more time". Somebody new, somebody leaving below the least, or other settings end the question.

## How it is made
- `supabase/migrations/20270316000000_quick_halls.sql`: `game_hall_conf` (the numbers of every game), `game_halls` (what a room waits for), `game_hall_votes`,
  `game_hall_log` (starts, votes and leaving, without names). `game_hall_vote(room, choice)` is the only new call of a phone. No timer runs in the database:
  `game_state`, asked by everybody in the hall every five seconds, carries it on (`_hall_tick`), and so does everybody who searches. The match waits until
  everybody who was found has opened the room.
- Phone: `hooks/useQuickMatch.ts`, `screens/QuickMatchScreen.tsx`, `components/HallBoard.tsx` (clock and question, in the 3D hall and in the list), `HallInfo` in
  `engine/types.ts`.
- A new arena game needs a row in `game_hall_conf` and a line in `kit/arena/__tests__/hall.test.ts`.

## Tried by
- `supabase/verification/local_quick_halls.mjs`: every person their own login; every row of the table above, votes, lost lines, eight searches at the same moment,
  rights, rollback.
- `kit/arena/__tests__/hall.test.ts`: every game with and without the computer, sides and seats.
- `tools/live/quick-halls.mjs`: the real app on the real Worker, with pictures.
- Not tried on a phone.
