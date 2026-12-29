import type { Settings } from '../../referee/types.ts';

/**
 * The games of a chat (docs/CHAT-GAMES.md). The server has the same list (`chat_game_kinds`; a test compares them).
 *  solo  everybody plays the same course alone when they like, the scores are compared;
 *  turn  two people in turn on one board, a day for every turn;
 *  live  both at once in a room of their own.
 */
export type ChatGameKind = 'solo' | 'turn' | 'live';

export interface ChatGameDef { id: string; kind: ChatGameKind; maxSeats: number; settings: Settings }

export const CHAT_GAMES: readonly ChatGameDef[] = [
  { id: 'hoops', kind: 'solo', maxSeats: 6, settings: { racks: 1, seconds: 30, aid: 'normal', moving: 'off' } },
  { id: 'golf', kind: 'solo', maxSeats: 6, settings: { holes: 1, course: 'mixed', seconds: 120 } },
  { id: 'bowling', kind: 'solo', maxSeats: 6, settings: { frames: 3, seconds: 60, oil: 'house', rails: 'off' } },
  { id: 'fourup', kind: 'turn', maxSeats: 2, settings: { rounds: 1, columns: 7, seconds: 90 } },
  { id: 'battleship', kind: 'turn', maxSeats: 2, settings: { mode: 'salvo', again: 'off', seconds: 60 } },
  { id: 'pool', kind: 'turn', maxSeats: 2, settings: { mode: 'eight', frames: 1, guide: 'long', call: 'off', seconds: 60 } },
  { id: 'hockey', kind: 'live', maxSeats: 2, settings: { goals: 5, length: 90, speed: 'normal', extras: 'on' } },
  { id: 'headball', kind: 'live', maxSeats: 2, settings: { length: 60, goals: 5, extras: 'on' } },
];

export const chatGame = (id: string): ChatGameDef | null => CHAT_GAMES.find((g) => g.id === id) ?? null;

/** Games that are played in chats only (and at the machines of the arcade): the Games page does not show them any more. */
export const CHAT_ONLY: ReadonlySet<string> = new Set(['hoops', 'golf', 'hockey']);
export const notChatOnly = (g: { id: string }): boolean => !CHAT_ONLY.has(g.id);

/** What people read as the score: golf counts strokes (fewer is better), everything else points. The engine's points are 9 minus the strokes of the hole. */
export const shownScore = (gameId: string, score: number): number => (gameId === 'golf' ? 9 - score : score);
