import { PLAYER_PAGE } from '../../engine/youtube';

/** The page with the player: always the one on our site, because YouTube wants to know where it is embedded. */
export const playerPage = (language: string): string => `${PLAYER_PAGE}?lang=${language}&controls=0`;
