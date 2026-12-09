import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Card, GradientCover, Icon, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatEventTime } from '@/shared/utils';

import type { SocialEvent } from '../types';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  card: { width: 250 },
  body: { padding: t.spacing.md, gap: t.spacing.xs },
  meta: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.xs },
});

export function EventCard({ event, fullWidth }: { event: SocialEvent; fullWidth?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(event.accent);
  const spots = event.capacity ? t('events.eventCard.going', { attendeeCount: event.attendeeCount, capacity: event.capacity }) : t('events.eventCard.going2', { attendeeCount: event.attendeeCount });
  return (
    <Card padded={false} style={fullWidth ? undefined : styles.card}>
      <GradientCover color={accent} icon="calendar" height={72}>
        <Badge label={event.category} />
      </GradientCover>
      <View style={styles.body}>
        <Text variant="subheading" numberOfLines={2}>
          {event.title}
        </Text>
        <View style={styles.meta}>
          <Icon name="time-outline" size={14} tone="secondary" />
          <Text variant="caption" tone="secondary">
            {formatEventTime(event.startsAt)}
          </Text>
        </View>
        <View style={styles.meta}>
          <Icon name={event.isOnline ? 'globe-outline' : 'location-outline'} size={14} tone="secondary" />
          <Text variant="caption" tone="secondary">
            {event.isOnline ? t('events.eventCard.online') : t('events.eventCard.person')} · {spots}
          </Text>
        </View>
      </View>
    </Card>
  );
}
