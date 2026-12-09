import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useIsModuleAvailable } from '@/core/modules';
import { Button, Card, DemoDataNotice, QueryBoundary, Screen, Text } from '@/shared/components';

import { EventCard } from '../components/EventCard';
import { useUpcomingEvents } from '../hooks/useEvents';

export function EventsScreen() {
  const query = useUpcomingEvents();
  const hasVenues = useIsModuleAvailable('venues');
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      {hasVenues ? (
        <Card>
          <View style={{ gap: 8 }}>
            <Text variant="subheading">Live in a virtual place</Text>
            <Text variant="caption" tone="secondary">
              Weddings, trials, concerts and screenings happen in shared virtual venues you enter with your avatar.
            </Text>
            <Button label="Browse virtual places" icon="business" variant="secondary" onPress={() => router.push(ROUTES.venues)} />
          </View>
        </Card>
      ) : null}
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
