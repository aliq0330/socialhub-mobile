import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. */
export const dragonEngine = partyReferee('dragon', (s) => (Number(s.minutes) || 4) * 60);
