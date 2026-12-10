/**
 * Who may listen, speak or show video in a live event (Phase 6.4 groundwork, pure, provider independent).
 *
 * This is the rule the TOKEN FUNCTION must apply on the server before it signs anything; the app uses the same table only to decide
 * which buttons to show. The server never trusts a role or a flag sent by the client: it reads the participant row itself.
 * Nothing here talks to a media provider and no media has ever been carried (see docs/PHASE-6-AUDIT.md).
 */

export type MediaRole = 'audience' | 'speaker' | 'dj' | 'moderator' | 'co_host' | 'host';
export type MediaParticipantStatus = 'going' | 'invited' | 'declined' | 'requested' | 'waitlisted' | 'removed' | 'blocked' | 'left';
export type MediaEventStatus = 'draft' | 'scheduled' | 'preparing' | 'live' | 'paused' | 'ending' | 'ended' | 'cancelled';

export interface MediaGrant {
  /** May join the media session and hear it. */
  canListen: boolean;
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  /** May mute / remove others from the media session. */
  canModerate: boolean;
}

const NONE: MediaGrant = { canListen: false, canPublishAudio: false, canPublishVideo: false, canModerate: false };

const BY_ROLE: Record<MediaRole, MediaGrant> = {
  audience: { canListen: true, canPublishAudio: false, canPublishVideo: false, canModerate: false },
  speaker: { canListen: true, canPublishAudio: true, canPublishVideo: true, canModerate: false },
  dj: { canListen: true, canPublishAudio: true, canPublishVideo: false, canModerate: false },
  moderator: { canListen: true, canPublishAudio: true, canPublishVideo: false, canModerate: true },
  co_host: { canListen: true, canPublishAudio: true, canPublishVideo: true, canModerate: true },
  host: { canListen: true, canPublishAudio: true, canPublishVideo: true, canModerate: true },
};

/** A media session exists only while the event is running. */
export const isMediaOpen = (status: MediaEventStatus): boolean => status === 'live' || status === 'paused' || status === 'ending';

export interface GrantInput {
  isHost: boolean;
  role: MediaRole | null;
  participantStatus: MediaParticipantStatus | null;
  eventStatus: MediaEventStatus;
  /** True when the signed-in user and the event owner blocked each other, or the user is banned from the room. */
  blocked?: boolean;
}

/** What this person may do in the media session of the event right now. Anything doubtful is "nothing". */
export function grantFor(input: GrantInput): MediaGrant {
  if (input.blocked || !isMediaOpen(input.eventStatus)) return NONE;
  if (input.isHost) return BY_ROLE.host;
  if (input.participantStatus !== 'going' || input.role === null) return NONE;
  return BY_ROLE[input.role];
}

/** Media tokens live this long. Short on purpose: a removed person loses access at the next refresh at the latest. */
export const TOKEN_TTL_SECONDS = 15 * 60;

export type TokenDenial = 'not_signed_in' | 'not_found' | 'event_not_live' | 'not_allowed' | 'bad_request';

/** The request the app sends to the token function. The function derives everything else (identity, role, room name) itself. */
export interface TokenRequest {
  eventId: string;
}

export function validateTokenRequest(raw: unknown): { ok: true; value: TokenRequest } | { ok: false; reason: TokenDenial } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'bad_request' };
  const keys = Object.keys(raw);
  // Only the event id is accepted: a client that sends a role, a user id or a room name is refused, not trusted.
  if (keys.length !== 1 || keys[0] !== 'eventId') return { ok: false, reason: 'bad_request' };
  const id = (raw as { eventId?: unknown }).eventId;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { ok: false, reason: 'bad_request' };
  return { ok: true, value: { eventId: id } };
}

/** Why a token would be refused, or null when it would be signed. The server runs the same decision with its own reads. */
export function tokenDecision(input: GrantInput & { signedIn: boolean; exists: boolean }): TokenDenial | null {
  if (!input.signedIn) return 'not_signed_in';
  if (!input.exists) return 'not_found';
  if (input.blocked) return 'not_allowed';
  if (!isMediaOpen(input.eventStatus)) return 'event_not_live';
  return grantFor(input).canListen ? null : 'not_allowed';
}
