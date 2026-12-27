import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';
import { translate } from '../../core/i18n/translate.ts';

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  details?: string;
}

/** Postgres / PostgREST failures for the avatar table, as stable codes with safe messages. */
export function mapAvatarError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e: ErrorLike = error && typeof error === 'object' ? (error as ErrorLike) : {};
  const message = (e.message ?? '').trim();
  if (message === 'not_signed_in') return { code: 'not_signed_in', message: translate('common.shared.signContinue') };
  // a look with clothes that were not bought (docs/PLACES.md section 7)
  if (message === 'garment_not_owned') return { code: 'garment_not_owned', message: translate('avatarCreator.boutique.hint') };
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
