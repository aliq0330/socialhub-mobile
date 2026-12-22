import { arenaReferee } from '../../../kit/arena/referee.ts';

/** The match itself runs on the arena server (`sim.ts`, docs/ARENA.md); the referee starts it and books its result. */
export const headballEngine = arenaReferee('headball', (s) => Number(s.length) || 90);
