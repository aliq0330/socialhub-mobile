export type VenueErrorCode =
  | 'unknown-venue'
  | 'venue-unavailable'
  | 'duplicate-venue'
  | 'invalid-definition'
  | 'invalid-config'
  | 'invalid-capacity'
  | 'room-not-found'
  | 'room-closed'
  | 'room-locked'
  | 'room-full'
  | 'zone-full'
  | 'invalid-zone'
  | 'already-joined'
  | 'not-in-room'
  | 'banned'
  | 'invalid-role'
  | 'role-unavailable'
  | 'role-full'
  | 'permission-denied'
  | 'muted'
  | 'phase-restricted'
  | 'invalid-target'
  | 'no-phases'
  | 'invalid-phase'
  | 'invalid-phase-transition'
  | 'phase-requirements-unmet'
  | 'unknown-interaction'
  | 'interaction-unavailable'
  | 'cooldown'
  | 'not-implemented';

export interface VenueError {
  code: VenueErrorCode;
  message: string;
}

/** Engine operations return a Result instead of throwing for expected failures. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: VenueError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail(code: VenueErrorCode, message: string): { ok: false; error: VenueError } {
  return { ok: false, error: { code, message } };
}
