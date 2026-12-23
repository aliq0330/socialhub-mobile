import type { EstateEvent, Owned, View } from '../engine/engine.ts';

/** What the screen shows while the moves are played one after another: money and land as they were at that moment. */
export interface Shown {
  cash: Record<string, number>;
  land: Record<number, Owned>;
  at: Record<string, number>;
  festival: number | null;
  out: string[];
}
export const shownOf = (v: Pick<View, 'cash' | 'land' | 'at' | 'festival' | 'out'>): Shown => ({ cash: v.cash, land: v.land, at: v.at, festival: v.festival, out: v.out });

/** One event later. Pure; after the last event it is what the referee says (`__tests__/replay.test.ts`). */
export function after(s: Shown, e: EstateEvent): Shown {
  const { by, tile, other } = e;
  const amount = e.amount ?? 0;
  const pay = (from: string | null, to: string | null, n: number): Record<string, number> => {
    const cash = { ...s.cash };
    if (from) cash[from] = cash[from]! - n;
    if (to) cash[to] = cash[to]! + n;
    return cash;
  };
  switch (e.kind) {
    case 'move': return { ...s, at: { ...s.at, [by]: tile! } };
    case 'salary': case 'gain': return { ...s, cash: pay(null, by, amount) };
    case 'pay': case 'tax': return { ...s, cash: pay(by, null, amount) };
    case 'free': return amount > 0 ? { ...s, cash: pay(by, null, amount) } : s;
    case 'rent': case 'present': return { ...s, cash: pay(by, other ?? null, amount) };
    case 'buy': return { ...s, cash: pay(by, null, amount), land: { ...s.land, [tile!]: { by, level: e.level! } } };
    case 'take': return { ...s, cash: pay(by, other ?? null, amount), land: { ...s.land, [tile!]: { by, level: e.level! } } };
    case 'build': return { ...s, cash: pay(by, null, amount), land: { ...s.land, [tile!]: { by, level: e.level! } } };
    case 'sell': { const land = { ...s.land }; delete land[tile!]; return { ...s, land, cash: pay(null, by, amount), festival: s.festival === tile ? null : s.festival }; }
    case 'festival': return { ...s, festival: tile! };
    case 'bankrupt': {
      const land = Object.fromEntries(Object.entries(s.land).filter(([, o]) => o.by !== by)) as Record<number, Owned>;
      return { ...s, land, festival: s.festival !== null && !land[s.festival] ? null : s.festival, cash: { ...pay(null, other ?? null, amount), [by]: 0 }, out: [...s.out, by] };
    }
    default: return s;
  }
}
