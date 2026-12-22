import type { Ink } from './ink';

/** The drawings of the running match as this phone saw them, for the exhibition at the end. Never stored, never sent. */
let session = '';
const sheets = new Map<number, Ink>();

export function keepSheet(id: string, ink: Ink): void {
  if (session !== id || (ink.turn === 1 && ink.strokes.length === 0)) sheets.clear();
  session = id;
  if (ink.strokes.length > 0) sheets.set(ink.turn, ink);
}
export const sheetOf = (id: string, turn: number): Ink | null => (session === id ? (sheets.get(turn) ?? null) : null);
