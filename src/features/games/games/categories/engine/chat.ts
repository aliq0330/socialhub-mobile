import { RuleError, type RefereeGame, type Settings, type Step } from '../../../referee/types.ts';

import { GRACE_MS, MAX_WORD, SHEETS, fits, type Column, type View } from './engine.ts';
import { fold, knows } from './knowledge.ts';

/**
 * İsim Şehir in a chat (docs/CHAT-GAMES.md): everybody fills the same sheet with the same letter alone, in their own time. The words are compared by the
 * database when all have played (`_chat_sheets_compare`): 20 for the only word of a column, 10 for one nobody else has, 5 for a shared one and for one
 * the lists do not know. Nobody sits together to judge, so the lists do; that is why this runs on the server only.
 */
/** Letters with enough words in every column. */
const EASY: Readonly<Record<'tr' | 'en', string>> = { tr: 'ABCÇDEFGHİKLMNOPRSŞTUYZ', en: 'ABCDEFGHLMNOPRSTW' };

export interface Written { word: string; key: string; fits: boolean; known: boolean }
interface State {
  player: string;
  lang: 'tr' | 'en';
  columns: Column[];
  letter: string;
  seconds: number;
  phase: 'write' | 'grace' | 'done';
  words: string[];
  until: number;
  /** For the database: what stands on the finished sheet. */
  sheet: Written[] | null;
}

const step = (s: State, event: string): Step<State> => ({ state: s, phase: s.phase, round: 1, scores: { [s.player]: 0 }, event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.until });
const finish = (s: State): State => ({
  ...s, phase: 'done', sheet: s.columns.map((c, i) => { const word = s.words[i]!; return { word, key: fold(word, s.lang), fits: fits(word, s.letter, s.lang), known: knows(s.lang, c, word) }; }),
});
const clean = (v: unknown): string => {
  const w = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_WORD) : '';
  return /^[\p{L}\p{M}' .-]*$/u.test(w) ? w : '';
};

export const categoriesInChat: RefereeGame<State> = {
  id: 'categories',

  init(players, settings: Settings, ctx) {
    const lang = settings.lang === 'en' ? 'en' : 'tr';
    const columns = [...(SHEETS[String(settings.sheet)] ?? SHEETS.classic!)];
    const letters = [...EASY[lang]];
    const seconds = Number(settings.seconds) || 90;
    return step({ player: players[0]!, lang, columns, letter: letters[Math.floor(ctx.rand() * letters.length)]!, seconds, phase: 'write', words: columns.map(() => ''), until: ctx.now + seconds * 1000, sheet: null }, 'LETTER');
  },

  act(s, _actor, a) {
    if (a.type !== 'sheet' && a.type !== 'stop') throw new RuleError('invalid_action');
    if (s.phase === 'done') throw new RuleError('wrong_phase');
    if (!Array.isArray(a.words) || a.words.length !== s.columns.length) throw new RuleError('invalid_action');
    const n: State = { ...s, words: a.words.map(clean) };
    return a.type === 'stop' ? step(finish(n), 'STOPPED') : step(n, 'SHEET');
  },

  // The last letters are still on their way when the bell rings.
  timeout: (s, ctx) => (s.phase === 'write' ? step({ ...s, phase: 'grace', until: ctx.now + GRACE_MS }, 'TIME_UP') : step(finish(s), 'FINISHED')),
  leave: (s) => step(finish(s), 'PLAYER_OUT'),

  view(s): View {
    return {
      lang: s.lang, columns: s.columns, rounds: 1, round: 1, seconds: s.seconds, phase: s.phase, letter: s.letter, used: [s.letter], players: [s.player], gone: [], stoppedBy: null, mine: s.words,
      filled: { [s.player]: s.words.filter((w) => w !== '').length }, sheets: null, points: null, book: null, against: {}, ready: [], total: { [s.player]: 0 }, alone: true,
    };
  },
};
