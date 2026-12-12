/**
 * Games that run on the phone alone: no room, no server, no account. They are NOT in the server catalogue (`games` table / `GAME_MANIFESTS`),
 * which holds only the server-judged multiplayer games (RULES.md J); a score of a solo game never leaves the phone, because a client-sent
 * score cannot be trusted (RULES.md J.1). Names and texts are translated by id (`games.solo.<id>.*`).
 */
export interface SoloGame {
  id: string;
  icon: 'train-outline';
  /** Used by tests; the screens read the text by id. */
  hasBestTime: boolean;
}

export const SOLO_GAMES: readonly SoloGame[] = [{ id: 'subway', icon: 'train-outline', hasBestTime: true }];
