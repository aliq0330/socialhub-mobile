# Groups before a game

Up to four people gather on the Games page, the leader picks a game, and they go in together. In a team game the group is one side and a rival side is looked
for; any other game the group plays among itself. In code a group is called **crew**, because "group" is already a kind of chat.

## What people see

1. **Oyunlar → Grup kur.** Four places. "+" invites friends (notification, banner), the six-character code lets anybody in who has it.
2. **The leader picks the game** from the shelves. A game that does not suit the number of people is dim and says why. The others may suggest a game.
3. **Two choices of the leader, both on at first** (team games only):
   - *Eksik yeri doldur*: a missing place is taken by somebody who searches alone, or by the computer. Off = the place stays closed: three play against four
     and nobody else can enter, no computer either.
   - *Rakip çıkmazsa bilgisayar*: after 45 seconds without a rival the leader is **asked** whether to play against the computer. Nothing starts without a yes.
     "No" goes on searching and asks again 45 seconds later.
4. Everybody says **Hazırım**, the leader starts. When a match is found every phone opens it by itself.
5. The group stays for the next game until the leader closes it.

| Game | Group of | Without a rival |
| --- | --- | --- |
| Balon Savaşı, Hırsız Polis, Dev Top, Yakan Top, Hangisi Sahte? | 2–4, one side of up to four | computer, after the question |
| Yasak Kelime | 2–4, one side of up to four | no computer players: a missing place stays empty when nobody is found |
| every other game for more than one | what the game takes, 4 at most | a private room for the group; the leader changes the settings there and starts |

## Sides in a room (2027-01-02, `20270402000000_room_sides.sql`)
In a room made with friends of Balon Savaşı, Hırsız Polis, Dev Top, Yakan Top, Hangisi Sahte? and Yasak Kelime everybody sees and chooses their side.
- Whoever comes in stands on the emptier side. Touching a free place over there goes there; being ready stays as it was.
- The owner may send somebody over from their card. Is that side full, the one who came last there comes back in exchange.
- Without the computer a side is never left empty at the start (Yasak Kelime: at least two each); the last to arrive go over.
- The setting "together against the computer" has no sides. In a quick match the sides are shown, not chosen, and levelled at the start.
- Code: `game_room_side(room, side, target)`, `lobby.sides` in `game_state`, `game_room_participants.team`; names and colours of the two sides are `sides` in the game's `client.ts`. Checked by `supabase/verification/local_room_sides.mjs`.

## The stage, the chat and the voice (2026-12-28)

- Everybody stands with their **own avatar** on a small stage: on the Games page as a still picture (`src/core/gl/snapshot.ts`), on `/games/group` in 3D (`crew/CrewStage.tsx`, places and camera in `crew/podium.ts`). The page opens upright;
  a button in the corner turns it: stage left, panel right.
- **Emote wheel and chat** are those of the venues (`src/shared/venue/`). An emote or dance goes over the relay topic `crew:<id>` and is stored nowhere; lines of the chat are stored (`game_crew_messages`) and stand over the head for a moment.
- **The voice goes along** (`crew/CrewRuntime.tsx`, `voice/live/turn.ts`): on any page one hears the group, a small handle at the edge shows who talks, opens the microphone and leads back. In a game or a venue that place's voice takes over;
  leaving it brings the group's back. Only one voice at a time. The microphone starts closed; the five-minute rule does not apply to the group.
- `tools/live/group.mjs` runs it on three screens.

## How it works

- **Database** (`20270221000000_game_groups.sql`): `game_crews`, `game_crew_members` (one group per person), `game_crew_invites`. No client reads a table; everything
  goes through `game_crew_*` functions, each of which answers with the group as it is afterwards. `game_crew_state()` is asked every 4 seconds (2.5 while
  searching) by the page in front; asking is also what looks for a rival, so there is no job in the background.
- **Search** (`_crew_match`, one at a time per game under the lock quick match uses): another group first, the same size before others; a missing place waits 15
  seconds for a person; after 20 seconds without a group, people who came alone become the rival side (at least two, the computer fills up; a whole side when the
  group does not want the computer). People alone wait at most 30 seconds for a group, then quick match goes on as always (`docs/GAME-HALLS.md`). Blocked people never meet. A search ends
  after 15 minutes, or when nobody of the group has looked for 40 seconds.
- **Sides**: `game_rooms.sides` (seats of each side) and `game_room_participants.team`. When a match starts, a trigger on `game_sessions` writes `settings.plan`: one
  digit for each seat, people first, computers after them. "0001111" is three against four with seven seats. "Play again" writes it anew, so the sides stay.
- **Engines** read the plan through `crewPlan` (`games/kit/crew.ts`): `giantball`, `dodgeball`, `copsrobbers`, `balloons`, `hideseek`, `forbidden`. A new team game: put `crew` in its
  manifest (app and database), use `crewPlan` for its sides and `seats`, and add it to `kit/__tests__/crew.test.ts`.
- **App**: `engine/crews.ts` (types, rules, calls), `hooks/useCrew.ts`, `components/Crew*.tsx`, `screens/GameGroupScreen.tsx` (`/games/group`). Without the migration
  the page does not show groups.

## Checks

- `supabase/verification/local_game_groups.mjs`: every person their own login; choices, search in its stages, closed places, blocks, play again, quick match, rights, rollback.
- `kit/__tests__/crew.test.ts`: the five engines with a plan, three against four to the end. `engine/__tests__/crews.test.ts`: the rules on the phone.
- `PLAN=0001111 node tools/games/arena-live.mjs 4 60 hideseek,dodgeball,giantball,copsrobbers,balloons`: three against four on the built arena server.

Not there yet: a group entering a game in pairs (Okey, Batak) as partners, a name or ranking for a group.
