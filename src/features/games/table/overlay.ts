import type { RoomSnapshot } from '../engine/types.ts';

import type { TablePicture } from './wire.ts';

/**
 * The room from the database with the running match from the table server. The database's own picture of a match the table server holds is the one
 * from its start; as soon as the database says the match is over, it is right about everything.
 * `held` false: the match was given back, and the database is right as soon as it has caught up.
 */
export function withTable(base: RoomSnapshot | null, pic: TablePicture | null, held = true): RoomSnapshot | null {
  const s = base?.session;
  if (!base || !s || !pic || s.id !== pic.session || s.status !== 'in_progress' || (!held && s.version > pic.version)) return base;
  return {
    ...base,
    session: {
      ...s, phase: pic.phase, round: pic.round, version: Math.max(s.version, pic.version), deadline: pic.deadline === null ? null : new Date(pic.deadline).toISOString(), active: pic.active, scores: pic.scores,
      view: pic.view, cpu: held ? pic.cpu : [],
    },
  };
}

/** The database knows about somebody who left, the table does not. */
export const missing = (base: RoomSnapshot | null, pic: TablePicture | null): boolean => {
  const s = base?.session;
  return !!s && !!pic && s.id === pic.session && s.status === 'in_progress' && pic.active.some((p) => !s.active.includes(p));
};
