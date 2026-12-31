import { isGone, type PartyView } from '../arena/party.ts';
import type { ScoreGroup, ScoreInput, ScoreRow } from './types.ts';

export type Bot = 'bot1' | 'bot2' | 'bot3' | 'bot4' | 'bot5' | 'bot6' | 'bot7' | 'bot8';
const BOTS: readonly Bot[] = ['bot1', 'bot2', 'bot3', 'bot4', 'bot5', 'bot6', 'bot7', 'bot8'];

type Rest = Pick<ScoreRow, 'cells' | 'total'> & Partial<ScoreRow>;

/** Row of somebody who is known by their id: a person, or the computer in a chair. */
export function rowOf(i: ScoreInput, id: string, rest: Rest): ScoreRow {
  const person = i.session.players.some((p) => p.id === id);
  return { key: id, who: person && !isComputer(id) ? id : null, name: i.name(id), mine: id === i.me, out: person && !i.session.active.includes(id), ...rest };
}

/** Computers have no account: chairs (`cpu:1`) and the opponents of a match alone (`bot-1`). */
export const isComputer = (id: string): boolean => id.startsWith('cpu:') || id.startsWith('bot-');

/** Row of a seat in a game of real time: people sit on the first seats, the computer on the rest. */
export function seatRow(i: ScoreInput, seat: number, bot: (b: Bot) => string, rest: Rest): ScoreRow {
  const p = i.session.players[seat];
  return p ? { ...rowOf(i, p.id, rest), key: `s${seat}`, ...(isGone(i.live as PartyView | null, seat) ? { out: true } : {}) } : { key: `s${seat}`, who: null, name: bot(BOTS[seat % BOTS.length]!), mine: false, ...rest };
}

/** Best first (`least`: the smallest total is the best); equal ones keep their order. Marks who leads, unless everybody has the same. */
export function ranked(rows: readonly ScoreRow[], value: (r: ScoreRow) => number, least = false): ScoreRow[] {
  const sign = least ? 1 : -1;
  const all = rows.map((r) => ({ r, v: value(r) }));
  const best = all.reduce<number | null>((a, x) => (a === null || (least ? x.v < a : x.v > a) ? x.v : a), null);
  const level = all.every((x) => x.v === best);
  return all.sort((a, b) => sign * (a.v - b.v)).map(({ r, v }) => (v === best && !level ? { ...r, lead: true } : r));
}

export const byTotal = (rows: readonly ScoreRow[], least = false): ScoreRow[] => ranked(rows, (r) => Number(r.total) || 0, least);

/** Sides best first, with the leading one marked. */
export function sides(groups: readonly ScoreGroup[]): ScoreGroup[] {
  const v = (g: ScoreGroup) => Number(g.total) || 0;
  const best = Math.max(...groups.map(v));
  const level = groups.every((g) => v(g) === best);
  return [...groups].sort((a, b) => v(b) - v(a)).map((g) => (v(g) === best && !level ? { ...g, lead: true } : g));
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const DASH = '–';
