import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';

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
  switch ((e.message ?? '').trim()) {
    case 'self_request':
      return { code: 'self_request', message: 'You cannot do that to yourself.' };
    case 'already_friends':
      return { code: 'already_friends', message: 'You are already friends.' };
    case 'already_requested':
      return { code: 'already_requested', message: 'A friend request is already pending.' };
    case 'not_allowed':
      return { code: 'not_allowed', message: 'You cannot send a friend request to this person.' };
    case 'not_found':
      return { code: 'not_found', message: 'That request is no longer available.' };
    case 'too_many_requests':
      return { code: 'too_many_requests', message: 'You have too many pending requests. Wait for some to be answered.' };
    case 'not_signed_in':
      return { code: 'not_signed_in', message: 'Sign in to continue.' };
    default:
      break;
  }
  if (e.code === '42501' || e.status === 401 || e.status === 403) return { code: 'forbidden', message: 'You do not have permission to do that.' };
  return { code: 'unknown', message: 'Something went wrong. Please try again.' };
}
