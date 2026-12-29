import type { ComponentType, ReactNode } from 'react';

import { moduleRegistry } from '@/core/modules';
import type { HudStep } from '@/shared/venue/Pad';
import type { HudAction } from '@/shared/venue/RoomHud';

import type { JoinedRoom } from './engine/ports';
import type { RoomClock } from './engine/roomClock';
import type { PlayerInfo } from './engine/types';
import type { RenderState, WorldEngine } from './engine/worldEngine';
import type { PlaceNews } from './hooks/useRoomChat';
import type { ScreenRect, WorldRendererProps } from './rendering/rendererRegistry';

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
  /** I am here as a spectator: no table, no desk, no dance. */
  ghost: boolean;
  clock: RoomClock | null;
  /** The last thing the server said about the place (`n` counts up): something has changed, look again. */
  news: PlaceNews;
  /** Nothing lies over the room: no other screen, no chat or sheet of the room. */
  focused: boolean;
  /** Another screen (a game) covers the room. */
  covered: boolean;
  wide: boolean;
  width: number;
  height: number;
  /** Lower edge of the bars at the top. */
  topEdge: number;
  /** The open chat: its width at the left (sideways) or its height at the bottom (upright). */
  chat: { width: number | null; height: number } | null;
  /** Opens the sheet that buys the room more time; null for who may not. */
  extend: (() => void) | null;
  toast: (text: string) => void;
  /** Before another screen opens: gives the phone back its upright position. */
  leaveView: () => void;
}

/** What a venue adds to the room. */
export interface PlaceView {
  /** Signs, light and the film camera of the 3D view. */
  scene?: Pick<WorldRendererProps, 'boards' | 'onSelectBoard' | 'film' | 'mood' | 'crew' | 'acting' | 'star' | 'register' | 'shot'>;
  /** Buttons for the right thumb: only what can be done where one stands. The first `main` one is the big button, before "Sit" and "Stand up". */
  actions?: readonly HudStep[];
  /** Under the room's name. */
  banner?: ReactNode;
  /** Sheets, and what lies over the whole view. */
  overlay?: ReactNode;
  /** Lies on the 3D view, under every button of the room (the film on the screen). */
  picture?: ReactNode;
  menu?: readonly HudAction[];
  /** The venue has its own tables: the general list of game tables is not offered. */
  ownTables?: boolean;
  /** A film is on: whoever keeps order is offered to silence the talking seats, and to open them again afterwards. */
  showing?: boolean;
  /** The buttons and the joystick go away (a film is on, a ceremony plays). */
  quiet?: boolean;
  /** Something no chat may lie over (YouTube's player), in points of the phone. */
  clear?: ScreenRect | null;
}

export interface WorldPlace {
  venueId: string;
  /** A hook: called on every render of the room, in the same order. */
  usePlace: (context: PlaceContext) => PlaceView;
  /** A card on the venue's own page, over its rooms. */
  Card?: ComponentType;
}

export const WORLD_PLACE_NOTHING: PlaceView = {};
const none: WorldPlace = { venueId: '', usePlace: () => WORLD_PLACE_NOTHING };

export function placeFor(venueId: string | undefined): WorldPlace {
  return (venueId ? moduleRegistry.getExtensions<WorldPlace>(WORLD_PLACES_EXTENSION).find((p) => p.venueId === venueId) : undefined) ?? none;
}
