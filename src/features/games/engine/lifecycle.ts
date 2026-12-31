import type { RoomSnapshot, RoomStatus } from './types.ts';

/**
 * Room lifecycle. The database enforces it (status checks under a row lock in game_start / game_rematch / game_leave_room);
 * this table mirrors it so the screens show the right buttons, and a unit test keeps the two in step.
 *
 *   waiting ──start──> in_progress ──last round / board cleared / one player left──> completed ──rematch──> waiting
 *      │                    └──everyone left──> cancelled
 *      ├──last player left──> cancelled
 *      └──no activity for 2 h──> expired
 *
 * "Ready" is not a stored status: a waiting room is ready when every player but the host has pressed Ready and the
 * minimum number of players is present. "Starting" happens inside one transaction and is never visible.
 */
export const ROOM_TRANSITIONS: Readonly<Record<RoomStatus, readonly RoomStatus[]>> = {
  waiting: ['in_progress', 'cancelled', 'expired'],
  in_progress: ['completed', 'cancelled'],
  completed: ['waiting'],
  cancelled: [],
  expired: [],
};

export function canTransition(from: RoomStatus, to: RoomStatus): boolean {
  return ROOM_TRANSITIONS[from].includes(to);
}

export const isOpen = (status: RoomStatus): boolean => status === 'waiting' || status === 'in_progress';

export interface LobbyState {
  players: number;
  readyPlayers: number;
  missingPlayers: number;
  notReady: string[];
  canStart: boolean;
  isHost: boolean;
}

/** The hall of a quick match: it belongs to nobody (docs/GAME-HALLS.md). */
export const isQuickHall = (snapshot: RoomSnapshot): boolean => snapshot.lobby.hall?.kind === 'quick';

/** What the lobby shows: who still has to press Ready, how many seats are missing, whether I (the host) may start. */
export function lobbyState(snapshot: RoomSnapshot, me: string | null): LobbyState {
  const players = snapshot.participants.filter((p) => p.role === 'player');
  // a quick match has no owner: nobody is the host, whoever plays has said so
  const hostId = isQuickHall(snapshot) ? null : snapshot.room.hostId;
  const notReady = players.filter((p) => !p.isReady && p.userId !== hostId).map((p) => p.userId);
  const missingPlayers = Math.max(0, snapshot.room.minPlayers - players.length);
  const isHost = me !== null && me === hostId;
  return {
    players: players.length,
    readyPlayers: players.length - notReady.length,
    missingPlayers,
    notReady,
    canStart: isHost && snapshot.room.status === 'waiting' && missingPlayers === 0 && notReady.length === 0,
    isHost,
  };
}

/**
 * False between the start of a match and the first deal by its referee: until then nobody has a view (`{}`), and no game can be drawn.
 */
export const isDealt = (view: unknown): boolean => typeof view === 'object' && view !== null && Object.keys(view).length > 0;

/** Which screen a room shows. */
export type RoomScreen = 'lobby' | 'playing' | 'results' | 'closed';

export function roomScreen(snapshot: RoomSnapshot): RoomScreen {
  switch (snapshot.room.status) {
    case 'waiting':
      return 'lobby';
    case 'in_progress':
      return 'playing';
    case 'completed':
      return 'results';
    default:
      return 'closed';
  }
}
