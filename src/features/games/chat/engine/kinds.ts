import { wordLanguage } from '../../engine/wordLanguage.ts';
import type { Settings } from '../../referee/types.ts';

/**
 * The games of a chat (docs/CHAT-GAMES.md). The server has the same list (`chat_game_kinds`; a test compares them).
 *  solo  everybody plays the same course alone when they like, the scores are compared;
 *  turn  two people in turn on one board, a day for every turn;
 *  live  both at once in a room of their own.
 */
export type ChatGameKind = 'solo' | 'turn' | 'live';

/** What whoever starts a game says about it: the language of its words (the app's own), or a topic. */
export type ChatPick = 'lang' | 'category';
export type Picks = Partial<Record<ChatPick, string>>;
export interface ChatGameDef { id: string; kind: ChatGameKind; maxSeats: number; settings: Settings; picks?: readonly ChatPick[]; /** A finished round is not shown again: it would tell what is asked. */ secret?: true }

export const CHAT_GAMES: readonly ChatGameDef[] = [
  { id: 'hoops', kind: 'solo', maxSeats: 6, settings: { racks: 1, seconds: 30, aid: 'normal', moving: 'off' } },
  { id: 'golf', kind: 'solo', maxSeats: 6, settings: { holes: 1, course: 'mixed', seconds: 120 } },
  { id: 'bowling', kind: 'solo', maxSeats: 6, settings: { frames: 3, seconds: 60, oil: 'house', rails: 'off' } },
  { id: 'trivia', kind: 'solo', maxSeats: 6, settings: { category: 'mixed', rounds: 5, seconds: 15 }, picks: ['category'], secret: true },
  { id: 'categories', kind: 'solo', maxSeats: 6, settings: { lang: 'tr', sheet: 'classic', rounds: 1, seconds: 90 }, picks: ['lang'], secret: true },
  { id: 'memory', kind: 'solo', maxSeats: 6, settings: { difficulty: 'medium', seconds: 60 } },
  { id: 'word_chain', kind: 'turn', maxSeats: 2, settings: { lang: 'tr', seconds: 60, lives: 1, max_words: 20 }, picks: ['lang'] },
  { id: 'sketch', kind: 'turn', maxSeats: 2, settings: { lang: 'tr', words: 'mixed', rounds: 1, seconds: 80 }, picks: ['lang'] },
  { id: 'fourup', kind: 'turn', maxSeats: 2, settings: { rounds: 1, columns: 7, seconds: 90 } },
  { id: 'battleship', kind: 'turn', maxSeats: 2, settings: { mode: 'salvo', again: 'off', seconds: 60 } },
  { id: 'pool', kind: 'turn', maxSeats: 2, settings: { mode: 'eight', frames: 1, guide: 'long', call: 'off', seconds: 60 } },
  { id: 'chess', kind: 'turn', maxSeats: 2, settings: { minutes: 0, bonus: 0 } },
  { id: 'checkers', kind: 'turn', maxSeats: 2, settings: { rules: 'turkish', seconds: 90 } },
  { id: 'mangala', kind: 'turn', maxSeats: 2, settings: { sets: 1, seconds: 90 } },
  { id: 'hockey', kind: 'live', maxSeats: 2, settings: { map: 'surprise', goals: 5, length: 90, speed: 'normal', extras: 'on' } },
  { id: 'headball', kind: 'live', maxSeats: 2, settings: { map: 'surprise', length: 60, goals: 5, extras: 'on' } },
];

/** What to say when this game is started: the app's language, and the topic somebody chose. */
export function picksFor(gameId: string, lang: string, topic: string | null): Picks | null {
  const picks = chatGame(gameId)?.picks ?? [];
  const out: Picks = { ...(picks.includes('lang') ? { lang: wordLanguage(lang) } : {}), ...(picks.includes('category') && topic ? { category: topic } : {}) };
  return Object.keys(out).length > 0 ? out : null;
}

export const chatGame = (id: string): ChatGameDef | null => CHAT_GAMES.find((g) => g.id === id) ?? null;

/** Games that are played in chats only (and at the machines of the arcade): the Games page does not show them any more. */
export const CHAT_ONLY: ReadonlySet<string> = new Set(['hoops', 'golf', 'hockey']);
export const notChatOnly = (g: { id: string }): boolean => !CHAT_ONLY.has(g.id);

/** The points of a cleared board of Hafıza that took more moves than count: 8 pairs, no bonus (memory/rules.ts). */
const MEMORY_CLEARED = 800;
const MEMORY_MOST = 48;

/**
 * What people read as the score: golf counts strokes and Hafıza moves (fewer is better), everything else points. The engines give 9 minus the strokes of
 * the hole, and ten points for every move saved. Null: the board was not cleared.
 */
export function shownScore(gameId: string, score: number): number | null {
  if (gameId === 'golf') return 9 - score;
  if (gameId === 'memory') return score < MEMORY_CLEARED ? null : MEMORY_MOST - (score - MEMORY_CLEARED) / 10;
  return score;
}
