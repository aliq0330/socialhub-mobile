import type { ComponentType } from 'react';

import type { TKey } from '@/core/i18n';

import type { GameAction, RoomSnapshot, SessionSnapshot } from '../engine/types';
import type { LobbyHall } from '../kit/lobby/types';
import type { ScoreSource } from '../kit/score/types';
import type { FeedPlaces } from '../kit/talk/place';
import type { RealtimeStatus } from '../services';

/** What every game module's play view receives. A view sends intents with `act`; it never computes scores or outcomes. */
export interface GameViewProps {
  snapshot: RoomSnapshot;
  session: SessionSnapshot;
  me: string | null;
  /** I am a player (not a spectator) who is still in the game. */
  playing: boolean;
  offset: number;
  /** Sends one move; resolves with the server's error code, or null when accepted. */
  act(action: GameAction): Promise<string | null>;
  pending: boolean;
  /** Asks to leave the room (with the screen's confirmation). Full-screen views draw their own way out with it. */
  onLeave?: () => void;
  /** State of the live channel, for views that own the whole screen (the header badge is hidden then). */
  connection?: RealtimeStatus;
  /** In a sheet that does not begin at the top of the screen (a chat): how far below it, for what makes way for the keyboard. */
  keyboardTop?: number;
  /** Shown in the store's fitting room, beside the goods: the phone stays as it is held. */
  fitting?: boolean;
}

export interface GameClientModule {
  View: ComponentType<GameViewProps>;
  /** The view of a game whose rules are other ones in a chat (docs/CHAT-GAMES.md). */
  ChatView?: ComponentType<GameViewProps>;
  /** The view takes the whole screen while the game runs (no header, no scrolling), e.g. the 3D Subway race. */
  fullScreen?: boolean;
  /** How long the finished match stays on screen before the results (ms), for the last move and the winner's moment. */
  finaleMs?: number;
  /** Against the computer: how many opponents at least and at first, and room settings that mean nothing there. */
  practice?: { least?: number; opponents?: number; without?: readonly string[] };
  /** What the scoreboard of a running match shows (docs/MATCH-TALK.md); without it the game has a board of its own. */
  scores?: ScoreSource;
  /** `own`: the game has a written chat of its own (Okey, the meetings of Gemideki Hain); otherwise the desk of the match shows one. */
  talk?: 'own';
  /** Where the two lines of the chat stand on the picture, when something of the game is at the usual place. */
  feed?: FeedPlaces;
  /** Shown above the common results (rank, points) when the game is over, e.g. race times. */
  Results?: ComponentType<{ snapshot: RoomSnapshot; me: string | null }>;
  /** The game's own part of the lobby, e.g. the racing car and paint picker. */
  Lobby?: ComponentType<{ snapshot: RoomSnapshot; me: string | null }>;
  /** The two sides of a team game in the waiting room: what they are called there and their colours in the match. */
  sides?: { names: readonly [TKey, TKey]; colors: readonly [string, string] };
  /** The 3D room people wait in (docs/GAME-LOBBY.md); without it the lobby is the list. */
  Hall?: LobbyHall;
  /** The game's own part of its page, above the rules (Okey: my numbers by kinds of tables). */
  Detail?: ComponentType<{ me: string | null }>;
  /** A short line under a player's name in the lobby list, e.g. the car a driver chose. */
  PlayerTag?: ComponentType<{ snapshot: RoomSnapshot; userId: string }>;
}

/**
 * What a game hands the platform on the UI side (`games/<id>/client.ts`; the single list is `games/clients.ts`): the room view contract
 * and, for games that have their own routes, their screens. `screens` keeps each game's real prop types (`satisfies`, not a widened
 * type), so the module's public entry can gate and export them without naming a game's internals.
 */
export interface GameClient {
  /** Same id as the game's definition (`games/<id>/definition.ts`). */
  id: string;
  room: GameClientModule;
  screens?: Readonly<Record<string, ComponentType<never>>>;
}
