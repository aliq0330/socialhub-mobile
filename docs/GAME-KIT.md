# Game kit: what every arcade game shares

`src/features/games/kit/` gives a game its settings page, sound, vibration and (for table games) the 3D stage, so a game only describes itself.

- **`games/<id>/kit.ts`** (`KitSpec`): own options, music, effects, `is3d`. Texts: `arcade.<id>.options.<key>` and `..._<value>`.
- **`useMatchKit(spec)`** -> `options`, `audio.play(name)`, `feel(kind)`, `motion` (false with "less movement" or the phone's reduced motion),
  `ms(n)` (animation length at the player's speed), `openSettings`, `sheet`.
- **Shared settings**: music, effects, vibration, animation speed, hints, ask before a move, large text, less movement; in 3D also quality, resolution, frame rate limit, frame rate display.
  They are kept on the phone per game. A setting that means nothing in a game is listed in `without` and not shown; `specs.test.ts` fails when a game shows a setting it does not use.
- **Arena games** (`kit/arena/`): one slider "Kamera uzaklığı" for the distance of the camera (`zoom: true` in the spec, `zoom.ts`; the scene multiplies its distance by `zoom()` in every
  picture), names over the heads that keep out of each other's way and off the top bar (`NameTags.tsx`, `tags.ts`), a first match that teaches the buttons one after the other
  (`useCoach.tsx`: steps `arcade.<id>.coach.<key>`, only against the computer, once per phone; a second role has its own `variant`), hints that go away after 6.5 s. Upright a card in the
  middle (`Pop` with `hold`) and a hint are never shown over each other.
- **Everybody is a person at every quality** (`stage/crewLooks.ts`): on an old phone figures further away are thinned more and the computer's players share four looks, nobody stays a stand-in.
- **`usePlayback(log, ...)`**: events of the match are played one after another; a result is not shown before its animation.
- **`MatchTop`, `Seats`, `TimeRing`, `Pop`**: the top row, the players, the clock, and short calls.
- **`stage/Stage3D`**: owns the GL context, the frame loop, touches and picture quality. It draws **only while something moves**; quality and resolution follow the phone
  (`docs/GAME-PERFORMANCE.md`): materials, pixels and detail are chosen before the match, small steps while playing. `stage/` also has the light, contact shadows (no shadow maps), camera (`orbit`, `frame`),
  dice and confetti.

**Landscape** (option `hold`: `wide` / `upright`). Every 3D game for more than four people has it. Games played with one's own avatar or the game's character begin on their side
(`default: 'wide'`: Gemideki Hain, Körebe, Ejderha Geçidi, Hangisi Sahte?, Dev Top (values `wide`/`tall`), Yakan Top, Hırsız Polis, Balon Savaşı, Rüzgâr Kuryeleri; Racing is always so); Mini Golf, Bowling,
Basket Atışı, Şehrin Sahibi and Blöf begin upright and are turned in their settings.
- `useHeld(id, options.hold, fitting)` (`kit/orientation.ts`) turns the phone and says when the 3D view may be built; `useWide(fitting)` says what the window is now. The layout follows the window, so a refused lock or a browser works too.
- `MatchFrame`: a match whose picture lies below its bars. On its side the bars and players become a column on the left, the game's panel (`right`) one on the right; the picture keeps its place in the tree and is not built again.
- `CardStage wide`: my plate left of my hand, the buttons right of it.
- No window of its own over a match on its side: `useMatchKit(spec, { inline: wide })` and `OverSheet`. A `Sheet` over any low, wide screen only allows landscape, so it cannot turn the phone.
- Turning goes only through `src/shared/utils/turnPhone.ts`; a screen that closes calls `uprightSoon`, and the next one that wants landscape within 250 ms cancels it (waiting room → match).

**`<Stage3D lively>`** is for a scene of the kit that never stands still (Körebe): less smoothing. For every scene the shaders are compiled
and the phone measured behind the loading screen (`stage/warm.ts`, `pictureCost`), and `lighten()` of the scene leaves out mirrors and beams on a phone that cannot carry them.

**Always-moving games** (Racing) own their loop and use `stage/pace.ts` (`tooEarly`: frame limit in whole refreshes; `fitScale`) and
`stage/frameCost.ts` (`bufferOf`: true drawing size; `pictureCost`: time of a finished picture, only behind a loading screen).
They also need `screenQueueOf(gl).wait()` before the first drawing call of a frame (at most two pictures on their way), `stage/relief.ts` instead of
any rebuilding while somebody plays, `showingAll` (`stage/warm.ts`) behind the loading screen, and for sounds `voices.ts` (`GAME_PLAYER` for every
player, `createVoiceDesk` for sounds that can come many at a time).
**`releasePlayer(player)`** is the only way to let go of a `createAudioPlayer` player (`remove()` alone keeps playing on iOS); tested over the whole source.

Music and effects are made by `tools/games/music.py` and `effects.py` (numpy + ffmpeg), pictures by `tools/games/build_textures.py`; sources and licences:
`assets/games/THIRD_PARTY.md`.

`stage/pictures.ts` draws small pictures point by point (skies, nets, ball skins); `tools/games/build_models.mjs` packs downloaded CC0 models into one small GLB.

## Card games and tables (`kit/cards/`, `kit/stage/table.ts`)
- `cards.ts` numbers the pack (suit * 13 + rank). `CardFace` / `CardBack` draw every card as SVG (three faces, four-colour deck, three backs); no picture files.
- `CardLayer` holds all cards of the table in one layer: a sprite keeps its `key`, so a card that gets a new place travels there. Cards of the hand can be tapped or thrown (pan).
  `useThrown` takes a played card out of the hand at once and puts it back when the referee refuses it.
- What the table shows while events are played is a pure reducer next to the game (`games/<id>/view/shown.ts`), tested to end at the referee's table.
- A game with cards of its own hands `CardLayer` a `pack` (`face`, `back`): Renk Fırtınası draws its 108 storm cards that way (`colorstorm/view/StormCard.tsx`).
- `Chair` is a person or a computer (`cpu:n`, no person) at the table. Empty chairs are played by the referee through short deadlines.
- `createTable` is the wooden or velvet table under every 3D board. Stage gestures listen at the same time (`useSimultaneousGestures`): a tap that waits for the pinch never fires.

## A table in a room (`kit/stage/room.ts`, `HudStage`)
The board games of wave 10 fill the whole screen with a round table in one of ten real rooms and lay the players over it: `lightRoom`, `createRoundTable`, `makeFinish`, `createSeatCamera`,
`HudStage`, `PlayerPlate`, `RoundCard`. Use them for every new table game; how they work: `docs/BOARD-GAMES.md`.

## Cards in three dimensions (`kit/cards3d/`)
King, 51 and Blöf share one card table: `CardStage` draws the room, the table, all cards and the names at the chairs; the game only says where each card should be, and the cards fly there.
Use it for every new card game: `docs/CARD-GAMES.md`.

## Scoreboard, chat and gifts over a match (`kit/score/`, `kit/talk/`)
Every game has a `score.ts`; `MatchTop` draws the buttons, a header of a game's own contains `DeskButtons`. A view that shows something on its way calls `useScoreHold(busy)`,
a view with a frame of its own `usePicture(left, top)`. All of it: `docs/MATCH-TALK.md`.

## Looks from the store
A setting's value can come from the game's store (`docs/GAME-STORE.md`): `useGameOptions` lays the worn looks over the free choices, `OptionsSheet` lists the owned ones. Views read `options.<slot>` as before.
