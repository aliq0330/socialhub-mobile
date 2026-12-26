import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. Two halves, the pauses, and a last round after a draw. */
export const copsrobbersEngine = partyReferee('copsrobbers', (s) => (Number(s.minutes) || 3) * 120 + 110);
