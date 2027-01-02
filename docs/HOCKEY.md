# Hava Hokeyi (`hockey`)

A duel on a 3D table, both at once. The match (60 steps a second, the same rules on the server and predicted on the phone) is in `src/features/games/games/hockey/engine/`; the line to the server
is in `docs/ARENA.md`, the settings page in `docs/GAME-KIT.md`. It is played in chats and on the machine of the arcade venue (`docs/CHAT-GAMES.md`).

## Four places
Setting `map`; `surprise` (the usual one, also in a chat) is drawn from the match, the same on both phones (`kit/arena/place.ts`). Rules in `engine/places.ts`:

| Place | Rule |
| --- | --- |
| Neon Salon `arcade` | none |
| Donmuş Göl `lake` | the puck glides further, and slows down where it has scratched the ice. The scratches are drawn; they go after a goal |
| Yörünge `orbit` | a small planet over the middle pulls the puck in (rings on the table show how far) |
| Deniz Dibi `deep` | two jellyfish swim along the boards and throw the puck back |

The way of both sides is the same in every place (`engine/places.test.ts` plays them with the computer on both sides).

## Four mallets
Chosen in one line before the first whistle (`view/ClubPick.tsx`, five seconds), **free for everybody and never sold**: even; heavy (hits hard, slow arm); light (quick arm, soft); wide (covers the goal,
weak). The choice travels as the third number of the input and is taken only before the first whistle. What one chose last time stands there again (`club`, marked `quiet`).

**Lightning shot:** three saves in a row without letting one in load the mallet; the next shot is faster than the table allows. Both see it: sparks around the mallet, a line, a flash.

## What one sees
- A hard shot holds the picture for a moment and sends a wave of light over the table; a goal lets the puck fall into the slot, light runs around the edge, the next puck drops from above; one goal
  from the end the edge beats red. All of it is left out with less motion.
- Each place out of doors is **one picture** (`assets/games/hockey<place>/around.jpg`) thrown on a box, so near things move more than far ones; snow, a shooting star, bubbles and shafts of light are
  worked out by its shader (`view/hall.ts`). What lies on the table is `view/place.ts`. Every place is a pack of its own. Weight: about 20 drawings, 16 thousand triangles, 5 MB of pictures.
- The table belongs to the place (`table: place`, the usual one) until one chooses another.

**Never edit the pictures**, change the script:
```
python3 tools/games/hockey/places.py <work folder> <lake|orbit|deep> 12     a quick look, only into the work folder
python3 tools/games/hockey/places.py <work folder> <lake|orbit|deep> 96     the real one, into assets/
python3 tools/games/hockey/hall.py <work folder>                            the arcade
node tools/packs.mjs
```

## Store
Tables, colours, mallet shapes, **pucks** (`PUCKS`), **trails** (`TAILS`) and **goal lights** (`FLASHES`), all in `skins.ts`. Looks only; the rival sees the colour and the shape of the mallet, the rest
only oneself.

## Tried
`npm test` (`engine.test.ts`, `places.test.ts`, the attacks of `kit/arena/__tests__/`), `supabase/verification/local_hockey_places.py` (settings, chat, goods). Not tried on a phone.
