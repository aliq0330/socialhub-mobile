# Chips (çip) and the coin balance

Owner's decisions of 2026-12-23. Migrations `20270124000000_coin_balance.sql` and `20270125000000_game_chips.sql` (each with a rollback); check: `supabase/verification/local_game_chips.py`
(134 checks, also in CI). Two different things that never touch each other:

| | Coins (jeton) | Chips (çip) |
| --- | --- | --- |
| What | one wallet for the whole app | one balance **per game**, only in 17 games |
| Earned by | playing any game, missions, daily login | winning at a chip table; 1,000 to start; free ones when they run out |
| Spent on | stores, frames, home, land | entries of that game's tables |
| Lost in a match | never | yes, the entry |
| Bought, given away, exchanged | no | no |

## Which games
Chips: Batak, 51, King, Pişti, Blöf, Okey, Tavla, Domino, Satranç, Dama, Mangala, Dörtle, Amiral Battı, Kızma Birader, Bilardo, Kafa Topu, Hafıza (`chip_games`; the app's copy is `CHIP_GAMES`,
a test compares the two). Every other game has none and shows nothing of it. A new chip game is one row in `chip_games` and its rows in `chip_tables`.

**Air hockey had chips until 2026-12-29** (owner: it moved into the chats, `docs/CHAT-GAMES.md`). Its tables were closed first and then, on the owner's decision, everything of it was deleted:
balances, bookings, entries on tables, tables and its row in `chip_games` (`20270310000000_hockey_chips_gone.sql`, check `local_hockey_chips.py`). This cannot be undone. Its coins, goods, levels, missions and results stay.

## Rules
- **Tables:** friendly (no chips), 50 (everybody), 250 (level 3 in that game), 1,000 (level 6; chess 500). Kızma Birader and Hafıza start with the friendly one chosen.
- **Real people only.** Batak, King and Okey exactly four. Computer players sit at friendly tables only.
- **When the entry is taken:** when the match starts, from everybody at once or from nobody. Sitting in the waiting room costs nothing.
- **Payout:** two people: the winner takes the pot. Three or more: the second gets the entry back, the first the rest. Pairs: the winning pair shares. Equal places share.
  A draw, or a match that is cancelled: everybody gets the entry back. Who leaves loses the entry.
- **Free chips:** with fewer than 200 (what lies on a table counts), one tap gives 200; the next after four hours on the server's clock. They do not pile up.
- **Coins, XP, missions and achievements are the same at every table**, the friendly one too.
- Tables in a virtual venue are friendly ones.

## Server
`chip_wallets` and `chip_transactions` (append only, idempotency key), `chip_holds` (one row per person and match: held, settled, refunded). No client can read or write them; the client calls `chips_me`, `chips_claim_free`,
`chips_room`, `chips_match`, `game_queue_join_table`, `game_create_table` and never sends an amount, only which table. Triggers on `game_sessions` and `game_results` take the entries and pay the pot, so every way a match can
start or end goes through them. `_chips_recover` gives back what a crashed match left on the table when its owner looks at the game again.

Since 2026-12-25 Okey is played in the shared rooms and its chips are held and paid like those of every other game. Only apps that were not updated still use its own server (`docs/OKEY.md`): it asks `okey_chips_refusal` before a seat, `okey_chips_hold` at the start, `okey_chips_refund` when nobody knows, and `okey_record_game` pays. A server without the
service role key has no bank and says so in its `welcome`; the app then shows friendly tables only.

## App (`src/features/games/chips/`)
`engine.ts` (pure: mapping, prizes, which table, countdown), `useChips.ts` (queries, chosen table), `ChipCoin.tsx` (the chip drawn in the game's colours; white, silver, gold for the three tables), `ChipsCard` (balance, about,
movements), `TablePicker`, `FreeChips`, `StakeBanner` (waiting room), `StakeIntro` (entries fly to the middle when a match starts; never takes a touch), `ChipResult`. Texts: `chips.ts` in both languages.
An app that is newer than its database gets "no such function" and shows no chips.

## Coins
- **By length of the match** (taking part / winning / per person behind you): short 8 / 12 / 4, medium 14 / 20 / 5, long 25 / 35 / 8, Racing 10 / 15 / 5.
  - Short: Bowling, Dörtle, Kafa Topu, Hava Hokeyi, Basket, Körebe, Hangisi Sahte?, Hafıza, Metro, Trivia.
  - Medium: Amiral Battı, Mini Golf, Kelime Zinciri, Bilardo, Mangala, Renk Fırtınası, Pişti, Domino, Dama, Blöf, İsim Şehir, Çiz ve Tahmin Et, Yasak Kelime, Gemideki Hain.
  - Long: Tavla, Kızma Birader, Vampir Köylü, Batak, King, 51, Satranç, Şehrin Sahibi, Okey.
- A long match under 5 minutes and a medium one under 3 pays the coins of a short one; XP in full.
- **Daily missions:** 20 coins each, five rewards a day over all games together. Weekly and one-time missions are as they were.
- **The same people again and again:** after ten matches in a day with exactly the same people the coins are halved, after twenty there are none; XP in full.
- **With friends** (rooms, invitations, chats) only the first five matches of a day pay coins; without a real rival nothing is paid (since 2026-12-31, `GAME-STATS.md`).
- The earlier limits stay (20 rewarded matches a game, 1,500 coins from matches a day, 3,000 until 2026-12-31). Nobody's coins or goods were changed.

The numbers are data (`game_reward_configs` version 2, `economy_settings`): a new balance is a migration, not an app update.
