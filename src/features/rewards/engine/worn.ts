/**
 * What I wear in a game: slot -> value (docs/GAME-STORE.md). An item of the store is called `<game>_<slot>_<value>`, so the picture of a game
 * only has to know its own values (its `skins.ts`) and nothing about items, prices or owners. Pure.
 */
export type Worn = Readonly<Record<string, string>>;

export const skinItemId = (gameId: string, slot: string, value: string): string => `${gameId}_${slot}_${value}`;

/** The value of an item in its slot; null when the item does not follow the naming. */
export function skinValue(gameId: string, slot: string, itemId: string): string | null {
  const head = `${gameId}_${slot}_`;
  return itemId.startsWith(head) && itemId.length > head.length ? itemId.slice(head.length) : null;
}

/** The server's `equipped` (slot -> item id) as values. */
export function wornOf(gameId: string, equipped: Readonly<Record<string, string>>): Worn {
  const out: Record<string, string> = {};
  for (const [slot, id] of Object.entries(equipped)) { const v = skinValue(gameId, slot, id); if (v) out[slot] = v; }
  return out;
}

export const sameWorn = (a: Worn, b: Worn): boolean => {
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]);
};

/** A stored file (another version, a broken one) becomes a valid record. */
export function readWorn(raw: unknown): Record<string, Worn> {
  const out: Record<string, Worn> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [game, slots] of Object.entries(raw)) {
    if (!slots || typeof slots !== 'object') continue;
    out[game] = Object.fromEntries(Object.entries(slots).filter((e): e is [string, string] => typeof e[1] === 'string'));
  }
  return out;
}
