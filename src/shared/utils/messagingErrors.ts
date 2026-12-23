import { NETWORK_ERROR, isNetworkError } from './netError.ts';
import type { ServiceError } from './result.ts';
import { translate } from '../../core/i18n/translate.ts';
import type { TKey } from '../../core/i18n/resources.ts';

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

/** Stable codes the database functions raise (the exception message) -> the key of the text shown to the user. */
const CODE_KEYS: Record<string, TKey> = {
  not_signed_in: 'messages.errors.notSignedIn',
  not_member: 'messages.errors.notMember',
  forbidden: 'messages.errors.forbidden',
  not_found: 'messages.errors.notFound',
  blocked: 'messages.errors.blocked',
  messages_not_allowed: 'messages.errors.messagesNotAllowed',
  rate_limited: 'messages.errors.rateLimited',
  group_full: 'messages.errors.groupFull',
  community_full: 'messages.errors.communityFull',
  closed: 'messages.errors.closed',
  banned: 'messages.errors.banned',
  muted: 'messages.errors.muted',
  invalid_invite: 'messages.errors.invalidInvite',
  invite_expired: 'messages.errors.inviteExpired',
  invite_revoked: 'messages.errors.inviteRevoked',
  invite_used_up: 'messages.errors.inviteUsedUp',
  already_member: 'messages.errors.alreadyMember',
  already_decided: 'messages.errors.alreadyDecided',
  owner_must_transfer: 'messages.errors.ownerMustTransfer',
  name_taken: 'messages.errors.nameTaken',
  slug_taken: 'messages.errors.slugTaken',
  cannot_add_member: 'messages.errors.cannotAddMember',
  edit_window_closed: 'messages.errors.editWindowClosed',
  too_many_pins: 'messages.errors.tooManyPins',
  too_many_channels: 'messages.errors.tooManyChannels',
  file_too_large: 'messages.errors.fileTooLarge',
  unsupported_type: 'messages.errors.unsupportedType',
  empty_file: 'messages.errors.emptyFile',
  upload_failed: 'messages.errors.uploadFailed',
  upload_missing: 'messages.errors.uploadFailed',
  invalid_attachment: 'messages.errors.uploadFailed',
  empty_post: 'messages.errors.emptyPost',
  too_many_files: 'messages.errors.tooManyFiles',
  invalid_file: 'messages.errors.invalidFile',
  invalid_input: 'messages.errors.invalidInput',
  invalid_reply: 'messages.errors.invalidInput',
  conflict: 'messages.errors.conflict',
  empty: 'messages.errors.empty',
  too_long: 'messages.errors.tooLong',
  not_configured: 'messages.errors.notConfigured',
  // Phase 9: a restriction or suspension refused the action (raised by the enforcement triggers on every write path).
  account_suspended: 'common.enforcement.suspended',
  account_restricted: 'common.enforcement.restricted',
};

export function chatError(code: string): ServiceError {
  const key = CODE_KEYS[code];
  return { code: key ? code : 'unknown', message: translate(key ?? 'messages.errors.unknown') };
}

/** Maps what a database function or the network raised to a code and a text that is safe to show. */
export function mapChatError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e: ErrorLike = error && typeof error === 'object' ? (error as ErrorLike) : {};
  const code = (e.message ?? '').trim();
  if (code in CODE_KEYS) return chatError(code);
  // The function is not there yet (its migration is not applied): callers with an older way to answer look for this code.
  if (e.code === 'PGRST202' || e.code === '42883') return { code: 'missing', message: translate('messages.errors.unknown') };
  if (e.code === '42501' || e.status === 401 || e.status === 403) return chatError('forbidden');
  // The migrations' length/check constraints show up as 23514; treat them as bad input.
  if (e.code === '23514') return chatError('invalid_input');
  return chatError('unknown');
}

/** Failures that will not succeed on a retry (the message must not stay "sending" for them). */
export function isPermanentFailure(code: string): boolean {
  return code !== 'network' && code !== 'unknown' && code !== 'rate_limited';
}
