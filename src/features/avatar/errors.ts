import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  details?: string;
}

/** Postgres / PostgREST / Storage failures for avatar tables, as stable codes with safe messages. */
export function mapAvatarError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e: ErrorLike = error && typeof error === 'object' ? (error as ErrorLike) : {};
  const message = (e.message ?? '').trim();
  if (message === 'too_many_looks') return { code: 'too_many_looks', message: 'You can keep up to 30 saved looks. Delete one to save another.' };
  if (message === 'too_many_favorites') return { code: 'too_many_favorites', message: 'You have reached the favourites limit.' };
  if (message === 'not_signed_in') return { code: 'not_signed_in', message: 'Sign in to continue.' };
  switch (e.code) {
    case '23505':
      return { code: 'conflict', message: 'That already exists.' };
    case '23514':
      return { code: 'invalid_avatar', message: 'That avatar contains values that are not allowed.' };
    case '42501':
    case 'PGRST301':
      return { code: 'forbidden', message: 'You do not have permission to do that.' };
    case 'PGRST116':
      return { code: 'not_found', message: 'That item was not found.' };
    default:
      break;
  }
  if (e.status === 401 || e.status === 403) return { code: 'forbidden', message: 'You do not have permission to do that.' };
  return { code: 'unknown', message: 'Something went wrong. Please try again.' };
}
