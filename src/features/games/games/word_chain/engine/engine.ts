import { RuleError, shuffled, zeroScores, type RefAction, type RefereeContext, type RefereeGame, type Settings, type Step } from '../../../referee/types.ts';
import { WORD_SURVIVOR_BONUS, isWellFormed, nextLetter, normalizeWord, wordPoints, type WordLang } from '../rules.ts';

import { WORDS } from './words.ts';

/**
 * Kelime Zinciri: every word begins with the last letter of the one before, is in the word list and was not used yet. One point a letter. A turn that
 * runs out costs a life; the last one standing gets a bonus. When no unused word begins with the letter, any word will do.
 */
interface State {
  lang: WordLang;
  seconds: number;
  max: number;
  order: string[];
  gone: string[];
  current: string;
  words: { w: string; by: string | null }[];
  required: string;
  lives: Record<string, number>;
  scores: Record<string, number>;
  /** Turns in a row that ran out. */
  idle: number;
  phase: 'turn' | 'done';
  round: number;
  until: number;
}
export interface View {
  lang: WordLang;
  seconds: number;
  max_words: number;
  order: string[];
  current: string;
  required: string;
  any_letter: boolean;
  played: number;
  words: State['words'];
  lives: Record<string, number>;
}
/** Words the board can show. */
const SHOWN = 40;
const DICTIONARY: Readonly<Record<WordLang, ReadonlySet<string>>> = { tr: new Set(WORDS.tr), en: new Set(WORDS.en) };

const used = (s: State): Set<string> => new Set(s.words.map((x) => x.w));
const anyLetter = (s: State): boolean => { const u = used(s); return !WORDS[s.lang].some((w) => w.startsWith(s.required) && !u.has(w)); };
const alive = (s: State): string[] => s.order.filter((p) => !s.gone.includes(p) && s.lives[p]! > 0);
const step = (s: State, event: string): Step<State> => ({ state: s, phase: s.phase, round: s.round, scores: s.scores, event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.until });
/** The next one in the round who is still in it. */
function pass(s: State, ctx: RefereeContext): State {
  const from = s.order.indexOf(s.current);
  const next = s.order.map((_, i) => s.order[(from + 1 + i) % s.order.length]!).find((p) => alive(s).includes(p))!;
  return { ...s, current: next, round: s.round + 1, until: ctx.now + s.seconds * 1000 };
}
/** One left, or nobody has played for two whole rounds: over with the points so far. */
function over(s: State): State | null {
  const left = alive(s);
  if (left.length > 1 && s.idle < 2 * left.length) return null;
  const last = left.length === 1 ? left[0]! : null;
  return { ...s, phase: 'done', scores: last ? { ...s.scores, [last]: s.scores[last]! + WORD_SURVIVOR_BONUS } : s.scores };
}

export const wordChainEngine: RefereeGame<State> = {
  id: 'word_chain',

  init(players, settings: Settings, ctx) {
    const lang: WordLang = settings.lang === 'en' ? 'en' : 'tr';
    const start = WORDS[lang].filter((w) => w.length >= 4 && w.length <= 7);
    const first = start[Math.floor(ctx.rand() * start.length)]!;
    const order = shuffled(players, ctx.rand);
    const seconds = Number(settings.seconds) || 25;
    return step({
      lang, seconds, max: Number(settings.max_words) || 30, order, gone: [], current: order[0]!, words: [{ w: first, by: null }], required: nextLetter(lang, first),
      lives: Object.fromEntries(players.map((p) => [p, Number(settings.lives) || 2])), scores: zeroScores(players), idle: 0, phase: 'turn', round: 1, until: ctx.now + seconds * 1000,
    }, 'GAME_STARTED');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'word') throw new RuleError('invalid_action');
    if (s.phase !== 'turn') throw new RuleError('wrong_phase');
    if (actor !== s.current) throw new RuleError('not_your_turn');
    if (typeof a.word !== 'string' || a.word.length > 100) throw new RuleError('invalid_word');
    const w = normalizeWord(s.lang, a.word);
    if (!isWellFormed(s.lang, w)) throw new RuleError('invalid_word');
    if (!w.startsWith(s.required) && !anyLetter(s)) throw new RuleError('wrong_letter');
    if (used(s).has(w)) throw new RuleError('word_used');
    if (!DICTIONARY[s.lang].has(w)) throw new RuleError('unknown_word');
    const n: State = { ...s, words: [...s.words, { w, by: actor }], required: nextLetter(s.lang, w), scores: { ...s.scores, [actor]: s.scores[actor]! + wordPoints(w) }, idle: 0 };
    return step(n.words.length > n.max ? { ...n, phase: 'done' } : pass(n, ctx), 'WORD_PLAYED');
  },

  timeout(s, ctx) {
    const n: State = { ...s, lives: { ...s.lives, [s.current]: Math.max(0, s.lives[s.current]! - 1) }, idle: s.idle + 1 };
    return step(over(n) ?? pass(n, ctx), 'TURN_TIMEOUT');
  },

  leave(s, actor, ctx) {
    const n: State = { ...s, gone: [...s.gone, actor], lives: { ...s.lives, [actor]: 0 } };
    return step(alive(n).length <= 1 ? over(n)! : s.current === actor ? pass(n, ctx) : n, 'PLAYER_LEFT');
  },

  view(s): View {
    return {
      lang: s.lang, seconds: s.seconds, max_words: s.max, order: s.order, current: s.current, required: s.required, any_letter: s.phase === 'turn' && anyLetter(s), played: s.words.length - 1,
      words: s.words.slice(-SHOWN), lives: s.lives,
    };
  },

  think: (_raw, _me, level, rand) => (level === 'easy' ? 5000 : 3000) + rand() * 4500,

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.current !== me || !(v.lives[me]! > 0) || v.played >= v.max_words) return null;
    const known = new Set(v.words.map((x) => x.w));
    // The board shows the last words only; one from before is refused and another one is tried.
    const fit = WORDS[v.lang].filter((w) => (v.any_letter || w.startsWith(v.required)) && !known.has(w));
    if (fit.length === 0) return null;
    const pick = () => fit[Math.floor(rand() * fit.length)]!;
    const [x, y] = [pick(), pick()];
    return { type: 'word', word: level === 'hard' && y.length > x.length ? y : x };
  },
};
