import { RuleError, int, shuffled, zeroScores, type RefAction, type RefereeContext, type RefereeGame, type Settings, type Step } from '../../../referee/types.ts';
import { TRIVIA_REVEAL_MS, triviaPoints } from '../rules.ts';

import { QUESTIONS } from './questions.ts';

/**
 * Bil Bakalım: everybody answers the same question at the same time; the answer is shown when all have answered or the time is up. Runs only on the
 * server (docs/GAME-REFEREE.md): the questions with their answers never reach a phone. The views have the names the screen always got.
 */
type Phase = 'question' | 'reveal' | 'done';
interface State {
  players: string[];
  gone: string[];
  /** Places in `QUESTIONS`. */
  asked: number[];
  /** Order of the four choices, new for every question of every match: perms[i][k] = which choice stands at place k. */
  perms: number[][];
  i: number;
  seconds: number;
  phase: Phase;
  from: number;
  until: number;
  /** The place each player touched, and what it brought. */
  answers: Record<string, { c: number; pts: number }>;
  scores: Record<string, number>;
  correct: Record<string, number>;
}
export interface View {
  index: number;
  total: number;
  seconds: number;
  category: string;
  question: { tr: string; en: string };
  choices: { tr: string; en: string }[];
  answered: string[];
  my_choice: number | null;
  my_points: number | null;
  correct: number | null;
  answers: State['answers'] | null;
  correct_counts: Record<string, number>;
}

/** While a question is open the points stand as before it: a jump would give the answer away. */
const shown = (s: State, m: Record<string, number>, of: (pts: number) => number): Record<string, number> =>
  s.phase === 'question' ? Object.fromEntries(Object.entries(m).map(([p, n]) => [p, n - of(s.answers[p]?.pts ?? 0)])) : m;

const step = (s: State, event: string): Step<State> => ({
  state: s, phase: s.phase, round: s.i + 1, scores: shown(s, s.scores, (x) => x), event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.until,
});
const allIn = (s: State): boolean => s.players.every((p) => s.gone.includes(p) || p in s.answers);
const ask = (s: State, i: number, ctx: RefereeContext): State => ({ ...s, i, phase: 'question', answers: {}, from: ctx.now, until: ctx.now + s.seconds * 1000 });
const reveal = (s: State, ctx: RefereeContext): State => ({ ...s, phase: 'reveal', until: ctx.now + TRIVIA_REVEAL_MS });

/**
 * The questions of a match: one of a kind (capitals, inventors ..) while there are kinds left, none of `avoid` (places in QUESTIONS with commas: what
 * a chat was asked lately) while there are others, and the easy ones first.
 */
function choose(category: string, rounds: number, avoid: string, ctx: RefereeContext): number[] {
  const lately = new Set(avoid.split(',').filter(Boolean).map(Number));
  const bank = shuffled(QUESTIONS.map((_, i) => i).filter((i) => category === 'mixed' || QUESTIONS[i]![0] === category), ctx.rand);
  const order = [...bank.filter((i) => !lately.has(i)), ...bank.filter((i) => lately.has(i))];
  const kinds = new Set<string>();
  const out: number[] = [];
  const rest: number[] = [];
  for (const i of order) {
    const [group, , , , , , , kind] = QUESTIONS[i]!;
    const key = `${group} ${kind}`;
    if (kinds.has(key) || lately.has(i)) rest.push(i);
    else { kinds.add(key); out.push(i); }
  }
  return [...out, ...rest].slice(0, rounds).sort((a, b) => QUESTIONS[a]![6] - QUESTIONS[b]![6]);
}

export const triviaEngine: RefereeGame<State> = {
  id: 'trivia',

  init(players, settings: Settings, ctx) {
    const category = String(settings.category ?? 'mixed');
    const asked = choose(category, Number(settings.rounds) || 10, String(settings.avoid ?? ''), ctx);
    const s: State = {
      players: [...players], gone: [], asked, perms: asked.map(() => shuffled([0, 1, 2, 3], ctx.rand)), i: 0, seconds: Number(settings.seconds) || 15, phase: 'question', from: ctx.now, until: ctx.now,
      answers: {}, scores: zeroScores(players), correct: zeroScores(players),
    };
    return step(ask(s, 0, ctx), 'ROUND_STARTED');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'answer') throw new RuleError('invalid_action');
    // The clock ran out while the answer was on its way.
    if (s.phase === 'reveal' && !(actor in s.answers)) throw new RuleError('too_late');
    if (s.phase !== 'question') throw new RuleError('wrong_phase');
    if (actor in s.answers) throw new RuleError('already_answered');
    const c = int(a.choice, 0, 3);
    const ok = s.perms[s.i]![c] === QUESTIONS[s.asked[s.i]!]![1];
    const pts = triviaPoints(ok, ctx.now - s.from, s.seconds);
    const n: State = { ...s, answers: { ...s.answers, [actor]: { c, pts } }, scores: { ...s.scores, [actor]: s.scores[actor]! + pts }, correct: { ...s.correct, [actor]: s.correct[actor]! + (ok ? 1 : 0) } };
    return allIn(n) ? step(reveal(n, ctx), 'ROUND_ENDED') : step(n, 'ANSWER_SUBMITTED');
  },

  timeout(s, ctx) {
    if (s.phase === 'question') return step(reveal(s, ctx), 'ROUND_ENDED');
    if (s.i + 1 >= s.asked.length) return step({ ...s, phase: 'done' }, 'ROUNDS_FINISHED');
    return step(ask(s, s.i + 1, ctx), 'ROUND_STARTED');
  },

  leave(s, actor, ctx) {
    const n: State = { ...s, gone: [...s.gone, actor] };
    // Nobody is left to play against: the match is over.
    if (n.players.filter((p) => !n.gone.includes(p)).length < 2) return step({ ...n, phase: 'done' }, 'PLAYER_LEFT');
    return n.phase === 'question' && allIn(n) ? step(reveal(n, ctx), 'ROUND_ENDED') : step(n, 'PLAYER_LEFT');
  },

  view(s, viewer): View {
    const [category, answer, tr, en, choicesTr, choicesEn] = QUESTIONS[s.asked[s.i]!]!;
    const perm = s.perms[s.i]!;
    const open = s.phase === 'question';
    const mine = viewer === null ? undefined : s.answers[viewer];
    return {
      index: s.i, total: s.asked.length, seconds: s.seconds, category, question: { tr, en }, choices: perm.map((k) => ({ tr: choicesTr[k]!, en: choicesEn[k]! })),
      answered: Object.keys(s.answers), my_choice: mine?.c ?? null, my_points: open ? null : (mine?.pts ?? null),
      // The right place and everybody's choice only after the answers are locked.
      correct: open ? null : perm.indexOf(answer), answers: open ? null : s.answers, correct_counts: shown(s, s.correct, (x) => (x > 0 ? 1 : 0)),
    };
  },

  think: (raw, _me, _level, rand) => 2200 + rand() * Math.min(5500, (raw as View).seconds * 350),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.correct !== null || v.answered.includes(me)) return null;
    const q = QUESTIONS.find((x) => x[2] === v.question.tr);
    const right = q ? v.choices.findIndex((c) => c.tr === q[4][q[1]]) : -1;
    const knows = rand() < (level === 'easy' ? 0.45 : level === 'medium' ? 0.65 : 0.85);
    return { type: 'answer', choice: knows && right >= 0 ? right : Math.floor(rand() * 4) };
  },
};
