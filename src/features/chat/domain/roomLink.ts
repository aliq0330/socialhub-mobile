import type { ChatMessage } from '../types/index.ts';

type Update = (message: ChatMessage) => ChatMessage;
interface Room {
  /** One message changed elsewhere in the app (a reaction given, a message deleted in the file screen). */
  change(messageId: string, update: Update): void;
}

/**
 * The open room of a chat and the file screen over it. The room keeps its messages in its own state, so what is done in the file screen is
 * told to it here; an answer asked for there waits until the room is on the screen.
 */
export class RoomLink {
  private readonly rooms = new Map<string, Set<Room>>();
  private readonly answers = new Map<string, ChatMessage>();
  private readonly waiting = new Map<string, Set<() => void>>();

  join(conversationId: string, room: Room): () => void {
    return this.add(this.rooms, conversationId, room);
  }

  change(conversationId: string, messageId: string, update: Update): void {
    this.rooms.get(conversationId)?.forEach((room) => room.change(messageId, update));
  }

  /** The person wants to answer this message in the room. */
  answer(message: ChatMessage): void {
    this.answers.set(message.conversationId, message);
    this.waiting.get(message.conversationId)?.forEach((tell) => tell());
  }

  /** Hands the message to answer to the room, once. */
  takeAnswer(conversationId: string): ChatMessage | null {
    const message = this.answers.get(conversationId) ?? null;
    this.answers.delete(conversationId);
    return message;
  }

  onAnswer(conversationId: string, tell: () => void): () => void {
    return this.add(this.waiting, conversationId, tell);
  }

  private add<T>(map: Map<string, Set<T>>, key: string, value: T): () => void {
    const all = map.get(key) ?? new Set<T>();
    map.set(key, all.add(value));
    return () => {
      all.delete(value);
      if (all.size === 0 && map.get(key) === all) map.delete(key);
    };
  }
}

export const roomLink = new RoomLink();
