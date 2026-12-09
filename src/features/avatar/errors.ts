import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';
import { translate } from '../../core/i18n/translate.ts';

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
  if (message === 'too_many_looks') return { code: 'too_many_looks', message: translate('avatar.errors.keepUp30SavedLooks') };
  if (message === 'too_many_favorites') return { code: 'too_many_favorites', message: translate('avatar.errors.reachedFavouritesLimit') };
  if (message === 'not_signed_in') return { code: 'not_signed_in', message: translate('common.shared.signContinue') };
  switch (e.code) {
    case '23505':
      return { code: 'conflict', message: translate('avatar.errors.alreadyExists') };
    case '23514':
      return { code: 'invalid_avatar', message: translate('avatar.errors.avatarContainsValuesAllowed') };
    case '42501':
    case 'PGRST301':
      return { code: 'forbidden', message: translate('common.shared.doPermissionDo') };
    case 'PGRST116':
      return { code: 'not_found', message: translate('common.shared.itemWasFound') };
    default:
      break;
  }
  if (e.status === 401 || e.status === 403) return { code: 'forbidden', message: translate('common.shared.doPermissionDo') };
  return { code: 'unknown', message: translate('common.shared.somethingWentWrongPleaseTry') };
}
