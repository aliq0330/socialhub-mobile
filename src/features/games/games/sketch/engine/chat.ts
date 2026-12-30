import { RuleError, int, shuffled, type RefereeContext, type RefereeGame, type Settings, type Step } from '../../../referee/types.ts';

import { MAX_GUESS, nearly, plain, wordOf } from './engine.ts';
import { readPost, type Post } from './post.ts';
import { WORDS } from './words.ts';

/**
 * Çiz ve Tahmin Et in a chat (docs/CHAT-GAMES.md): one draws in their own time, the other one watches the drawing being made and guesses, then they
 * change places. Nobody has to be there at the same moment, so the drawing is kept here. The word is told to the one who draws, and to the other one
 * when it was found or given up.
 */
export const CHAT_TRIES = 5;
/** Points of a word found at the first, second .. try; the one who drew it gets half. */
export const CHAT_POINTS = [100, 80, 60, 40, 20] as const;

export interface Try { text: string; close: boolean }
export interface Round { by: string; word: string; art: Post; tries: Try[]; found: boolean; points: number }
export interface State {
  players: string[];
  lang: 'tr' | 'en';
  at: 0 | 1;
  phase: 'pick' | 'draw' | 'guess' | 'done';
  options: number[];
  word: number | null;
  art: Post | null;
  tries: Try[];
  /** Places of the letters that are shown as a help. */
  open: number[];
  points: Record<string, number>;
  history: Round[];
}
export interface View {
  players: string[];
  lang: 'tr' | 'en';
  /** Which of the two drawings: 1 or 2. */
  round: number;
  phase: State['phase'];
  drawer: string;
  /** Whose turn it is. */
  turn: string;
  options: { text: string; level: number }[] | null;
  word: string | null;
  mask: string;
  art: Post | null;
  tries: Try[];
  left: number;
  points: Record<string, number>;
  history: Round[];
}

const drawer = (s: State): string => s.players[s.at]!;
const guesser = (s: State): string => s.players[1 - s.at]!;
const mover = (s: State): string => (s.phase === 'guess' ? guesser(s) : drawer(s));
const step = (s: State, event: string): Step<State> => ({ state: s, phase: s.phase, round: s.at + 1, scores: { ...s.points }, event, done: s.phase === 'done', deadline: null });

function offer(lang: State['lang'], used: readonly string[], ctx: RefereeContext): number[] {
  return [1, 2, 3].map((level) => shuffled(WORDS.map((_, i) => i).filter((i) => WORDS[i]!.level === level && !used.includes(wordOf(i, lang))), ctx.rand)[0]!);
}

/** The word is known now: found, or no tries left. The one who guessed draws next. */
function close(s: State, found: boolean, ctx: RefereeContext): State {
  const points = found ? CHAT_POINTS[s.tries.length - 1]! : 0;
  const history = [...s.history, { by: drawer(s), word: wordOf(s.word!, s.lang), art: s.art!, tries: s.tries, found, points }];
  const n: State = { ...s, history, points: { ...s.points, [guesser(s)]: s.points[guesser(s)]! + points, [drawer(s)]: s.points[drawer(s)]! + points / 2 }, word: null, art: null, tries: [], open: [], options: [] };
  return s.at === 1 ? { ...n, phase: 'done' } : { ...n, at: 1, phase: 'pick', options: offer(s.lang, history.map((h) => h.word), ctx) };
}

export const sketchInChat: RefereeGame<State> = {
  id: 'sketch',

  init(players, settings: Settings, ctx) {
    const lang = settings.lang === 'en' ? 'en' : 'tr';
    return step({
      players: shuffled(players, ctx.rand), lang, at: 0, phase: 'pick', options: offer(lang, [], ctx), word: null, art: null, tries: [], open: [],
      points: Object.fromEntries(players.map((p) => [p, 0])), history: [],
    }, 'TURN');
  },

  act(s, actor, a, ctx) {
    if (s.phase === 'done') throw new RuleError('wrong_phase');
    if (actor !== mover(s)) throw new RuleError('not_your_turn');
    if (a.type === 'pick') {
      if (s.phase !== 'pick') throw new RuleError('wrong_phase');
      return step({ ...s, word: s.options[int(a.index, 0, s.options.length - 1)]!, phase: 'draw' }, 'WORD');
    }
    if (a.type === 'art') {
      if (s.phase !== 'draw') throw new RuleError('wrong_phase');
      const art = readPost(a.art);
      if (!art) throw new RuleError('invalid_action');
      return step({ ...s, art, phase: 'guess' }, 'DRAWN');
    }
    if (a.type !== 'guess' && a.type !== 'pass') throw new RuleError('invalid_action');
    if (s.phase !== 'guess') throw new RuleError('wrong_phase');
    if (a.type === 'pass') return step(close(s, false, ctx), 'REVEAL');
    if (typeof a.text !== 'string') throw new RuleError('invalid_action');
    const text = a.text.replace(/\s+/g, ' ').trim().slice(0, MAX_GUESS);
    const said = plain(text);
    if (said.length === 0) throw new RuleError('invalid_action');
    // The same wrong word once more is a slip of the finger, not a try.
    if (s.tries.some((x) => plain(x.text) === said)) throw new RuleError('word_used');
    const word = wordOf(s.word!, s.lang);
    const n: State = { ...s, tries: [...s.tries, { text, close: nearly(said, plain(word)) }] };
    if (said === plain(word)) return step(close(n, true, ctx), 'SOLVED');
    if (n.tries.length >= CHAT_TRIES) return step(close(n, false, ctx), 'REVEAL');
    // From the second miss on a letter appears; at least half of the word stays hidden.
    const all = [...word].map((c, i) => (c === ' ' ? -1 : i)).filter((i) => i >= 0);
    const hidden = all.filter((i) => !n.open.includes(i));
    if (n.tries.length >= 2 && n.open.length + 1 <= Math.floor(all.length / 2)) n.open = [...n.open, hidden[Math.floor(ctx.rand() * hidden.length)]!];
    return step(n, 'GUESS');
  },

  // A game in a chat has no clock of its own: the table of the server counts the day of a turn.
  timeout: (s) => step({ ...s, phase: 'done' }, 'ABANDONED'),
  leave: (s) => step({ ...s, phase: 'done' }, 'PLAYER_OUT'),

  view(s, viewer): View {
    const word = s.word === null ? '' : wordOf(s.word, s.lang);
    const draws = viewer !== null && viewer === drawer(s);
    return {
      players: s.players, lang: s.lang, round: s.at + 1, phase: s.phase, drawer: drawer(s), turn: mover(s),
      options: s.phase === 'pick' && draws ? s.options.map((i) => ({ text: wordOf(i, s.lang), level: WORDS[i]!.level })) : null,
      // How long the word is belongs to the guess: before the drawing is there nobody needs it.
      word: draws && s.word !== null ? word : null, mask: s.phase === 'guess' ? [...word].map((c, i) => (c === ' ' ? ' ' : s.open.includes(i) ? c : '_')).join('') : '',
      art: s.phase === 'guess' ? s.art : null, tries: s.tries, left: CHAT_TRIES - s.tries.length, points: s.points, history: s.history,
    };
  },

  bot(raw, me, _level, rand) {
    const v = raw as View;
    if (v.turn !== me || v.phase === 'done') return null;
    if (v.phase === 'pick') return { type: 'pick', index: Math.floor(rand() * v.options!.length) };
    if (v.phase === 'draw') return { type: 'art', art: { paper: null, strokes: [{ c: 0, w: 1, p: '0a0a5050' }] } };
    const free = WORDS.map((w) => w[v.lang]).filter((w) => w.length === v.mask.length && !v.tries.some((x) => x.text === w));
    return free.length > 0 ? { type: 'guess', text: free[Math.floor(rand() * free.length)]! } : { type: 'pass' };
  },
};
