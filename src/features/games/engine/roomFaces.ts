import type { RoomSides } from './types.ts';

/** The faces of a waiting room (docs/GAME-LOBBY.md): the same arrangement for every game, decided by the number of places alone. */
export interface FaceRow {
  /** Null: a game without sides. */
  team: 0 | 1 | null;
  /** Who sits there; null = a free place. */
  seats: (string | null)[];
}

const GAP = 10;
/** Sides of a team's own card. */
export const TEAM_PAD = 12;

/** Somebody the server has not put on a side yet stands where fewer people are. */
export function sideOf(players: readonly string[], sides: RoomSides): Readonly<Record<string, 0 | 1>> {
  const out: Record<string, 0 | 1> = {};
  const n: [number, number] = [0, 0];
  for (const p of players) { const t = sides.teams[p]; if (t !== undefined) { out[p] = t; n[t] += 1; } }
  for (const p of players) if (out[p] === undefined) { const t = n[0] <= n[1] ? 0 : 1; out[p] = t; n[t] += 1; }
  return out;
}

/** Everybody and every free place, in rows: a row for each side, or one or two rows (three above eight places). */
export function faceRows(players: readonly string[], places: number, sides: RoomSides | null): FaceRow[] {
  const free = Math.max(0, places - players.length);
  if (sides) {
    const of = sideOf(players, sides);
    return ([0, 1] as const).map((team) => {
      const here: (string | null)[] = players.filter((p) => of[p] === team);
      const open = Math.min(free, Math.max(0, sides.places[team] - here.length));
      return { team, seats: [...here, ...Array.from({ length: open }, () => null)] };
    });
  }
  const all: (string | null)[] = [...players, ...Array.from({ length: free }, () => null)];
  const cols = all.length <= 4 ? Math.max(1, all.length) : all.length <= 8 ? Math.ceil(all.length / 2) : Math.ceil(all.length / Math.ceil(all.length / 6));
  return Array.from({ length: Math.ceil(all.length / cols) }, (_, i) => ({ team: null, seats: all.slice(i * cols, (i + 1) * cols) }));
}

/** How wide a place and how large its face is on a page this wide. Few people have large faces, and nobody reaches over the edge. */
export function faceSize(rows: readonly FaceRow[], width: number): { cell: number; face: number; gap: number } {
  const cols = Math.max(1, ...rows.map((r) => r.seats.length));
  const team = rows.some((r) => r.team !== null);
  const gap = cols > 4 ? 4 : GAP;
  const inner = width - (team ? TEAM_PAD * 2 : 0);
  const cell = Math.floor(Math.min(132, (inner - gap * (cols - 1)) / cols));
  const wish = team ? 54 : rows.length > 1 ? 62 : cols <= 2 ? 104 : cols === 3 ? 88 : 76;
  return { cell, face: Math.min(wish, cell), gap };
}

/** One line of small faces while somebody writes: the sizes that fit beside each other. */
export const stripSize = (people: number, width: number): number => Math.max(16, Math.min(38, Math.floor((width - 24) / Math.max(1, people)) - 5));
