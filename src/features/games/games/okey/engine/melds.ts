import type { Color, Face, Okey, TileId } from './tiles.ts';
import { COLOR_IDS, faceOf, isWild } from './tiles.ts';

/** One tile placed in a meld, with the face it stands for (a wildcard stands for the face it replaces). */
export interface Slot { id: TileId; color: Color; value: number; wild: boolean }
export interface SetMeld { kind: 'set'; value: number; tiles: Slot[] }
/** `start..start+len-1` are positions 1..14; position 14 is a 1 after the 13 (12-13-1). Slots are in position order. */
export interface RunMeld { kind: 'run'; color: Color; start: number; tiles: Slot[] }
export type Meld = SetMeld | RunMeld;
export interface PairMeld { kind: 'pair'; tiles: Slot[] }
export type TableMeld = Meld | PairMeld;

export const MAX_RUN = 13;
const posValue = (p: number): number => (p === 14 ? 1 : p);
/** Highest run position: 14 (a 1 after the 13) when 12-13-1 is allowed, else 13. */
export const maxPosition = (okey: Okey): number => (okey.runWrap === false ? 13 : 14);

export function meldPoints(m: TableMeld): number {
  let s = 0;
  for (const t of m.tiles) s += t.value;
  return s;
}

function slotOf(id: TileId, face: Face, okey: Okey): Slot {
  return { id, color: face.color, value: face.value, wild: isWild(id, okey) };
}

/** Every way the tiles can be read as one set (per): same value, different colours, 3 or 4 tiles. At most one reading is returned. */
export function readSet(ids: readonly TileId[], okey: Okey): SetMeld | null {
  if (ids.length < 3 || ids.length > 4) return null;
  const fixed: { id: TileId; f: Face }[] = [];
  const wilds: TileId[] = [];
  for (const id of ids) {
    const f = faceOf(id, okey);
    if (f) fixed.push({ id, f }); else wilds.push(id);
  }
  if (fixed.length === 0) return null;
  const value = (fixed[0] as { f: Face }).f.value;
  const used = new Set<Color>();
  for (const x of fixed) {
    if (x.f.value !== value || used.has(x.f.color)) return null;
    used.add(x.f.color);
  }
  const free = COLOR_IDS.filter((c) => !used.has(c));
  if (wilds.length > free.length) return null;
  const tiles: Slot[] = fixed.map((x) => slotOf(x.id, x.f, okey));
  wilds.forEach((id, i) => tiles.push(slotOf(id, { color: free[i] as Color, value }, okey)));
  tiles.sort((a, b) => a.color - b.color);
  return { kind: 'set', value, tiles };
}

/** Every way the tiles can be read as one run (seri): same colour, consecutive values, 3+ tiles, 12-13-1 allowed unless `okey.runWrap === false` (101), never 13-1-2. */
export function readRuns(ids: readonly TileId[], okey: Okey): RunMeld[] {
  const n = ids.length;
  if (n < 3 || n > MAX_RUN) return [];
  const fixed: { id: TileId; f: Face }[] = [];
  const wilds: TileId[] = [];
  for (const id of ids) {
    const f = faceOf(id, okey);
    if (f) fixed.push({ id, f }); else wilds.push(id);
  }
  if (fixed.length === 0) return [];
  const color = (fixed[0] as { f: Face }).f.color;
  if (fixed.some((x) => x.f.color !== color)) return [];
  const out: RunMeld[] = [];
  const ones = fixed.filter((x) => x.f.value === 1);
  const others = fixed.filter((x) => x.f.value !== 1);
  const top = maxPosition(okey);
  // each 1 can sit at position 1 or (when 12-13-1 is allowed) at position 14
  for (let mask = 0; mask < (top === 14 ? 1 << ones.length : 1); mask++) {
    const at = new Map<number, TileId>();
    let clash = false;
    for (const x of others) { if (at.has(x.f.value)) clash = true; at.set(x.f.value, x.id); }
    ones.forEach((x, i) => {
      const p = mask & (1 << i) ? 14 : 1;
      if (at.has(p)) clash = true;
      at.set(p, x.id);
    });
    if (clash) continue;
    const ps = [...at.keys()];
    const lo = Math.min(...ps);
    const hi = Math.max(...ps);
    for (let s = Math.max(1, hi - n + 1); s <= Math.min(lo, top + 1 - n); s++) {
      const need = n - at.size;
      if (need !== wilds.length) continue;
      const slots: Slot[] = [];
      let w = 0;
      for (let p = s; p < s + n; p++) {
        const id = at.get(p);
        if (id !== undefined) slots.push(slotOf(id, { color, value: posValue(p) }, okey));
        else slots.push(slotOf(wilds[w++] as TileId, { color, value: posValue(p) }, okey));
      }
      out.push({ kind: 'run', color, start: s, tiles: slots });
    }
  }
  return out;
}

/** The best reading of a group (highest points), or null when it is no valid set or run. */
export function readMeld(ids: readonly TileId[], okey: Okey): Meld | null {
  let best: Meld | null = null;
  const consider = (m: Meld | null) => { if (m && (!best || meldPoints(m) > meldPoints(best))) best = m; };
  consider(readSet(ids, okey));
  for (const r of readRuns(ids, okey)) consider(r);
  return best;
}

/** Two identical tiles, or a wildcard with anything (101 "çift"). */
export function readPair(ids: readonly TileId[], okey: Okey): PairMeld | null {
  if (ids.length !== 2) return null;
  const a = ids[0] as TileId; const b = ids[1] as TileId;
  const fa = faceOf(a, okey); const fb = faceOf(b, okey);
  if (!fa && !fb) return { kind: 'pair', tiles: [slotOf(a, { color: 0, value: 1 }, okey), slotOf(b, { color: 0, value: 1 }, okey)] };
  const f = (fa ?? fb) as Face;
  if (fa && fb && (fa.color !== fb.color || fa.value !== fb.value)) return null;
  return { kind: 'pair', tiles: [slotOf(a, f, okey), slotOf(b, f, okey)] };
}

/** The face a tile must show to be added at the low or high end of a run, or null when the run cannot grow there. */
export function runEnds(m: RunMeld, top = 14): { low: Face | null; high: Face | null } {
  const len = m.tiles.length;
  const low = m.start > 1 ? { color: m.color, value: posValue(m.start - 1) } : null;
  const endPos = m.start + len - 1;
  const high = endPos < top && len < MAX_RUN ? { color: m.color, value: posValue(endPos + 1) } : null;
  return { low, high };
}

/**
 * Adds one tile to a table meld ("işleme"). A wildcard may be added where it is needed. Returns the grown meld or null. `full`: ends of a run that
 * take no more this turn. An okey in a set of three has no colour of its own yet: it makes room for either missing colour.
 */
export function extendMeld(m: TableMeld, id: TileId, okey: Okey, full: { low?: boolean; high?: boolean } = {}): Meld | null {
  if (m.kind === 'pair') return null;
  const wild = isWild(id, okey);
  const f = faceOf(id, okey);
  if (m.kind === 'set') {
    if (m.tiles.length >= 4) return null;
    if (!wild && f?.value !== m.value) return null;
    return readSet([...m.tiles.map((t) => t.id), id], okey);
  }
  const { low, high } = runEnds(m, maxPosition(okey));
  const fits = (want: Face | null): boolean => !!want && (wild || (!!f && f.color === want.color && f.value === want.value));
  if (!full.high && fits(high)) return { kind: 'run', color: m.color, start: m.start, tiles: [...m.tiles, slotOf(id, high as Face, okey)] };
  if (!full.low && fits(low)) return { kind: 'run', color: m.color, start: m.start - 1, tiles: [slotOf(id, low as Face, okey), ...m.tiles] };
  return null;
}

/**
 * Lays the real tile in the place of an okey and gives the okey back: in a run the tile it stands for; in a set only once all four colours are there
 * with one okey (before that the tile is simply added); in a pair the twin. Null when the tile does not replace an okey here.
 */
export function swapOkey(m: TableMeld, id: TileId, okey: Okey): { next: TableMeld; okey: TileId } | null {
  const f = faceOf(id, okey);
  if (!f) return null;
  const wilds = m.tiles.filter((t) => t.wild);
  if (m.kind !== 'run' && wilds.length !== 1) return null;
  if (m.kind === 'set' && m.tiles.length < 4) return null;
  const at = m.tiles.findIndex((t) => t.wild && t.color === f.color && t.value === f.value);
  if (at < 0) return null;
  const out = (m.tiles[at] as Slot).id;
  return { next: { ...m, tiles: m.tiles.map((t, i) => (i === at ? slotOf(id, f, okey) : t)) } as TableMeld, okey: out };
}
