import type { ReactNode } from 'react';

import { moduleRegistry } from '@/core/modules';
import type { HudAction } from '@/shared/venue/RoomHud';

import type { JoinedRoom } from './engine/ports';
import type { RoomClock } from './engine/roomClock';
import type { PlayerInfo } from './engine/types';
import type { RenderState, WorldEngine } from './engine/worldEngine';
import type { WorldRendererProps } from './rendering/rendererRegistry';

/** Extension point: what can be done in a venue (tables to play at, a film, a DJ's desk, a wedding). The room itself stays the world screen's. */
export const WORLD_PLACES_EXTENSION = 'world.places';

/** What a venue gets to know. Handed over on every render of the room (up to 30 times a second), so expensive parts belong into queries and memos. */
export interface PlaceContext {
  room: JoinedRoom;
  engine: WorldEngine | null;
  frame: RenderState | null;
  /** Everybody in the room, me included. */
  present: readonly PlayerInfo[];
  me: PlayerInfo;
  /** False in the demo: nothing of the server is there. */
  live: boolean;
  isHost: boolean;
  clock: RoomClock | null;
  /** Counts up whenever the server says that something of the place has changed. */
  hint: number;
  /** The room is covered by another screen, or a chat or sheet of the room lies over it. */
  focused: boolean;
  wide: boolean;
  width: number;
  height: number;
  toast: (text: string) => void;
  /** Before another screen opens: gives the phone back its upright position. */
  leaveView: () => void;
}

/** What a venue adds to the room. */
export interface PlaceView {
  /** Signs, light and the film camera of the 3D view. */
  scene?: Pick<WorldRendererProps, 'boards' | 'onSelectBoard' | 'film' | 'mood'>;
  /** Buttons over the right thumb: only what can be done where one stands. */
  actions?: ReactNode;
  /** Under the bars at the top. */
  banner?: ReactNode;
  /** Sheets, and what lies over the whole view. */
  overlay?: ReactNode;
  menu?: readonly HudAction[];
  /** The buttons and the joystick go away (a film is on, a ceremony plays). */
  quiet?: boolean;
}

export interface WorldPlace {
  venueId: string;
  /** A hook: called on every render of the room, in the same order. */
  usePlace: (context: PlaceContext) => PlaceView;
}

const NOTHING: PlaceView = {};
const none: WorldPlace = { venueId: '', usePlace: () => NOTHING };

export function placeFor(venueId: string | undefined): WorldPlace {
  return (venueId ? moduleRegistry.getExtensions<WorldPlace>(WORLD_PLACES_EXTENSION).find((p) => p.venueId === venueId) : undefined) ?? none;
}
