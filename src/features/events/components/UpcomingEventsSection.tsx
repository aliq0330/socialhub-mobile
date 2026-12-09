import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';

import { useUpcomingEvents } from '../hooks/useEvents';

import { EventCard } from './EventCard';

export function UpcomingEventsSection() {
  const query = useUpcomingEvents();
  return (
    <View>
      <SectionHeader
        title="Upcoming events"
        subtitle="Plan your week"
        actionLabel="See all"
        onActionPress={() => router.push(ROUTES.events)}
      />
      <QueryBoundary
        query={query}
        emptyTitle="No upcoming events"
        emptyDescription="New events will show up here."
        emptyIcon="calendar-outline"
      >
        {(events) => (
          <HorizontalList data={events} keyExtractor={(e) => e.id} renderItem={(event) => <EventCard event={event} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
