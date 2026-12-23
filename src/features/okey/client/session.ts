import type { Rack } from '../engine/assist.ts';
import type { Action, GameConfig, PublicEvent, Seat } from '../engine/types.ts';
import type { PlayerView } from '../engine/view.ts';
import type { AssistKind, EmoteId, RoomFilter, RoomInfo, RoomListEntry, RoomSettings, ServerErr } from '../room/protocol.ts';

/**
 * What a screen talks to. Two implementations behind one interface: `RemoteSession` (the Okey game server, other people) and
 * `LocalSession` (this phone only, bots only, works without internet). The screens never know which one they hold.
 */
export type Phase = 'connecting' | 'lobby' | 'playing' | 'closed' | 'error';
export type LinkState = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface ChatLine { id: number; seat: Seat; userId: string | null; text: string; at: number }
export interface EmoteShown { id: number; seat: Seat; emote: EmoteId; at: number }

export interface AssistResult {
  kind: AssistKind;
  points?: number;
  pairs?: number;
  groups?: number[][];
  leftover?: number[];
  limit?: number;
  reachesLimit?: boolean;
  finishWith?: number[];
  at: number;
}

export interface SessionState {
  phase: Phase;
  link: LinkState;
  /** True for the offline game against bots on this phone. */
  local: boolean;
  room: RoomInfo | null;
  view: PlayerView | null;
  rack: Rack | null;
  /** When the player to move runs out of time, in this device's clock (ms). 0 = no clock. */
  turnEndsAt: number;
  /** Public events of the last update, with a counter so animations run once per update. */
  events: PublicEvent[];
  eventSeq: number;
  error: ServerErr | null;
  errorSeq: number;
  closedReason: 'room_closed' | 'kicked' | 'replaced' | null;
  chat: ChatLine[];
  emotes: EmoteShown[];
  assist: AssistResult | null;
  rooms: RoomListEntry[];
  /** The server I am connected to has chip tables. */
  chips: boolean;
}

export const emptyState = (local: boolean): SessionState => ({
  phase: 'connecting', link: 'connecting', local, room: null, view: null, rack: null, turnEndsAt: 0, events: [], eventSeq: 0, error: null, errorSeq: 0,
  closedReason: null, chat: [], emotes: [], assist: null, rooms: [], chips: false,
});

export interface OkeySession {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  create(settings: RoomSettings): void;
  quick(game: GameConfig, stake?: number): void;
  join(code: string): void;
  start(): void;
  leave(): void;
  sit(seat: Seat): void;
  kick(seat: Seat): void;
  move(action: Action): void;
  setRack(slots: Rack): void;
  assist(kind: AssistKind): void;
  say(text: string): void;
  emote(id: EmoteId): void;
  presence(p: 'online' | 'away'): void;
  listRooms(filter: RoomFilter): void;
  /** Starts the next hand at once instead of waiting for the pause. */
  nextHand(): void;
  dispose(): void;
}

/** Tiny observable store shared by both sessions. */
export class Store {
  private state: SessionState;
  private listeners = new Set<() => void>();
  constructor(initial: SessionState) { this.state = initial; }
  get(): SessionState { return this.state; }
  set(patch: Partial<SessionState>): void { this.state = { ...this.state, ...patch }; for (const l of [...this.listeners]) l(); }
  subscribe(l: () => void): () => void { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
}
