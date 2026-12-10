# Phase 7: iPhone readiness and the two-account device test

Status: **not run on a phone.** Nothing in this file is `DEVICE_TESTED`. It lists what was checked without a phone, and the exact
steps the owner can follow on an iPhone (and a second device or a browser) to give the games a real device result.

## 1. Readiness, checked here (2026-12-10)

| Question | Answer | Evidence |
| --- | --- | --- |
| Expo Go or a development build? | **Expo Go is enough.** The games, venue tables and chat cards use only React Native, `expo-router`, Supabase JS and TanStack Query; no new native module was added (`package.json` unchanged by Phase 7). The 3D world already runs in Expo Go (`expo-gl`). | `git diff origin/main -- package.json` is empty. |
| Which bundle does the phone get? | The `preview` update branch, runtime `0.1.0` (`runtimeVersion.policy = appVersion`). Latest group `8133b146-8de6-4ef7-bdfd-f445b24ec4c0` = commit `b7cbbc5` (PR #33 merge). **This branch (venue tables, chat sharing) is not on the phone yet**: the Deploy workflow publishes it only after the merge. | `eas-cli update:list --branch preview` on 2026-12-10. |
| Supabase settings in the bundle | `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` from the EAS `preview` environment (publishable key only). Without them the app shows "games are not available" (`unavailableGamesService`), never fake games. | `src/features/games/services/index.ts`. |
| Login and access to games | Same session as the rest of the app; every game function needs `authenticated` (anon is refused). A new account without a 3D avatar is sent to the avatar creator first (existing onboarding). | Live tests: anon refused; UI test saves an avatar before the chat list. |
| Does the live database still serve the bundle on the phone? | Yes. The new migration only adds (a column, functions, a message type). The PR #33 bundle ignores `venue_room_id`; it would show a `game_invite` message as plain text (the room name only, never a code), and only the new bundle can create one. | `live_games.py` (95/95) after the migration; old mapper maps unknown types to `text`. |
| Realtime on mobile data | Realtime is only a hint. A phone whose socket drops keeps playing through polling (2.5 s in a game, 4 s in a lobby) and catches up with one snapshot. | `live_games_load.py`: a player offline for 22 s caught up with one fetch. |
| Background / foreground | `useGameRoom` fetches a snapshot when the app becomes `active` (`AppState`). Timers run on the server, so a phone in the background misses nothing; while it is gone its turn times out like any idle player. The 3D world pauses its drawing while the games screen is on top (`paused`). | Code: `hooks/useGameRoom.ts`, `world/screens/WorldScreen.tsx`. Not measured on iOS. |

What cannot be checked without a phone: iOS socket behaviour when the app is suspended, mobile-network handover (Wi-Fi to 4G), the
on-screen keyboard over the word field, touch sizes, frame rate in the 3D world with the table sheet open, and battery use.

## 2. Two-account scenario (owner, iPhone + second device or browser)

Prepare: two accounts that are friends (A on the iPhone in Expo Go, B on a second phone or `https://aliq0330.github.io/socialhub-mobile/`
in a browser). Make sure the iPhone has the update that contains this branch (after the merge: close Expo Go fully and open the project twice).

| # | Step | Expected | Can be done here? |
| --- | --- | --- | --- |
| 1 | A and B log in | Home screen; A may be asked to create a 3D avatar first | browser: yes (UI test) · iPhone: **owner** |
| 2 | Open Games | Catalogue with Trivia, Word Chain, Memory and live counters | browser: yes |
| 3 | A creates a Trivia room | Lobby with a 6-character code, A is Host | browser: yes |
| 4 | B joins (code, invitation, or the chat card) | A's lobby shows B within a few seconds without refreshing | browser: yes |
| 5 | Both press Ready | Both see two ready players; Start becomes active for the host | browser: yes |
| 6 | A starts | Both see the first question / board / word turn | browser: yes |
| 7 | Both play moves | Only the player on turn can act (Word Chain, Memory); answers stay hidden until the reveal (Trivia) | browser: yes |
| 8 | Watch the timer and score | Countdown matches on both devices within a second; points appear only from the server | browser: yes |
| 9 | Turn on airplane mode on A for ~20 s | B's game continues; A's turn times out if it was A's turn | browser: simulated (load test) · iPhone: **owner** |
| 10 | Turn the network back on | A's screen updates by itself (no restart) | simulated · iPhone: **owner** |
| 11 | Compare both screens | Same round / board / words / scores on both | simulated · iPhone: **owner** |
| 12 | Play to the end | Results with ranks on both; history shows the game | browser: yes |
| 13 | Rematch | Host opens a new round in the same room; both play again | browser: yes (Word Chain) |
| 14 | Repeat 3–13 for Word Chain and Memory | Same results | browser: yes (UI test) · iPhone: **owner** |

Extra on the phone: send A to the background during B's turn for 30 s and come back (step 10 behaviour); open a game table in a venue
(walk to the table marker, "Game table" button) and use "Back to the venue"; share a lobby into a chat and join from the card on the other device.

Report per step: OK / not OK + a screenshot. Only after these pass on the iPhone may a feature be labelled `DEVICE_TESTED` (RULES.md J.1.8).

## 3. What the automated runs already cover (not a phone)

- `supabase/verification/live_games_ui2.py`: two real users in two Chromium windows play Word Chain and Memory through the app UI,
  share a room into a chat and join from the card, open a venue table and go back. 43/43 on 2026-12-10.
- `supabase/verification/live_games_load.py`: 8 users, 4 rooms at once, network loss and reconnect, rate limit, empty lobby. 13/13.
