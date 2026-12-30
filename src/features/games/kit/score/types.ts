import type { TFunction } from '../../../../core/i18n/index.ts';
import type { SessionSnapshot } from '../../engine/types.ts';

/** One player on the board. Everything in it is already allowed to be seen by who looks: a source only reads the view this phone was sent. */
export interface ScoreRow {
  key: string;
  /** Account of the player; `null` = the computer. A tap on a person opens their card. */
  who: string | null;
  name: string;
  mine: boolean;
  /** Colour of the player in this game (pawn, jersey, seat). */
  color?: string;
  /** A short word beside the name: blindfolded, out, finished second. */
  tag?: string;
  /** As many as the table has columns. */
  cells: (string | number)[];
  total: string | number;
  lead?: boolean;
  /** No longer in the match. */
  out?: boolean;
}

export interface ScoreGroup { title?: string; color?: string; total?: string | number; lead?: boolean; rows: ScoreRow[] }

export interface ScoreTable {
  /** Short heads of the columns between name and total. */
  columns: string[];
  /** Head of the last column. */
  total: string;
  groups: ScoreGroup[];
  /** Where the match is: hand 3 of 11. */
  now?: string;
  /** How one wins, in a sentence. */
  note: string;
}

export interface ScoreInput {
  session: SessionSnapshot;
  /** Games in real time: the newest picture from the server (`useLiveView`), else null. */
  live: unknown;
  me: string | null;
  t: TFunction;
  /** Name of a player or of the computer in a chair (`cpu:2`). */
  name(id: string): string;
}

export type ScoreSource = (input: ScoreInput) => ScoreTable | null;
