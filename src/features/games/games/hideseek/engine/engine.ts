import { partyReferee } from '../../../kit/arena/referee.ts';

/** The match is judged on the arena server (`sim.ts`); the platform only books it. */
export const hideseekEngine = partyReferee('hideseek', (s) => (Number(s.halves) === 2 ? 2 : 1) * ((Number(s.minutes) || 3) * 60 + (Number(s.hide) || 25) + 10));
