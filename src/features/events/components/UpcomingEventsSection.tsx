import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { isDemoId } from '@/core/demo';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { venueCardArt } from '@/core/venueArt';
import { ImageTile, QueryBoundary, SectionHeader } from '@/shared/components';

import { useUpcomingEvents } from '../hooks/eventQueries';

/** Home contribution: the next event as a picture with its title, day, time and how many are going. */
export function UpcomingEventsSection() {
  const t = useT();
  const query = useUpcomingEvents();
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('events.upcomingEventsSection.upcomingEvents')} actionLabel={t('home.links.calendar')} onActionPress={() => router.push(ROUTES.events)} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={1}
        emptyTitle={t('common.shared.upcomingEvents')}
        emptyDescription={t('events.upcomingEventsSection.newEventsShowUpHere')}
        emptyIcon="calendar"
      >
        {(events) => {
          const event = events[0]!;
          return (
            <ImageTile
              source={event.coverImage ? { uri: event.coverImage } : venueCardArt(event.venueId)}
              height={150}
              title={event.title}
              subtitle={[isDemoId(event.ownerId) ? t('common.demo.item') : null, t('home.events.line', { day: formatDate(event.startsAt, 'weekdayLong'), time: formatTime(event.startsAt), count: event.goingCount })].filter(Boolean).join(' · ')}
              onPress={() => router.push(ROUTES.event(event.id))}
            />
          );
        }}
      </QueryBoundary>
    </View>
  );
}
