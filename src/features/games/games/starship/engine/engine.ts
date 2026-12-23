import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. Meetings stop the clock of the game, so there is room for them. */
export const starshipEngine = partyReferee('starship', (s) => (Number(s.minutes) || 8) * 60 + 600);
