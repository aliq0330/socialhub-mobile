import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { useUpcomingEvents } from '../hooks/useEvents';

import { EventCard } from './EventCard';
import { useT } from '@/core/i18n';

export function UpcomingEventsSection() {
  const t = useT();
  const query = useUpcomingEvents();
  return (
    <View>
      <SectionHeader
        title={t('events.upcomingEventsSection.upcomingEvents')}
        subtitle={t('events.upcomingEventsSection.planWeek')}
        actionLabel={t('common.shared.seeAll')}
        onActionPress={() => router.push(ROUTES.events)}
      />
      <QueryBoundary
        query={query}
        emptyTitle={t('common.shared.upcomingEvents')}
        emptyDescription={t('events.upcomingEventsSection.newEventsShowUpHere')}
        emptyIcon="calendar-outline"
      >
        {(events) => (
          <HorizontalList data={events} keyExtractor={(e) => e.id} renderItem={(event) => <EventCard event={event} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
