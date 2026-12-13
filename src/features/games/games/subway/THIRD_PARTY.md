# Third-party material in this folder

The Subway Game (`engine/course.ts`, `engine/sim.ts`, `engine/tape.ts`, `rendering/*`, `assets/replay.m4a` and the game design) is derived from
**"Subway Game"** by avenoxai, <https://github.com/avenoxai/subway-game>, released under the MIT licence:

```
MIT License

Copyright (c) 2026 avenoxai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The upstream README states that "the game, original assets and soundtrack are available under the MIT license" (the soundtrack is `replay.m4a`).
The upstream build also bundles Three.js (MIT); this app uses its own `three` dependency.

Changes made for this app (the MIT licence asks that the notice stays; the changes are listed for honesty):
* JavaScript ported to strict TypeScript with types and explicit `undefined` handling; logic kept the same (the upstream tests were ported and pass).
* Browser parts removed (keyboard, DOM, WebAudio engine sound, `Post` bloom/vignette pass); touch controls, GL setup, pause, best time and translations added.
* `Run.extra()` (the ghost after the end of the rail) now returns a full pose including orientation.

**Provenance was not independently verified** beyond the upstream repository's own licence statement.
