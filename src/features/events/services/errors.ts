import type { TKey } from '../../../core/i18n/resources.ts';
import { translate } from '../../../core/i18n/translate.ts';
import { mapChatError } from '../../../shared/utils/messagingErrors.ts';
import { NETWORK_ERROR, isNetworkError } from '../../../shared/utils/netError.ts';
import type { ServiceError } from '../../../shared/utils/result.ts';

/** Codes only the events functions raise -> the text shown to the user. Everything else goes through the shared mapping. */
const EVENT_CODE_KEYS: Record<string, TKey> = {
  not_allowed: 'events.errors.notAllowed',
  event_closed: 'events.errors.eventClosed',
  event_started: 'events.errors.eventStarted',
  event_full: 'events.errors.eventFull',
  event_not_live: 'events.errors.eventNotLive',
  too_many_events: 'events.errors.tooManyEvents',
  capacity_below_going: 'events.errors.capacityBelowGoing',
  invalid_transition: 'events.errors.invalidTransition',
  use_start_event: 'events.errors.useStartEvent',
  too_early: 'events.errors.tooEarly',
};

export function mapEventError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const code = error && typeof error === 'object' ? String((error as { message?: unknown }).message ?? '').trim() : '';
  const key = EVENT_CODE_KEYS[code];
  if (key) return { code, message: translate(key) };
  return mapChatError(error);
}

export const notConfigured = (): ServiceError => ({ code: 'not_configured', message: translate('events.errors.notConfigured') });
