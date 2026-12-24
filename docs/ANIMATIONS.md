# Movements of people (`tools/animations/`)

Since 2026-12-22 every body in the app moves with clips from one place: the owner's choice, the public repository
**[SeedeXR/fbx-animations-curated](https://github.com/SeedeXR/fbx-animations-curated)**. That covers the two avatars (profile, creator, 3D rooms) and the
people of Körebe. NIGHTFALL's soldiers keep their own movements (`docs/NIGHTFALL.md`).

| Who | Built by | File |
| --- | --- | --- |
| The avatars (32 clips) | `tools/avatars/build_clips.py` | `assets/avatars/clips.glb` |
| Yakan Top, both avatars (24 clips) | `tools/games/dodgeball/build_clips.py` | `assets/games/dodgeball/clips.glb` |
| Körebe, girl and boy (21 clips each) | `tools/games/korebe/build_clips.py` | `assets/games/korebe/{girl,boy}_clips.glb` |
| Hangisi Sahte?, woman and man | `tools/games/hideseek/build_clips.py` | `assets/games/hideseek/{girl,boy}_clips.glb` |

## How a clip reaches our skeleton
`retarget.py` reads the FBX, measures every bone's turn in the world from the clip's own T-pose and puts it on the same bone of our model. Limbs that rest in
another direction (an arm that hangs lower in the bind pose) are first swung to the clip's rest direction. Only turns and the hips' movement are written; bone
lengths stay the model's own. Clips that travel are made "in place", their speed is written down so that the feet do not slide (`view/pace.ts`), and loops are closed.

Look at the result before using it: `node tools/animations/sheet.mjs` draws a contact sheet of a file's clips.

## Adding or changing a clip
1. Download the FBX into a folder outside the repository. **The FBX files are never committed** (this repository is public).
2. Add a line to the list in the build script, run it with `--source <folder>` (needs a Python with `bpy` and `numpy`), look at the contact sheet.
3. Avatars: add the id to `AVATAR_CLIPS`, an English and a Turkish name (`avatarCreator.clip.<id>`), a card picture (`node tools/avatars/pictures/make.mjs`) and
   the row in `assets/avatars/THIRD_PARTY.md`. `creator3d/__tests__/avatars.test.ts` compares files, list and texts.

## Licence: to be checked before a store release
The repository carries an MIT licence. The clips use Mixamo's bone names and look like Mixamo clips, so the people who published them may not have been the ones who
own them. Mixamo's own terms (Adobe) allow use inside a game or app but not handing the raw clips on. That is why only the converted clips are shipped, and why
Adobe's terms must be read against this use before the app goes into a store.
