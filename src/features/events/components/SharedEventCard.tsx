import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { ShareCard, SHARE_CARD_WIDTH, type ChatShare } from '@/features/chat/public';
import { useVenueTypes } from '@/features/venues';
import { Photo } from '@/shared/components';

import { useEvent } from '../hooks/eventQueries';
import { STATUS_LABEL } from '../labels';

/** An event inside a chat, as the person who looks may see it. Joining stays on the event's own page, with its rules. */
export function SharedEventCard({ share }: { share: Extract<ChatShare, { kind: 'event' }> }) {
  const t = useT();
  const venues = useVenueTypes();
  const query = useEvent(share.id);
  const event = query.data;
  if (!event) {
    return <ShareCard title={query.isError ? t('events.shared.unavailable') : t('messages.share.kindEvent')} lines={[query.isError ? query.error.message : null]} />;
  }
  const venue = venues.find((v) => v.definition.id === event.venueId)?.definition.name ?? event.venueId;
  const over = event.status === 'cancelled' || event.status === 'ended';
  return (
    <ShareCard
      picture={<Photo source={event.coverImage ? { uri: event.coverImage } : venueCardArt(event.venueId)} style={{ width: SHARE_CARD_WIDTH, height: 124 }} accessibilityLabel={venue} />}
      title={event.title}
      lines={[`${formatDate(event.startsAt, 'dayMonthWeekday')} ${formatTime(event.startsAt)} · ${venue}`, over ? STATUS_LABEL[event.status] : t('events.card.joining', { count: event.goingCount })]}
      action={{ label: t('events.shared.open'), main: !over, onPress: () => router.push(ROUTES.event(event.id)) }}
    />
  );
}
