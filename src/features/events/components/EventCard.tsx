import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatTime, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, Text } from '@/shared/components';

import { displayCategory } from '../engine/rules';
import type { EventItem } from '../engine/types';
import { CATEGORY_LABEL, STATUS_LABEL } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 14, alignItems: 'stretch' as const },
  time: { width: 46, paddingTop: 12 },
  card: { flex: 1, minWidth: 0 },
  body: { paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
});

/** One event in the day list: start time on the left, a card with title, kind · host, and how many go. */
export function EventCard({ event }: { event: EventItem }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const category = displayCategory(event);
  const live = event.status === 'live' || event.status === 'paused';
  const going = event.myStatus === 'going';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={event.title} onPress={() => router.push(ROUTES.event(event.id))} style={styles.row}>
      <View style={styles.time}>
        <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{formatTime(event.startsAt)}</Text>
      </View>
      <Card padded={false} style={styles.card}>
        <View style={styles.body}>
          <View style={styles.head}>
            <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>{event.title}</Text>
            {live ? <Badge label={STATUS_LABEL[event.status]} tone="live" dot /> : null}
            {event.status === 'cancelled' || event.status === 'draft' ? <Badge label={STATUS_LABEL[event.status]} tone="warning" /> : null}
            {going ? <Badge label={t('events.card.youAreGoing')} tone="primary" /> : null}
            {event.myStatus === 'invited' ? <Badge label={t('events.card.invitedYou')} tone="info" /> : null}
          </View>
          <Text variant="caption" tone="muted" numberOfLines={1}>{CATEGORY_LABEL[category]} · {t('events.card.host', { name: event.ownerName })}</Text>
          <Text variant="caption" tone="secondary">{t('events.card.going', { count: event.goingCount, capacity: event.maxParticipants })}</Text>
        </View>
      </Card>
    </Pressable>
  );
}
