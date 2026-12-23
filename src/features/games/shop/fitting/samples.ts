import type { Person, RoomSnapshot, SessionSnapshot } from '../../engine/types';

/**
 * A moment of the three games whose rules live in the database (they have no referee on the phone), for the fitting room: the server's own
 * shape of a session, so the real view draws it. A touch changes only this sample.
 */
type Raw = Record<string, unknown>;
export interface Sample { phase: string; view: Raw; settings: Raw; scores: number[] }

/** The words of the sample question, in the language of the app (`gameShop.sample`). */
export type SampleWord = 'question' | 'a' | 'b' | 'c' | 'd';
type Say = (word: SampleWord) => string;

export const SAMPLES: Readonly<Record<string, (ids: readonly string[], say: Say) => Sample>> = {
  trivia: (ids, say) => { const both = (word: SampleWord) => ({ tr: say(word), en: say(word) }); return {
    phase: 'question', scores: [420, 380, 295, 210], settings: {},
    view: {
      index: 4, total: 10, seconds: 15, category: 'geography', question: both('question'),
      choices: [both('a'), both('b'), both('c'), both('d')], answered: [ids[1], ids[3]], my_choice: null, my_points: null, correct: null, answers: null,
      correct_counts: { [ids[0]!]: 4, [ids[1]!]: 4, [ids[2]!]: 3, [ids[3]!]: 2 },
    },
  }; },
  memory: (ids) => ({
    phase: 'pick', scores: [30, 20], settings: { grid: '4x4' },
    view: {
      cols: 4, rows: 4, current: ids[0], order: [ids[0], ids[1]], left: 5, pairs: { [ids[0]!]: 2, [ids[1]!]: 1 }, moves: { [ids[0]!]: 4, [ids[1]!]: 3 }, seconds: 20,
      cards: [0, 1, 2, 3, 1, 4, 0, 5, 6, 2, 7, 3, 5, 6, 4, 7].map((symbol) => (symbol < 3 ? { state: 'matched', symbol, owner: symbol === 1 ? ids[1] : ids[0] } : { state: 'down', symbol: null, owner: null })),
    },
  }),
  word_chain: (ids) => ({
    phase: 'turn', scores: [34, 28, 21], settings: { lives: 3 },
    view: {
      lang: 'tr', seconds: 25, max_words: 30, order: ids.slice(0, 3), current: ids[0], required: 'n', any_letter: false, played: 7,
      words: ['deniz', 'zeytin', 'nar', 'rüzgar', 'roman', 'nehir', 'rehin'].map((w, i) => ({ w, by: i === 0 ? null : ids[(i - 1) % 3] })), lives: { [ids[0]!]: 3, [ids[1]!]: 2, [ids[2]!]: 3 },
    },
  }),
};
const HIDDEN = [0, 1, 2, 3, 1, 4, 0, 5, 6, 2, 7, 3, 5, 6, 4, 7];

/** What a touch does to the sample; `later` is the state a moment after it (the answer is taken back, the tile turns over again). */
export function touch(gameId: string, s: Sample, action: { type: string; [k: string]: unknown }, me: string): { now: Sample; later: Sample } | null {
  if (gameId === 'trivia' && action.type === 'answer' && s.phase === 'question') {
    const right = action.choice === 1;
    return { now: { ...s, phase: 'reveal', view: { ...s.view, my_choice: action.choice, my_points: right ? 130 : 0, correct: 1, answers: { [me]: { c: action.choice, pts: right ? 130 : 0 } } } }, later: s };
  }
  if (gameId === 'memory' && action.type === 'flip') {
    const i = Number(action.index);
    const cards = s.view.cards as Raw[];
    if (cards[i]?.state !== 'down') return null;
    return { now: { ...s, view: { ...s.view, cards: cards.map((c, n) => (n === i ? { state: 'up', symbol: HIDDEN[i], owner: null } : c)) } }, later: s };
  }
  return null;
}

/** The sample as the snapshot of a room. */
export function sampleRoom(gameId: string, s: Sample, people: readonly Person[], version: number, until: number): { snapshot: RoomSnapshot; session: SessionSnapshot } {
  const at = new Date(0).toISOString();
  const me = people[0]!;
  const ids = people.map((p) => p.id);
  const session: SessionSnapshot = {
    id: 'sample', status: 'in_progress', phase: s.phase, round: 1, version, deadline: new Date(until).toISOString(), startedAt: at, completedAt: null, players: [...people], active: ids,
    scores: Object.fromEntries(ids.map((id, i) => [id, s.scores[i] ?? 0])), view: s.view,
  };
  return {
    session,
    snapshot: {
      serverNow: at,
      room: {
        id: 'sample', gameId, name: '', visibility: 'private', status: 'in_progress', host: me, hostId: me.id, minPlayers: 2, maxPlayers: people.length, allowSpectators: false, settings: s.settings,
        source: 'manual', stake: 0, players: people.length, code: null, venueRoomId: null, createdAt: at,
      },
      me: { role: 'player', status: 'joined', isReady: true },
      participants: people.map((p) => ({ user: p, userId: p.id, role: 'player', isReady: true, online: true, joinedAt: at })),
      session, results: [], lobby: { autoStartAt: null, raw: {} },
    },
  };
}
