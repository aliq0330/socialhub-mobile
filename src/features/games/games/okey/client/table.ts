import type { Rack } from '../engine/assist.ts';
import type { Opening } from '../engine/openings.ts';
import type { Action, GameConfig, PublicEvent, Seat } from '../engine/types.ts';
import type { PlayerView } from '../engine/view.ts';
import type { AssistKind } from '../room/protocol.ts';

/** Who sits in one of the four chairs, as the table shows it. */
export interface TableSeat {
  seat: Seat;
  /** null for a computer player. */
  userId: string | null;
  name: string;
  avatar: string | null;
  isBot: boolean;
  /** The computer plays this chair right now: always for a computer player, for a person only until they are back. */
  computer: boolean;
  /** Left the match for good. */
  gone: boolean;
}

export interface AssistResult {
  kind: AssistKind;
  points?: number;
  pairs?: number;
  groups?: number[][];
  limit?: number;
  reachesLimit?: boolean;
  finishWith?: number[];
}

/** Everything the table draws. */
export interface TableState {
  view: PlayerView;
  /** I only watch: nothing can be touched. */
  watching: boolean;
  seats: readonly TableSeat[];
  /** Code of the room, null in a practice match. */
  code: string | null;
  rack: Rack;
  /** When whoever is to move runs out of time, in this phone's clock (ms); for a computer a full turn from when it began. 0 = no clock. */
  turnEndsAt: number;
  /** What happened since the last picture, with a counter so that it is told once. */
  events: readonly PublicEvent[];
  /** What every seat opened with, for the number beside the name; empty where the server does not say it. */
  openings: readonly Opening[];
  eventSeq: number;
  connected: boolean;
  /** Lines of the room's chat, newest last. */
  said: readonly { seat: Seat; text: string; at: number }[];
  assist: AssistResult | null;
}

/** What a hand on the table does. */
export interface TableHand {
  move(action: Action): void;
  setRack(slots: Rack): void;
  /** I draw now: the new tile goes to this place of the rack (I dragged it there), or to the first empty one. */
  wish(slot: number | null): void;
  assist(kind: AssistKind): void;
}

export type { GameConfig };
