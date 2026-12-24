/**
 * Topics of the relay: small groups of phones that show each other live pictures. The names are the ones the database already decides about:
 *
 *   `game:<room>:ghost`          the other racers of a race (`can_use_subway_ghost`): every player sends and receives
 *   `game:<room>:draw:<drawer>`  a live drawing (`can_use_draw_topic`): only the drawer sends, the people of the room receive
 *
 *   phone -> relay   ['x', packet] ['a', accessToken]        relay -> phone   ['x', packet]
 *
 * Shared by the app and `server/rooms/`. Pure: relative imports only.
 */
import { MAX_TOKEN_FRAME_BYTES, isToken, isUuid, readPair } from './wire.ts';

export type Topic = { kind: 'ghost'; room: string } | { kind: 'draw'; room: string; drawer: string };

export function parseTopic(text: string): Topic | null {
  const [game, room, kind, drawer, ...rest] = text.split(':');
  if (game !== 'game' || !room || !isUuid(room) || rest.length > 0) return null;
  if (kind === 'ghost' && drawer === undefined) return { kind, room };
  if (kind === 'draw' && drawer !== undefined && isUuid(drawer)) return { kind, room, drawer };
  return null;
}

/** Longest frame of a topic. A whole sheet of a drawing has up to 30 000 numbers of at most four digits (`sketch/view/ink.ts`). */
export const MAX_TOPIC_FRAME = { ghost: 4096, draw: 200_000 } as const;

export type TopicFrame = { kind: 'x' } | { kind: 'a'; token: string };

/** What the relay accepts from a phone. A ghost names its driver (`u`), and it must be the sender; a drawing is taken from its drawer only. */
export function readTopicFrame(text: string, topic: Topic, userId: string): TopicFrame | null {
  if (text.length > Math.max(MAX_TOPIC_FRAME[topic.kind], MAX_TOKEN_FRAME_BYTES)) return null;
  const pair = readPair(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'a') return isToken(value) ? { kind, token: value } : null;
  if (kind !== 'x' || text.length > MAX_TOPIC_FRAME[topic.kind] || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const mine = topic.kind === 'draw' ? topic.drawer === userId : (value as { u?: unknown }).u === userId;
  return mine ? { kind } : null;
}
