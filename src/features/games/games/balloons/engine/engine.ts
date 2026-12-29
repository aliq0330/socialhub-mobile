import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. The longest match: every round to the end of its storm, and one drawn. */
export const balloonsEngine = partyReferee('balloons', (s) => ((Number(s.rounds) || 3) * 2 + 1) * ((Number(s.time) || 75) + 40) + 60);
