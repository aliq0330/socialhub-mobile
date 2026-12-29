import { useCallback } from 'react';

import { useT, useTDynamic } from '@/core/i18n';
import { useVenueTypes } from '@/features/venues';

import { useMessageWords, type ChatNotification } from '@/features/chat/public';
import { notificationWords } from '../domain/notificationView';

/** The sentence of a stored notification in the viewer's language, and the place it is about (a room invitation), if any. */
export function useNotificationText(): (n: ChatNotification) => { text: string; place?: string } {
  const t = useT();
  const td = useTDynamic();
  const venues = useVenueTypes();
  const words = useMessageWords();
  return useCallback(
    (n) => {
      const params = notificationWords(n.params, t('map.building.unnamed'));
      if (params.preview) params.preview = words(params.preview);
      const place = n.type === 'venue_invite_received' ? venues.find((v) => v.definition.id === params.venue_id)?.definition.name : undefined;
      return { text: td(`messages.notifications.${n.type}`, t('messages.notifications.unknown'), params), place };
    },
    [t, td, venues, words],
  );
}
