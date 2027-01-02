# Movements of people (`tools/animations/`)

Since 2026-12-22 every body in the app moves with clips from one place: the owner's choice, the public repository
**[SeedeXR/fbx-animations-curated](https://github.com/SeedeXR/fbx-animations-curated)**. That covers the two avatars (profile, creator, 3D rooms) and the
people of Körebe.

| Who | Built by | File |
| --- | --- | --- |
| The avatars (38 movements, six of them for weddings: `docs/PLACES.md` §7) | `tools/avatars/build_clips.py` | `assets/avatars/clips.glb` |
| Who works in the venues (17 clips). Café: greet, thank, talk, wipe, brew, carry standing and walking, serve. Night club: shake, pour, three at the decks, sway, stand guard, hand to the earpiece, welcome (`docs/PLACES.md` §10, §11) | `tools/avatars/build_staff.py` | `assets/avatars/staff.glb` |
| Two avatars together (kiss, handshake, salsa, arm in arm; writing at a table) | `tools/avatars/build_pairs.py` | `assets/avatars/pairs.glb` |
| Yakan Top, both avatars (24 clips) | `tools/games/dodgeball/build_clips.py` | `assets/games/dodgeball/clips.glb` |
| Hırsız Polis, both avatars | `tools/games/copsrobbers/build_clips.py` | `assets/games/copsrobbers/clips.glb` |
| Balon Savaşı, both avatars (walking, running, flying, the start when a balloon bursts, dances and more) | `tools/games/balloons/build_clips.py` | `assets/games/balloons/clips.glb` |
| Körebe, girl and boy (21 clips each) | `tools/games/korebe/build_clips.py` | `assets/games/korebe/{girl,boy}_clips.glb` |
| Hangisi Sahte?, woman and man | `tools/games/hideseek/build_clips.py` | `assets/games/hideseek/{girl,boy}_clips.glb` |
| Efsane Geçitler, both avatars (12 clips) | `tools/games/dragon/build_clips.py` | `assets/games/dragon/clips.glb` |

## Movements for two (`build_pairs.py`, 2026-12-28)
Two people were recorded together, so both halves have the same length and are played at the same second. Kiss, handshake and writing come from the repository above; the salsa (subjects 60 and 61, take 08) and
walking arm in arm (subjects 20 and 21) from the **CMU Motion Capture Database**, because the repository has no dance for two and no walk for two. The tool:
- puts each half on the man's and on the woman's body (`<Name>_lead`, `_follow`, with `.f` for the woman), so every couple works: a woman and a man, two women, two men;
- mends lost markers, keeps the feet on the floor, and brings hands, arms and mouths together, since our bodies are not the size of the people recorded;
- moves each half to its own start and writes the places to `creator3d/engine/pairData.ts` (`PAIR_STAND`), together with the way of the pen (`PEN_WAY`).
The file is loaded only when a couple needs it (`AvatarRig.pairsOnce`), 2.2 MB. Look at the result: `node tools/avatars/pictures/film.mjs`. `--only <name>` builds others to look at, without shipping them.

## Fingers and arms (2026-12-29)
After any of the three files is built anew (`clips.glb`, `pairs.glb`, `staff.glb`): `tools/avatars/body/fingers.py --fix [--file pairs|staff]` leads every finger back to what a finger can do;
for `clips.glb` then `body/arms.py`, which turns the arms out of the shoulder until the hands lie on the hip and not in it (the woman's own turn is the clip `<name>.a`, laid over the shared one).
For `pairs.glb` then `tools/avatars/body/pen.py`: it closes the right hand round the pen in the four signing clips (once per built file; it reads the pen's way from `pairData.ts` and its lean from `register.ts`).

## How a clip reaches our skeleton
`retarget.py` reads the FBX, measures every bone's turn in the world from the clip's own T-pose and puts it on the same bone of our model. Limbs that rest in
another direction (an arm that hangs lower in the bind pose) are first swung to the clip's rest direction. Only turns and the hips' movement are written; bone
lengths stay the model's own. Clips that travel are made "in place", their speed is written down so that the feet do not slide (`view/pace.ts`), and loops are closed.

The repository has no waiter. `build_staff.py` therefore keeps the legs, hips and breath of the people in it (`male-standing-idle-01`, `male-hurried-walk`, `greeting-while-standing`, `being-thankful-while-standing`, `general-conversation`, and for the club `hip-hop-just-listening-dancing-variation`, `timid-dancing`, `happy-forward-hand-gesture`) and
lays the arms of the work over them, solved from where the hand has to be: a cloth going round on the bar, a tray level on the palm, a cup set down in front of a guest, a shaker by the shoulder, hands on the two decks and the mixer. The clips of the DJ are cut to whole beats (0.5 s each, 120 a minute);
the app plays them at the speed of the track and sets them to its beat (`inTime` in `places/engine/clubStaff.ts`, `AvatarRig.seek`). The file is loaded only where somebody works (`avatarRig.learn`), 452 KB.

Look at the result before using it: `node tools/animations/sheet.mjs` draws a contact sheet of a file's clips.

## Yumuşak hareket: how bodies flow (2026-12-24)
The owner's wish: characters move "like water". One design for every game, in `src/features/games/kit/stage/`:

- `soft.ts` (pure, tested): `ease` (by time, not by picture), `soft`, `over` (weight a layer needs to be seen by a given share), `gait` (standing, walking and running as shares of one, from the speed),
  `Turner` (a body turns softly, leans into bends, forwards when it starts and back when it stops).
- `mover.ts`: `createMover` plays clips in three layers: the feet, the whole body (a jump, a fall), the arms alone (a push, a touch) while the legs run on. `Softener` takes the edge off poses worked out in code.
- **What is seen of a movement always starts from where it is now** and the shares always make one. No fixed big weight (`w * 400` threw the body into the next pose with the first picture), no switch at a speed.
- **Every clip that walks begins with the left foot in front** (`left_first` in `retarget.py`), so walking and running can be seen half and half without crossed legs.
- The game's own rules are not touched by any of this: `Turner` turns the picture, never the body the server knows.

| Uses | Where |
| --- | --- |
| mover + `Turner` | Efsane Geçitler, Hangisi Sahte? |
| eased layers of its own + `Turner` | Yakan Top, Körebe |
| `Softener` + `Turner` | Dev Top (hook, swing, glide, tumble are poses in code) |
| avatar rig (`avatarRig.ts`, eased shares) | rooms of the world, homes, Gemideki Hain (+ `Turner`), Dev Top on the ground |
| eased joints | Kafa Topu (`figure.ts`) |
| already damped, unchanged | Rüzgâr Kuryeleri |

## Adding or changing a clip
1. Download the FBX into a folder outside the repository. **The FBX files are never committed** (this repository is public).
2. Add a line to the list in the build script, run it with `--source <folder>` (needs a Python with `bpy` and `numpy`), look at the contact sheet.
3. Avatars: add the id to `AVATAR_CLIPS`, an English and a Turkish name (`avatarCreator.clip.<id>`), a card picture (`node tools/avatars/pictures/make.mjs`) and
   the row in `assets/avatars/THIRD_PARTY.md`. `creator3d/__tests__/avatars.test.ts` compares files, list and texts.

## Licence: to be checked before a store release
The repository carries an MIT licence. The clips use Mixamo's bone names and look like Mixamo clips, so the people who published them may not have been the ones who
own them. Mixamo's own terms (Adobe) allow use inside a game or app but not handing the raw clips on. That is why only the converted clips are shipped, and why
Adobe's terms must be read against this use before the app goes into a store.
