# The hall of a quick match

For the ten games of the arena server (Hava Hokeyi, Kafa Topu, Körebe, Gemideki Hain, Efsane Geçitler, Hangisi Sahte?, Dev Top, Yakan Top, Hırsız Polis, Balon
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
otherwise from 2. In the team games whoever comes goes to the emptier side and the sides are levelled at the start, so five are three against two and nobody has only computers on a side. The start writes this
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
- Phone: `hooks/useQuickMatch.ts`, `screens/QuickMatchScreen.tsx`, `components/HallBoard.tsx` (clock and question, in the 3D hall and on the room's page; `docs/GAME-LOBBY.md`), `HallInfo` in
  `engine/types.ts`.
- A new arena game needs a row in `game_hall_conf` and a line in `kit/arena/__tests__/hall.test.ts`.

## The staff panel: Eşleşme (`/admin/match`)
Moderators and admins see, for today, 7 and 30 days (days and hours of Türkiye), every game somebody searched and all ten games with a hall: how long it took to
be matched, how many searched, were matched and gave up, the busiest hours; for the halls also matches begun, real people in a match, how many began with the
computer, the wait in the hall, what was voted, who left and whose line was lost. Sums only, no names (`admin_match`); the log keeps 180 days.

| An admin changes | From | To | At first |
| --- | --- | --- | --- |
| Wait in the hall | 30 s | 5 min | 2 min, Gemideki Hain 3 |
| Extra time | 30 s | 5 min | 1 min |
| How often it is offered | 0 | 5 | 2 |
| Length of the vote | 10 s | 30 s | 15 s |
| People who open a hall | 2 | 8, never more than seats | 2 |
| When somebody alone is asked | 30 s | 5 min | 2 min |

A change counts for the clocks that start from then on, without an update of the app, and is in the audit log (`match_settings`: who, from, to). "Back to the first
settings" takes the numbers of `_hall_standard`. In the games of two only the last row is shown. The page marks a game when its numbers point at something (from ten
matches or searches on: `moderation/domain/match.ts`), but nothing ever changes by itself. The fewest people without the computer and the seats it fills are not on
the page: the engines depend on them.

## Tried by
- `supabase/verification/local_match_panel.mjs`, `moderation/__tests__/match.test.ts` and `tools/live/match-panel.mjs`: the sums, who may look and change, limits, and
  that the next hall uses the new number.
- `supabase/verification/local_quick_halls.mjs`: every person their own login; every row of the table above, votes, lost lines, eight searches at the same moment,
  rights, rollback.
- `kit/arena/__tests__/hall.test.ts`: every game with and without the computer, sides and seats.
- `tools/live/quick-halls.mjs`: the real app on the real Worker, with pictures.
- Not tried on a phone.
