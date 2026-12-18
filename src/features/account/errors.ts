import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';
import { translate } from '../../core/i18n/translate.ts';

/**
 * Turns library errors into stable codes plus a message that is safe to show.
 * Duck-typed on purpose: it must work with Supabase's error classes without importing them.
 */

interface ErrorLike {
  name?: string;
  message?: string;
  code?: string;
  status?: number;
  details?: string;
  weak_password?: { reasons?: string[] };
}

function asErrorLike(error: unknown): ErrorLike {
  if (error && typeof error === 'object') return error as ErrorLike;
  return { message: typeof error === 'string' ? error : undefined };
}

export { isNetworkError };

export function mapAuthError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e = asErrorLike(error);
  switch (e.code) {
    case 'invalid_credentials':
      return { code: 'invalid_credentials', message: translate('profile.errors.incorrectEmailPassword') };
    case 'email_not_confirmed':
      return { code: 'email_not_confirmed', message: translate('profile.errors.verifyEmailFirstCheckInbox') };
    case 'user_already_exists':
    case 'email_exists':
      return { code: 'email_taken', message: translate('profile.errors.accountEmailAlreadyExistsTry') };
    case 'weak_password': {
      const reasons = e.weak_password?.reasons ?? [];
      return {
        code: 'weak_password',
        message: reasons.length > 0 ? translate('profile.errors.chooseStrongerPasswordUseLetters') : (e.message ?? translate('profile.errors.chooseStrongerPassword')),
      };
    }
    case 'same_password':
      return { code: 'same_password', message: translate('profile.errors.choosePasswordDifferentCurrentOne') };
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
    case 'over_sms_send_rate_limit':
      return { code: 'rate_limited', message: translate('profile.errors.tooManyAttemptsWaitLittle') };
    case 'email_address_not_authorized':
      return {
        code: 'email_not_allowed',
        message: translate('profile.errors.projectCannotSendEmailAddress'),
      };
    case 'otp_expired':
    case 'flow_state_expired':
      return { code: 'link_invalid', message: translate('profile.errors.linkExpiredRequestNewOne') };
    case 'flow_state_not_found':
    case 'bad_code_verifier':
    case 'validation_failed':
      return { code: 'link_invalid', message: translate('profile.errors.linkInvalidWasAlreadyUsed') };
    case 'signup_disabled':
      return { code: 'signup_disabled', message: translate('profile.errors.signUpsTurnedOffApp') };
    case 'user_not_found':
      return { code: 'invalid_credentials', message: translate('profile.errors.incorrectEmailPassword') };
    case 'session_not_found':
    case 'refresh_token_not_found':
    case 'refresh_token_already_used':
      return { code: 'session_expired', message: translate('common.shared.sessionExpiredSignAgain') };
    default:
      break;
  }
  if (e.name === 'AuthSessionMissingError') return { code: 'session_missing', message: translate('profile.errors.signed') };
  if (e.status === 429) return { code: 'rate_limited', message: translate('profile.errors.tooManyAttemptsWaitLittle') };
  return { code: 'unknown', message: translate('common.shared.somethingWentWrongPleaseTry') };
}

/** Postgres / PostgREST errors from table and RPC calls. */
export function mapDbError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e = asErrorLike(error);
  const text = `${e.message ?? ''} ${e.details ?? ''}`.toLowerCase();
  // Phase 9: the profile trigger refuses edits from a suspended account and rate-limits username changes.
  const raised = (e.message ?? '').trim();
  if (raised === 'account_suspended') return { code: raised, message: translate('common.enforcement.suspended') };
  if (raised === 'account_restricted') return { code: raised, message: translate('common.enforcement.restricted') };
  if (raised === 'rate_limited') return { code: raised, message: translate('common.enforcement.rateLimited') };
  switch (e.code) {
    case '23505':
      return text.includes('username')
        ? { code: 'username_taken', message: translate('common.shared.usernameAlreadyTaken') }
        : { code: 'conflict', message: translate('profile.errors.valueAlreadyUse') };
    case '23514':
      if (text.includes('avatar_url') || text.includes('cover_url')) {
        return { code: 'invalid_image', message: translate('profile.errors.imageAllowed') };
      }
      if (text.includes('username')) return { code: 'invalid_username', message: translate('profile.errors.usernameAllowed') };
      return { code: 'invalid_value', message: translate('profile.errors.oneValuesAllowed') };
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

/** Failed upload response from the Storage REST API. */
export function mapUploadStatus(status: number, body: string): ServiceError {
  if (status === 0) return NETWORK_ERROR;
  if (status === 413) return { code: 'file_too_large', message: translate('profile.errors.imageTooLarge') };
  if (status === 401 || status === 403) return { code: 'forbidden', message: translate('profile.errors.onlyUploadOwnProfile') };
  if (status === 415 || /mime|type/i.test(body)) return { code: 'invalid_file_type', message: translate('profile.errors.chooseJPEGPNGWebPImage') };
  if (status === 409) return { code: 'conflict', message: translate('profile.errors.fileNameAlreadyExistsTry') };
  return { code: 'upload_failed', message: translate('profile.errors.uploadFailedPleaseTryAgain') };
}
