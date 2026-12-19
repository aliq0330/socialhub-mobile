/**
 * Okey tile model (pure TypeScript: relative `.ts` imports, no enums, no parameter properties, so `node --test`, the phone and the
 * game server all run the same file).
 *
 * A tile is a number 0..105: 0..103 are the 104 numbered tiles (4 colours x 13 values x 2 copies), 104 and 105 are the two false
 * okeys (sahte okey). The ROUND decides what a tile means: the indicator (gösterge) is turned up, the okey is the indicator's colour
 * with value + 1 (13 wraps to 1). The real okey tiles are wildcards; a false okey is an ordinary tile wearing the okey's face.
 * (This is the rule the okey-solver-ts library gets wrong: it makes false okeys wildcards, see NOTICE.okey.md.)
 */
export type Color = 0 | 1 | 2 | 3; // red, black, blue, yellow
export type TileId = number;
export type Rng = () => number;

export const COLOR_IDS: readonly Color[] = [0, 1, 2, 3];
export const COLOR_KEYS = ['red', 'black', 'blue', 'yellow'] as const;
export const TILE_COUNT = 106;
export const FALSE_OKEY_A = 104;
export const FALSE_OKEY_B = 105;

export interface Face { color: Color; value: number }
/**
 * The okey of a round. `runWrap === false` is a rule flag of the round (101: a run may not go 12-13-1); it travels with the okey
 * because every meld function already receives it. Missing or true = 12-13-1 is a valid run (classic).
 */
export interface Okey extends Face { runWrap?: boolean }

export function isFalseOkey(id: TileId): boolean { return id >= 104; }
export function tileColor(id: TileId): Color { return (Math.floor((id % 52) / 13)) as Color; }
export function tileValue(id: TileId): number { return (id % 13) + 1; }
/** The printed face of a numbered tile; false okeys have none. */
export function printedFace(id: TileId): Face | null { return isFalseOkey(id) ? null : { color: tileColor(id), value: tileValue(id) }; }
export function makeTile(color: Color, value: number, copy: 0 | 1 = 0): TileId { return copy * 52 + color * 13 + (value - 1); }

/** The okey that goes with an indicator tile. */
export function okeyFor(indicator: TileId): Okey {
  const f = printedFace(indicator);
  if (!f) throw new Error('a false okey cannot be the indicator');
  return { color: f.color, value: f.value === 13 ? 1 : f.value + 1 };
}

/** A real okey tile: a numbered tile that shows the okey's face. It is the wildcard. */
export function isWild(id: TileId, okey: Okey): boolean {
  if (isFalseOkey(id)) return false;
  return tileColor(id) === okey.color && tileValue(id) === okey.value;
}

/** The face a non-wild tile stands for (a false okey stands for the okey's own face). Wildcards have no fixed face. */
export function faceOf(id: TileId, okey: Okey): Face | null {
  if (isFalseOkey(id)) return { color: okey.color, value: okey.value };
  if (isWild(id, okey)) return null;
  return { color: tileColor(id), value: tileValue(id) };
}

/**
 * Points a tile is worth when it is counted as a leftover (101 penalty): its printed value; the real okey its own face value (the
 * extra 101 for an okey left in the hand is added by the penalty code).
 */
export function leftoverPoints(id: TileId, okey: Okey): number {
  if (isWild(id, okey)) return okey.value;
  const f = faceOf(id, okey);
  return f ? f.value : 0;
}

export function fullDeck(): TileId[] { const d: TileId[] = []; for (let i = 0; i < TILE_COUNT; i++) d.push(i); return d; }

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}

/** Small seeded generator for tests and the offline game (the server uses a cryptographic one). */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Deal {
  hands: TileId[][];
  pile: TileId[];
  indicator: TileId;
  okey: Okey;
}

/**
 * Shuffle and deal: the starter gets `starterTiles` tiles, the others one less (classic 15/14, 101 22/21); the indicator is taken
 * from the pile first (never a false okey).
 */
export function deal(rng: Rng, starter: number, players = 4, starterTiles = 15): Deal {
  const deck = shuffle(fullDeck(), rng);
  const at = deck.findIndex((id) => !isFalseOkey(id));
  const indicator = deck.splice(at, 1)[0] as TileId;
  const hands: TileId[][] = [];
  for (let p = 0; p < players; p++) hands.push(deck.splice(0, p === starter ? starterTiles : starterTiles - 1));
  return { hands, pile: deck, indicator, okey: okeyFor(indicator) };
}
