# The 3D room people wait in

In a game for more than two, the lobby can be a place: everybody walks about as their own avatar, waves, dances and writes while waiting. So far: Gemideki Hain
(the departure hall of the ship). Planned on the same base: Ejderha Geçidi, Hangisi Sahte?, Dev Top, Yakan Top, Körebe.

The list view stays. One tap changes between the two; the choice is kept on the phone for every game (`useLobbyView.ts`). Ready, start, invite, chat, stakes and
the host's menu are the same code in both (`components/LobbyView.tsx`).

## Where things are (`src/features/games/kit/lobby/`)
| Part | File |
| --- | --- |
| Walking, walls, what travels, how others are drawn from it; pure, tested | `walk.ts` |
| People, rings, camera | `scene.ts` |
| Screen: stick, moves, names, speech bubbles | `LobbyHallView.tsx` |
| What a game brings (`GameClientModule.Hall`) | `types.ts` |
| Gemideki Hain | `games/starship/lobby/{plan,shine,hall}.ts`, `assets/games/starship/lobby.glb`, `lobby_light.jpg` |

## What travels
- Topic `game:<room>:lobby` on the relay (`docs/ROOMS-SERVER.md`): place, direction, speed, number of the move. About 8 a second while walking, one every 5 s while
  standing, one when something changes. Nothing is stored and nothing decides about the match.
- Who is here, who is ready and who is the host come from the room's snapshot. Somebody in the list view, or on an older version, stands at their place.
- Words never travel here: a packet only says "I wrote", the others then read the chat from the database (and look every 20 s for lines written in the list view).
- Without the relay (`EXPO_PUBLIC_GAMES_LIVE_PROVIDER=supabase`) nobody sees others walk; everything else works.
- Spectators see the room without a body in it.

## Making the hall of Gemideki Hain
Python with `bpy`, `numpy`, `pillow`; first `tiles.py` (docs/STARSHIP.md). `python tools/games/starship/lobby.py <work> . bake` (about two minutes), then
`python tools/games/starship/finish.py <work> . lobby`, then `node tools/packs.mjs`. If a thing moves in `lobby.py`, move it in `lobby/plan.ts` too.

## Adding a game
A plan with eight free places (add it to `PLANS` in `kit/__tests__/lobby.test.ts`), a `build` that returns a `LobbyRoom`, and `Hall` in the game's `client.ts`.
The front of the room (large z) stays open: the camera looks in from there.

## Checks
`node --test src/features/games/kit/__tests__/lobby.test.ts` · `node tools/rooms/relay-check.mjs` (the real Worker, three people in a lobby).
