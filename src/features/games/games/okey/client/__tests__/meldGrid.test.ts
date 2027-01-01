import assert from 'node:assert/strict';
import test from 'node:test';

import { extendMeld, readMeld, readPair } from '../../engine/melds.ts';
import { makeConfig } from '../../engine/config.ts';
import { newGame } from '../../engine/game.ts';
import { FALSE_OKEY_A, makeTile as T, seededRng } from '../../engine/tiles.ts';
import type { Okey } from '../../engine/tiles.ts';
import type { OnTable } from '../../engine/types.ts';
import { viewFor } from '../../engine/view.ts';
import { boardFields, boardOf, dropTarget } from '../board.ts';
import { GRID_COLS, GRID_ROWS, growthCol, placeMelds, placePairs, spanOf } from '../meldGrid.ts';
import { addPlans, addTargets, allPlans, islekTiles } from '../rackModel.ts';
import { tableLayout } from '../tableLayout.ts';

const okey: Okey = { color: 3, value: 9, runWrap: false };
const set = (v: number, colors: number[]) => readMeld(colors.map((c) => T(c, v)), okey) as NonNullable<ReturnType<typeof readMeld>>;
const run = (c: number, from: number, to: number) => readMeld(Array.from({ length: to - from + 1 }, (_, i) => T(c, from + i)), okey) as NonNullable<ReturnType<typeof readMeld>>;

test('a run starts under its first number; a set starts at its number up to 7 and ends at it above 7 (the reference picture)', () => {
  assert.deepEqual(spanOf(run(0, 4, 8)), { col: 4, len: 5 });
  assert.deepEqual(spanOf(set(1, [0, 1, 2])), { col: 1, len: 3 });
  assert.deepEqual(spanOf(set(5, [0, 1, 2])), { col: 5, len: 3 });
  assert.deepEqual(spanOf(set(9, [0, 1, 2])), { col: 7, len: 3 });
  assert.deepEqual(spanOf(set(12, [0, 1, 2, 3])), { col: 9, len: 4 });
  assert.deepEqual(spanOf(set(13, [0, 1, 2])), { col: 11, len: 3 });
  assert.deepEqual(spanOf(run(0, 11, 13)), { col: 11, len: 3 });
});

test('every meld gets its own row: left half first, then the right half; nothing leaves the 13 columns', () => {
  const melds: OnTable[] = [];
  for (let i = 0; i < 30; i++) melds.push({ id: i + 1, owner: (i % 4) as 0, meld: i % 2 ? run(i % 4, 9, 13) : set(13, [0, 1, 2]) });
  const spots = placeMelds(melds);
  assert.equal(spots.length, 30);
  assert.deepEqual(spots.slice(0, 3).map((s) => [s.lane, s.row]), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual([spots[12]?.lane, spots[12]?.row, spots[13]?.lane, spots[13]?.row], [0, 12, 1, 0]);
  for (const s of spots) assert.ok(s.col >= 1 && s.col + s.len - 1 <= GRID_COLS, `meld ${s.id} inside the grid`);
  const again = placeMelds(melds.slice().reverse());
  assert.deepEqual(again, spots, 'order of the list does not matter: same picture on every phone');
  const used = new Set<string>();
  for (const s of spots.slice(0, 26)) { const k = `${s.lane}:${s.row}`; assert.ok(!used.has(k)); used.add(k); }
});

test('a meld keeps its row when it grows', () => {
  const a: OnTable = { id: 1, owner: 0, meld: run(0, 3, 5) };
  const b: OnTable = { id: 2, owner: 1, meld: set(9, [0, 1, 2]) };
  const before = placeMelds([a, b]);
  const grown = placeMelds([{ ...a, meld: run(0, 3, 6) }, b]);
  assert.equal(before[0]?.row, grown[0]?.row);
  assert.equal(grown[0]?.len, 4);
  assert.equal(before[1]?.row, grown[1]?.row);
});

test('pairs fill three lanes of 13 rows, one pair per row, lane by lane', () => {
  const pairs: OnTable[] = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, owner: 0, meld: { kind: 'pair', tiles: [] } }));
  const spots = placePairs(pairs);
  assert.deepEqual([spots[0]?.lane, spots[0]?.row, spots[12]?.lane, spots[12]?.row, spots[13]?.lane, spots[13]?.row], [0, 0, 0, 12, 1, 0]);
  assert.equal(placePairs([{ id: 9, owner: 0, meld: run(0, 1, 3) }]).length, 0, 'sets and runs are not pairs');
  assert.equal(placeMelds(pairs).length, 0, 'pairs are not on the felt');
});

test('the cloth has the owner\'s order on every phone: two halves of 13 columns and 13 rows, the pairs in three lanes at the far right, cells large enough to read', () => {
  for (const [w, h, i] of [[667, 375, { left: 0, right: 0, top: 0, bottom: 0 }], [844, 390, { left: 47, right: 47, top: 0, bottom: 21 }], [932, 430, { left: 59, right: 59, top: 0, bottom: 21 }], [640, 360, { left: 0, right: 0, top: 24, bottom: 0 }], [1133, 744, { left: 0, right: 0, top: 24, bottom: 20 }]] as const) {
    const L = tableLayout(w, h, i);
    const g = L.grid as NonNullable<typeof L.grid>;
    // the fields touch, a brass line parts them (the owner's pictures of 2026-12-31)
    assert.ok(g.laneX[0] + g.cellW * GRID_COLS <= g.laneX[1], `${w}x${h}: the second half begins after the 13th column of the first`);
    assert.ok(g.laneX[1] + g.cellW * GRID_COLS < g.pairX[0], `${w}x${h}: the pairs lie right of both halves`);
    assert.ok(g.pairX[0] + g.cellW * 2 <= g.pairX[1] && g.pairX[1] + g.cellW * 2 <= g.pairX[2], `${w}x${h}: three lanes`);
    assert.ok(g.y + g.cellH * GRID_ROWS <= L.rack.y, `${w}x${h}: thirteen rows above the rack`);
    assert.ok(g.cellW >= 11 && g.cellH >= 13, `${w}x${h}: a cell is large enough to read (${g.cellW}x${g.cellH})`);
    const mine = tableLayout(w, h, i, { turn: true }).grid as NonNullable<typeof L.grid>;
    assert.ok(mine.cellW >= 13 && mine.cellH >= 15, `${w}x${h}: larger while I play (${mine.cellW}x${mine.cellH})`);
    assert.deepEqual(boardFields(g).map((f) => f.cols), [13, 13, 2, 2, 2]);
  }
  assert.equal(tableLayout(844, 390, { left: 0, right: 0, top: 0, bottom: 0 }, { mode: 'classic' }).grid, null);
});

test('the board: a tile lies in the column of its number and in the row of its group, a group carries its owner, every tile keeps its own look, the aim is the empty cell beside the group', () => {
  const L = tableLayout(844, 390, { left: 0, right: 0, top: 0, bottom: 0 });
  const g = L.grid as NonNullable<typeof L.grid>;
  const wild = readMeld([T(1, 5), T(3, 9), T(1, 7)], okey) as NonNullable<ReturnType<typeof readMeld>>;
  const pair = readPair([T(2, 4), T(2, 4, 1)], okey) as NonNullable<ReturnType<typeof readPair>>;
  const melds: OnTable[] = [{ id: 1, owner: 2, meld: run(0, 4, 6) }, { id: 2, owner: 0, meld: wild }, { id: 3, owner: 3, meld: pair }];
  const next = extendMeld(run(0, 4, 6), T(0, 7), okey) as NonNullable<ReturnType<typeof extendMeld>>;
  const b = boardOf(melds, g, [{ id: 1, next }]);
  const at = (id: number) => b.tiles.find((t) => t.id === id) as (typeof b.tiles)[number];
  assert.deepEqual(at(T(0, 5)).rect, { x: g.laneX[0] + 4 * g.cellW, y: g.y, w: g.cellW, h: g.cellH }, 'red 5: fifth column, first row');
  assert.deepEqual([at(T(1, 7)).rect.x, at(T(1, 7)).rect.y], [g.laneX[0] + 6 * g.cellW, g.y + g.cellH], 'the second group has the second row');
  assert.deepEqual([at(T(3, 9)).face, at(T(3, 9)).okey], [{ color: 3, value: 9 }, true], 'the okey lies in the place of the 6 and is still a golden 9');
  assert.equal(at(T(0, 4)).okey, false);
  const fake = boardOf([{ id: 1, owner: 0, meld: readMeld([T(3, 8), FALSE_OKEY_A, T(3, 10)], okey) as NonNullable<ReturnType<typeof readMeld>> }], g).tiles.find((t) => t.id === FALSE_OKEY_A);
  assert.deepEqual([fake?.face, fake?.okey], [null, false], 'only a false okey is a star');
  const swap = addPlans({ ...viewFor(newGame(makeConfig('e101'), seededRng(1), 0), 0), okey, melds }, T(1, 6));
  assert.deepEqual(boardOf(melds, g, swap).aims, [{ id: 2, rect: at(T(3, 9)).rect }], 'the real tile aims at the place of the okey');
  assert.deepEqual(at(T(0, 4)).face, { color: 0, value: 4 });
  assert.deepEqual([at(T(2, 4)).rect.x, at(T(2, 4, 1)).rect.x], [g.pairX[0], g.pairX[0] + g.cellW]);
  assert.deepEqual(b.melds.map((m) => [m.id, m.owner, m.rect.w]), [[1, 2, g.cellW * 3], [2, 0, g.cellW * 3], [3, 3, g.cellW * 2]]);
  assert.deepEqual(b.aims, [{ id: 1, rect: { x: g.laneX[0] + 6 * g.cellW, y: g.y, w: g.cellW, h: g.cellH } }]);
});

test('işlek: only on assisted 101 tables, on my turn, opened or not; never the okey or the last tile', () => {
  const g = newGame(makeConfig('e101', { assisted: true }), seededRng(3), 0);
  const hs = g.hand;
  hs.okey = okey;
  hs.turn = 0; hs.phase = 'act'; hs.status = 'playing';
  hs.hands[0] = [T(0, 10), T(3, 9), T(1, 4), T(0, 5)];
  hs.opened[0] = true;
  hs.melds = [{ id: 1, owner: 1, meld: run(0, 11, 13) }];
  const v = viewFor(g, 0);
  assert.deepEqual([...islekTiles(v)], [T(0, 10)], 'only the 10 fits; the okey is never marked');
  assert.deepEqual(addTargets(v, T(0, 10)), [1]);
  assert.deepEqual(addTargets(v, T(1, 4)), []);
  hs.opened[0] = false;
  assert.equal(islekTiles(viewFor(g, 0)).size, 1, 'also before opening: throwing it costs 101');
  hs.opened[0] = true; hs.phase = 'draw';
  assert.equal(islekTiles(viewFor(g, 0)).size, 0, 'only while I may play');
  hs.phase = 'act';
  const plain = newGame(makeConfig('e101', { assisted: false }), seededRng(3), 0);
  Object.assign(plain.hand, { okey, turn: 0, phase: 'act', hands: [[T(0, 10), T(1, 4)], ...plain.hand.hands.slice(1)], opened: [true, false, false, false], melds: [{ id: 1, owner: 1, meld: run(0, 11, 13) }] });
  assert.equal(islekTiles(viewFor(plain, 0)).size, 0, 'no marker on an unassisted table');
});

test('the empty cell where a tile would go: left of a run, right of a short set, left of a high set; one tile may fit several places', () => {
  const grow = (m: ReturnType<typeof run>, id: number) => extendMeld(m, id, okey) as NonNullable<ReturnType<typeof extendMeld>>;
  const r = run(0, 7, 9);
  assert.equal(growthCol(r, grow(r, T(0, 6))), 6, 'red 6 goes left of the red 7-8-9');
  assert.equal(growthCol(r, grow(r, T(0, 10))), 10, 'red 10 goes right');
  const lowSet = set(5, [0, 1, 2]);
  assert.equal(growthCol(lowSet, grow(lowSet, T(3, 5))), 8, 'a set of 5s grows to the right of 5..7');
  const highSet = set(12, [0, 1, 2]);
  assert.equal(growthCol(highSet, grow(highSet, T(3, 12))), 9, 'a set of 12s grows to the left of 10..12');
  // a red 6 fits the red 7-8-9 (left) and a set of 6s
  const g = newGame(makeConfig('e101', { assisted: true }), seededRng(3), 0);
  const hs = g.hand;
  hs.okey = okey; hs.turn = 0; hs.phase = 'act'; hs.status = 'playing';
  hs.hands[0] = [T(0, 6), T(1, 1), T(2, 3)];
  hs.opened[0] = true;
  hs.melds = [{ id: 1, owner: 1, meld: run(0, 7, 9) }, { id: 2, owner: 2, meld: set(6, [1, 2, 3]) }];
  const v = viewFor(g, 0);
  assert.deepEqual(addPlans(v, T(0, 6)).map((p) => p.id), [1, 2], 'two places for one tile');
  assert.deepEqual(addTargets(v, T(1, 1)), []);
});

test('a black 9 that fits two places: both glow without a tap, and the finger decides which one it goes to', () => {
  const L = tableLayout(844, 390, { top: 0, left: 47, right: 47, bottom: 21 }, { mode: 'e101', turn: true });
  const g = L.grid as NonNullable<typeof L.grid>;
  const ok: Okey = { color: 3, value: 4, runWrap: false };
  const m = (ids: number[]) => readMeld(ids, ok) as NonNullable<ReturnType<typeof readMeld>>;
  const melds: OnTable[] = [{ id: 1, owner: 1, meld: m([T(2, 6), T(2, 7), T(2, 8)]) }, { id: 2, owner: 2, meld: m([T(0, 9), T(1, 9), T(3, 9)]) }, { id: 3, owner: 3, meld: m([T(0, 1), T(0, 2), T(0, 3)]) }];
  const base = viewFor(newGame(makeConfig('e101', { assisted: true }), seededRng(1), 0), 0);
  const view = { ...base, okey: ok, melds, hand: [T(2, 9), T(1, 12), T(3, 4)] };
  const all = allPlans(view);
  assert.deepEqual(all.map((a) => [a.tile, a.id]), [[T(2, 9), 1], [T(2, 9), 2]], 'only the 9, not the okey that fits everywhere');
  const board = boardOf(melds, g, addPlans(view, T(2, 9)));
  assert.equal(boardOf(melds, g, all).aims.length, 2);
  for (const a of board.aims) {
    const mid = { x: a.rect.x + a.rect.w / 2, y: a.rect.y + a.rect.h / 2 };
    const hit = dropTarget(board, mid);
    assert.deepEqual([hit?.id, hit?.rect, hit?.fits], [a.id, a.rect, true]);
    assert.equal(dropTarget(board, { x: mid.x + 6, y: mid.y - 6 })?.fits, true, 'a finger need not be exact');
  }
  // the whole neighbourhood of a group counts, the nearest place wins
  const run = board.aims.find((a) => a.id === 1)?.rect as { x: number; y: number; w: number; h: number };
  assert.deepEqual([dropTarget(board, { x: run.x - g.cellW * 2, y: run.y - 30 })?.id, dropTarget(board, { x: run.x - g.cellW * 2, y: run.y - 40 })], [1, null], 'about a tile and a half round it');
  const red = board.melds.find((x) => x.id === 3)?.rect as { x: number; y: number };
  const far = dropTarget(boardOf(melds, g, []), { x: red.x + 2, y: red.y + 2 });
  assert.deepEqual([far?.id, far?.fits], [3, false], 'a group that does not take it');
  assert.equal(dropTarget(board, { x: g.laneX[1] + g.cellW * 6, y: g.y + g.cellH * 12 }), null, 'an empty place of the cloth: the tile goes home');
});
