import type { Meld } from './melds.ts';
import { maxPosition, meldPoints, readMeld } from './melds.ts';
import type { Face, Okey, TileId } from './tiles.ts';
import { COLOR_IDS, faceOf, isWild } from './tiles.ts';

/**
 * Hand solver. The idea (all candidate sets/runs, then a backtracking search over non-overlapping candidates) follows okey-solver-ts
 * (Apache-2.0, see NOTICE.okey.md); this version is a new implementation: tiles are bit positions of the hand, candidates are
 * de-duplicated by tile mask, wildcards are the REAL okeys only, and the search is memoised on the set of tiles still free, so it
 * stays fast for 15 tiles. It only ever looks at the hand it is given.
 */
export interface Candidate { mask: number; points: number; meld: Meld; ids: TileId[] }

const RUN_CAP = 5; // a longer run can always be split into runs of 3..5, so candidates stop at 5 tiles

function combos<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  const rec = (start: number, cur: T[]) => {
    if (cur.length === size) { out.push(cur.slice()); return; }
    for (let i = start; i < items.length; i++) { cur.push(items[i] as T); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}

export function candidates(hand: readonly TileId[], okey: Okey): Candidate[] {
  const wildIdx: number[] = [];
  const byFace = new Map<number, number[]>(); // colour*14+value -> hand indexes
  hand.forEach((id, i) => {
    if (isWild(id, okey)) { wildIdx.push(i); return; }
    const f = faceOf(id, okey) as Face;
    const k = f.color * 14 + f.value;
    const list = byFace.get(k);
    if (list) list.push(i); else byFace.set(k, [i]);
  });
  const best = new Map<number, Candidate>();
  const push = (idx: number[]) => {
    const ids = idx.map((i) => hand[i] as TileId);
    const meld = readMeld(ids, okey);
    if (!meld) return;
    let mask = 0;
    for (const i of idx) mask |= 1 << i;
    const points = meldPoints(meld);
    const old = best.get(mask);
    if (!old || old.points < points) best.set(mask, { mask, points, meld, ids });
  };
  const product = (lists: number[][]): number[][] => lists.reduce<number[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);

  // sets: value v, a subset of the colours present, completed with 0..2 wildcards to 3 or 4 tiles
  for (let v = 1; v <= 13; v++) {
    const present = COLOR_IDS.filter((c) => byFace.has(c * 14 + v));
    for (let k = 1; k <= Math.min(4, present.length); k++) {
      for (const cs of combos(present, k)) {
        for (let w = Math.max(0, 3 - k); w <= Math.min(wildIdx.length, 4 - k); w++) {
          for (const pick of product(cs.map((c) => byFace.get(c * 14 + v) as number[]))) {
            for (const ws of combos(wildIdx, w)) push([...pick, ...ws]);
          }
        }
      }
    }
  }
  const top = maxPosition(okey);
  // runs: colour c, positions s..s+len-1 (14 = the 1 after the 13); each position is a tile of that face or a wildcard
  for (const c of COLOR_IDS) {
    for (let len = 3; len <= RUN_CAP; len++) {
      for (let s = 1; s + len - 1 <= top; s++) {
        const slots: number[][] = [];
        let gaps = 0;
        let live = 0;
        for (let p = s; p < s + len; p++) {
          const list = byFace.get(c * 14 + (p === 14 ? 1 : p));
          if (list) { slots.push(list); live++; } else { slots.push([]); gaps++; }
        }
        if (gaps > wildIdx.length || live === 0) continue;
        const lists = slots.map((l) => (l.length ? l : [-1]));
        for (const pick of product(lists)) {
          const real = pick.filter((x) => x >= 0);
          for (const ws of combos(wildIdx, gaps)) push([...real, ...ws]);
        }
      }
    }
  }
  return [...best.values()];
}

export interface Packing { melds: Candidate[]; points: number; covered: number; leftover: number[] }

/** Best set of non-overlapping candidates. `by` picks what is maximised first: points, or tiles covered. */
export function bestPacking(n: number, cands: readonly Candidate[], by: 'points' | 'covered' = 'points'): Packing {
  const lowest = new Map<number, Candidate[]>();
  for (const c of cands) {
    const i = 31 - Math.clz32(c.mask & -c.mask);
    const l = lowest.get(i);
    if (l) l.push(c); else lowest.set(i, [c]);
  }
  const memo = new Map<number, { score: number; pick: Candidate[] }>();
  const weight = (c: Candidate) => (by === 'points' ? c.points * 100 + ones(c.mask) : ones(c.mask) * 1000 + c.points);
  const solve = (free: number): { score: number; pick: Candidate[] } => {
    if (free === 0) return { score: 0, pick: [] };
    const hit = memo.get(free);
    if (hit) return hit;
    const i = 31 - Math.clz32(free & -free);
    let top = solve(free & ~(1 << i)); // leave tile i out
    for (const c of lowest.get(i) ?? []) {
      if ((c.mask & free) !== c.mask) continue;
      const rest = solve(free & ~c.mask);
      const score = rest.score + weight(c);
      if (score > top.score) top = { score, pick: [c, ...rest.pick] };
    }
    memo.set(free, top);
    return top;
  };
  const all = n >= 31 ? -1 : (1 << n) - 1;
  const res = solve(all);
  let used = 0;
  for (const c of res.pick) used |= c.mask;
  const leftover: number[] = [];
  for (let i = 0; i < n; i++) if (!(used & (1 << i))) leftover.push(i);
  return { melds: res.pick, points: res.pick.reduce((s, c) => s + c.points, 0), covered: n - leftover.length, leftover };
}

function ones(m: number): number { let c = 0; while (m) { m &= m - 1; c++; } return c; }

/** True when every tile of the hand belongs to a valid set or run. */
export function canPartitionAll(hand: readonly TileId[], okey: Okey): boolean {
  if (hand.length === 0) return true;
  if (hand.length < 3) return false;
  return bestPacking(hand.length, candidates(hand, okey), 'covered').leftover.length === 0;
}

export interface PairResult { pairs: [TileId, TileId][]; singles: TileId[] }

/** Most pairs the hand makes: two identical tiles, a wildcard with any single tile, or two wildcards. */
export function bestPairs(hand: readonly TileId[], okey: Okey): PairResult {
  const groups = new Map<number, TileId[]>();
  const wilds: TileId[] = [];
  for (const id of hand) {
    if (isWild(id, okey)) { wilds.push(id); continue; }
    const f = faceOf(id, okey) as Face;
    const k = f.color * 14 + f.value;
    const l = groups.get(k);
    if (l) l.push(id); else groups.set(k, [id]);
  }
  const pairs: [TileId, TileId][] = [];
  const singles: TileId[] = [];
  for (const [, l] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
    let i = 0;
    for (; i + 1 < l.length; i += 2) pairs.push([l[i] as TileId, l[i + 1] as TileId]);
    if (i < l.length) singles.push(l[i] as TileId);
  }
  while (wilds.length && singles.length) pairs.push([singles.shift() as TileId, wilds.shift() as TileId]);
  while (wilds.length >= 2) pairs.push([wilds.shift() as TileId, wilds.shift() as TileId]);
  return { pairs, singles: [...singles, ...wilds] };
}

/** A finishing move for the classic game: which tile to throw so that the other 14 are all in sets/runs, or form 7 pairs. */
export interface Finish { discard: TileId; groups: TileId[][]; byPairs: boolean }

export function findFinish(hand15: readonly TileId[], okey: Okey): Finish[] {
  const out: Finish[] = [];
  const seen = new Set<string>();
  hand15.forEach((d, i) => {
    const rest = hand15.filter((_, j) => j !== i);
    const key = `${d}`;
    if (seen.has(key)) return;
    seen.add(key);
    const cands = candidates(rest, okey);
    const pack = bestPacking(rest.length, cands, 'covered');
    if (pack.leftover.length === 0) {
      out.push({ discard: d, groups: pack.melds.map((c) => c.ids), byPairs: false });
      return;
    }
    const pr = bestPairs(rest, okey);
    if (rest.length === 14 && pr.pairs.length === 7) out.push({ discard: d, groups: pr.pairs.map((p) => [p[0], p[1]]), byPairs: true });
  });
  return out;
}
