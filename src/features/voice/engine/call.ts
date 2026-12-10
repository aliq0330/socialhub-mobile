/**
 * A 1:1 voice or video call as a pure state machine (Phase 6.5 groundwork). It only models who may do what in which state; ringing
 * over push, the media itself and the signalling are NOT built (they need a provider and a development build).
 */

export type CallState = 'ringing' | 'accepted' | 'declined' | 'missed' | 'cancelled' | 'busy' | 'ended';
export type CallRole = 'caller' | 'callee';
export type CallAction = 'accept' | 'decline' | 'cancel' | 'timeout' | 'hangUp' | 'markBusy';

/** How long an unanswered call rings before it counts as missed. */
export const RING_SECONDS = 45;

export const isFinished = (s: CallState): boolean => s !== 'ringing' && s !== 'accepted';

/** The next state, or `null` when this person may not do that now (the server refuses the same way). */
export function nextCallState(state: CallState, action: CallAction, role: CallRole): CallState | null {
  if (state === 'ringing') {
    if (action === 'accept' && role === 'callee') return 'accepted';
    if (action === 'decline' && role === 'callee') return 'declined';
    if (action === 'markBusy' && role === 'callee') return 'busy';
    if (action === 'cancel' && role === 'caller') return 'cancelled';
    if (action === 'timeout') return 'missed';
    return null;
  }
  if (state === 'accepted' && action === 'hangUp') return 'ended';
  return null;
}

/** A person may place a call only to someone who is a friend, has not blocked them and has calls turned on; checked on the server too. */
export function mayPlaceCall(input: { areFriends: boolean; blockedEitherWay: boolean; calleeAcceptsCalls: boolean; callerInCall: boolean }): boolean {
  return input.areFriends && !input.blockedEitherWay && input.calleeAcceptsCalls && !input.callerInCall;
}
