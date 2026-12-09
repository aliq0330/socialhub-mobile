import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { EventCard } from '../components/EventCard';
import { useUpcomingEvents } from '../hooks/useEvents';

export function EventsScreen() {
  const query = useUpcomingEvents();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message="Demo events. Creating and joining events needs the backend." />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle="No upcoming events"
        emptyDescription="Events you can join will be listed here."
        emptyIcon="calendar-outline"
      >
        {(events) => (
          <View style={{ gap: 12 }}>
            {events.map((event) => (
              <EventCard key={event.id} event={event} fullWidth />
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
