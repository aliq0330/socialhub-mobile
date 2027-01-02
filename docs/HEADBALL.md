# Kafa Topu (`headball`)

One against one, seen from the side. Two heads, one boot each, a ball. The match itself (60 steps a second, the same rules on the server and predicted on the phone) is in
`src/features/games/games/headball/engine/`; the line to the server is in `docs/ARENA.md`, the settings page in `docs/GAME-KIT.md`.

## Players
- Setting `head`, default **`me`**: the player is the person's own avatar, head and hair, on the small football body (`view/figure.ts`, `createBust` of the avatar module). Face shape, skin,
  eyes, glasses, beard: everything one chose in the creator. The face laughs after a goal and is sad after one against. If the avatar cannot be fetched, a sculpted head takes its place.
- The sculpted heads and the hats of the store (`tools/games/headball/sculpt.py`) can still be chosen.
- Everything of a player is one drawing for the body and one for the bust.

## Two skills before the match
`engine/skills.ts`, nine to choose from, **free for everybody and never sold**. Each costs 60 of the energy bar, the super shot all 100. The choice stands twelve seconds (both "ready" = three),
travels inside the input (`choiceOf`) and is checked by the server; what one chose last time stands there again (`skillA`, `skillB`, marked `quiet`: not on the settings page).

| Skill | What it does |
| --- | --- |
| Süper vuruş | five seconds in which the next shot burns |
| Yankı | the last shot is repeated 1.5 seconds later |
| Uçurtma ipi | a string on the ball; the second press pulls it to oneself |
| Halı çek | the rival slides towards the own goal |
| Minder | a cushion on which a falling ball stays |
| Şemsiye | a ball from above glides forwards |
| Çamaşır ipi | a sheet in front of the own goal stops high shots |
| Sek sek | two more jumps in the air |
| Yaylı direk | the own goal becomes lower and its posts throw the ball back |

The rival sees every one of them (name on the screen, a thing in the scene: `view/props.ts`). Measured with the strongest computer on both sides, each against all others: 40 to 59 wins of 100.

## Four pitches
Room setting `map`; `surprise` (the usual one) is drawn from the match, the same on every phone (`kit/arena/place.ts`). Rules in `engine/places.ts`:

| Pitch | Rule |
| --- | --- |
| Mahalle Sahası `street` | the wire behind the goals swallows the speed of the ball |
| Çatı Katı `roof` | gusts of five seconds move a flying ball. The sock lifts 1.1 seconds before, a line says which way, and the next gust always comes from the other side |
| Kar Gecesi `winter` | feet slide, the ball jumps lower and rolls on |
| Stadyum `stadium` | none. How it looks (night, day, sunset, snow, three from the store) is everybody's own setting `stadium` |

The first three are places built and lit in Blender, no stadium. **Never edit the files**, change the script:
```
python3 tools/games/headball/pitches.py <work folder> <street|roof|snow> look            a picture in half a minute
python3 tools/games/headball/pitches.py <work folder> <street|roof|snow> <near|far> 72   the real one, about two minutes each, in a process of its own
python3 tools/games/dragon/worlds/order.py assets/games/headball<name>/{near,far}.glb      sorts the pieces, an old phone leaves out the smallest (`FEW`, view/place.ts)
node tools/packs.mjs
```
Each place is two drawings with one picture of 2048 each; people, goals, lines, ball, wire, sock and snow are drawn by the game. A pitch is a pack of its own: only the one that is played is opened.
Textures: Poly Haven (CC0). Everything else is made by the script.

## Store
Hats, shirts, stadiums, **goals** (`GOAL`: frame and net) and **ball trails** (`TRACE`), `skins.ts`. Looks only. Goods are tried in the stadium.

## Tried
`engine` by `npm test` (`headball.test.ts`, `skills.test.ts`, `places.test.ts`: the rule of each pitch, and that neither side has an advantage). Weight: `docs/GAME-PERFORMANCE.md`.
