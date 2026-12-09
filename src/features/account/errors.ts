import type { ServiceError } from '../../shared/utils/result.ts';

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

const NETWORK_PATTERN = /network request failed|failed to fetch|fetch failed|network error|timed? ?out|econnrefused|enotfound|load failed/i;

export function isNetworkError(error: unknown): boolean {
  const e = asErrorLike(error);
  if (e.name === 'AuthRetryableFetchError') return true;
  if (e.status === 0) return true;
  return NETWORK_PATTERN.test(`${e.message ?? ''} ${e.details ?? ''}`);
}

const NETWORK_ERROR: ServiceError = {
  code: 'network',
  message: 'No internet connection, or the server could not be reached. Check your connection and try again.',
};

export function mapAuthError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e = asErrorLike(error);
  switch (e.code) {
    case 'invalid_credentials':
      return { code: 'invalid_credentials', message: 'Incorrect email or password.' };
    case 'email_not_confirmed':
      return { code: 'email_not_confirmed', message: 'Verify your email first. Check your inbox for the link.' };
    case 'user_already_exists':
    case 'email_exists':
      return { code: 'email_taken', message: 'An account with this email already exists. Try signing in.' };
    case 'weak_password': {
      const reasons = e.weak_password?.reasons ?? [];
      return {
        code: 'weak_password',
        message: reasons.length > 0 ? 'Choose a stronger password: use letters and numbers, 8+ characters.' : (e.message ?? 'Choose a stronger password.'),
      };
    }
    case 'same_password':
      return { code: 'same_password', message: 'Choose a password different from your current one.' };
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
    case 'over_sms_send_rate_limit':
      return { code: 'rate_limited', message: 'Too many attempts. Wait a little and try again.' };
    case 'email_address_not_authorized':
      return {
        code: 'email_not_allowed',
        message: 'This project cannot send email to that address yet. It uses Supabase built-in email, which only reaches project team members.',
      };
    case 'otp_expired':
    case 'flow_state_expired':
      return { code: 'link_invalid', message: 'This link has expired. Request a new one.' };
    case 'flow_state_not_found':
    case 'bad_code_verifier':
    case 'validation_failed':
      return { code: 'link_invalid', message: 'This link is invalid or was already used. Request a new one.' };
    case 'signup_disabled':
      return { code: 'signup_disabled', message: 'Sign-ups are turned off for this app.' };
    case 'user_not_found':
      return { code: 'invalid_credentials', message: 'Incorrect email or password.' };
    case 'session_not_found':
    case 'refresh_token_not_found':
    case 'refresh_token_already_used':
      return { code: 'session_expired', message: 'Your session expired. Sign in again.' };
    default:
      break;
  }
  if (e.name === 'AuthSessionMissingError') return { code: 'session_missing', message: 'You are not signed in.' };
  if (e.status === 429) return { code: 'rate_limited', message: 'Too many attempts. Wait a little and try again.' };
  return { code: 'unknown', message: 'Something went wrong. Please try again.' };
}

/** Postgres / PostgREST errors from table and RPC calls. */
export function mapDbError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const e = asErrorLike(error);
  const text = `${e.message ?? ''} ${e.details ?? ''}`.toLowerCase();
  switch (e.code) {
    case '23505':
      return text.includes('username')
        ? { code: 'username_taken', message: 'That username is already taken.' }
        : { code: 'conflict', message: 'That value is already in use.' };
    case '23514':
      if (text.includes('avatar_url') || text.includes('cover_url')) {
        return { code: 'invalid_image', message: 'That image is not allowed.' };
      }
      if (text.includes('username')) return { code: 'invalid_username', message: 'That username is not allowed.' };
      return { code: 'invalid_value', message: 'One of the values is not allowed.' };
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

/** Failed upload response from the Storage REST API. */
export function mapUploadStatus(status: number, body: string): ServiceError {
  if (status === 0) return NETWORK_ERROR;
  if (status === 413) return { code: 'file_too_large', message: 'The image is too large.' };
  if (status === 401 || status === 403) return { code: 'forbidden', message: 'You can only upload to your own profile.' };
  if (status === 415 || /mime|type/i.test(body)) return { code: 'invalid_file_type', message: 'Choose a JPEG, PNG or WebP image.' };
  if (status === 409) return { code: 'conflict', message: 'A file with that name already exists. Try again.' };
  return { code: 'upload_failed', message: 'The upload failed. Please try again.' };
}
