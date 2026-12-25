import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';
import { translate } from '../../core/i18n/translate.ts';

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

/**
 * The database functions raise short stable codes (`already_requested`, `not_allowed`, ...) as the
 * exception message. This maps them, and ordinary Postgres/network failures, to wording safe to show.
 * `not_allowed` is deliberately vague: it covers blocked users and users who turned requests off,
 * and the app must not reveal which.
 */
export function mapSocialError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e: ErrorLike = error && typeof error === 'object' ? (error as ErrorLike) : {};
  // The function is not there yet (its migration is not applied): callers with an older way to answer look for this code.
  if (e.code === 'PGRST202' || e.code === '42883') return { code: 'missing', message: translate('common.shared.somethingWentWrongPleaseTry') };
  switch ((e.message ?? '').trim()) {
    case 'self_request':
      return { code: 'self_request', message: translate('friends.errors.cannotDoYourself') };
    case 'already_friends':
      return { code: 'already_friends', message: translate('friends.errors.alreadyFriends') };
    case 'already_requested':
      return { code: 'already_requested', message: translate('friends.errors.friendRequestAlreadyPending') };
    case 'not_allowed':
      return { code: 'not_allowed', message: translate('friends.errors.cannotSendFriendRequestPerson') };
    case 'not_found':
      return { code: 'not_found', message: translate('friends.errors.requestLongerAvailable') };
    case 'too_many_requests':
      return { code: 'too_many_requests', message: translate('friends.errors.tooManyPendingRequestsWait') };
    case 'not_signed_in':
      return { code: 'not_signed_in', message: translate('common.shared.signContinue') };
    // Phase 9 enforcement (restriction, suspension, friend-request rate limit)
    case 'account_suspended':
      return { code: 'account_suspended', message: translate('common.enforcement.suspended') };
    case 'account_restricted':
      return { code: 'account_restricted', message: translate('common.enforcement.restricted') };
    case 'rate_limited':
      return { code: 'rate_limited', message: translate('common.enforcement.rateLimited') };
    default:
      break;
  }
  if (e.code === '42501' || e.status === 401 || e.status === 403) return { code: 'forbidden', message: translate('common.shared.doPermissionDo') };
  return { code: 'unknown', message: translate('common.shared.somethingWentWrongPleaseTry') };
}
