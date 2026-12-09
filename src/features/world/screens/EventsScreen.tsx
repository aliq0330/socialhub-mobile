import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { EVENT_KINDS, eventTimeLabel } from '../engine/worldEvents';
import { useWorldEvents } from '../hooks';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md } });

/** Live and upcoming events. Tap one to RSVP, start (owner) or enter (when live). */
export function EventsScreen() {
  const styles = useStyles(createStyles);
  const events = useWorldEvents(false);
  return (
    <Screen refreshing={events.isRefetching} onRefresh={() => void events.refetch()}>
      <Button label="Create an event" icon="add-circle-outline" onPress={() => router.push(ROUTES.worldEventNew)} />
      {events.isPending ? <LoadingState /> : null}
      {events.isError ? <ErrorState message={events.error.message} onRetry={() => void events.refetch()} /> : null}
      {events.isSuccess && events.data.length === 0 ? <EmptyState title="No upcoming events" description="Create a wedding, concert, party, movie night or meetup." /> : null}
      {events.isSuccess ? (
        <View style={styles.gap}>
          {events.data.map((e) => {
            const kind = EVENT_KINDS.find((k) => k.id === e.kind);
            return (
              <Card key={e.id} padded={false}>
                <View style={{ paddingHorizontal: 16 }}>
                  <ListItem
                    title={`${kind?.icon ?? ''} ${e.title}`}
                    subtitle={`${eventTimeLabel(e, Date.now())} · ${e.goingCount}/${e.maxParticipants} going · by @${e.ownerUsername}`}
                    trailing={e.status === 'live' ? <Badge label="Live" tone="primary" /> : e.myStatus === 'going' ? <Text tone="accent">Going</Text> : undefined}
                    onPress={() => router.push(ROUTES.worldEvent(e.id))}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}
    </Screen>
  );
}
