# Games and gifts in a chat

Owner's request of 2026-12-29. Two pictures of our own stand beside the message box of every chat between people (direct and group, not in community channels): the **cat pad** opens
the games, the **present with cat ears** opens the gifts. Both open a panel in the place of the keyboard. While something is written they give way to the send button.

## The eight games
| Game | Kind | In a direct chat | In a group |
| --- | --- | --- | --- |
| Basket Atışı, Mini Golf (one hole), Bowling (three frames) | `solo` | both play the same course alone, the better score wins | up to six, a ranking on the card |
| Dörtle, Amiral Battı, Bilardo | `turn` | one board, in turns | the first who says "Ben varım" plays |
| Hava Hokeyi, Kafa Topu | `live` | a room of their own, both at once | the first who comes plays |

- A turn lasts **24 hours**; a live table waits 15 minutes. Who does not play loses; nobody played: the game closes ("Kapandı").
- A score of the other one is a **question mark** until I have played (`_chat_game_json` leaves it out, so the phone does not know it either).
- One try: the round is dealt by the first tick after "Başla", and its clock starts there. Leaving does not stop the clock (the app says so and asks).
- The settings of a chat game are data: `chat_game_kinds` on the server, `CHAT_GAMES` in `chat/engine/kinds.ts` (a test compares them).
- Ten finished chat games a day pay coins and XP like any other match; the others are for fun. Rate limits: `chat_limits` (`chat_game_*`).

### The nice extras
1. **Atışlarını izle**: a finished round is played once more on the phone, from its seed and its moves (`chat_game_tape`, `chat/engine/tape.ts`, `useReplay`). Only for who has played.
2. **The score between two friends** ("Sen 7 – 5 Elif"), counted from the finished games of this chat, on the panel, the card and the end.
3. **Dürt**: a nudge to who is to play, once in four hours.
4. **Haftanın şampiyonu**: who won most in this group this week, with a crown, on the panel.
5. **Teşekkür et**: one tap after opening a gift answers it.

Also: "Şaşırt beni" picks a game; the pad carries the number of games of this chat that wait for me, and the panel lists them.

## Games that moved
Basket Atışı, Mini Golf and Hava Hokeyi are played **in chats only** (`CHAT_ONLY`): they left the Games page, the home section and the picker of groups; their old page says where they are.
The machines of the arcade venue still have them; their stores (link on the start page and in the store list), goods, missions and levels stay. Air hockey has no chips any more
(`docs/GAME-CHIPS.md`): its tables and all its chips were deleted on the owner's decision. The staff panel still opens and closes each game; a closed game leaves the panel of the chat too.

## Server (`supabase/migrations/20270309000000_chat_games.sql`)
- A game is a message (`type text`, `metadata {"chat_game": <version>, "game_id": …}`) with a row in `chat_games`; the rounds and boards lie in `chat_game_plays`. Clients read neither table; they
  call `chat_game_{state,picture,board,create,join,resign,nudge,tape}`. A deleted message is a deleted game.
- Every change raises the number in the metadata (`_card_moved`), which reaches the phones as an edited message: the card asks for its state again. No other channel, no timer.
- **Judge:** the Edge Function `game-referee` with `{chat: <message>}` in place of a room (`docs/GAME-REFEREE.md`): `chat_judge_open` / `chat_judge_commit`, the same engines (`chat/engine/judge.ts`).
  A solo round draws its chance from the seed of the message: the course is the same for everybody.
- A `live` game opens a private room; it starts by itself when the second one joins, and `_chat_live_over` copies its result onto the card.
- `chat_game_sweep` (every ten minutes, `pg_cron`) closes days that ran out; reading an overdue card closes it too.
- News: `chat_game_turn`, `chat_game_nudge`, `chat_game_over` (switch "game invitations", quiet when the chat is muted or a block stands between the two). They lead into the chat.

## Gifts
The seven gifts of `gift_catalog` with their prices, from the coin wallet, to a friend, at most 20 a day: the same rules as on the Hediyeler page, because `chat_gift_send` calls the same
function. It also puts the message (`metadata {"gift": <version>}`; its id is the request id, so a repeated tap pays once). `chat_gift_state` gives the note only to the two people. "Hediyeyi al"
opens it (`gift_accept`) with the gift's own animation over the whole screen; the giver then sees "Alındı". In a group one first picks for whom; people who are no friends are faint.

## App
- `chat` knows neither games nor gifts: `CHAT_PANEL_EXTENSION` (button + panel) and `CHAT_ATTACHED_CARD_EXTENSION` (card) in `chat/messageCards.ts`, filled by `games/index.ts` and
  `rewards/index.ts`. A module that is switched off takes its button away; its messages are shown as their words. A new panel is one more entry.
- `games/chat/`: `engine/` (pure: kinds, judge, tape, wire), `service.ts`, `hooks/`, `components/` (pad, panel, card, start, end), `screens/ChatGameScreen.tsx`: the route
  `/games/chat/[messageId]` is a transparent screen over the chat; the game's own view stands in a high sheet (`fitting`, upright). `?watch=<user>` shows a round once more.
- `rewards/chat/`: icon, panel, card.
- A match that was opened from a chat leads back into it (`games/exit.ts`, `chatBelow()`).
- The demo chat (no Supabase) and channels have no buttons.

## Checks
`src/features/games/chat/__tests__/` (engines, judge, replay, mapping) · `supabase/verification/local_chat_games.py` · `node tools/live/chat-games.mjs <db> <dist> <folder>`: two phones and a group on
this machine with the real database and judge, with pictures. **Not tried on a phone.** Notifications while the app is closed do not come in Expo Go (`docs/PUSH-NOTIFICATIONS.md`).
