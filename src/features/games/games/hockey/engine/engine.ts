import { arenaReferee } from '../../../kit/arena/referee.ts';

/** The match itself runs on the arena server (`sim.ts`, docs/ARENA.md); the referee starts it and books its result. */
export const hockeyEngine = arenaReferee('hockey', (s) => Number(s.length) || 150);
