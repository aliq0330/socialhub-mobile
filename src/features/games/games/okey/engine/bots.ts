import { growMeld, isIslek } from './e101.ts';
import { extendMeld, readPair, swapOkey } from './melds.ts';
import { bestPacking, bestPairs, candidates, findFinish } from './solver.ts';
import type { Face, Okey, Rng, TileId } from './tiles.ts';
import { COLOR_IDS, faceOf, isWild, printedFace } from './tiles.ts';
import type { Action, Seat } from './types.ts';
import { nextSeat } from './types.ts';
import type { PlayerView } from './view.ts';
import { groundTile } from './view.ts';

/**
 * Computer players. A bot gets exactly what a person gets, a `PlayerView`: its own tiles plus the public table (discards, who took
 * what, melds, counts). It cannot see anybody else's tiles, because they are not in the object. `botAction` returns ONE move; the
 * server asks again until the turn passes and validates every move with `applyAction`, like a person's.
 *
 *  easy   - basic: keeps finished groups, throws the least useful tile with a lot of noise, misses wins now and then.
 *  medium - counts partial groups (two tiles waiting for a third), takes a ground tile only when it helps, always finishes.
 *  hard   - as medium, plus counts the copies still unseen, remembers what the next seat took from the ground and does not feed it,
 *           does not throw tiles that fit melds on the table, and opens as soon as it can in 101.
 */
export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

interface Eval { covered: number; score: number }

function faces(hand: readonly TileId[], okey: Okey): Face[] {
  const out: Face[] = [];
  for (const id of hand) { const f = faceOf(id, okey); if (f) out.push(f); }
  return out;
}

/** How many copies of each face are still out of sight (not in my hand, not thrown, not on the table, not the indicator). */
function unseenCounts(v: PlayerView): Map<number, number> {
  const seen = new Map<number, number>();
  const note = (id: TileId) => { const f = printedFace(id); if (!f) return; const k = f.color * 14 + f.value; seen.set(k, (seen.get(k) ?? 0) + 1); };
  v.hand.forEach(note);
  v.discards.forEach((d) => d.forEach(note));
  v.melds.forEach((m) => m.meld.tiles.forEach((t) => note(t.id)));
  note(v.indicator);
  const out = new Map<number, number>();
  for (const c of COLOR_IDS) for (let n = 1; n <= 13; n++) out.set(c * 14 + n, Math.max(0, 2 - (seen.get(c * 14 + n) ?? 0)));
  return out;
}

function evaluate(hand: readonly TileId[], okey: Okey, level: BotLevel, unseen: Map<number, number> | null, mode: 'classic' | 'e101'): Eval {
  const pack = bestPacking(hand.length, candidates(hand, okey), 'covered');
  const left = pack.leftover.map((i) => hand[i] as TileId);
  let score = pack.covered * 10 + (mode === 'e101' ? pack.points / 20 : 0);
  if (level === 'easy') return { covered: pack.covered, score };
  // partial groups among the loose tiles: two tiles that need one more
  const fs = left.map((id) => ({ id, f: faceOf(id, okey) }));
  const used = new Set<number>();
  const outsFor = (want: Face[]): number => (unseen ? want.reduce((s, w) => s + (unseen.get(w.color * 14 + w.value) ?? 0), 0) : 4);
  for (let i = 0; i < fs.length; i++) {
    const a = fs[i] as { id: TileId; f: Face | null };
    if (!a.f) { score += 7; used.add(i); continue; } // a loose wildcard is worth keeping
    if (used.has(i)) continue;
    let bestJ = -1; let bestV = 0;
    for (let j = i + 1; j < fs.length; j++) {
      const b = fs[j] as { id: TileId; f: Face | null };
      if (!b.f || used.has(j)) continue;
      let v = 0;
      if (a.f.value === b.f.value && a.f.color !== b.f.color) {
        const miss = COLOR_IDS.filter((c) => c !== a.f!.color && c !== b.f!.color).map((c) => ({ color: c, value: a.f!.value }));
        v = 3 + Math.min(outsFor(miss), 4) * 0.5;
      } else if (a.f.color === b.f.color && Math.abs(a.f.value - b.f.value) <= 2 && a.f.value !== b.f.value) {
        const lo = Math.min(a.f.value, b.f.value); const hi = Math.max(a.f.value, b.f.value);
        const miss: Face[] = hi - lo === 1 ? [] : [{ color: a.f.color, value: lo + 1 }];
        if (hi - lo === 1) { if (lo > 1) miss.push({ color: a.f.color, value: lo - 1 }); if (hi < 13) miss.push({ color: a.f.color, value: hi + 1 }); if (lo === 12) miss.push({ color: a.f.color, value: 1 }); }
        v = 3 + Math.min(outsFor(miss), 4) * 0.5 - (hi - lo === 1 && (lo === 1 || hi === 13) ? 1 : 0);
      } else if (a.f.value === b.f.value && a.f.color === b.f.color) {
        v = 2.5; // identical pair: useful for pairs and for a set
      }
      if (v > bestV) { bestV = v; bestJ = j; }
    }
    if (bestJ >= 0) { score += bestV; used.add(i); used.add(bestJ); }
  }
  // a hand close to seven pairs
  const pr = bestPairs(hand, okey);
  if (pr.pairs.length >= 4) score += (pr.pairs.length - 3) * 2;
  if (mode === 'e101') for (const id of left) { const f = faceOf(id, okey); if (f) score -= f.value / 30; }
  return { covered: pack.covered, score };
}

/** Index of the tile to throw: the one whose removal leaves the best hand. `danger` lowers a tile that would help the next seat. */
function chooseDiscard(v: PlayerView, hand: readonly TileId[], level: BotLevel, rng: Rng, forbid: TileId | null): TileId {
  const unseen = level === 'hard' ? unseenCounts(v) : null;
  const scored: { id: TileId; s: number }[] = [];
  const seenFace = new Set<string>();
  for (let i = 0; i < hand.length; i++) {
    const id = hand[i] as TileId;
    if (id === forbid) continue;
    const key = `${faceOf(id, v.okey)?.color}-${faceOf(id, v.okey)?.value}-${isWild(id, v.okey)}`;
    if (seenFace.has(key)) { const prev = scored.find((x) => `${faceOf(x.id, v.okey)?.color}-${faceOf(x.id, v.okey)?.value}-${isWild(x.id, v.okey)}` === key); if (prev) { scored.push({ id, s: prev.s }); continue; } }
    seenFace.add(key);
    const rest = hand.filter((_, j) => j !== i);
    let s = evaluate(rest, v.okey, level, unseen, v.config.mode).score;
    if (isWild(id, v.okey)) s -= 6; // do not throw the okey lightly
    // 101: throwing the okey or a tile that fits the table costs 101, except as the last tile
    if (v.config.mode === 'e101' && hand.length > 1 && (isWild(id, v.okey) || isIslek(v.melds, id, v.okey, v.ends))) s -= 60;
    if (level === 'hard') s -= danger(v, id);
    if (level === 'easy') s += (rng() - 0.5) * 14;
    scored.push({ id, s });
  }
  scored.sort((a, b) => b.s - a.s);
  if (level === 'easy' && scored.length > 2 && rng() < 0.2) return (scored[1] as { id: TileId }).id;
  return (scored[0] as { id: TileId }).id;
}

/** How much throwing `id` helps whoever takes it next (they pick up the top of my discards). */
function danger(v: PlayerView, id: TileId): number {
  const f = faceOf(id, v.okey);
  if (!f) return 3;
  const next = nextSeat(v.seat);
  let d = 0;
  for (const t of v.taken[next] as TileId[]) {
    const g = faceOf(t, v.okey);
    if (!g) continue;
    if (g.color === f.color && Math.abs(g.value - f.value) <= 2) d += 1.5;
    if (g.value === f.value) d += 1;
  }
  if (v.config.mode === 'e101') {
    const fakeOkey = v.okey;
    for (const m of v.melds) if (v.opened[m.owner] && m.owner !== v.seat && extendMeld(m.meld, id, fakeOkey)) d += 2;
  }
  return d;
}

function wantsGround(v: PlayerView, level: BotLevel, rng: Rng): boolean {
  const top = groundTile(v);
  if (top === null) return false;
  const unseen = level === 'hard' ? unseenCounts(v) : null;
  const base = evaluate(v.hand, v.okey, level, unseen, v.config.mode);
  const withTop = [...v.hand, top];
  if (v.config.mode === 'classic' && findFinish(withTop, v.okey).length > 0) return true;
  if (v.config.mode === 'e101' && !v.opened[v.seat]) {
    // may only take it if it lets me open this turn: the very opening I would lay
    return openPlanFor({ ...v, hand: withTop, fromGround: top }) !== null;
  }
  if (v.config.mode === 'e101' && v.opened[v.seat]) {
    // an opened player must use the taken tile this turn: add it to a meld on the table, or pair it up (pair openers)
    if (v.openedByPairs[v.seat] && v.hand.length >= 2 && v.hand.some((h) => readPair([h, top], v.okey) !== null)) return true;
    if (!v.melds.some((m) => extendMeld(m.meld, top, v.okey))) return false;
  }
  if (level === 'easy') return rng() < 0.25 && evaluate(withTop, v.okey, level, null, v.config.mode).covered > base.covered;
  // best score after taking it and throwing the least useful tile
  let bestAfter = -Infinity;
  for (let i = 0; i < withTop.length; i++) {
    if (withTop[i] === top) continue;
    const s = evaluate(withTop.filter((_, j) => j !== i), v.okey, level, unseen, v.config.mode).score;
    if (s > bestAfter) bestAfter = s;
  }
  return bestAfter > base.score + (level === 'hard' ? 1.5 : 2.5);
}

function openPlanFor(v: PlayerView): Action | null {
  const hand = v.hand;
  const need = v.limit.points;
  const pack = bestPacking(hand.length, candidates(hand, v.okey), 'points');
  let melds = pack.melds.map((c) => ({ ids: c.ids.slice(), points: c.points }));
  const total = (m: typeof melds) => m.reduce((s, x) => s + x.points, 0);
  const tilesIn = (m: typeof melds) => m.reduce((s, x) => s + x.ids.length, 0);
  const takenOk = (m: typeof melds) => v.fromGround === null || m.some((x) => x.ids.includes(v.fromGround as TileId));
  if (total(melds) >= need && takenOk(melds)) {
    if (hand.length - tilesIn(melds) < 1) {
      // keep one tile to throw: shorten a run/set of 4+ by an end tile, or drop the smallest meld, while still reaching the limit
      let fixed = false;
      for (const m of melds.slice().sort((a, b) => b.ids.length - a.ids.length)) {
        if (m.ids.length >= 4) {
          for (let k = 0; k < m.ids.length && !fixed; k++) {
            const without = m.ids.filter((_, j) => j !== k);
            const trial = melds.map((x) => (x === m ? { ids: without, points: m.points } : x));
            // recompute the points of the shortened group with the real rules
            const pk = bestPacking(without.length, candidates(without, v.okey), 'points');
            if (pk.melds.length === 1 && pk.covered === without.length) {
              const t2 = trial.map((x) => (x.ids === without ? { ids: without, points: pk.points } : x));
              if (total(t2) >= need && takenOk(t2)) { melds = t2; fixed = true; }
            }
          }
        }
        if (fixed) break;
      }
      if (!fixed) return null;
    }
    return { t: 'open', groups: melds.map((m) => m.ids) };
  }
  const pr = bestPairs(hand, v.okey);
  if (pr.pairs.length >= v.limit.pairs) {
    let pairs = pr.pairs.map((p) => [p[0], p[1]]);
    if (v.fromGround !== null && !pairs.flat().includes(v.fromGround)) return null;
    if (hand.length - pairs.length * 2 < 1) pairs = pairs.slice(0, pairs.length - 1);
    if (pairs.length < v.limit.pairs) return null;
    return { t: 'openPairs', pairs };
  }
  return null;
}

/** One move for the bot whose turn it is. Throws if it is not `v.seat`'s turn. */
export function botAction(v: PlayerView, level: BotLevel, rng: Rng): Action {
  if (v.turn !== v.seat) throw new Error('not this bot\'s turn');
  if (v.phase === 'draw') {
    return { t: 'draw', from: wantsGround(v, level, rng) ? 'discard' : 'pile' };
  }
  const hand = v.hand;
  if (v.config.mode === 'classic') {
    const wins = findFinish(hand, v.okey);
    if (wins.length > 0 && (level !== 'easy' || rng() < 0.85)) {
      const best = wins.slice().sort((a, b) => Number(isWild(b.discard, v.okey)) - Number(isWild(a.discard, v.okey)) || Number(a.byPairs) - Number(b.byPairs))[0];
      return { t: 'finish', tile: (best as { discard: TileId }).discard };
    }
    return { t: 'discard', tile: chooseDiscard(v, hand, level, rng, null) };
  }
  // 101
  if (!v.opened[v.seat]) {
    const taken = v.fromGround !== null && hand.includes(v.fromGround);
    // a tile taken from the ground has to be used to open; when that does not work out it goes back
    if (level === 'easy' && !(taken && v.config.strict) && rng() < 0.15) return taken ? { t: 'takeBack' } : { t: 'discard', tile: chooseDiscard(v, hand, level, rng, v.fromGround) };
    const plan = openPlanFor(v);
    if (plan) return plan;
    return taken ? { t: 'takeBack' } : { t: 'discard', tile: chooseDiscard(v, hand, level, rng, v.fromGround) };
  }
  if (v.fromGround !== null && hand.includes(v.fromGround)) {
    // opened already and took from the ground: that tile has to go onto the table now
    const g = v.fromGround;
    if (v.openedByPairs[v.seat]) for (const h of hand) if (h !== g && hand.length >= 3 && readPair([h, g], v.okey)) return { t: 'openPairs', pairs: [[h, g]] };
    for (const m of v.melds) if (hand.length >= 2 && growMeld(m, g, v.okey, v.ends)) return { t: 'add', tile: g, meld: m.id };
    return { t: 'takeBack' };
  }
  // the real tile for an okey on the table: the okey comes to my hand
  if (level !== 'easy') for (const id of hand) for (const m of v.melds) if (!growMeld(m, id, v.okey, v.ends) && swapOkey(m.meld, id, v.okey)) return { t: 'add', tile: id, meld: m.id };
  const adding = (): Action | null => {
    for (const id of hand) for (const m of v.melds) if ((level === 'hard' || !isWild(id, v.okey)) && growMeld(m, id, v.okey, v.ends)) return { t: 'add', tile: id, meld: m.id };
    return null;
  };
  if (!v.openedByPairs[v.seat]) {
    if (hand.length >= 2 && (level !== 'easy' || rng() < 0.6)) {
      // process a tile onto the table
      const add = adding();
      if (add) return add;
      // lay down further complete groups
      if (hand.length >= 4) {
        const pk = bestPacking(hand.length, candidates(hand, v.okey), 'covered');
        const room = pk.melds.filter((c) => !c.ids.some((id) => isWild(id, v.okey)));
        const used = room.reduce((s, c) => s + c.ids.length, 0);
        if (room.length > 0 && hand.length - used >= 1) return { t: 'open', groups: room.map((c) => c.ids) };
      }
    }
  } else if (hand.length >= 2) {
    const pair = hand.length >= 3 ? bestPairs(hand, v.okey).pairs[0] : undefined;
    if (pair) return { t: 'openPairs', pairs: [pair] };
    const add = level !== 'easy' || rng() < 0.6 ? adding() : null;
    if (add) return add;
  }
  return { t: 'discard', tile: chooseDiscard(v, hand, level, rng, v.fromGround) };
}

/** A believable thinking time in milliseconds, so bots do not move instantly. */
export function thinkTime(level: BotLevel, rng: Rng): number {
  const base = level === 'easy' ? 1100 : level === 'medium' ? 1400 : 1700;
  return Math.round(base + rng() * 1300);
}

/** Display names for computer players (shown with a bot marker in the UI, never presented as people). */
export const BOT_NAMES: readonly string[] = ['Deniz', 'Kerem', 'Ece', 'Mert', 'Selin', 'Barış', 'Ayça', 'Onur', 'Defne', 'Kaan', 'Zeynep', 'Cem'];

export type BotSeatInfo = { seat: Seat; level: BotLevel };
