import { RuleError } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';
import { bookWords, inBook } from './book.ts';

/**
 * İsim Şehir (Name, City, Animal...): one letter, one sheet of columns. The first full sheet stops the round; the players judge each other's
 * words. Pure rules, run by the referee (docs/GAME-REFEREE.md). Points per word: 20 nobody else filled the column, 10 unique, 5 shared, 0 refused.
 */
export const COLUMNS = ['name', 'city', 'animal', 'plant', 'thing', 'country', 'job', 'food'] as const;
export type Column = (typeof COLUMNS)[number];
export const SHEETS: Readonly<Record<string, readonly Column[]>> = {
  classic: ['name', 'city', 'animal', 'plant', 'thing'],
  world: ['country', 'city', 'food', 'job', 'animal'],
  full: COLUMNS,
};
export const LETTERS: Readonly<Record<'tr' | 'en', string>> = { tr: 'ABCÇDEFGHIİKLMNOÖPRSŞTUÜVYZ', en: 'ABCDEFGHIJKLMNOPRSTUVWY' };
export const GRACE_MS = 4000;
/** Before a quarter of the time is over nobody can stop the round: rubbish written in a second would rob everybody else of it. */
export const stopAfter = (seconds: number): number => seconds * 250;
export const REVIEW_SECONDS = 45;
export const TABLE_SECONDS = 12;
export const MAX_WORD = 24;

export type Phase = 'write' | 'grace' | 'review' | 'table' | 'done';

export interface Mark {
  /** Points of the word this round. */
  points: number;
  /** Players who refused it. */
  against: string[];
}

export interface State {
  lang: 'tr' | 'en';
  columns: Column[];
  rounds: number;
  seconds: number;
  players: string[];
  gone: string[];
  round: number;
  phase: Phase;
  letter: string;
  used: string[];
  /** Words of this round by player, one per column. */
  sheets: Record<string, string[]>;
  stoppedBy: string | null;
  /** Refusals: `player|column` -> who refused. */
  against: Record<string, string[]>;
  ready: string[];
  total: Record<string, number>;
  last: Record<string, number[]>;
  deadline: number;
  empty: number;
}

export interface View {
  lang: 'tr' | 'en';
  columns: Column[];
  rounds: number;
  round: number;
  seconds: number;
  phase: Phase;
  letter: string;
  used: string[];
  players: string[];
  gone: string[];
  stoppedBy: string | null;
  /** My own words while writing. */
  mine: string[];
  /** Number of filled columns by player (never the words while writing). */
  filled: Record<string, number>;
  /** Everyone's words, only once the pens are down. */
  sheets: Record<string, string[]> | null;
  points: Record<string, number[]> | null;
  /** The word is in the game's own word book (a hint for the judges, never a verdict). */
  book: Record<string, boolean[]> | null;
  against: Record<string, string[]>;
  ready: string[];
  total: Record<string, number>;
  /** A sheet filled alone, in a chat (chat.ts): it may be handed in with gaps. */
  alone?: boolean;
}

/** One word as typed, made comparable: trimmed, single spaces, lower case of the room's language. */
export function normal(word: string, lang: 'tr' | 'en'): string {
  return word.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-US');
}

const OK_CHARS = /^[\p{L}\p{M}' .-]*$/u;

/** Starts with the round's letter and is a real word in length. */
export function fits(word: string, letter: string, lang: 'tr' | 'en'): boolean {
  const w = normal(word, lang);
  return w.replace(/[^\p{L}\p{M}]/gu, '').length >= 2 && w.startsWith(normal(letter, lang));
}

const clean = (v: unknown): string => {
  if (typeof v !== 'string') return '';
  const w = v.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_WORD);
  return OK_CHARS.test(w) ? w : '';
};

const active = (s: State): string[] => s.players.filter((p) => !s.gone.includes(p));

/** Refusals needed to strike a word: more than half of the other players. */
export const needed = (judges: number): number => Math.max(1, Math.floor(judges / 2) + 1);

/** The word without spaces, points and strokes: "ali", "Ali." and "a-li" are one word. */
const same = (word: string, lang: 'tr' | 'en'): string => normal(word, lang).replace(/[^\p{L}\p{M}]/gu, '');

export function marks(s: Pick<State, 'players' | 'gone' | 'columns' | 'sheets' | 'letter' | 'lang' | 'against'>): Record<string, number[]> {
  const judges = s.players.filter((p) => !s.gone.includes(p)).length - 1;
  const good = (p: string, c: number): string | null => {
    const w = s.sheets[p]?.[c] ?? '';
    if (!fits(w, s.letter, s.lang)) return null;
    // Only who is still there judges, and a word of the game's own book stands whatever the others say.
    const against = (s.against[`${p}|${c}`] ?? []).filter((q) => !s.gone.includes(q)).length;
    if (judges > 0 && against >= needed(judges) && !inBook(s.lang, s.columns[c]!, normal(w, s.lang))) return null;
    return same(w, s.lang);
  };
  return Object.fromEntries(s.players.map((p) => [p, s.columns.map((_, c) => {
    const w = good(p, c);
    if (w === null) return 0;
    const rivals = s.players.filter((q) => q !== p).map((q) => good(q, c));
    if (rivals.includes(w)) return 5;
    return s.players.length > 1 && rivals.every((x) => x === null) ? 20 : 10;
  })]));
}

function step(s: State, event: string): Step<State> {
  const done = s.phase === 'done';
  return { state: s, phase: s.phase, deadline: done ? null : s.deadline, round: s.round, scores: { ...s.total }, event, done };
}

function newRound(s: State, ctx: RefereeContext): State {
  const pool = [...LETTERS[s.lang]].filter((l) => !s.used.includes(l));
  const letter = pool[Math.floor(ctx.rand() * pool.length)] ?? 'A';
  return {
    ...s, round: s.round + 1, phase: 'write', letter, used: [...s.used, letter], sheets: Object.fromEntries(s.players.map((p) => [p, s.columns.map(() => '')])),
    stoppedBy: null, against: {}, ready: [], last: {}, deadline: ctx.now + s.seconds * 1000,
  };
}

function toReview(s: State, ctx: RefereeContext): State {
  const blank = active(s).every((p) => (s.sheets[p] ?? []).every((w) => w === ''));
  return { ...s, phase: 'review', ready: [], empty: blank ? s.empty + 1 : 0, deadline: ctx.now + (blank ? 4 : REVIEW_SECONDS) * 1000 };
}

function toTable(s: State, ctx: RefereeContext): State {
  const last = marks(s);
  const total = Object.fromEntries(s.players.map((p) => [p, (s.total[p] ?? 0) + last[p]!.reduce((a, b) => a + b, 0)]));
  return { ...s, phase: 'table', last, total, ready: [], deadline: ctx.now + TABLE_SECONDS * 1000 };
}

/** After the table: the next letter, or the end (also when nobody wrote anything twice in a row). */
const onward = (s: State, ctx: RefereeContext): State => (s.round >= s.rounds || s.empty >= 2 ? { ...s, phase: 'done' } : newRound(s, ctx));

const allReady = (s: State): boolean => active(s).every((p) => s.ready.includes(p));

function readSheet(s: State, v: unknown): string[] {
  if (!Array.isArray(v) || v.length !== s.columns.length) throw new RuleError('invalid_action');
  return v.map(clean);
}

export const categoriesEngine: RefereeGame<State> = {
  id: 'categories',

  init(players, settings: Settings, ctx) {
    const lang = settings.lang === 'en' ? 'en' : 'tr';
    const s: State = {
      lang, columns: [...(SHEETS[String(settings.sheet)] ?? SHEETS.classic!)], rounds: Number(settings.rounds) || 5, seconds: Number(settings.seconds) || 75,
      players: [...players], gone: [], round: 0, phase: 'write', letter: 'A', used: [], sheets: {}, stoppedBy: null, against: {}, ready: [],
      total: Object.fromEntries(players.map((p) => [p, 0])), last: {}, deadline: 0, empty: 0,
    };
    return step(newRound(s, ctx), 'LETTER');
  },

  act(s, actor, a, ctx) {
    if (a.type === 'sheet' || a.type === 'stop') {
      if (s.phase !== 'write' && s.phase !== 'grace') throw new RuleError('wrong_phase');
      const mine = readSheet(s, a.words);
      const next: State = { ...s, sheets: { ...s.sheets, [actor]: mine } };
      if (a.type === 'sheet') return step(next, 'SHEET');
      if (s.phase !== 'write') throw new RuleError('wrong_phase');
      if (!mine.every((w) => fits(w, s.letter, s.lang))) throw new RuleError('sheet_not_full');
      if (s.players.length > 1 && ctx.now < s.deadline - s.seconds * 1000 + stopAfter(s.seconds)) throw new RuleError('stop_soon');
      return step({ ...next, phase: 'grace', stoppedBy: actor, deadline: ctx.now + GRACE_MS }, 'STOPPED');
    }
    if (a.type === 'refuse') {
      if (s.phase !== 'review') throw new RuleError('wrong_phase');
      const column = typeof a.column === 'number' && Number.isInteger(a.column) && a.column >= 0 && a.column < s.columns.length ? a.column : -1;
      if (column < 0 || typeof a.player !== 'string' || !s.players.includes(a.player) || a.player === actor) throw new RuleError('invalid_action');
      if (a.on !== false && inBook(s.lang, s.columns[column]!, normal(s.sheets[a.player]?.[column] ?? '', s.lang))) throw new RuleError('illegal_move');
      const key = `${a.player}|${column}`;
      const rest = (s.against[key] ?? []).filter((p) => p !== actor);
      return step({ ...s, against: { ...s.against, [key]: a.on === false ? rest : [...rest, actor] } }, 'JUDGED');
    }
    if (a.type === 'ready') {
      if (s.phase !== 'review' && s.phase !== 'table') throw new RuleError('wrong_phase');
      const next = { ...s, ready: s.ready.includes(actor) ? s.ready : [...s.ready, actor] };
      if (!allReady(next)) return step(next, 'READY');
      return step(s.phase === 'review' ? toTable(next, ctx) : onward(next, ctx), s.phase === 'review' ? 'SCORED' : 'LETTER');
    }
    throw new RuleError('invalid_action');
  },

  timeout(s, ctx) {
    if (s.phase === 'write') return step({ ...s, phase: 'grace', deadline: ctx.now + GRACE_MS }, 'TIME_UP');
    if (s.phase === 'grace') return step(toReview(s, ctx), 'REVIEW');
    if (s.phase === 'review') return step(toTable(s, ctx), 'SCORED');
    return step(onward(s, ctx), 'LETTER');
  },

  leave(s, actor, ctx) {
    const next: State = { ...s, gone: [...s.gone, actor] };
    if (active(next).length <= 1) return step({ ...next, phase: 'done' }, 'PLAYER_OUT');
    if (s.phase === 'review' && allReady(next)) return step(toTable(next, ctx), 'SCORED');
    if (s.phase === 'table' && allReady(next)) return step(onward(next, ctx), 'LETTER');
    return step(next, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const open = s.phase === 'review' || s.phase === 'table' || s.phase === 'done';
    return {
      lang: s.lang, columns: s.columns, rounds: s.rounds, round: s.round, seconds: s.seconds, phase: s.phase, letter: s.letter, used: s.used,
      players: s.players, gone: s.gone, stoppedBy: s.stoppedBy, mine: viewer ? (s.sheets[viewer] ?? []) : [],
      filled: Object.fromEntries(s.players.map((p) => [p, (s.sheets[p] ?? []).filter((w) => w !== '').length])),
      sheets: open ? s.sheets : null,
      points: open ? (s.phase === 'review' ? marks(s) : s.last) : null,
      book: open ? Object.fromEntries(s.players.map((p) => [p, s.columns.map((c, i) => inBook(s.lang, c, normal(s.sheets[p]?.[i] ?? '', s.lang)))])) : null,
      against: open ? s.against : {}, ready: s.ready, total: s.total,
    };
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'write' || v.phase === 'grace') {
      if ((v.filled[me] ?? 0) > 0) {
        // A full sheet: the stronger the computer, the sooner it says stop.
        const full = v.mine.every((w) => fits(w, v.letter, v.lang));
        return v.phase === 'write' && full && rand() < (level === 'hard' ? 0.5 : level === 'medium' ? 0.12 : 0) ? { type: 'stop', words: v.mine } : null;
      }
      const know = level === 'easy' ? 0.55 : level === 'medium' ? 0.78 : 0.94;
      const words = v.columns.map((c) => {
        const list = bookWords(v.lang, c, v.letter);
        return list.length > 0 && rand() < know ? list[Math.floor(rand() * list.length)]! : '';
      });
      return words.some((w) => w !== '') ? { type: 'sheet', words } : null;
    }
    if ((v.phase === 'review' || v.phase === 'table') && !v.ready.includes(me)) return { type: 'ready' };
    return null;
  },
};
