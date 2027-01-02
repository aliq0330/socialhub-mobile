# Game statistics, and what a match is worth

The owner's decisions of 2026-12-31. Migration `20270322000000_game_stats.sql` (+ rollback), client `src/features/games/stats/`, permanent rules RULES.md L.11 and L.12.

## What a match is worth
| | Coins | XP, missions, achievements | Statistics | Rankings |
| --- | --- | --- | --- | --- |
| **Quick match** (also a group against a rival group) | in full | in full | tab "Quick match" | yes |
| **With friends** (room, invitation, chat, the race of a group) | only the first **5 matches of a day** | in full | tab "With friends" | no |
| **No real person on the other side** | nothing | nothing | not at all, not in the list either | no |

- The same people in one day: 10 matches in full, 11 to 20 half the coins, then none. XP goes on. Only the first ten count in the statistics and rankings.
- At most **1500** coins a day from matches (it was 3000). Chip tables are as they were (`GAME-CHIPS.md`).
- The numbers are rows of `economy_settings` (`room_coin_games`, `same_group_full_games`, `same_group_paid_games`, `same_group_counted_games`, `global_daily_coin_cap`).
- The results page says why there were no coins (`games.results.reward.{roomFull,sameFull,computer}`).
- Nothing that was earned before is taken back, and matches from before keep their place in the rankings.
- One gap: XP and coins of a **mission** one collects oneself still count in the XP and coin rankings, also when matches with friends filled it.

### Who is a rival (`_match_real`)
Somebody else of the match who did not stand on my side. The side (`_match_side`) is, in this order: the traitor's row (Gemideki Hain) · the chairs of an Okey table with partners ·
`engine.result.sides`, which the arena writes since this change · `stats.team` of older results · the room's `sides: together` (people against the computer) · the plan of a group. Without any of these everybody plays
for themselves, and any second person is a rival. A match nobody played (`how: lost`) has none.
**A new team game must say its sides**: an arena game through `sideOf`, any other one through a branch in `_match_side`.

### What is a quick match (`_match_quick`)
A room of the matchmaking in which I and somebody on the other side came through the queue, or two groups against each other. Coming into the hall by an invitation does not make one.

## The statistics
`player_matches` has one row per person and finished match, written by a trigger on `game_results` **before** the rewards (`game_results_a_match`; triggers run by name), for Racing, Rüzgâr Kuryeleri and Okey like for all
others. The tables of the first Okey server were copied in; they have no result page. A match that ends before the game's `min_play_seconds` is in the list but not counted; for the one who left it counts as lost.

- `game_stats(target)`: both kinds: matches, wins, draws, losses, longest and present run, last ten, time, every game. `game_stats_of(gid, target)`: one game, its numbers, achievements.
  `game_matches(target, gid, is_quick, lim, before_time)`: the list; whom somebody played with is told only to themselves.
- **The numbers of a game** come from the engine's `stats` (`_match_stats`), shown by `GAME_LINES` in `stats/engine.ts`. KD is hits by times hit (Yakan Top), knocked down by falls (Balon Savaşı), caught by times caught (Hırsız Polis).
- **Computers only fill seats:** what is done to or by a computer is not counted. The six games with computers in the teams count it twice, once in all and once between people (`manhits`, `manouts` …, `isPerson`);
  with a computer in the match only the second is used. Goals, assists and saves of Dev Top count in full: they are made against a team in which a real person played. Old matches with computers simply lack these numbers.
- A new game: add its counters to `stats` (at most twelve keys, small letters, one number per seat), with a `man…` twin where computers can be the victim, a branch in `_match_stats` if it is no arena game, a row in `GAME_LINES`, the words in eleven languages.

## Pages
`/games/stats` (mine; `?user=` somebody else's) and `/games/stats/<game>`. Ways in: my profile, somebody's profile (only when they show it). `/games/history` is the one list of everything.

## The ranking page
`/games/leaderboard` has every game of the shelves (not the three that live only in a chat; the races open their own boards, by time). Trivia, Word Chain and Memory are ranked by points (`game_leaderboard`), all others by
wins (`game_wins_leaderboard`, migration `20270401000000_wins_leaderboard.sql`; with equal wins the one with fewer matches first, nobody without a win), week, month or ever, everybody or friends. Which is which: `isScoreBoard`
in `engine/shelves.ts`. Checked by `supabase/verification/local_wins_leaderboard.mjs`.

## Who may see it
`user_privacy_settings.show_game_stats`: everybody, friends (the default), only me. One setting, shown on the privacy page and on one's own statistics (`GameStatsVisibility` of the account module). The server decides
(`can_view_game_stats`): never more open than the profile, nothing to a blocked person. It also hides games and achievements on the profile (`economy_public_profile`). The name stays in the rankings, and whoever played
with somebody still sees that match.

## Staff
Sign `arranged` in the security log: ten or more very short matches of the same people in a day with the wins going round evenly. It is a hint, nobody is punished by it (`ANTI-CHEAT.md`).

## Checked
`supabase/verification/local_game_stats.py` (68 checks), `stats/__tests__/`. Pictures of the pages: `tools/live/screens.mjs … stats,statsgame`. Not seen on a phone.
