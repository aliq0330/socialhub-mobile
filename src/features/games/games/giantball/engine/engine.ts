import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. The clock stands after a goal, and a golden goal comes on top. */
export const giantballEngine = partyReferee('giantball', (s) => (Number(s.minutes) || 4) * 60 + 480);
