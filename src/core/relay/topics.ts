/**
 * Topics of the relay: small groups of phones that show each other live pictures. The names are the ones the database already decides about:
 *
 *   `game:<room>:ghost`          the other racers of a race (`can_use_subway_ghost`): every player sends and receives
 *   `game:<room>:lobby`          the people who wait in a game's lobby (`can_use_game_topic` of the room): each sends only their own place
 *   `crew:<group>:stage`         a group before a game (`can_use_crew_topic`): emotes and dances, each in their own name
 *   `game:<room>:draw:<drawer>`  a live drawing (`can_use_draw_topic`): only the drawer sends, the people of the room receive
 *
 * and the topics that carry hints of the database (`hints.ts`); phones only listen there, apart from "typing" in a conversation:
 *
 *   `chat:<conversation>`        messages, reactions, receipts, typing (`can_use_chat_topic`)
 *   `inbox:<user>`               one person's own news (`can_use_chat_topic`)
 *   `game:<room>`                a game room or a turn-based game changed (`can_use_game_topic`)
 *   `crew:<group>`               a group before a game: its chat, and that something about it changed (`can_use_crew_topic`)
 *   `room:<room>:chat`           the chat of a venue (`can_use_room_channel`)
 *
 *   phone -> relay   ['x', packet] ['a', accessToken]        relay -> phone   ['x', packet]
 *
 * Shared by the app and `server/rooms/`. Pure: relative imports only.
 */
import { isOwnTyping } from './hints.ts';
import { MAX_TOKEN_FRAME_BYTES, isToken, isUuid, readPair } from './wire.ts';

export type Topic =
  | { kind: 'ghost'; room: string }
  | { kind: 'lobby'; room: string }
  | { kind: 'draw'; room: string; drawer: string }
  | { kind: 'chat'; conversation: string }
  | { kind: 'inbox'; user: string }
  | { kind: 'game'; room: string }
  | { kind: 'venue'; room: string }
  | { kind: 'crew'; crew: string }
  | { kind: 'crowd'; crew: string };

/** Topics filled by the database. */
export const isHintTopic = (topic: Topic): boolean => topic.kind !== 'ghost' && topic.kind !== 'lobby' && topic.kind !== 'draw' && topic.kind !== 'crowd';

export function parseTopic(text: string): Topic | null {
  const [first, room, kind, drawer, ...rest] = text.split(':');
  if (!room || !isUuid(room) || rest.length > 0) return null;
  if (kind === undefined) {
    if (first === 'chat') return { kind: first, conversation: room };
    if (first === 'inbox') return { kind: first, user: room };
    if (first === 'crew') return { kind: first, crew: room };
    return first === 'game' ? { kind: first, room } : null;
  }
  if (first === 'room') return kind === 'chat' && drawer === undefined ? { kind: 'venue', room } : null;
  if (first === 'crew') return kind === 'stage' && drawer === undefined ? { kind: 'crowd', crew: room } : null;
  if (first !== 'game') return null;
  if ((kind === 'ghost' || kind === 'lobby') && drawer === undefined) return { kind, room };
  if (kind === 'draw' && drawer !== undefined && isUuid(drawer)) return { kind, room, drawer };
  return null;
}

/** Longest frame of a topic. A whole sheet of a drawing has up to 30 000 numbers of at most four digits (`sketch/view/ink.ts`). */
export const MAX_TOPIC_FRAME = { ghost: 4096, lobby: 300, draw: 200_000, chat: 200, inbox: 0, game: 0, venue: 0, crew: 0, crowd: 200 } as const;

export type TopicFrame = { kind: 'x' } | { kind: 'a'; token: string };

/** What the relay accepts from a phone. A ghost or a body in a lobby names its person (`u`), and it must be the sender; a drawing is taken from its drawer only; hints from nobody. */
export function readTopicFrame(text: string, topic: Topic, userId: string): TopicFrame | null {
  if (text.length > Math.max(MAX_TOPIC_FRAME[topic.kind], MAX_TOKEN_FRAME_BYTES)) return null;
  const pair = readPair(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'a') return isToken(value) ? { kind, token: value } : null;
  if (kind !== 'x' || text.length > MAX_TOPIC_FRAME[topic.kind] || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const mine =
    topic.kind === 'draw' ? topic.drawer === userId : topic.kind === 'ghost' || topic.kind === 'lobby' || topic.kind === 'crowd' ? (value as { u?: unknown }).u === userId : topic.kind === 'chat' && isOwnTyping(value, userId);
  return mine ? { kind } : null;
}
