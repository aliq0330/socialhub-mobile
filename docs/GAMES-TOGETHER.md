# Played together, and the bond between two friends

Owner's request of 2026-12-27: "6 games in common" said nothing about which games and who won; and two friends who play together should grow closer.

## What there is
- **`/games/together/[userId]`** (`TogetherScreen`): who is ahead, game by game, and every match with date, points, who was ahead and the bond points it gave. A row opens the
  result page. Reached from the info page of a chat (the number, the score row, the bond) and from the bond on a friend's profile.
- **Bond** (`BondCard`): level, points, how much is left to the next level. Only the two of them see it, and only while they are friends. The chat module does not know the games:
  the card comes through `CHAT_PERSON_EXTENSION` (`chat/messageCards.ts`) and `PUBLIC_PROFILE_EXTENSION`.
- **At the end of a match** (`BondGains` in `ResultsView`): "+10" for each friend in it; a new level stands at the top with confetti. No coins or goods for it.

## Rules of the points
| What | Points |
| --- | --- |
| A match both finished | 10 |
| Won on the same side | +5 |
| First match of that game together | +5 |

The first ten matches of a day (Istanbul time) count. A match one of the two left does not. Points never fall. They are looks only: nothing can be bought with them.
Levels (`engine/bond.ts`): 0 Yeni Tanışan, 10 Oyun Arkadaşı, 50 Yol Arkadaşı, 100 Sıkı Dost, 200 Can Dost, 400 Kan Kardeş, 750 Ayrılmaz İkili, 1500 Efsane İkili.

## Server
`20270214000000_together.sql`. **Nothing is stored**: `_bond_matches` counts from `game_results`, so old matches count and no client can write points. `together_summary(other)`,
`together_matches(other, lim, off)`, `together_after(sid)`. Somebody I blocked or who blocked me is `not_found`; points are null for somebody who is not a friend.
"Ahead" is the same rule everywhere (`_game_versus`): the better rank; both won = won together. `conversation_overview` uses it too.
Verification: `supabase/verification/local_together.py`; the rules of the levels: `engine/__tests__/bond.test.ts`.

## Given points
`20270226000000_bond_grants.sql`: `bond_grants` holds points the owner gave a pair; they are added to the total (card, end of a match, weddings), not to a match. No client
can read or write it. A row is put in by SQL only, never committed (it holds user ids). Verification: `supabase/verification/local_bond_grants.py`.

## Not counted
Okey matches from before the shared game rooms (kept only in `okey_games`), games alone, matches against the computer only.
