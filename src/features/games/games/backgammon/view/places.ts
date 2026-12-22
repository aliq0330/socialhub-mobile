import { BAR, applyHop, legalHops, type Hop, type Men } from '../engine/moves.ts';

/** Where the men lie on the 3D board, seen from my chair. One point is 1 wide. Pure. */
export interface Place { x: number; y: number; z: number; /** Standing on its edge in the tray. */ edge: boolean }
export const EDGE_Z = 5.45;
export const TRAY_Z = 6.5;
const THICK = 0.27;

/** Column of my point 1..24. */
export const columnOf = (p: number): number => (p <= 6 ? 7 - p : p <= 12 ? 6 - p : p <= 18 ? p - 19 : p - 18);
/** 1 = my edge of the board, -1 = the rival's. */
export const edgeOf = (p: number): number => (p <= 12 ? 1 : -1);

/** `side` 0 = my men, 1 = the rival's (their points counted from their chair). */
export function placeOf(side: 0 | 1, p: number, i: number): Place {
  const s = side === 0 ? 1 : -1;
  if (p === 0) return { x: s * (0.9 + i * 0.36), y: 0.36, z: s * TRAY_Z, edge: true };
  if (p === BAR) return { x: 0, y: 0.42 + Math.floor(i / 3) * THICK, z: s * (1.1 + (i % 3) * 0.95), edge: false };
  const mine = side === 0 ? p : 25 - p;
  const layer = Math.floor(i / 5);
  const row = i % 5;
  return { x: columnOf(mine), y: THICK / 2 + layer * THICK, z: edgeOf(mine) * (EDGE_Z - 0.5 - row * 0.94 + (layer % 2) * -0.47), edge: false };
}

/** Which of my points lies under this spot of the board (25 = bar, 0 = my tray); null = none. */
export function pointAt(x: number, z: number): number | null {
  if (z > EDGE_Z + 0.35 && z < TRAY_Z + 1 && x > -0.4) return 0;
  if (Math.abs(z) > EDGE_Z + 0.5 || Math.abs(x) > 6.9) return null;
  if (Math.abs(x) <= 0.5) return BAR;
  const c = Math.max(1, Math.min(6, Math.round(Math.abs(x))));
  if (z >= 0) return x > 0 ? 7 - c : 6 + c;
  return x > 0 ? 18 + c : 19 - c;
}

/** Where one man can go now, with one die or with several in a row, and the hops that take it there (the shortest way). */
export function goals(men: Men, foe: Men, dice: readonly number[], from: number): { to: number; hops: Hop[] }[] {
  const found = new Map<number, Hop[]>();
  const walk = (a: Men, b: Men, left: readonly number[], at: number, hops: Hop[]) => {
    for (const h of legalHops(a, b, left)) {
      if (h.from !== at) continue;
      const all = [...hops, h];
      if (!found.has(h.to) || found.get(h.to)!.length > all.length) found.set(h.to, all);
      if (left.length > 1 && h.to > 0) {
        const next = applyHop(a, b, h);
        const i = left.indexOf(h.die);
        walk(next.men, next.foe, left.filter((_, k) => k !== i), h.to, all);
      }
    }
  };
  walk(men, foe, dice, from, []);
  return [...found].map(([to, hops]) => ({ to, hops })).sort((a, b) => a.hops.length - b.hops.length || b.hops[0]!.die - a.hops[0]!.die);
}
