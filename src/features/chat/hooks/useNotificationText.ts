import { useCallback } from 'react';

import { useT, useTDynamic } from '@/core/i18n';
import { useVenueTypes } from '@/features/venues';

import { useMessageWords } from '../components/ConversationRow';
import type { ChatNotification } from '../types';

/** The sentence of a stored notification in the viewer's language, and the place it is about (a room invitation), if any. */
export function useNotificationText(): (n: ChatNotification) => { text: string; place?: string } {
  const t = useT();
  const td = useTDynamic();
  const venues = useVenueTypes();
  const words = useMessageWords();
  return useCallback(
    (n) => {
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(n.params)) params[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
      if (params.preview) params.preview = words(params.preview);
      const place = n.type === 'venue_invite_received' ? venues.find((v) => v.definition.id === params.venue_id)?.definition.name : undefined;
      return { text: td(`messages.notifications.${n.type}`, t('messages.notifications.unknown'), params), place };
    },
    [t, td, venues, words],
  );
}
