import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, EmptyState, ErrorState, ListItem, LoadingState, Screen, Text } from '@/shared/components';

import { EVENT_KINDS, eventTimeLabel } from '../engine/worldEvents';
import { useWorldEvents } from '../hooks';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md } });

/** Live and upcoming events. Tap one to RSVP, start (owner) or enter (when live). */
export function EventsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const events = useWorldEvents(false);
  return (
    <Screen refreshing={events.isRefetching} onRefresh={() => void events.refetch()}>
      <Button label={t('multiplayer.eventsScreen.createEvent')} icon="add-circle-outline" onPress={() => router.push(ROUTES.worldEventNew)} />
      {events.isPending ? <LoadingState /> : null}
      {events.isError ? <ErrorState message={events.error.message} onRetry={() => void events.refetch()} /> : null}
      {events.isSuccess && events.data.length === 0 ? <EmptyState title={t('common.shared.upcomingEvents')} description={t('multiplayer.eventsScreen.createWeddingConcertPartyMovie')} /> : null}
      {events.isSuccess ? (
        <View style={styles.gap}>
          {events.data.map((e) => {
            const kind = EVENT_KINDS.find((k) => k.id === e.kind);
            return (
              <Card key={e.id} padded={false}>
                <View style={{ paddingHorizontal: 16 }}>
                  <ListItem
                    title={`${kind?.icon ?? ''} ${e.title}`}
                    subtitle={`${eventTimeLabel(e, Date.now())} · ${t('multiplayer.eventsScreen.goingOf', { going: e.goingCount, max: e.maxParticipants })} · ${t('multiplayer.eventsScreen.byOwner', { owner: e.ownerUsername })}`}
                    trailing={e.status === 'live' ? <Badge label={t('common.shared.live')} tone="primary" /> : e.myStatus === 'going' ? <Text tone="accent">{t('multiplayer.eventsScreen.going2')}</Text> : undefined}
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
