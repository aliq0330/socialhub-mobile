import { RuleError, int, shuffled, zeroScores, type RefAction, type RefereeContext, type RefereeGame, type Settings, type Step } from '../../../referee/types.ts';
import { MEMORY_MISMATCH_MS, MEMORY_PAIR_POINTS, boardSize, soloBonus, type MemoryDifficulty } from '../rules.ts';

/**
 * Hafıza: one board for everybody. Two cards a turn; a pair scores and plays on, a miss stays open for a moment and passes the turn. The face of a card
 * that lies down never leaves the server.
 */
interface State {
  cols: number;
  rows: number;
  deck: number[];
  owners: (string | null)[];
  flipped: number[];
  order: string[];
  gone: string[];
  current: string;
  scores: Record<string, number>;
  pairs: Record<string, number>;
  moves: Record<string, number>;
  left: number;
  /** Turns in a row that ran out. */
  idle: number;
  seconds: number;
  phase: 'pick' | 'mismatch' | 'done';
  round: number;
  until: number;
  /** The last cards that were turned over, newest last. */
  recent: number[];
}
export interface View {
  cols: number;
  rows: number;
  current: string;
  order: string[];
  left: number;
  pairs: Record<string, number>;
  moves: Record<string, number>;
  seconds: number;
  cards: { state: 'matched' | 'up' | 'down'; symbol: number | null; owner: string | null }[];
  /** What everybody has just seen (card, symbol): the memory of the computer that plays for a lost line. */
  recent: [number, number][];
}
const REMEMBERED = 6;

const step = (s: State, event: string): Step<State> => ({ state: s, phase: s.phase, round: s.round, scores: s.scores, event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.until });
const plus = (m: Record<string, number>, p: string, n: number) => ({ ...m, [p]: m[p]! + n });
function pass(s: State, ctx: RefereeContext): State {
  const from = s.order.indexOf(s.current);
  const next = s.order.map((_, i) => s.order[(from + 1 + i) % s.order.length]!).find((p) => !s.gone.includes(p)) ?? s.current;
  return { ...s, flipped: [], current: next, phase: 'pick', round: s.round + 1, until: ctx.now + s.seconds * 1000 };
}

export const memoryEngine: RefereeGame<State> = {
  id: 'memory',

  init(players, settings: Settings, ctx) {
    const { cols, rows, pairs } = boardSize((settings.difficulty as MemoryDifficulty | undefined) ?? 'medium');
    const order = shuffled(players, ctx.rand);
    const seconds = Number(settings.seconds) || 20;
    return step({
      cols, rows, deck: shuffled(Array.from({ length: pairs * 2 }, (_, i) => i % pairs), ctx.rand), owners: Array.from({ length: pairs * 2 }, () => null), flipped: [], order, gone: [], current: order[0]!,
      scores: zeroScores(players), pairs: zeroScores(players), moves: zeroScores(players), left: pairs, idle: 0, seconds, phase: 'pick', round: 1, until: ctx.now + seconds * 1000, recent: [],
    }, 'GAME_STARTED');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'flip') throw new RuleError('invalid_action');
    if (s.phase !== 'pick') throw new RuleError('wrong_phase');
    if (actor !== s.current) throw new RuleError('not_your_turn');
    const at = int(a.index, 0, s.deck.length - 1);
    if (s.owners[at] !== null || s.flipped.includes(at)) throw new RuleError('card_taken');
    const n: State = { ...s, idle: 0, flipped: [...s.flipped, at], recent: [...s.recent.filter((i) => i !== at), at].slice(-REMEMBERED) };
    if (n.flipped.length === 1) return step(n, 'CARD_FLIPPED');
    const [x, y] = n.flipped as [number, number];
    n.moves = plus(n.moves, actor, 1);
    if (n.deck[x] !== n.deck[y]) return step({ ...n, phase: 'mismatch', until: ctx.now + MEMORY_MISMATCH_MS }, 'MISMATCH');
    n.owners = n.owners.map((o, i) => (i === x || i === y ? actor : o));
    n.flipped = [];
    n.recent = n.recent.filter((i) => i !== x && i !== y);
    n.pairs = plus(n.pairs, actor, 1);
    n.scores = plus(n.scores, actor, MEMORY_PAIR_POINTS);
    n.left -= 1;
    if (n.left > 0) return step({ ...n, until: ctx.now + n.seconds * 1000 }, 'PAIR_FOUND');
    if (n.order.length === 1) n.scores = plus(n.scores, actor, soloBonus(n.pairs[actor]!, n.moves[actor]!));
    return step({ ...n, phase: 'done' }, 'PAIR_FOUND');
  },

  timeout(s, ctx) {
    if (s.phase === 'mismatch') return step(pass(s, ctx), 'TURN_CHANGED');
    const n: State = { ...s, idle: s.idle + 1 };
    // Two whole rounds without a move: over with the points so far.
    if (n.idle >= 2 * n.order.filter((p) => !n.gone.includes(p)).length) return step({ ...n, flipped: [], phase: 'done' }, 'TURN_TIMEOUT');
    return { ...step(pass(n, ctx), 'TURN_TIMEOUT'), slept: s.current };
  },

  leave(s, actor, ctx) {
    const n: State = { ...s, gone: [...s.gone, actor] };
    // Nobody is left to play against: the match is over.
    if (n.order.filter((p) => !n.gone.includes(p)).length < 2) return step({ ...n, flipped: [], phase: 'done' }, 'PLAYER_LEFT');
    return step(s.current === actor ? pass(n, ctx) : n, 'PLAYER_LEFT');
  },

  view(s): View {
    return {
      cols: s.cols, rows: s.rows, current: s.current, order: s.order, left: s.left, pairs: s.pairs, moves: s.moves, seconds: s.seconds,
      cards: s.deck.map((symbol, i) => {
        const owner = s.owners[i]!;
        const up = owner !== null || s.flipped.includes(i);
        return { state: owner !== null ? 'matched' : up ? 'up' : 'down', symbol: up ? symbol : null, owner };
      }),
      recent: s.recent.map((i) => [i, s.deck[i]!]),
    };
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    // Somebody playing alone wants to find the pairs alone.
    if (v.current !== me || v.order.length === 1 || v.left === 0) return null;
    const up = v.cards.findIndex((c) => c.state === 'up');
    if (v.cards.filter((c) => c.state === 'up').length > 1) return null;
    const known = level === 'easy' ? [] : v.recent.filter(([i]) => v.cards[i]!.state === 'down');
    const down = v.cards.map((_, i) => i).filter((i) => v.cards[i]!.state === 'down');
    const flip = (index: number): RefAction => ({ type: 'flip', index });
    const mate = up >= 0 ? known.find(([, x]) => x === v.cards[up]!.symbol) : known.find(([i, x]) => known.some(([j, y]) => i !== j && x === y));
    if (mate) return flip(mate[0]);
    // Something new, not a card whose face is still in mind.
    const fresh = down.filter((i) => !known.some(([j]) => i === j));
    const from = fresh.length > 0 ? fresh : down;
    return flip(from[Math.floor(rand() * from.length)]!);
  },
};
