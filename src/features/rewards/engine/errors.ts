import type { TKey } from '../../../core/i18n/resources.ts';
import { translate } from '../../../core/i18n/translate.ts';
import { mapChatError } from '../../../shared/utils/messagingErrors.ts';
import { NETWORK_ERROR, isNetworkError } from '../../../shared/utils/netError.ts';
import type { ServiceError } from '../../../shared/utils/result.ts';

/** Codes rewards_unlock raises -> text for the user. Everything else goes through the shared mapping. */
export const REWARD_CODE_KEYS: Record<string, TKey> = {
  not_enough_coins: 'rewards.errors.notEnoughCoins',
  level_too_low: 'rewards.errors.levelTooLow',
  already_owned: 'rewards.errors.alreadyOwned',
  not_found: 'rewards.errors.unknownItem',
};

export function mapRewardError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const code = error && typeof error === 'object' ? String((error as { message?: unknown }).message ?? '').trim() : '';
  const key = REWARD_CODE_KEYS[code];
  if (key) return { code, message: translate(key) };
  return mapChatError(error);
}
