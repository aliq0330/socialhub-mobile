import type { TKey } from '../../../core/i18n/resources.ts';
import { translate } from '../../../core/i18n/translate.ts';
import { mapChatError } from '../../../shared/utils/messagingErrors.ts';
import { NETWORK_ERROR, isNetworkError } from '../../../shared/utils/netError.ts';
import type { ServiceError } from '../../../shared/utils/result.ts';

/** Codes the economy functions raise -> text for the user. Everything else goes through the shared mapping. */
export const REWARD_CODE_KEYS: Record<string, TKey> = {
  not_enough_coins: 'rewards.errors.notEnoughCoins',
  level_too_low: 'rewards.errors.levelTooLow',
  already_owned: 'rewards.errors.alreadyOwned',
  not_found: 'rewards.errors.unknownItem',
  not_for_sale: 'rewards.errors.notForSale',
  not_owned: 'rewards.errors.notOwned',
  not_compatible: 'rewards.errors.notCompatible',
  item_locked: 'rewards.errors.itemLocked',
  price_changed: 'rewards.errors.priceChanged',
  request_conflict: 'rewards.errors.requestConflict',
  invalid_request: 'rewards.errors.invalidRequest',
  daily_missions_done: 'rewards.errors.dailyMissionsDone',
  not_completed: 'rewards.errors.notCompleted',
  already_claimed: 'rewards.errors.alreadyClaimed',
  not_friends: 'rewards.errors.notFriends',
  blocked: 'rewards.errors.blocked',
  gift_limit: 'rewards.errors.giftLimit',
  too_many: 'rewards.errors.tooMany',
  invalid_board: 'rewards.errors.invalidBoard',
};

export function mapRewardError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const code = error && typeof error === 'object' ? String((error as { message?: unknown }).message ?? '').trim() : '';
  const key = REWARD_CODE_KEYS[code];
  if (key) return { code, message: translate(key) };
  return mapChatError(error);
}
