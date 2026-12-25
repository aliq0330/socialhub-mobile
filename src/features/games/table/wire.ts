/**
 * What a phone and the table server say to each other (docs/TABLE-SERVER.md). Pure, shared by both sides.
 *
 * Phone:  `ping` (text) · {t:'act', id, a}  one move · {t:'look'}  somebody seems to have left the room, ask the database
 *         {t:'said'}  I have written in the room's chat (the line itself is in the database)
 * Server: `pong` (text) · {t:'pic', ...}    the match as I may see it · {t:'ack', id, e}  my move: e null = accepted
 *         {t:'at', at}  the match is on another object, connect there · {t:'back'}  the referee function judges it from here on
 *         {t:'said'}    somebody wrote in the room's chat: fetch the new lines
 *         {t:'over'}    the result is written: ask the database · {t:'no', code}  refused for good
 */
export const TABLE_GAMES = [
  'okey', 'pisti', 'batak', 'king', 'rummy51', 'bluff', 'colorstorm',
  'chess', 'backgammon', 'checkers', 'fourup', 'mangala', 'domino', 'ludo', 'battleship', 'estate',
  'categories', 'forbidden', 'sketch', 'vampire',
  'pool', 'golf', 'hoops', 'bowling',
  'trivia', 'word_chain', 'memory',
] as const;
export const isTableGame = (id: string | undefined): boolean => (TABLE_GAMES as readonly string[]).includes(id ?? '');

export interface TablePicture {
  t: 'pic';
  session: string;
  version: number;
  phase: string;
  round: number;
  /** ms since the epoch, by the server's clock. */
  deadline: number | null;
  /** The server's clock when this was sent. */
  now: number;
  active: string[];
  scores: Record<string, number>;
  /** People whose line is gone for so long that the computer plays for them until they are back. */
  cpu: string[];
  view: unknown;
}

export type FromTable = TablePicture | { t: 'ack'; id: string; e: string | null } | { t: 'at'; at: string } | { t: 'back' } | { t: 'said' } | { t: 'over' } | { t: 'no'; code: string };

export const TABLE_PING_MS = 12_000;
/** Without a word for this long a line counts as broken, on both sides. */
export const TABLE_SILENCE_MS = 32_000;
export const MAX_ACT_BYTES = 4096;
/** Close code: everything has been said, do not come back to this match. */
export const CLOSE_DONE = 4000;
/** Close code: come back at once (another object, or the match was just put away). */
export const CLOSE_AGAIN = 4001;
export const isTableName = (at: unknown): at is string => typeof at === 'string' && /^t\d{1,4}$/.test(at);
