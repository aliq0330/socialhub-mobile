# Game kit: what every arcade game shares

`src/features/games/kit/` gives a game its settings page, sound, vibration and (for table games) the 3D stage, so a game only describes itself.

- **`games/<id>/kit.ts`** (`KitSpec`): own options, music, effects, `is3d`. Texts: `arcade.<id>.options.<key>` and `..._<value>`.
- **`useMatchKit(spec)`** -> `options`, `audio.play(name)`, `feel(kind)`, `motion` (false with "less movement" or the phone's reduced motion),
  `ms(n)` (animation length at the player's speed), `openSettings`, `sheet`.
- **Shared settings**: music, effects, vibration, animation speed, hints, ask before a move, large text, less movement; in 3D also quality, frame rate limit, frame rate display.
  They are kept on the phone per game.
- **`usePlayback(log, ...)`**: events of the match are played one after another; a result is not shown before its animation.
- **`MatchTop`, `Seats`, `TimeRing`, `Pop`**: the top row, the players, the clock, and short calls.
- **`stage/Stage3D`**: owns the GL context, the frame loop, touches and picture quality. It draws **only while something moves**; `auto` quality lowers the
  resolution after two slow seconds instead of letting the game stutter. `stage/` also has the light, contact shadows (no shadow maps), camera (`orbit`, `frame`),
  dice and confetti.

Music and effects are made by `tools/games/music.py` and `effects.py` (numpy + ffmpeg), pictures by `tools/games/build_textures.py`; sources and licences:
`assets/games/THIRD_PARTY.md`.
