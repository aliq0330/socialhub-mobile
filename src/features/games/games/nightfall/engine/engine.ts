import { partyReferee } from '../../../kit/arena/referee.ts';

import { MAX_PEOPLE, secondsOf } from './seats.ts';

/** The match is played on its own server (`room.ts`, docs/NIGHTFALL-SERVER.md); the platform only books it. */
export const nightfallEngine = partyReferee('nightfall', (s) => secondsOf(Number(s.wins) === 4 ? 4 : 7), MAX_PEOPLE);
