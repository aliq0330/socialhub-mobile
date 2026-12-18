import type { TKey } from '../../core/i18n/resources.ts';
import { translate } from '../../core/i18n/translate.ts';
import { mapChatError } from '../../shared/utils/messagingErrors.ts';
import { NETWORK_ERROR, isNetworkError } from '../../shared/utils/netError.ts';
import type { ServiceError } from '../../shared/utils/result.ts';

/** Codes the Phase 9 functions raise or return (`{error}`) -> text for the user. Everything else goes through the shared mapping. */
export const MODERATION_CODE_KEYS: Record<string, TKey> = {
  forbidden: 'moderation.errors.forbidden',
  rate_limited: 'common.enforcement.rateLimited',
  account_suspended: 'common.enforcement.suspended',
  account_restricted: 'common.enforcement.restricted',
  invalid_reason: 'moderation.errors.invalidReason',
  not_found: 'moderation.errors.notFound',
  appeal_pending: 'moderation.errors.appealPending',
  appeal_limit: 'moderation.errors.appealLimit',
  resolution_required: 'moderation.errors.resolutionRequired',
  invalid_transition: 'moderation.errors.invalidTransition',
  not_active: 'moderation.errors.notActive',
  not_allowed: 'moderation.errors.notAllowed',
  invalid_input: 'moderation.errors.invalidInput',
  not_signed_in: 'moderation.errors.notSignedIn',
  not_configured: 'moderation.errors.notConfigured',
};

export function moderationError(code: string): ServiceError {
  const key = MODERATION_CODE_KEYS[code];
  return key ? { code, message: translate(key) } : { code: 'unknown', message: translate('moderation.errors.unknown') };
}

export function mapModerationError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const code = error && typeof error === 'object' ? String((error as { message?: unknown }).message ?? '').trim() : '';
  if (MODERATION_CODE_KEYS[code]) return moderationError(code);
  return mapChatError(error);
}
