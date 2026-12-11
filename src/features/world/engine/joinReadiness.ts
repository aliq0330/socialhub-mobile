/**
 * When may the join screen try to join? A cold start on a room link (deep link, page reload) renders the screen before the
 * account is known: the auth state is still `loading`, or it is `signedIn` while the current-user record is not filled yet, so
 * the world still points at the demo backend and a real room id answers "Room not found". Wait for both; after `maxWaitMs`
 * try anyway (an account that never resolves must not leave the screen loading forever).
 */
export const JOIN_MAX_WAIT_MS = 5000;

export function joinReady(authStatus: string, live: boolean, waitedMs: number): boolean {
  if (waitedMs >= JOIN_MAX_WAIT_MS) return true;
  if (authStatus === 'loading') return false;
  if (authStatus === 'signedIn' && !live) return false;
  return true;
}
