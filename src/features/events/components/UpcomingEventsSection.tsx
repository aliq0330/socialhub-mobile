import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatTime, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, Icon, QueryBoundary, SectionHeader, Text } from '@/shared/components';

import { useUpcomingEvents } from '../hooks/eventQueries';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: t.colors.border },
  date: { width: 48, height: 52, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { flex: 1, minWidth: 0 },
});

/** Home contribution: the next events as one card of rows (date well, title, time and place, going badge). */
export function UpcomingEventsSection() {
  const t = useT();
  const styles = useStyles(createStyles);
  const query = useUpcomingEvents();
  return (
    <View>
      <SectionHeader title={t('events.upcomingEventsSection.upcomingEvents')} actionLabel={t('common.shared.events')} onActionPress={() => router.push(ROUTES.events)} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={2}
        emptyTitle={t('common.shared.upcomingEvents')}
        emptyDescription={t('events.upcomingEventsSection.newEventsShowUpHere')}
        emptyIcon="calendar"
      >
        {(events) => (
          <Card padded={false}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
              {events.slice(0, 3).map((event, i, all) => (
                <Pressable
                  key={event.id}
                  accessibilityRole="button"
                  accessibilityLabel={event.title}
                  onPress={() => router.push(ROUTES.event(event.id))}
                  style={[styles.row, i < all.length - 1 && styles.rowBorder]}
                >
                  <View style={styles.date}>
                    <Text variant="overline" style={{ fontSize: 10, lineHeight: 12 }} tone="accent">
                      {formatDate(event.startsAt, 'monthShort')}
                    </Text>
                    <Text variant="subheading" style={{ fontVariant: ['tabular-nums'] }}>
                      {formatDate(event.startsAt, 'dayNumber')}
                    </Text>
                  </View>
                  <View style={styles.body}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {event.title}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {formatTime(event.startsAt)} · {t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants })}
                    </Text>
                  </View>
                  {event.myStatus === 'going' ? <Badge label={t('events.card.youAreGoing')} tone="primary" /> : <Icon name="chevron-right" size={18} tone="muted" />}
                </Pressable>
              ))}
            </View>
          </Card>
        )}
      </QueryBoundary>
    </View>
  );
}
