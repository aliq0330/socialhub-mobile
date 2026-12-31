import { guessed, type Pace } from '../../../referee/pace.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { WORDS } from './words.ts';
import { ALL, OPEN, talkOf } from '../../../../voice/public.ts';

/**
 * Çiz ve Tahmin Et: one draws, the others type what they see. The word never leaves the referee for anybody but the one who draws. The lines
 * themselves are not here: they travel phone to phone (view/ink.ts), because they decide nothing.
 */
export const PICK_MS = 15_000;
export const REVEAL_MS = 7_000;
export const MAX_GUESS = 32;
/** So many guesses may follow each other at once, then one every GUESS_GAP_MS. */
export const GUESSES = 6;
export const GUESS_GAP_MS = 2500;
/** Without seeing the paper the computer guesses only among so few words. */
const BLIND_GUESSES = 12;
type Lang = 'tr' | 'en';

export interface SketchEvent {
  seq: number;
  kind: 'turn' | 'word' | 'guess' | 'close' | 'solved' | 'like' | 'reveal';
  by: string;
  text?: string;
  points?: number;
  /** Place among those who found it. */
  place?: number;
}

export interface Drawn { by: string; word: string; gains: Record<string, number>; likes: number }

export interface State {
  players: string[];
  order: string[];
  lang: Lang;
  level: string;
  laps: number;
  lap: number;
  at: number;
  drawer: string;
  phase: 'pick' | 'draw' | 'reveal' | 'done';
  seconds: number;
  options: number[];
  word: number | null;
  /** Letters (positions in the word) everybody may see. */
  open: number[];
  hints: number;
  from: number;
  until: number;
  solved: { by: string; points: number; left: number }[];
  likes: string[];
  points: Record<string, number>;
  used: number[];
  gone: string[];
  history: Drawn[];
  silent: number;
  /** The one who draws has chosen the word or laid a first line. Without that a word somebody guesses from its letters earns them nothing. */
  drew?: boolean;
  /** How fast each of them guesses (`referee/pace.ts`). */
  pace?: Pace;
  log: SketchEvent[];
  seq: number;
}

export interface View {
  players: string[];
  order: string[];
  lang: Lang;
  laps: number;
  lap: number;
  /** Turn number of the whole match: a new sheet of paper. */
  turn: number;
  drawer: string;
  phase: State['phase'];
  seconds: number;
  /** End of the drawing time (the phase's own deadline is the next hint). */
  until: number;
  /** Only for the one who draws. */
  options: { text: string; level: number }[] | null;
  word: string | null;
  /** The word as everybody sees it: '_' for a hidden letter, spaces stay. */
  mask: string;
  solved: { by: string; points: number }[];
  likes: string[];
  /** The word was chosen by the clock and no line is drawn yet. */
  drew: boolean;
  points: Record<string, number>;
  gone: string[];
  history: Drawn[];
  /** The computer draws: which of its own drawings (matches on the phone only). */
  art: string | null;
  log: SketchEvent[];
  seq: number;
}

const letters = (s: string): number[] => [...s].map((c, i) => (c === ' ' ? -1 : i)).filter((i) => i >= 0);
export const wordOf = (i: number, lang: Lang): string => WORDS[i]![lang];

/** Case, accents and spaces do not count: "Cicek" finds "çiçek". */
export function plain(raw: string): string {
  return raw
    .toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
    .normalize('NFD').replace(/[^a-z0-9]/g, '');
}

/** One letter wrong, missing, too many or swapped. */
export function nearly(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 3) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  const x = a.slice(i, a.length - j);
  const y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

const log = (s: State, e: Omit<SketchEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-40) });
const here = (s: State): string[] => s.players.filter((p) => !s.gone.includes(p));

function step(s: State, ctx: RefereeContext, event: string): Step<State> {
  const hintAt = s.hints < 2 ? s.from + (s.until - s.from) * (s.hints === 0 ? 0.45 : 0.72) : s.until;
  return {
    state: s, phase: s.phase, round: s.lap, scores: { ...s.points }, event, done: s.phase === 'done',
    deadline: s.phase === 'done' ? null : s.phase === 'pick' ? s.until : s.phase === 'reveal' ? s.until : Math.min(s.until, Math.max(hintAt, ctx.now + 1)),
  };
}

/** Three words of different difficulty that were not used yet; the first two can always be drawn by the computer. */
function offer(s: State, ctx: RefereeContext): number[] {
  const free = WORDS.map((w, i) => ({ w, i })).filter(({ i }) => !s.used.includes(i));
  const take = (n: number, ok: (x: { w: (typeof WORDS)[number]; i: number }) => boolean) => shuffled(free.filter(ok), ctx.rand).slice(0, n).map((x) => x.i);
  if (s.level === 'easy') return take(3, ({ w }) => w.level === 1);
  if (s.level === 'hard') return [...take(1, ({ w }) => w.level === 2 && !!w.art), ...take(2, ({ w }) => w.level === 3)];
  return [1, 2, 3].flatMap((l) => take(1, ({ w }) => w.level === l && (l === 3 || !!w.art)));
}

function turn(s: State, ctx: RefereeContext): State {
  let { at, lap } = s;
  for (let i = 0; i <= s.order.length; i += 1) {
    at += 1;
    if (at >= s.order.length) { at = 0; lap += 1; }
    if (lap > s.laps) return { ...s, phase: 'done' };
    if (!s.gone.includes(s.order[at]!)) break;
  }
  const n: State = { ...s, at, lap, drawer: s.order[at]!, phase: 'pick', word: null, open: [], hints: 0, solved: [], likes: [], pace: {}, from: ctx.now, until: ctx.now + PICK_MS };
  return log({ ...n, options: offer(n, ctx) }, { kind: 'turn', by: n.drawer });
}

function choose(s: State, i: number, ctx: RefereeContext): State {
  const word = s.options[i]!;
  return log({ ...s, word, used: [...s.used, word].slice(-150), phase: 'draw', from: ctx.now, until: ctx.now + s.seconds * 1000 }, { kind: 'word', by: s.drawer });
}

/** Everybody sees the word; the one who drew earns more the more people found it, and the faster. */
function reveal(s: State, ctx: RefereeContext): State {
  const others = here(s).filter((p) => p !== s.drawer).length;
  const mine = s.solved.length === 0 || s.drew === false || s.gone.includes(s.drawer) ? 0 : Math.round((s.solved.reduce((a, x) => a + 100 + 150 * x.left, 0) / Math.max(1, others, s.solved.length)) / 5) * 5;
  const gains: Record<string, number> = Object.fromEntries(s.solved.map((x) => [x.by, x.points]));
  if (mine > 0) gains[s.drawer] = mine;
  const points = { ...s.points, [s.drawer]: s.points[s.drawer]! + mine };
  const n: State = { ...s, points, phase: 'reveal', until: ctx.now + REVEAL_MS, silent: s.solved.length > 0 || s.log.some((e) => e.kind === 'guess') ? 0 : s.silent + 1, history: [...s.history, { by: s.drawer, word: wordOf(s.word!, s.lang), gains, likes: s.likes.length }] };
  return log(n, { kind: 'reveal', by: s.drawer, text: wordOf(s.word!, s.lang), points: mine });
}

const allFound = (s: State): boolean => here(s).every((p) => p === s.drawer || s.solved.some((x) => x.by === p));

export const sketchEngine: RefereeGame<State> = {
  id: 'sketch',

  init(players, settings: Settings, ctx) {
    const s: State = {
      players: [...players], order: shuffled(players, ctx.rand), lang: settings.lang === 'en' ? 'en' : 'tr', level: String(settings.words ?? 'mixed'), laps: Number(settings.rounds) || 2, lap: 1, at: -1,
      drawer: players[0]!, phase: 'pick', seconds: Number(settings.seconds) || 80, options: [], word: null, open: [], hints: 0, from: ctx.now, until: ctx.now, solved: [], likes: [],
      points: Object.fromEntries(players.map((p) => [p, 0])), used: [], gone: [], history: [], silent: 0, log: [], seq: 0,
    };
    return step(turn(s, ctx), ctx, 'TURN');
  },

  act(s, actor, a, ctx) {
    if (a.type === 'pick') {
      if (s.phase !== 'pick') throw new RuleError('wrong_phase');
      if (actor !== s.drawer) throw new RuleError('not_your_turn');
      return step({ ...choose(s, int(a.index, 0, s.options.length - 1), ctx), drew: true }, ctx, 'WORD');
    }
    if (a.type === 'drew') {
      if (s.phase !== 'draw') throw new RuleError('wrong_phase');
      if (actor !== s.drawer) throw new RuleError('not_your_turn');
      if (s.drew !== false) throw new RuleError('duplicate');
      return step({ ...s, drew: true }, ctx, 'DREW');
    }
    if (a.type === 'like') {
      if (s.phase === 'pick' || s.phase === 'done' || actor === s.drawer) throw new RuleError('wrong_phase');
      if (s.likes.includes(actor)) throw new RuleError('duplicate');
      return step(log({ ...s, likes: [...s.likes, actor] }, { kind: 'like', by: actor }), ctx, 'LIKE');
    }
    if (a.type !== 'guess') throw new RuleError('invalid_action');
    if (s.phase !== 'draw') throw new RuleError('wrong_phase');
    if (actor === s.drawer || s.solved.some((x) => x.by === actor)) throw new RuleError('not_your_turn');
    if (typeof a.text !== 'string') throw new RuleError('invalid_action');
    const text = a.text.replace(/\s+/g, ' ').trim().slice(0, MAX_GUESS);
    const mine = plain(text);
    if (mine.length === 0) throw new RuleError('invalid_action');
    s = { ...s, pace: guessed(s.pace, actor, ctx.now, GUESSES, GUESS_GAP_MS) };
    const word = plain(wordOf(s.word!, s.lang));
    if (mine !== word) return step(log(s, nearly(mine, word) ? { kind: 'close', by: actor, text } : { kind: 'guess', by: actor, text }), ctx, 'GUESS');
    const left = Math.max(0, (s.until - ctx.now) / (s.until - s.from));
    const points = Math.round((50 + 200 * left + (s.solved.length === 0 ? 30 : 0)) / 5) * 5;
    let n = log({ ...s, solved: [...s.solved, { by: actor, points, left }], points: { ...s.points, [actor]: s.points[actor]! + points } }, { kind: 'solved', by: actor, points, place: s.solved.length + 1 });
    if (allFound(n)) n = reveal(n, ctx);
    return step(n, ctx, 'SOLVED');
  },

  timeout(s, ctx) {
    if (s.phase === 'pick') return step({ ...choose(s, 0, ctx), drew: false }, ctx, 'WORD');
    if (s.phase === 'reveal') {
      // Nobody has written anything for a whole lap: the room is asleep.
      if (s.silent > s.order.length) return step({ ...s, phase: 'done' }, ctx, 'ABANDONED');
      const n = turn(s, ctx);
      return step(n, ctx, n.phase === 'done' ? 'FINISHED' : 'TURN');
    }
    if (s.hints >= 2 || ctx.now >= s.until) return step(reveal(s, ctx), ctx, 'REVEAL');
    // A letter appears; at least half of the word stays hidden.
    const all = letters(wordOf(s.word!, s.lang));
    const hidden = all.filter((i) => !s.open.includes(i));
    const open = s.open.length + 1 <= Math.floor(all.length / 2) ? [...s.open, hidden[Math.floor(ctx.rand() * hidden.length)]!] : s.open;
    return step({ ...s, hints: s.hints + 1, open }, ctx, 'HINT');
  },

  leave(s, actor, ctx) {
    const n: State = { ...s, gone: [...s.gone, actor] };
    if (here(n).length < 2) return step({ ...n, phase: 'done' }, ctx, 'PLAYER_OUT');
    if (n.phase === 'pick' && n.drawer === actor) return step(turn(n, ctx), ctx, 'TURN');
    if (n.phase === 'draw' && (n.drawer === actor || allFound(n))) return step(reveal(n, ctx), ctx, 'REVEAL');
    return step(n, ctx, 'PLAYER_OUT');
  },

  // Whoever knows the word is heard only by those who know it too.
  talk: (s) => talkOf(s.players, (p) => {
    const secret = s.phase === 'pick' ? p === s.drawer : s.phase === 'draw' && (p === s.drawer || s.solved.some((x) => x.by === p));
    return secret ? { say: 'k', hear: [ALL, 'k'], note: 'secret' } : OPEN;
  }),
  view(s, viewer): View {
    const word = s.word === null ? '' : wordOf(s.word, s.lang);
    const knows = s.phase === 'reveal' || s.phase === 'done' || (viewer !== null && (viewer === s.drawer || s.solved.some((x) => x.by === viewer)));
    return {
      players: s.players, order: s.order, lang: s.lang, laps: s.laps, lap: Math.min(s.lap, s.laps), turn: s.history.length + (s.phase === 'reveal' || s.phase === 'done' ? 0 : 1), drawer: s.drawer, phase: s.phase, seconds: s.seconds, until: s.until,
      options: s.phase === 'pick' && viewer === s.drawer ? s.options.map((i) => ({ text: wordOf(i, s.lang), level: WORDS[i]!.level })) : null,
      word: s.word !== null && knows ? word : null, mask: [...word].map((c, i) => (c === ' ' ? ' ' : s.open.includes(i) || s.phase === 'reveal' ? c : '_')).join(''),
      solved: s.solved.map(({ by, points }) => ({ by, points })), likes: s.likes, points: s.points, gone: s.gone, history: s.history, drew: s.drew !== false,
      art: s.word !== null && s.drawer.startsWith('bot-') ? (WORDS[s.word]!.art ?? null) : null,
      // How close somebody is stays between them and the referee.
      log: s.log.map((e) => (e.kind === 'close' && e.by !== viewer ? { seq: e.seq, kind: 'close' as const, by: e.by } : e)), seq: s.seq,
    };
  },

  think: (raw, me, level, rand) => {
    const v = raw as View;
    if (v.phase === 'pick') return 1800 + rand() * 1500;
    // Without anything to look at yet nobody guesses.
    const base = level === 'easy' ? 9000 : level === 'medium' ? 6000 : 3800;
    return base * (0.7 + rand() * 0.8) + (v.log.at(-1)?.by === me ? 1500 : 0);
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'pick') {
      if (v.drawer !== me) return null;
      const drawable = v.options!.map((o, index) => ({ index, art: WORDS.find((w) => w[v.lang] === o.text)?.art })).filter((x) => x.art);
      const from = drawable.length > 0 ? drawable : v.options!.map((_, index) => ({ index }));
      return { type: 'pick', index: from[Math.floor(rand() * from.length)]!.index };
    }
    if (v.phase !== 'draw' || v.drawer === me || v.solved.some((x) => x.by === me)) return null;
    const list = fits(v, new Set(v.log.filter((e) => e.text).map((e) => plain(e.text!))));
    const seen = eyes.look?.() ?? null;
    // The table server has no eyes: playing for somebody whose line is gone, it only guesses once the letters leave few words, instead of filling the chat.
    if (!seen && (!v.mask.replaceAll(' ', '').match(/[^_]/) || list.length > BLIND_GUESSES)) return null;
    if (seen && seen.length === 0) return null;
    const word = (seen && !(level === 'easy' && rand() < 0.45) ? bestOf(list, seen, level, rand) : null) ?? list[Math.floor(rand() * list.length)];
    return word === undefined ? null : { type: 'guess', text: WORDS[word]![v.lang] };
  },
};

/** Words that fit the letters on the screen and were not tried yet. */
export function fits(v: Pick<View, 'mask' | 'lang'>, tried: ReadonlySet<string>): number[] {
  const out: number[] = [];
  WORDS.forEach((w, i) => {
    const s = w[v.lang];
    if (s.length === v.mask.length && [...s].every((c, k) => (v.mask[k] === '_' ? c !== ' ' : v.mask[k] === c)) && !tried.has(plain(s))) out.push(i);
  });
  return out;
}

/**
 * What the computer sees on the paper (matches on the phone): the screen puts a recogniser here that ranks drawing categories.
 * `[]` = an empty sheet. Never set on the server.
 */
export const eyes: { look: (() => readonly { art: string; p: number }[]) | null } = { look: null };

function bestOf(list: readonly number[], seen: readonly { art: string; p: number }[], level: BotLevel, rand: () => number): number | null {
  const p = new Map(seen.map((x) => [x.art, x.p]));
  const rated = list.map((i) => ({ i, p: p.get(WORDS[i]!.art ?? '') ?? 0 })).filter((x) => x.p > (level === 'hard' ? 0.015 : 0.03)).sort((a, b) => b.p - a.p);
  if (rated.length === 0) return null;
  // Easier computers do not always say the most likely thing first.
  const k = level === 'hard' ? 0 : Math.floor(rand() * rand() * Math.min(rated.length, level === 'medium' ? 3 : 5));
  return rated[k]!.i;
}
