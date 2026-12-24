import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. The longest match: every round to the end of its extra time. */
export const dodgeballEngine = partyReferee('dodgeball', (s) => ((Number(s.wins) || 2) * 2 + 1) * ((Number(s.seconds) || 90) + 45));
