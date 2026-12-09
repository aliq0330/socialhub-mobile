import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useIsModuleAvailable } from '@/core/modules';
import { Button, Card, DemoDataNotice, QueryBoundary, Screen, Text } from '@/shared/components';

import { EventCard } from '../components/EventCard';
import { useUpcomingEvents } from '../hooks/useEvents';
import { useT } from '@/core/i18n';

export function EventsScreen() {
  const t = useT();
  const query = useUpcomingEvents();
  const hasVenues = useIsModuleAvailable('venues');
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      {hasVenues ? (
        <Card>
          <View style={{ gap: 8 }}>
            <Text variant="subheading">{t('events.eventsScreen.liveVirtualPlace')}</Text>
            <Text variant="caption" tone="secondary">
              {t('events.eventsScreen.weddingsTrialsConcertsScreeningsHappen')}</Text>
            <Button label={t('events.eventsScreen.browseVirtualPlaces')} icon="business" variant="secondary" onPress={() => router.push(ROUTES.venues)} />
          </View>
        </Card>
      ) : null}
      <DemoDataNotice message={t('events.eventsScreen.demoEventsCreatingJoiningEvents')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('common.shared.upcomingEvents')}
        emptyDescription={t('events.eventsScreen.eventsJoinListedHere')}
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
