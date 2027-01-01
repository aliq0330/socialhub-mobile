import { useEffect } from 'react';

import { enterPlace, type Whereabouts } from './trail';

/** The screen of a game or a venue says where the person is, for a bug report. Nothing without an id. */
export function useWhereabouts({ kind, id, room, people, state }: Whereabouts): void {
  useEffect(() => (id ? enterPlace({ kind, id, room, people, state }) : undefined), [kind, id, room, people, state]);
}
