# Okey module: third-party notice

The Okey engine's idea of enumerating every candidate set/run of a hand and searching non-overlapping combinations with
backtracking comes from **okey-solver-ts** (https://github.com/AtaCanYmc/okey-solver-ts, version 0.3.0, author Ata Can),
licensed under the **Apache License 2.0** (copy: https://www.apache.org/licenses/LICENSE-2.0).

What was taken: the approach (candidate melds, circular 12-13-1 window, wildcard filling, backtracking over a candidate pool) and the
rule reference in its `docs/ALGORITHM_RULES.md`. What was NOT taken: no source file was copied or imported, and the package is not a
dependency. `engine/solver.ts` and `engine/melds.ts` are new implementations (bit-mask candidates de-duplicated by tile set, memoised
search, typed for this project).

Known differences from the library (deliberate, tested in `engine/__tests__/solver.test.ts`):
- A **false okey** (sahte okey) is an ordinary tile with the okey's face; only the real okey tiles are wildcards. The library turns both
  into wildcards, which accepts hands that are not valid in a real game.
- Run candidates are capped at 5 tiles (a longer run splits into runs of 3-5 with the same points), which keeps the search small.
- 101 opening, processing, penalties, folding, bots and the multiplayer server are not part of the library.
